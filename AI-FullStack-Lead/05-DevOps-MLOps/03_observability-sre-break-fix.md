# 03 — Observability · SRE · Break-Fix SOPs · Capacity Planning

> JD: "SOPs for development, deployment, support, break-fix and systems management", "assess usage and utilization trends", "troubleshoot escalated production, integration or application issues".

## 1. Observability stack
| Signal | Tools | AI-specific additions |
|---|---|---|
| Metrics | Prometheus + Grafana, Datadog, CloudWatch | TTFT, tokens/s, tokens in/out, cost, cache hit rate, rerank latency, retrieval recall canaries, refusal rate |
| Logs | Loki, ELK/OpenSearch, Datadog | Prompt version, model, tenant (PII-redacted), finish_reason |
| Traces | OpenTelemetry → Tempo/Jaeger/Datadog APM | Spans: rewrite, embed, search, rerank, llm.generate, tool.call (OTel GenAI semantic conventions) |
| LLM tracing/evals | Langfuse, LangSmith, Arize Phoenix, Helicone | Full prompt/response, scores, feedback |
| RUM | Web Vitals, Sentry | Client TTFT, stream errors, INP |
| Errors | Sentry | Frontend + backend exceptions |

```python
# OpenTelemetry span around an LLM call
with tracer.start_as_current_span("llm.generate") as span:
    span.set_attribute("gen_ai.system", "openai")
    span.set_attribute("gen_ai.request.model", model)
    span.set_attribute("app.prompt_version", prompt.version)
    resp = await client.chat(...)
    span.set_attribute("gen_ai.usage.input_tokens", resp.usage.input_tokens)
    span.set_attribute("gen_ai.usage.output_tokens", resp.usage.output_tokens)
```

## 2. SLOs for an AI product (example)
| SLI | SLO |
|---|---|
| Availability: non-5xx chat requests | 99.9% / 30 days |
| TTFT < 2 s | 95% |
| Full response < 20 s | 99% |
| Retrieval p95 < 150 ms | 99% |
| Groundedness score (sampled, judge) | ≥ 0.9 weekly avg |
| Ingestion freshness < 15 min | 99% |
Alert on **error-budget burn rate** (multi-window: 2% budget in 1 h = page; 5% in 6 h = page; 10% in 3 d = ticket) rather than raw thresholds → fewer false pages.

## 3. Break-fix SOP (incident management)
1. **Detect:** alert or user report → on-call acks (SEV1 within 5 min).
2. **Triage:** severity matrix (SEV1 = outage/data leak; SEV2 = major degradation; SEV3 = minor).
3. **Roles:** Incident Commander, Ops lead, Comms, Scribe.
4. **Mitigate first, root-cause later:** rollback, flag off, fail over provider/region, scale, shed load, block abusive tenant.
5. **Communicate:** status page, stakeholder updates every 30 min.
6. **Resolve & verify:** SLIs back to normal.
7. **Postmortem (blameless, within 5 days):** timeline, impact, root cause (5 whys), what went well/poorly, action items with owners & dates.
8. **Follow through:** runbooks, alerts, tests, chaos experiments.

### Runbook template
```
Title: High TTFT on chat-api
Symptoms / alert: ttft_p95 > 3s for 10m
Dashboards: <links>
Quick checks: 1) provider status page 2) 429 rate by provider 3) retrieval latency panel 4) recent deploys/flags
Mitigations: a) switch routing to secondary provider (flag llm.routing=secondary) b) disable query-rewrite step (flag) c) scale chat-api
Escalation: AI platform on-call → vendor TAM
Verification: ttft_p95 < 2s for 15m
```

## 4. Debugging methodology for escalated issues (say this in interviews)
1. **Reproduce / scope:** who's affected (tenant, region, browser, feature), since when, what changed (deploys, config, data, traffic, provider).
2. **Follow the request:** trace id from the user's error → distributed trace → which span is slow/failing.
3. **USE/RED** on involved components.
4. **Hypothesis → test → narrow** (bisect deploys with `git bisect` or flag toggles).
5. **Fix forward vs rollback** decision by risk.
6. **Prevent recurrence** (test, alert, guardrail).

### Classic AI-production issues & causes
| Symptom | Likely causes |
|---|---|
| Answers suddenly worse | Prompt/model version change, provider silently updated model, embedding model mismatch between ingest & query, index rebuilt with wrong chunking, reranker disabled |
| Intermittent 429s | Provider TPM/RPM exceeded, burst from batch job sharing quota → bulkhead/separate keys |
| Streams freeze then dump | Proxy buffering, compression middleware buffering |
| Streams cut at exactly 60 s | LB/ingress idle timeout |
| Cost spike | Retry storm, agent loops, missing max_tokens, prompt grew (history not truncated), cache disabled |
| Cross-tenant data in answer | Missing filter in a code path, semantic cache key not scoped — SEV1 |
| Memory growth in Python workers | Per-request model loading, unbounded caches, large lists of embeddings |
| Slow vector search | Index not in memory, filter without payload index, ef_search too high, segments not merged |

## 5. Capacity planning & usage-trend analysis
- Collect: requests, tokens, cost per tenant/feature/model; CPU/mem/GPU util; vector count growth; queue lag.
- Model: `required_pods = peak_concurrent_streams / streams_per_pod × headroom(1.3)`; provider quota = `peak_tokens_per_min × 1.5`.
- Forecast with trend + seasonality (weekly cycles); tie to business drivers (new tenants onboarding).
- Recommendations format: *observation → impact → options with cost → recommendation → trigger to revisit*. E.g., "Embedding calls are 18% of latency and $4k/mo; self-hosting bge-m3 on 2 L4 GPUs costs $1.2k/mo, cuts p95 by 80 ms, quality parity on our eval (−0.4%). Recommend migrating; revisit if volume drops 50%."
- FinOps: rightsizing, spot instances for batch/ingestion, reserved/committed use, scale-to-zero for dev, per-team showback dashboards.

## 6. Interview questions
1. Walk me through a production incident you led. (STAR + numbers + what changed afterwards.)
2. Define SLOs for an AI assistant and how you'd alert on them.
3. Answer quality dropped 15% overnight with no deploy — investigate.
4. How do you make costs visible and controllable per team?
5. What goes in a good runbook?

---

## 7. Deep Flow: from user complaint to root cause using correlated telemetry
```mermaid
flowchart LR
  USR["User: answer took 20s<br/>gives request id from UI"] --> LOGS[Search logs by request_id → trace_id]
  LOGS --> TRACE[Open trace: span waterfall]
  TRACE --> SPAN{Slowest span?}
  SPAN -- llm.generate 17s --> PROV[Provider dashboard: TTFT by provider/model<br/>429 rate, fallback count]
  SPAN -- retrieval 12s --> VDB[Vector DB metrics: p99, memory, segments]
  SPAN -- db query 9s --> SQL[Slow query log → EXPLAIN]
  PROV --> CHANGE[What changed? deploys, flags, provider status, traffic per tenant]
  VDB --> CHANGE
  SQL --> CHANGE
  CHANGE --> FIX[Mitigate → fix → add alert/test]
```
