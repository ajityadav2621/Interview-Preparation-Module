# 02 — CI/CD Pipelines: GitHub Actions · GitLab CI · Jenkins (+ LLM evals as quality gates)

## 1. Pipeline design principles
- Fast feedback first (lint/typecheck/unit < 5 min); expensive stages later / in parallel.
- **Build once, promote the same artifact** (image digest) across envs.
- Quality gates: tests, coverage threshold (on changed code), SAST, dependency & container scan, license check, **LLM eval regression**, performance budget (Lighthouse CI / k6).
- Reproducible: lock files, pinned actions (by SHA), hermetic builds, caching.
- Secure supply chain: OIDC to cloud (no long-lived keys), least-privilege tokens, signed images, SBOM, provenance (SLSA).
- Monorepo: path filters / affected-only builds (Nx/Turbo), matrix builds.

## 2. GitHub Actions — full example
```yaml
name: ci
on:
  pull_request:
  push: { branches: [main] }
permissions: { contents: read, id-token: write, packages: write }
concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }

jobs:
  changes:
    runs-on: ubuntu-latest
    outputs: { web: ${{ steps.f.outputs.web }}, ai: ${{ steps.f.outputs.ai }} }
    steps:
      - uses: actions/checkout@v4
      - id: f
        uses: dorny/paths-filter@v3
        with: { filters: "web: ['apps/web/**']\nai: ['services/ai/**', 'prompts/**']" }

  web:
    needs: changes
    if: needs.changes.outputs.web == 'true'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm -F web lint && pnpm -F web typecheck && pnpm -F web test -- --coverage
      - run: pnpm -F web exec playwright install --with-deps && pnpm -F web e2e

  ai:
    needs: changes
    if: needs.changes.outputs.ai == 'true'
    runs-on: ubuntu-latest
    services:
      postgres: { image: pgvector/pgvector:pg16, env: { POSTGRES_PASSWORD: test }, ports: ["5432:5432"] }
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v5
      - run: uv sync --frozen
      - run: uv run ruff check . && uv run mypy . && uv run pytest -q --cov=app
      - name: LLM eval regression (golden set)
        env: { LLM_API_KEY: ${{ secrets.EVAL_LLM_KEY }} }
        run: uv run python -m evals.run --suite golden --baseline main --fail-if-drop 0.02 --report evals.md
      - uses: marocchino/sticky-pull-request-comment@v2
        with: { path: services/ai/evals.md }

  image:
    needs: [web, ai]
    if: always() && !failure() && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with: { registry: ghcr.io, username: ${{ github.actor }}, password: ${{ secrets.GITHUB_TOKEN }} }
      - id: build
        uses: docker/build-push-action@v6
        with: { context: services/ai, push: true, tags: "ghcr.io/org/ai:${{ github.sha }}",
                cache-from: type=gha, cache-to: "type=gha,mode=max", sbom: true, provenance: true }
      - uses: aquasecurity/trivy-action@0.28.0
        with: { image-ref: "ghcr.io/org/ai@${{ steps.build.outputs.digest }}", severity: CRITICAL,HIGH, exit-code: "1" }
      - name: Bump GitOps repo
        run: ./scripts/bump-image.sh ai ${{ steps.build.outputs.digest }}   # PR to env repo → Argo CD syncs
```

## 3. GitLab CI equivalent
```yaml
stages: [lint, test, eval, build, scan, deploy]
default: { image: python:3.12-slim }
variables: { DOCKER_TLS_CERTDIR: "/certs" }

lint:
  stage: lint
  script: [pip install uv, uv sync --frozen, uv run ruff check ., uv run mypy .]
  rules: [{ changes: [services/ai/**/*] }]

test:
  stage: test
  services: [{ name: pgvector/pgvector:pg16, alias: db }]
  script: [uv run pytest --junitxml=report.xml --cov=app --cov-report=xml]
  artifacts: { reports: { junit: report.xml, coverage_report: { coverage_format: cobertura, path: coverage.xml } } }

llm-eval:
  stage: eval
  script: [uv run python -m evals.run --suite golden --fail-if-drop 0.02]
  rules: [{ if: $CI_PIPELINE_SOURCE == "merge_request_event" }]

build:
  stage: build
  image: docker:27
  services: [docker:27-dind]
  script:
    - docker build -t $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA services/ai
    - docker push $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA

deploy-staging:
  stage: deploy
  environment: { name: staging, url: https://staging.example.com }
  script: [helm upgrade --install ai charts/ai -f charts/ai/values-staging.yaml --set image.tag=$CI_COMMIT_SHA --atomic --timeout 10m]
  rules: [{ if: $CI_COMMIT_BRANCH == "main" }]

deploy-prod:
  stage: deploy
  environment: production
  when: manual
  script: [helm upgrade --install ai charts/ai -f charts/ai/values-prod.yaml --set image.tag=$CI_COMMIT_SHA --atomic]
```

## 4. Jenkins (declarative pipeline)
```groovy
pipeline {
  agent { kubernetes { yamlFile 'ci/pod.yaml' } }        // ephemeral K8s agents
  options { timeout(time: 45, unit: 'MINUTES'); disableConcurrentBuilds(); buildDiscarder(logRotator(numToKeepStr: '30')) }
  environment { REGISTRY = 'registry.example.com'; IMAGE = "${REGISTRY}/core-api:${env.GIT_COMMIT}" }
  stages {
    stage('Build & Unit') { steps { container('gradle') { sh './gradlew clean test jacocoTestReport' } }
      post { always { junit 'build/test-results/**/*.xml' } } }
    stage('Quality') { parallel {
      stage('Sonar')   { steps { container('gradle') { withSonarQubeEnv('sonar') { sh './gradlew sonar' } } } }
      stage('Dep scan'){ steps { container('gradle') { sh './gradlew dependencyCheckAnalyze' } } } } }
    stage('Quality Gate') { steps { timeout(time: 10, unit: 'MINUTES') { waitForQualityGate abortPipeline: true } } }
    stage('Image') { steps { container('kaniko') { sh "/kaniko/executor --destination=${IMAGE} --context=." } } }
    stage('Deploy Staging') { when { branch 'main' } steps { container('helm') {
      sh "helm upgrade --install core charts/core -f values-staging.yaml --set image.tag=${env.GIT_COMMIT} --atomic" } } }
    stage('Approve Prod') { when { branch 'main' } steps { input message: 'Deploy to prod?', submitter: 'release-managers' } }
    stage('Deploy Prod') { when { branch 'main' } steps { container('helm') {
      sh "helm upgrade --install core charts/core -f values-prod.yaml --set image.tag=${env.GIT_COMMIT} --atomic" } } }
  }
  post { failure { slackSend channel: '#ci', message: "FAILED ${env.JOB_NAME} #${env.BUILD_NUMBER}" } }
}
```
Jenkins expert points: shared libraries (`@Library`) for reusable steps across 50 repos, ephemeral K8s agents, credentials binding, JCasC (configuration as code), avoid snowflake masters.

## 5. Comparison
| | GitHub Actions | GitLab CI | Jenkins |
|---|---|---|---|
| Hosting | SaaS + self-hosted runners | SaaS/self-managed | Self-hosted |
| Config | YAML workflows, marketplace actions | YAML, includes/templates, built-in registry & environments | Groovy pipelines, huge plugin ecosystem |
| Strength | Ecosystem, simplicity | All-in-one DevSecOps | Flexibility, legacy/enterprise |
| Weakness | Complex orchestration across repos | — | Maintenance, plugin hell, security patching |

## 6. Deployment strategies
| Strategy | How | Rollback | Note |
|---|---|---|---|
| Rolling | Replace pods gradually | Re-roll | Default |
| Blue/green | Two envs, switch traffic | Instant switch back | 2× resources |
| Canary | Small % → analyze → increase | Abort | Best with automated metrics |
| Shadow | Mirror traffic to new version, discard responses | N/A | Great for new models/prompts (cost!) |
| Feature flags | Deploy dark, release by flag | Flip flag | Decouple deploy from release |
| A/B | Split by user for experiments | — | Statistical comparison |

## 7. Database & index migrations in CD
Expand-and-contract (add column → dual write → backfill → switch reads → remove old); migrations as a separate job before rollout; backward-compatible for one release. Vector re-index = same pattern with aliases.

## 8. "Engineering standards" you'd establish (JD bullet)
- PR template: what/why, screenshots, test evidence, risk, rollback, eval results.
- Definition of Done: tests, docs, observability (dashboards/alerts), feature flag, security review for new data flows.
- Required checks + CODEOWNERS; max PR size guideline; review SLA (< 1 business day).
- Pre-commit hooks (ruff, eslint, prettier, gitleaks).
- Semantic versioning + changelog automation (release-please/semantic-release).

## 9. Interview questions
1. Design a CI/CD pipeline for a monorepo with Next.js, a Python AI service, and a Java core.
2. How do you gate releases on LLM quality without making CI flaky and expensive? (Small fixed golden set, cached responses for unchanged prompts, thresholds with tolerance, nightly full suite.)
3. Blue/green vs canary for a new prompt version?
4. How do you avoid long-lived cloud credentials in CI?
5. How do you roll back a bad DB migration?

---

## 10. Deep Flow: GitOps promotion (app repo → env repo → cluster)
```mermaid
sequenceDiagram
  autonumber
  participant Dev as Developer
  participant App as App repo (GitHub)
  participant CI as CI pipeline
  participant Reg as Registry
  participant Env as Env repo (Helm values / Kustomize)
  participant Argo as Argo CD (in cluster)
  participant K8s as Kubernetes
  participant Roll as Argo Rollouts + Prometheus
  Dev->>App: PR → review → merge to main
  App->>CI: trigger
  CI->>CI: test, eval gate, build, scan, sign (cosign), SBOM
  CI->>Reg: push image@sha256:abc
  CI->>Env: PR "staging: chat-api → sha256:abc" (auto-merge)
  Argo->>Env: poll / webhook → detect drift
  Argo->>K8s: sync staging
  K8s-->>Argo: healthy
  Dev->>Env: approve PR "prod: chat-api → sha256:abc"
  Argo->>K8s: sync prod → Rollout canary 5%
  Roll->>Roll: analysis: error rate, p95 TTFT, eval score
  Roll->>K8s: promote 25% → 50% → 100% (or abort & rollback)
```
Rollback = revert the commit in the env repo (Git history = deployment history and audit trail).
