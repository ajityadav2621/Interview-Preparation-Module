# 04 — Field Integrations, Customer Data Pipelines and Evaluation with SMEs

## 1. Integration landscape you will meet
| Category | Systems | Integration style |
|---|---|---|
| Identity | Entra ID, Okta, Ping, AD/LDAP | OIDC/SAML SSO, SCIM, Graph API for groups |
| Documents | SharePoint/OneDrive, Google Drive, Box, Confluence, network file shares | REST/Graph APIs, webhooks/delta queries, SMB crawlers |
| Ticketing/ITSM | ServiceNow, Jira, Zendesk | REST, webhooks, scoped OAuth apps |
| CRM/ERP | Salesforce, Dynamics, SAP, Oracle | REST/SOAP, OData, bulk APIs, iPaaS (MuleSoft, Boomi) |
| Data platforms | Snowflake, Databricks, BigQuery, Redshift, on-prem SQL Server/Oracle | JDBC/ODBC, read-only service accounts, views |
| Messaging | Teams, Slack, email (Exchange/Gmail) | Bots, Graph API, IMAP |
| Legacy | SOAP, mainframe exports, SFTP drops, CSV/Excel | File-based ingestion, adapters |

---

## 2. Connector architecture (reusable across customers)

```mermaid
flowchart LR
  subgraph Connector["Connector framework (reusable product asset)"]
    AUTH[Auth module<br/>OAuth2 client creds / delegated / API key / cert] --> SYNC[Sync engine<br/>full + incremental + webhooks]
    SYNC --> RL[Rate limiter + retry/backoff + checkpointing]
    RL --> MAP[Mapper: source schema → canonical Document model]
    MAP --> ACL[ACL extractor: users/groups → principals]
  end
  SRC[Source system] <--> AUTH
  ACL --> Q[[Queue: doc.upserted / doc.deleted / acl.changed]]
  Q --> PIPE[Ingestion pipeline: parse → chunk → embed → index]
  SYNC --> STATE[(Sync state: cursors, delta tokens, last run, errors)]
```

**Canonical document model**
```json
{ "sourceId": "sharepoint:site42:item9981", "source": "sharepoint", "tenantId": "cust-acme",
  "title": "Claims Handling Manual v7", "uri": "https://acme.sharepoint.com/…", "mimeType": "application/pdf",
  "modifiedAt": "2026-11-30T09:12:00Z", "version": "7.0", "contentHash": "sha256:…",
  "acl": { "allow": ["group:claims-adjusters", "user:jdoe@acme.com"], "deny": [] },
  "metadata": { "department": "Claims", "lineOfBusiness": "Auto", "language": "en" } }
```

**Connector requirements:** idempotent upserts by `sourceId + version`; deletes & permission changes propagated quickly (security beats freshness); resumable checkpoints; per-source rate limit compliance; observable (docs synced, errors, lag); configurable scopes (sites/spaces/projects) so the customer controls what's indexed.

---

## 3. Customer data pipeline flow (with quality gates)

```mermaid
flowchart TD
  RAW[Raw sources] --> PROF[Profile: counts, types, languages, duplicates, empty/scanned ratio]
  PROF --> GATE1{Quality acceptable?}
  GATE1 -- no --> FIXD[Data-owner action list + cleaning rules]
  FIXD --> RAW
  GATE1 -- yes --> PARSE[Parse: text, tables, OCR for scans, email threads]
  PARSE --> PII[PII/PHI detection → redact/mask per policy]
  PII --> NORM[Normalize: dedupe, boilerplate removal, versions keep latest]
  NORM --> CHUNK[Structure-aware chunking + metadata]
  CHUNK --> EMB[Embed in batches]
  EMB --> IDX[(Vector + keyword index)]
  IDX --> SMOKE[Retrieval smoke eval on 30 known questions]
  SMOKE --> GATE2{"Recall@10 ≥ target?"}
  GATE2 -- no --> TUNE[Tune parsing/chunking/hybrid]
  TUNE --> PARSE
  GATE2 -- yes --> READY[Ready for app]
```
Field reality: 20–40% of enterprise documents are scanned, duplicated, outdated, or permission-broken. **Profiling first** saves weeks.

---

## 4. Structured data: text-to-SQL on the customer's warehouse
```mermaid
flowchart LR
  Q[User question] --> SL[Schema linking: retrieve relevant tables/columns + business glossary]
  SL --> GEN[LLM generates SQL with few-shot examples from customer's past queries]
  GEN --> VAL[Validate: parse SQL, allow-list tables, read-only role, LIMIT, cost estimate]
  VAL --> EXEC[Execute with row-level security as the user]
  EXEC --> ANS[Summarize result + show SQL + chart]
  VAL -- invalid --> FIX[Repair attempt with error message, max 2]
```
Prefer a **semantic layer** (dbt metrics, curated views) over raw tables; build a golden set of 50–100 question→SQL pairs with analysts; measure execution accuracy.

---

## 5. Evaluation with customer SMEs (the most important FDE skill in AI)

```mermaid
flowchart LR
  A[Collect real questions/tasks<br/>logs, tickets, SME brainstorm] --> B[Stratify by type & difficulty]
  B --> C[SMEs write/approve reference answers<br/>+ relevant source docs]
  C --> D[Inter-annotator agreement check]
  D --> E[Automated eval harness<br/>deterministic + LLM judge calibrated to SMEs]
  E --> F[Error analysis buckets]
  F --> G[Targeted fixes]
  G --> E
  E --> H[Weekly scorecard to sponsor]
  PROD[Production feedback 👍/👎 + edits] --> A
```

**Error analysis buckets (prioritize by frequency × severity):**
| Bucket | Example | Typical fix |
|---|---|---|
| Missing knowledge | Answer not in corpus | Add source / say "not found" correctly |
| Parsing failure | Table in scanned PDF garbled | OCR/layout parser |
| Retrieval miss | Right doc not in top-k | Hybrid search, query rewrite, metadata filters |
| Wrong version | Outdated policy retrieved | Version metadata, recency boost, archive old |
| Reasoning/generation | Correct context, wrong answer | Prompt, model, decomposition |
| Format/policy | Missing citation, tone | Prompt + output validation |
| Permission | User saw restricted content | **Stop-ship** — fix ACL sync |

**Running SME labeling sessions:** 60–90 min, 2–3 SMEs, a simple labeling UI (side-by-side answer + sources + rubric 1–5 + free-text), pay attention to disagreements — they reveal ambiguous policies (often a real business insight to share).

---

## 6. Integrating into the user's workflow (adoption)
- Put the AI **inside** the tool they already use: Teams/Slack bot, Outlook add-in, Salesforce Lightning component, ServiceNow widget, browser extension.
- Human-in-the-loop UI: show sources, confidence, one-click accept/edit/reject; capture edits as training/eval data.
- Measure adoption: daily active users among target group, % of tasks assisted, acceptance rate, time per task.
- Change management: champions per team, office hours, short videos, feedback channel.

---

## 7. Interview questions
1. Design a SharePoint connector that respects permissions and stays fresh within 10 minutes.
2. The customer's data is 30% scanned PDFs and many duplicates — what's your plan?
3. How do you build an evaluation set with busy SMEs in one week?
4. Text-to-SQL over 2,000 tables — how do you make it reliable?
5. How do you make sure the tool is actually used after launch?
