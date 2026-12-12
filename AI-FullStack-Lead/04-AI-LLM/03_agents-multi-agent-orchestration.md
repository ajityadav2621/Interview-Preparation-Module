# 03 — Agents & Multi-Agent Orchestration (LangGraph · AutoGen · CrewAI · MCP)

## 1. Workflow vs agent — the first question to ask
| | Deterministic workflow (chain/DAG) | Agent |
|---|---|---|
| Control flow | Code decides | LLM decides next step |
| Predictability | High | Lower |
| Testing | Easy | Hard (trajectories) |
| Cost/latency | Bounded | Variable |
| Use when | Steps known in advance | Open-ended tasks, unknown number of steps |
**Lead principle:** "Use the least autonomy that solves the problem." Many "agents" should be workflows with one or two LLM decision points.

## 2. Tool / function calling mechanics
1. You send tools as JSON schemas (`name`, `description`, `parameters`).
2. Model responds with `tool_calls: [{id, name, arguments}]` instead of text.
3. Your code validates args, **authorizes**, executes (with timeout), returns `tool` message with result.
4. Model continues; loop until final answer.
Good tool design: few, well-described, orthogonal tools; strict schemas (enums); return concise, structured results (truncate large outputs); clear error messages the model can recover from; idempotent write tools.

## 3. Agent patterns
| Pattern | Description |
|---|---|
| ReAct | Thought → Action → Observation loop |
| Plan-and-execute | Planner makes a plan; executor runs steps; replanner adjusts |
| Reflection / Reflexion | Critic reviews output, agent revises |
| Router | LLM classifies and dispatches to specialized chain |
| Supervisor (hierarchical) | Supervisor delegates to worker agents and aggregates |
| Network / swarm | Agents hand off to each other directly |
| Group chat (AutoGen) | Agents converse with a manager selecting speakers |
| Role-based crew (CrewAI) | Agents with role/goal/backstory, tasks, sequential or hierarchical process |
| Evaluator-optimizer | Generator + evaluator loop until criteria met |
| Orchestrator-workers | Dynamic subtask fan-out, parallel workers, synthesis |

## 4. Frameworks compared
| | LangGraph | AutoGen (AG2 / AutoGen 0.4+) | CrewAI | OpenAI Agents SDK / others |
|---|---|---|---|---|
| Model | Explicit state graph (nodes, edges, conditional edges, cycles) | Conversational multi-agent, event-driven actor runtime | Roles + tasks + process | Agents + handoffs + guardrails |
| State/persistence | Checkpointers (Postgres/Redis), time travel, interrupts for HITL | Agent state, runtime | Memory modules | Sessions |
| Strength | Control, durability, production | Research-y multi-agent collaboration, code execution | Fast to prototype business crews | Simplicity |
| Caution | More code | Less deterministic | Less control at scale | Vendor coupling |

```python
# LangGraph: supervisor with human-in-the-loop interrupt before risky actions
from typing import TypedDict, Annotated
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
from langgraph.checkpoint.postgres import PostgresSaver

class State(TypedDict):
    messages: Annotated[list, add_messages]
    next: str
    steps: int

def supervisor(s: State):
    if s["steps"] >= 12: return {"next": "finish"}
    decision = router_llm.invoke(s["messages"])          # structured: {"next": "research"|"action"|"finish"}
    return {"next": decision.next, "steps": s["steps"] + 1}

g = StateGraph(State)
g.add_node("supervisor", supervisor)
g.add_node("research", research_agent)    # tools: search, rag
g.add_node("action", action_agent)        # tools: create_ticket, refund (write!)
g.add_node("finish", finalize)
g.set_entry_point("supervisor")
g.add_conditional_edges("supervisor", lambda s: s["next"],
                        {"research": "research", "action": "action", "finish": "finish"})
g.add_edge("research", "supervisor"); g.add_edge("action", "supervisor"); g.add_edge("finish", END)
app = g.compile(checkpointer=PostgresSaver(conn), interrupt_before=["action"])   # human approves writes
```

```python
# CrewAI sketch
researcher = Agent(role="Researcher", goal="Find facts on {topic}", tools=[search_tool])
writer = Agent(role="Writer", goal="Write a concise brief")
crew = Crew(agents=[researcher, writer],
            tasks=[Task(description="Research {topic}", agent=researcher, expected_output="bullet facts"),
                   Task(description="Write brief", agent=writer, expected_output="200-word brief")],
            process=Process.sequential)
crew.kickoff(inputs={"topic": "vector DB pricing"})
```

```python
# AutoGen (0.4 style) sketch
assistant = AssistantAgent("analyst", model_client=client, tools=[query_sales])
critic = AssistantAgent("critic", model_client=client, system_message="Critique; say APPROVE when good.")
team = RoundRobinGroupChat([assistant, critic], termination_condition=TextMentionTermination("APPROVE"))
await team.run(task="Explain Q3 revenue dip")
```

## 5. MCP (Model Context Protocol)
Open standard (client ↔ server over stdio / streamable HTTP, JSON-RPC) for exposing **tools**, **resources**, and **prompts** to any LLM app. Benefits: write an integration once (e.g., Jira MCP server), reuse across agents/IDEs. Concerns: auth (OAuth), tool poisoning (malicious descriptions), least privilege, auditing, version pinning of servers.

## 6. Memory for agents
- **Short-term:** graph state/messages within a run (trim/summarize).
- **Long-term:** user/profile facts, past task outcomes (vector or KV store), with consent & deletion.
- **Episodic/procedural:** successful trajectories reused as few-shot examples.

## 7. Making agents production-safe (the lead checklist)
- **Bounds:** max steps, max tokens, wall-clock timeout, cost budget per run.
- **Permissions:** tools execute with the **user's** identity/scopes; read-only by default; allow-lists per agent.
- **HITL:** approval for irreversible/high-value actions; approve/edit/reject UI.
- **Idempotency** keys for write tools; dry-run modes.
- **Sandboxing** for code execution (gVisor/Firecracker/E2B), no network unless needed.
- **Durability:** checkpoints to resume after crashes; Temporal for long-running.
- **Observability:** full trace (every thought/tool call/result), replay.
- **Loop detection:** repeated identical tool calls → break.
- **Evaluation:** scenario suites with mocked tools, golden trajectories, success/wrong-action rates, LLM-judge on final outputs, regression in CI.

## 8. Interview questions
1. When would you NOT use an agent?
2. Design a multi-agent system for financial report generation — roles, tools, controls.
3. Your agent sometimes calls `send_email` twice. Why, and how do you prevent it?
4. How do you test agents deterministically?
5. LangGraph vs CrewAI vs AutoGen — which and why for a regulated enterprise?
6. What is MCP and what are its security risks?

---

## 9. Deep Flows

### 9.1 Tool-calling loop, message by message
```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant A as Agent runtime
  participant L as LLM
  participant AZ as AuthZ / policy
  participant T as Tool (MCP server / API)
  U->>A: "Refund order 123, it arrived broken"
  A->>L: system + tools[get_order, issue_refund] + user msg
  L-->>A: tool_call get_order({id:"123"})
  A->>AZ: may user call get_order on 123?
  AZ-->>A: allow
  A->>T: get_order(123) timeout 5s
  T-->>A: {amount: 49.99, status:"delivered"}
  A->>L: + tool result (truncated, as data)
  L-->>A: tool_call issue_refund({id:"123", amount:49.99})
  A->>AZ: policy: refunds ≤ $100 auto, else human
  AZ-->>A: allow (requires idempotency key)
  A->>T: issue_refund(..., key=run42-step2)
  T-->>A: {refundId:"rf_9"}
  A->>L: + tool result
  L-->>A: final text "Refund rf_9 issued…"
  A-->>U: answer + trace link
  Note over A: guards each turn: step ≤ 12, tokens ≤ budget, wall clock ≤ 60s, repeated identical call → stop
```

### 9.2 Human-in-the-loop interrupt & resume (durable)
```mermaid
flowchart LR
  RUN[Graph running] --> NODE{Next node is high-risk action?}
  NODE -- no --> EXEC[Execute]
  NODE -- yes --> CKPT[Save checkpoint to Postgres<br/>state, pending action]
  CKPT --> NOTIFY[Notify approver: Slack/UI card]
  NOTIFY --> WAIT[(Run paused — no compute used)]
  WAIT --> DEC{Approve / Edit / Reject}
  DEC -- approve --> RESUME[Load checkpoint → execute action]
  DEC -- edit --> PATCH[Update args in state → execute]
  DEC -- reject --> ALT[Route to fallback / tell user]
  RESUME --> RUN
  PATCH --> RUN
```
