# 06 — DevOps & Cloud Basics (before Docker/K8s/CI deep dives)

> JD: "Writes and maintains software build systems … CI, packaging and deployment", "Docker, Kubernetes, GitHub Actions, GitLab CI, Jenkins", "SOPs for development, deployment, support, break-fix".

---

## 1. Linux you must be fluent in
| Task | Commands |
|---|---|
| Processes | `ps aux`, `top/htop`, `kill -TERM`, `pgrep`, `nice` |
| Ports/network | `ss -tulpn`, `curl -v`, `dig`, `nc -zv host port`, `traceroute`, `tcpdump` |
| Files/logs | `tail -f`, `less`, `grep -R`, `awk`, `sed`, `jq`, `journalctl -u svc` |
| Disk/mem | `df -h`, `du -sh *`, `free -m`, `vmstat`, `iostat` |
| Permissions | `chmod`, `chown`, users/groups, `sudo` |
| Signals | SIGTERM (graceful), SIGKILL (no cleanup), SIGHUP (reload) |
| Env | `export`, `.env`, `printenv` |

**Graceful shutdown** (K8s sends SIGTERM, waits `terminationGracePeriodSeconds`, then SIGKILL): stop accepting new requests → finish in-flight (incl. long LLM streams!) → close pools → exit.

## 2. Git — beyond add/commit/push
- **Model:** content-addressed objects (blob, tree, commit) + refs (branches are pointers).
- **merge vs rebase:** merge preserves history (merge commit); rebase rewrites for linear history — never rebase shared branches.
- **Branching strategies:**
  - *Trunk-based* (short-lived branches, feature flags, deploy main often) — best for CI/CD maturity.
  - *GitFlow* (develop/release/hotfix) — heavy, suits versioned releases.
  - *GitHub Flow* — branch → PR → main → deploy.
- **Hygiene:** conventional commits, small PRs (< 400 lines), protected main, required reviews + checks, signed commits, CODEOWNERS.
- **Tools:** `git bisect` (find the bad commit), `git reflog` (recover), `cherry-pick`, `revert` (safe undo on shared branches).

## 3. Containers — the concept
- A container = a **process** isolated with Linux **namespaces** (pid, net, mnt, uts, ipc, user) and resource-limited by **cgroups** (CPU, memory). Not a VM — shares the host kernel.
- **Image** = layered read-only filesystem (union FS) + metadata. **Container** = image + writable layer + process.
- Build cache works per layer → order Dockerfile from least to most frequently changing.

## 4. Kubernetes — the concept
- Declarative: you describe **desired state** (YAML); **controllers** reconcile actual → desired in a loop.
- Core objects: Pod (1+ containers), Deployment (replicas, rolling update), Service (stable virtual IP/DNS), Ingress/Gateway (HTTP routing), ConfigMap/Secret, HPA (autoscaling), Job/CronJob (batch, e.g., re-embedding), StatefulSet (DBs), DaemonSet (agents per node), Namespace, PVC.
- Control plane: API server, etcd, scheduler, controller-manager. Node: kubelet, container runtime, kube-proxy.

## 5. CI/CD — the concept
```
Commit → CI: lint → type-check → unit tests → build → SAST/dep scan → image build → image scan → push
       → CD: deploy to dev → integration/e2e/LLM eval → deploy staging → approval → canary prod → full prod
       → monitor SLOs → auto-rollback on breach
```
- **Continuous Integration:** every change merged often, verified automatically.
- **Continuous Delivery:** always releasable (manual prod gate). **Continuous Deployment:** auto to prod.
- **Artifacts are immutable:** build once, promote the *same* image digest through environments.
- **GitOps:** Git is the source of truth for cluster state; Argo CD/Flux pull and sync.

## 6. Cloud building blocks (AWS / Azure / GCP names)
| Concept | AWS | Azure | GCP |
|---|---|---|---|
| VMs | EC2 | VM | Compute Engine |
| Managed K8s | EKS | AKS | GKE |
| Serverless functions | Lambda | Functions | Cloud Functions/Run |
| Object storage | S3 | Blob | GCS |
| Managed Postgres | RDS/Aurora | Azure DB for PG | Cloud SQL/AlloyDB |
| Cache | ElastiCache | Azure Cache for Redis | Memorystore |
| Queue / stream | SQS / Kinesis, MSK | Service Bus / Event Hubs | Pub/Sub |
| LLM platform | Bedrock, SageMaker | Azure OpenAI, AI Foundry | Vertex AI |
| Secrets | Secrets Manager | Key Vault | Secret Manager |
| IAM | IAM roles | Entra ID / Managed identity | IAM / Workload identity |

## 7. Infrastructure as Code
Terraform/OpenTofu (multi-cloud, state file, plan/apply), Pulumi (real languages), CloudFormation/Bicep. Helm (K8s package templating), Kustomize (overlays).

## 8. Observability — the three pillars (+1)
- **Logs:** structured JSON, correlation id, no PII/prompts with secrets.
- **Metrics:** RED (Rate, Errors, Duration) for services; USE (Utilization, Saturation, Errors) for resources. For LLM: TTFT, tokens/sec, tokens per request, cost, cache hit rate.
- **Traces:** OpenTelemetry spans across UI → API → retriever → LLM.
- **(+1) LLM traces/evals:** LangSmith, Langfuse, Arize Phoenix — prompt, retrieved chunks, output, scores.

## 9. Reliability vocabulary
- **SLI** (measured, e.g., % requests < 2 s TTFT), **SLO** (target, 99%), **SLA** (contract with penalties), **error budget** (1 − SLO).
- **MTTD / MTTR**, RTO / RPO, blameless postmortem.

## 10. Self-check
1. What exactly isolates a container, and why isn't it a VM?
2. Describe trunk-based development and why feature flags are required with it.
3. What does "build once, deploy many" mean in practice?
4. What happens to a streaming LLM response when a pod is rolled? How do you avoid dropping it?
5. Define SLI/SLO/error budget for a chat product.
