# 03 — Deploying AI Systems in Customer Environments (SaaS → VPC → On-Prem → Air-Gapped)

## 1. Deployment topologies

```mermaid
flowchart LR
  subgraph T1["1. Multi-tenant SaaS"]
    V1[Vendor cloud: shared app + per-tenant data isolation]
  end
  subgraph T2["2. Single-tenant SaaS"]
    V2[Vendor cloud: dedicated stack per customer]
  end
  subgraph T3["3. BYOC / Customer VPC"]
    C3[Customer cloud account: vendor-managed via agent/operator]
  end
  subgraph T4["4. Self-hosted / On-prem"]
    C4[Customer data center K8s/VMs: customer operates]
  end
  subgraph T5["5. Air-gapped"]
    C5[No internet: offline bundles, local models, local registry]
  end
  T1 -->|more control, more cost, slower updates| T2 --> T3 --> T4 --> T5
```

| Topology | Data leaves customer? | Who operates | Update speed | Typical buyer |
|---|---|---|---|---|
| Multi-tenant SaaS | Yes (to vendor) | Vendor | Continuous | Mid-market, low sensitivity |
| Single-tenant SaaS | Yes (isolated) | Vendor | Fast | Enterprise wanting isolation |
| BYOC / customer VPC | No (stays in their account) | Vendor via control plane, customer owns infra | Weekly–monthly | Regulated enterprise, banks |
| On-prem / self-hosted | No | Customer (with vendor support) | Quarterly | Government, healthcare, telco |
| Air-gapped | No, no connectivity | Customer | Manual bundles | Defense, critical infra |

**Control-plane / data-plane split (BYOC pattern):** vendor runs the control plane (config, licensing, upgrades orchestration, metadata-only telemetry); customer account runs the data plane (app, DBs, vector store, model endpoints). Data plane initiates **outbound-only** connections to the control plane.

---

## 2. Reference: AI app deployed into a customer's AWS/Azure VPC

```mermaid
flowchart TB
  subgraph Corp["Customer corporate network"]
    U[Employees] --> IDP[Entra ID / Okta]
  end
  subgraph VPC["Customer VPC / VNet (private subnets)"]
    ILB[Internal ALB / App Gateway<br/>private DNS, TLS with customer cert] --> ING[Ingress → K8s EKS/AKS]
    ING --> WEB[Web UI pods]
    ING --> API[API + orchestrator pods]
    API --> PG[(RDS/Azure PG + pgvector<br/>encrypted with customer KMS key)]
    API --> RED[(Redis)]
    API --> OBJ[(S3/Blob: documents)]
    API --> PE[Private endpoint → Azure OpenAI / Bedrock<br/>in customer tenant]
    API --> GPU[Optional: vLLM on GPU node pool]
    ING2[Connectors workers] --> SRC[Customer systems: SharePoint, ServiceNow, SAP, DBs]
    LOG[OTel collector → customer SIEM/Datadog/Splunk]
  end
  U -->|VPN / ZTNA / private link| ILB
  IDP -->|OIDC/SAML| WEB
  API -. "outbound-only: license, metadata telemetry" .-> CP[Vendor control plane]
```

### Checklist for "it must run in our VPC"
- **Packaging:** Helm chart (or Terraform module + Helm), versioned, with values schema; container images mirrored to customer registry (ECR/ACR/Harbor/Artifactory).
- **No hard internet dependencies:** configurable endpoints for everything (model, telemetry, package mirrors, OCR).
- **Identity:** OIDC/SAML SSO; SCIM for user provisioning; group → role mapping; service accounts via workload identity (IRSA / Azure Workload Identity) — no static keys.
- **Secrets:** customer's Vault/Key Vault/Secrets Manager via External Secrets Operator or CSI driver.
- **Encryption:** TLS everywhere (customer CA), at-rest encryption with **customer-managed keys (BYOK/CMK)**.
- **Networking:** private subnets, private endpoints/PrivateLink to model providers, egress allow-list or proxy (support `HTTPS_PROXY`, custom CA bundle!).
- **Data residency:** region pinning of storage *and* model endpoints.
- **Observability:** export to *their* tools (OTel → Splunk/Datadog/Elastic); configurable log redaction; no prompts in logs by default.
- **Upgrades:** semantic versions, DB migrations that are backward compatible, documented upgrade path, rollback procedure.
- **Sizing guide:** small/medium/large profiles (CPU, memory, GPU, storage) with expected throughput.
- **Support bundle:** one command that collects logs, configs (secrets redacted), versions, health checks.

---

## 3. Air-gapped & on-prem specifics
- **Offline bundle:** images (`docker save` / OCI archive), Helm charts, model weights, Python wheels, OS packages, checksums + signatures.
- **Local model serving:** vLLM/TGI/Ollama with open-weight models; quantized variants for available GPUs; local embedding + reranker models.
- **Local registries:** Harbor/Nexus; local PyPI/npm mirrors.
- **Licensing:** offline license files with expiry, signed.
- **Updates:** quarterly bundles; migration scripts tested on customer-like staging.
- **Hardware realities:** GPU availability (A100/H100/L40S/none), CPU-only fallbacks for embeddings, storage throughput.

### Model hosting decision flow
```mermaid
flowchart TD
  Q1{Can data leave the customer boundary?} -- yes --> Q2{Approved hosted provider?}
  Q2 -- yes --> H1[Hosted API with zero-retention + DPA]
  Q2 -- no --> H2[Provider endpoint inside customer cloud tenant<br/>Azure OpenAI / Bedrock / Vertex in their account]
  Q1 -- no --> Q3{GPUs available?}
  Q3 -- yes --> H3[Self-hosted open-weight model on vLLM<br/>size to GPU memory, quantize]
  Q3 -- no --> H4[Small CPU models + classic ML / extractive approaches<br/>or procure GPUs — make trade-off explicit]
```

---

## 4. Security review: what you will be asked (prepare answers)
| Area | Typical questions | Your artifacts |
|---|---|---|
| Data flow | Where does data go? What's stored, where, how long? | Data flow diagram, retention table |
| Model provider | Is our data used for training? Retention? Region? | Provider DPA, zero-retention config |
| Access control | SSO? MFA? RBAC? Admin access by vendor? | Role matrix, break-glass procedure |
| Encryption | In transit/at rest? Key ownership? | TLS config, CMK support |
| Isolation | Multi-tenant separation? | Architecture doc, pen-test summary |
| Logging & audit | Who did what, when? Prompt logging? | Audit log schema, export to SIEM |
| AI-specific | Prompt injection, data leakage, hallucination controls, human oversight | Guardrails doc, eval results, HITL design |
| Compliance | SOC 2 Type II, ISO 27001, HIPAA BAA, GDPR DPA, EU AI Act risk class | Reports, policies |
| Vulnerability mgmt | Image scanning, patch SLAs, SBOM | Trivy reports, SBOM, SLA policy |
| Incident response | Breach notification timelines | IR policy |

Tip: keep a **security pack** (diagram + answers to the top 100 questions) per product version; it cuts review cycles from months to weeks.

---

## 5. Deployment flow at a customer (end to end)

```mermaid
sequenceDiagram
  autonumber
  participant FDE as FDE
  participant IT as Customer IT/Cloud team
  participant SEC as Customer Security
  participant CAB as Change Advisory Board
  participant ENV as Customer env (staging → prod)
  FDE->>IT: Infra requirements (sizing, network, DNS, certs, IAM roles)
  IT-->>FDE: Accounts, VPC, K8s cluster, registry access
  FDE->>SEC: Security pack + data flow diagram
  SEC-->>FDE: Questions, required controls (e.g., CMK, no public endpoints)
  FDE->>ENV: Install via Helm/Terraform in staging (with IT screen-share if no direct access)
  FDE->>ENV: Smoke tests, eval suite on customer data, load test
  FDE->>CAB: Change request: plan, rollback, window
  CAB-->>FDE: Approved for Sat 02:00
  FDE->>ENV: Production install, SSO groups mapped, monitoring wired to SIEM
  FDE->>IT: Runbook + support handoff + on-call contacts
```

---

## 6. Common field blockers & how FDEs unblock them
| Blocker | Unblock |
|---|---|
| Access takes weeks | Parallelize: start with sanitized sample data; escalate via sponsor with a dated plan |
| Corporate proxy breaks TLS | Support `HTTPS_PROXY`, `NO_PROXY`, custom CA bundle in every container (Python `REQUESTS_CA_BUNDLE`/`SSL_CERT_FILE`, Node `NODE_EXTRA_CA_CERTS`, Java truststore) |
| No internet egress | Mirror images/packages; private endpoints; offline model weights |
| K8s version/policies differ (PSA restricted, no root, read-only FS) | Build images non-root with writable `/tmp` emptyDir; test against restricted policies in CI |
| No GPU | CPU-friendly models, batch overnight, or hosted endpoint in their tenant |
| Old OS / Java / Python | Containers; static binaries |
| Strict change windows | Feature flags, blue/green within their windows, pre-approved standard changes |
| Data quality terrible | Profile data, build cleaning step, show impact on eval to get data-owner buy-in |

---

## 7. Interview questions
1. Customer says "nothing can leave our VPC, and we have no GPUs." Design the solution.
2. What changes in your Helm chart to support restricted, air-gapped clusters?
3. Walk me through a security review for an LLM application.
4. How do you design upgrades for 40 customer-hosted deployments on different versions?
5. What is BYOC and how does the control-plane/data-plane split work?
