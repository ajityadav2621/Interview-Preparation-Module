# 05 — ML · Deep Learning · LLM Basics (from zero to "how a transformer answers")

> JD: "PyTorch, TensorFlow, LangChain, LlamaIndex, AutoGen, CrewAI … predictive systems". You are not interviewing as a research scientist, but a lead must explain *why* the model behaves as it does (hallucination, context limits, cost, latency) and when to use classic ML instead of an LLM.

---

## 1. Machine learning in one page
- **Supervised:** learn f(x) → y from labeled pairs. Regression (number), classification (class).
- **Unsupervised:** structure without labels — clustering (k-means), dimensionality reduction (PCA, UMAP).
- **Self-supervised:** labels come from data itself — "predict the next token" is how LLMs are pre-trained.
- **Reinforcement learning:** agent maximizes reward — RLHF/RLAIF/DPO aligns LLMs to preferences.

### The training loop (memorize — it's identical in PyTorch and TF)
```
for epoch:
  for batch (x, y):
     y_hat = model(x)              # forward pass
     loss  = loss_fn(y_hat, y)     # how wrong
     loss.backward()               # backprop: gradients ∂loss/∂weights (chain rule)
     optimizer.step()              # w ← w − lr · grad  (Adam, SGD)
     optimizer.zero_grad()
  evaluate on validation set → early stopping / checkpoint
```

### Key vocabulary
| Term | Meaning |
|---|---|
| Overfitting | Memorizes train, fails on new data → regularization, dropout, more data, early stopping |
| Underfitting | Too simple |
| Bias–variance trade-off | Simple models: high bias; complex: high variance |
| Train / validation / test split | Tune on validation; report on untouched test |
| Data leakage | Test info sneaks into training → fake great metrics |
| Precision / Recall / F1 | P = TP/(TP+FP); R = TP/(TP+FN); F1 harmonic mean |
| ROC-AUC, PR-AUC | Threshold-independent quality; PR-AUC for imbalanced data |
| Feature engineering | Turning raw data into model inputs |
| Drift | Data drift (input distribution changes), concept drift (relationship changes) |

### When to use classic ML vs an LLM (a lead-level question)
| Problem | Better choice | Why |
|---|---|---|
| Fraud score on tabular data | Gradient boosting (XGBoost/LightGBM) | Faster, cheaper, explainable, more accurate on tabular |
| Churn / demand forecast | Classic ML / time-series | Same |
| Classify 1M tickets/day into 20 classes | Fine-tuned small model / embeddings + logistic regression | Cost & latency; LLM to bootstrap labels |
| Summarize, extract from unstructured text, chat, reasoning | LLM | Generalization, language |
| Search | Embeddings + BM25 hybrid | |

---

## 2. Neural networks & deep learning
- **Neuron:** `y = activation(w·x + b)`. Activations: ReLU, GELU (transformers), sigmoid, softmax (probabilities).
- **Layers:** dense/linear, convolution (images), recurrent (old sequence models), attention (transformers).
- **Tensors:** n-dim arrays with shape `[batch, seq_len, hidden]`. GPUs do massively parallel matrix multiply.
- **Backprop + gradient descent** as above. Learning rate is the most important hyperparameter.
- **Normalization:** BatchNorm, LayerNorm (transformers). **Dropout** for regularization.
- **Mixed precision:** FP16/BF16 training; INT8/INT4 quantization for inference.

### PyTorch vs TensorFlow
| | PyTorch | TensorFlow/Keras |
|---|---|---|
| Style | Eager, Pythonic, dynamic graph | Keras high-level; graph via `tf.function` |
| Research / LLM ecosystem | Dominant (HF Transformers, vLLM) | Smaller in LLM space |
| Production | TorchScript, `torch.compile`, ONNX, TorchServe, Triton | TF Serving, TFLite (mobile), TF.js |
| Distributed | DDP, FSDP, DeepSpeed | `tf.distribute` |

```python
# Minimal PyTorch model + training step
import torch, torch.nn as nn
model = nn.Sequential(nn.Linear(768, 256), nn.ReLU(), nn.Linear(256, 3))
opt = torch.optim.AdamW(model.parameters(), lr=3e-4)
loss_fn = nn.CrossEntropyLoss()
for x, y in loader:
    logits = model(x)
    loss = loss_fn(logits, y)
    opt.zero_grad(); loss.backward(); opt.step()
```

---

## 3. NLP evolution (one breath)
Bag-of-words/TF-IDF → word2vec/GloVe (static embeddings) → RNN/LSTM (sequential, slow, forgets) → **Transformer (2017, "Attention Is All You Need")** → BERT (encoder, understanding) / GPT (decoder, generation) → scaling laws → instruction tuning + RLHF → chat LLMs → tool use / agents → reasoning models.

---

## 4. Transformer — how an LLM actually produces an answer

```mermaid
flowchart LR
  A["Text: 'What is RAG?'"] --> B[Tokenizer<br/>BPE → ids 3923, 374, 432, 1929, 30]
  B --> C[Token embeddings + positional info RoPE]
  C --> D[N × Transformer blocks<br/>Self-attention + MLP + LayerNorm + residual]
  D --> E[Final hidden state of last token]
  E --> F[LM head → logits over vocab ~100k]
  F --> G[Sampling: temperature, top-p, top-k]
  G --> H[Next token]
  H -->|append & repeat until EOS / max_tokens| C
```

### Key pieces
- **Tokenization (BPE/SentencePiece):** text → subword ids. ~1 token ≈ 0.75 English words ≈ 4 chars. Billing, context limits and latency are all per token.
- **Self-attention:** for each token compute Query, Key, Value; `Attention(Q,K,V) = softmax(QKᵀ/√d)·V`. Every token can "look at" every other token → O(n²) in sequence length (why long context is expensive).
- **Multi-head attention:** several attention "views" in parallel.
- **Causal mask:** decoder can only attend to previous tokens.
- **KV cache:** during generation, keys/values of previous tokens are cached so each new token costs O(n) not O(n²). KV cache memory is the main GPU-memory bottleneck in serving → vLLM's **PagedAttention**.
- **Prefill vs decode:** prefill processes the whole prompt in parallel (drives TTFT); decode generates one token at a time (drives tokens/sec). Long prompts → slow TTFT; long answers → long total time.
- **Context window:** max tokens (prompt + output). "Lost in the middle": models attend better to start/end of context → put key instructions and best chunks at edges; don't stuff.

### Decoding parameters
| Param | Effect | Typical |
|---|---|---|
| temperature | Randomness (0 = greedy-ish) | 0–0.3 extraction/RAG; 0.7–1 creative |
| top_p | Nucleus sampling | 0.9–1 |
| top_k | Restrict to k most likely | |
| max_tokens | Output cap — also a cost/DoS guard | Always set |
| stop sequences | End generation | |
| presence/frequency penalty | Reduce repetition | |

### Why LLMs hallucinate
They model *plausible next tokens*, not truth. No built-in knowledge of what they don't know, stale training data, and pressure to answer. Mitigations: RAG grounding + citations, "say I don't know" instructions + allowed refusal, lower temperature, structured outputs, verification steps (self-check, cross-model judge), tools for facts (calculator, DB).

---

## 5. Embedding models vs generative models
- **Encoder (bi-encoder) embedding model:** text → one vector. Used for retrieval. Cheap, fast.
- **Cross-encoder reranker:** (query, doc) → relevance score. Much more accurate, slower; use on top-50 candidates only.
- **Generative LLM:** produces text.
- Different embedding models produce **incompatible vector spaces** → changing the model means **re-embedding the corpus** (plan for versioned indexes).

---

## 6. How LLMs are customized — the decision ladder
```
Prompt engineering  →  Few-shot examples  →  RAG (add knowledge)  →  Tool use (add actions/live data)
        →  Fine-tuning (change behavior/format/style, LoRA/QLoRA)  →  Continued pre-training  →  Train from scratch
   cheaper/faster/reversible  ───────────────────────────────────────────────▶  expensive/slow/sticky
```
- **RAG** = knowledge that changes, needs citations, needs ACLs.
- **Fine-tuning** = consistent format/tone, domain jargon, smaller cheaper model matching a big one (distillation). It does *not* reliably add facts.
- **LoRA:** train small low-rank adapter matrices instead of all weights → cheap, swappable adapters.

---

## 7. Serving & cost basics
- **Hosted APIs** (OpenAI, Anthropic, Gemini, Azure OpenAI, Bedrock) vs **self-hosted** (vLLM, TGI, Triton, Ollama for dev).
- **Throughput levers:** continuous batching, PagedAttention, quantization (AWQ/GPTQ, INT4), speculative decoding, tensor parallelism.
- **Cost formula:** `cost = input_tokens × price_in + output_tokens × price_out` (output usually 3–5× pricier). Prompt caching discounts repeated prefixes.
- **Back-of-envelope:** 1M requests/day × (2,000 in + 300 out tokens) = 2B in + 300M out tokens/day. At $3/M in and $15/M out ⇒ $6,000 + $4,500 = **$10.5k/day**. A 30% semantic-cache hit rate saves ~$3k/day. *This is the kind of number leads are expected to produce.*

---

## 8. Agents — the basic idea
An **agent** = LLM in a loop that can decide to call **tools** (functions with JSON schemas), observe results, and continue until done.
```
while not done and steps < MAX:
    response = llm(messages, tools)
    if response.tool_calls:
        for call in response.tool_calls:
            result = execute(call)           # sandboxed, authorized, timed-out
            messages.append(tool_result(result))
    else:
        done = True
```
Patterns: ReAct (reason + act), plan-and-execute, reflection, supervisor/worker multi-agent (AutoGen, CrewAI, LangGraph). **MCP (Model Context Protocol):** a standard way to expose tools/resources to any LLM client.

---

## 9. Evaluation basics
- **Classic ML:** accuracy, F1, AUC, RMSE.
- **LLM:** no single metric. Use golden datasets + LLM-as-judge (with rubric) + human review. RAG metrics: context precision/recall, faithfulness/groundedness, answer relevance (RAGAS). Track latency, cost, refusal rate, user feedback (👍/👎).
- **Offline eval** in CI before release; **online eval** (A/B, shadow) after.

## 10. Self-check
1. Explain prefill vs decode and which drives TTFT.
2. Why does changing the embedding model force a full re-index?
3. When would you fine-tune instead of RAG? Give one example of each.
4. Compute daily cost for 200k requests with 3k input / 500 output tokens at $3/$15 per M.
5. Why can't you trust temperature=0 to be fully deterministic?
