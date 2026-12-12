# 01 — Docker & Kubernetes (production-grade)

## 1. Production Dockerfiles
### Python AI service (multi-stage, uv, non-root)
```dockerfile
FROM python:3.12-slim AS builder
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --no-install-project
COPY . .
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev

FROM python:3.12-slim
RUN useradd -r -u 10001 app
WORKDIR /app
COPY --from=builder --chown=app:app /app /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request;urllib.request.urlopen('http://localhost:8000/healthz')"
CMD ["gunicorn", "app.main:app", "-k", "uvicorn.workers.UvicornWorker", "-w", "4", "-b", "0.0.0.0:8000", "--graceful-timeout", "120", "--timeout", "180"]
```

### Java service (layered jar, JRE only)
```dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN ./gradlew bootJar --no-daemon && java -Djarmode=tools -jar build/libs/app.jar extract --layers --launcher --destination /out

FROM eclipse-temurin:21-jre
RUN useradd -r -u 10001 app
WORKDIR /app
COPY --from=build /out/dependencies/ ./
COPY --from=build /out/spring-boot-loader/ ./
COPY --from=build /out/snapshot-dependencies/ ./
COPY --from=build /out/application/ ./
USER 10001
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
```

### Next.js (standalone output)
```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN corepack enable && pnpm build        # next.config: output: "standalone"
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
CMD ["node", "server.js"]
```

**Best practices:** small base images (slim/distroless), pin versions/digests, `.dockerignore`, layer ordering, no secrets in images (BuildKit secrets), non-root, read-only root FS, scan (Trivy/Grype), SBOM (Syft), sign (Cosign), one process per container, logs to stdout. ML images: CUDA base images are huge — separate GPU and CPU images, don't bake model weights into image (pull from registry/S3 at startup or use a model cache volume).

## 2. Kubernetes manifests for an LLM-facing service
```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: chat-api, labels: { app: chat-api } }
spec:
  replicas: 3
  strategy: { type: RollingUpdate, rollingUpdate: { maxUnavailable: 0, maxSurge: 25% } }
  selector: { matchLabels: { app: chat-api } }
  template:
    metadata: { labels: { app: chat-api } }
    spec:
      terminationGracePeriodSeconds: 150          # let streams finish
      securityContext: { runAsNonRoot: true, seccompProfile: { type: RuntimeDefault } }
      containers:
        - name: app
          image: registry.example.com/chat-api@sha256:...    # immutable digest
          ports: [{ containerPort: 8000 }]
          envFrom: [{ configMapRef: { name: chat-api-config } }, { secretRef: { name: chat-api-secrets } }]
          resources:
            requests: { cpu: "500m", memory: "512Mi" }
            limits:   { memory: "1Gi" }                     # CPU limit often omitted to avoid throttling
          readinessProbe: { httpGet: { path: /readyz, port: 8000 }, periodSeconds: 5 }
          livenessProbe:  { httpGet: { path: /healthz, port: 8000 }, periodSeconds: 10, failureThreshold: 3 }
          startupProbe:   { httpGet: { path: /healthz, port: 8000 }, failureThreshold: 30, periodSeconds: 2 }
          lifecycle: { preStop: { exec: { command: ["sleep", "10"] } } }   # LB deregistration time
          securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true }
      topologySpreadConstraints:
        - { maxSkew: 1, topologyKey: topology.kubernetes.io/zone, whenUnsatisfiable: ScheduleAnyway,
            labelSelector: { matchLabels: { app: chat-api } } }
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: chat-api }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: chat-api }
  minReplicas: 3
  maxReplicas: 30
  metrics:
    - type: Pods                                  # custom metric via Prometheus adapter
      pods: { metric: { name: active_streams }, target: { type: AverageValue, averageValue: "150" } }
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: chat-api }
spec: { minAvailable: 2, selector: { matchLabels: { app: chat-api } } }
```
**Why scale on `active_streams` not CPU:** streaming LLM proxies are I/O-bound; CPU stays low while connections pile up.

## 3. Key K8s concepts to explain
- **Scheduling:** requests (scheduling guarantee) vs limits (cap; memory over limit → OOMKilled; CPU over limit → throttled). QoS classes: Guaranteed / Burstable / BestEffort.
- **Probes:** startup (slow boot / model loading), readiness (in/out of Service endpoints), liveness (restart). Don't make liveness depend on downstreams.
- **Services:** ClusterIP, NodePort, LoadBalancer, headless (StatefulSets). Ingress / Gateway API for L7.
- **Config:** ConfigMaps, Secrets (+ External Secrets Operator / Vault / CSI driver), never in Git plaintext (Sealed Secrets/SOPS).
- **Autoscaling:** HPA (pods), VPA (right-size requests), Cluster Autoscaler / Karpenter (nodes), **KEDA** (event-driven: Kafka lag, queue depth → scale ingestion workers, scale to zero).
- **GPU workloads:** NVIDIA device plugin, `nvidia.com/gpu: 1` resource, node pools with taints/tolerations, time-slicing/MIG, model weights on PVC or cached.
- **Batch:** Jobs/CronJobs for re-embedding, eval runs; Argo Workflows / Kubeflow for pipelines.
- **Network policies:** default-deny, allow only needed egress (LLM providers via egress gateway).
- **RBAC & Pod Security Standards.**
- **Packaging:** Helm charts (values per env) or Kustomize overlays; GitOps with Argo CD.
- **Progressive delivery:** Argo Rollouts / Flagger — canary with automated analysis (error rate, latency, eval score).

## 4. Debugging cheat sheet
```
kubectl get pods -o wide                     kubectl describe pod <p>       (events: OOMKilled, ImagePullBackOff, probe failures)
kubectl logs <p> -c app --previous           kubectl top pods               kubectl exec -it <p> -- sh
kubectl get events --sort-by=.lastTimestamp  kubectl rollout status/undo deploy/chat-api
kubectl port-forward svc/chat-api 8000:80    kubectl debug -it <p> --image=busybox --target=app
```
| Symptom | Likely cause |
|---|---|
| CrashLoopBackOff | App exits on start (config/secret missing), liveness too aggressive |
| OOMKilled | Memory limit too low, leak, loading model in each worker |
| Pending | Insufficient resources, node selector/taint, PVC unbound |
| ImagePullBackOff | Wrong tag, registry auth |
| 502s during deploy | No preStop/readiness gating, maxUnavailable > 0 |
| Streams cut at 60 s | Ingress/LB idle timeout |

## 5. Interview questions
1. Why might you omit CPU limits but always set memory limits?
2. How do you deploy without dropping in-flight streaming responses?
3. Scale ingestion workers based on Kafka lag — how?
4. How do you run GPU inference cost-effectively on K8s?
5. Explain liveness vs readiness with an example of misuse.

---

## 6. Deep Flows

### 6.1 What happens on `kubectl apply -f deployment.yaml`
```mermaid
sequenceDiagram
  autonumber
  participant U as kubectl / Argo CD
  participant API as kube-apiserver
  participant E as etcd
  participant DC as Deployment controller
  participant RS as ReplicaSet controller
  participant S as Scheduler
  participant K as kubelet (node)
  participant CRI as containerd
  participant EP as EndpointSlice controller
  U->>API: apply (authN, authZ RBAC, admission webhooks, validation)
  API->>E: persist Deployment
  DC->>API: watch → create new ReplicaSet
  RS->>API: create Pods (pending, no node)
  S->>API: watch unscheduled pods → filter + score nodes → bind pod to node
  K->>API: watch pods for my node
  K->>CRI: pull image, create sandbox (network via CNI), start containers
  K->>K: startupProbe → readinessProbe passes
  K->>API: pod Ready=true
  EP->>API: add pod IP to Service endpoints → traffic starts
  DC->>RS: scale old ReplicaSet down step by step (maxSurge/maxUnavailable)
```

### 6.2 Pod termination (why streams get cut)
```mermaid
sequenceDiagram
  participant API as API server
  participant EP as Endpoints
  participant K as kubelet
  participant C as Container
  API->>EP: pod marked Terminating → removed from endpoints (async!)
  API->>K: delete pod
  K->>C: run preStop hook (sleep 10 — wait for LB/iptables to update)
  K->>C: SIGTERM → app stops accepting new, finishes in-flight streams
  Note over K,C: terminationGracePeriodSeconds countdown (e.g., 150s)
  K->>C: SIGKILL if still running
```

### 6.3 Docker build → run flow
Dockerfile → BuildKit builds layers (cache per instruction) → image manifest + layers pushed to registry (content-addressed by sha256) → node pulls only missing layers → containerd creates namespaces + cgroups + overlay filesystem → process PID 1 starts (use `tini`/proper signal handling so SIGTERM reaches your app).
