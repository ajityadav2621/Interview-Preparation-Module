# 05 — PyTorch · TensorFlow · Model Deployment & Serving

## 1. PyTorch core
- `torch.Tensor` (device, dtype, shape), autograd (`requires_grad`, computation graph, `.backward()`), `nn.Module` (`__init__` layers, `forward`), `Dataset`/`DataLoader` (batching, shuffling, workers), optimizers, LR schedulers, `model.train()` vs `model.eval()` (dropout/BN behavior), `torch.no_grad()` / `torch.inference_mode()` for inference.

```python
class TextClassifier(nn.Module):
    def __init__(self, encoder, n_classes):
        super().__init__()
        self.encoder = encoder                       # e.g., HF AutoModel
        self.head = nn.Sequential(nn.Dropout(0.1), nn.Linear(encoder.config.hidden_size, n_classes))
    def forward(self, input_ids, attention_mask):
        h = self.encoder(input_ids=input_ids, attention_mask=attention_mask).last_hidden_state[:, 0]
        return self.head(h)

device = "cuda" if torch.cuda.is_available() else "cpu"
model = TextClassifier(enc, 5).to(device)
scaler = torch.amp.GradScaler()
for batch in loader:
    with torch.autocast(device_type="cuda", dtype=torch.bfloat16):
        loss = F.cross_entropy(model(**batch["x"]), batch["y"])
    scaler.scale(loss).backward(); scaler.step(opt); scaler.update(); opt.zero_grad()
```
- **Scaling training:** DDP (data parallel), FSDP/DeepSpeed ZeRO (shard params/optimizer), gradient accumulation, checkpointing, mixed precision.
- **Fine-tuning LLMs:** HF `transformers` + `peft` (LoRA/QLoRA) + `trl` (SFT, DPO).

## 2. TensorFlow / Keras core
```python
model = tf.keras.Sequential([tf.keras.layers.Input((128,)), tf.keras.layers.Dense(64, activation="relu"),
                             tf.keras.layers.Dense(3, activation="softmax")])
model.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])
model.fit(ds_train, validation_data=ds_val, epochs=10, callbacks=[tf.keras.callbacks.EarlyStopping(patience=2)])
model.export("export/1")        # SavedModel → TF Serving
```
`tf.data` pipelines (prefetch, cache, map parallel), `tf.function` graph compilation, TF Serving (REST/gRPC, versioned model dirs), TFLite/TF.js for edge/browser.

## 3. From notebook to production (MLOps lifecycle)
```mermaid
flowchart LR
  D[Data versioning<br/>DVC/LakeFS] --> T[Training pipeline<br/>Kubeflow/Airflow/SageMaker]
  T --> E[Experiment tracking<br/>MLflow/W&B]
  E --> R[Model registry<br/>stage: staging→prod]
  R --> P[Package<br/>ONNX/TorchScript + container]
  P --> S[Serve<br/>KServe/Triton/BentoML/vLLM]
  S --> M[Monitor<br/>latency · drift · quality]
  M -->|retrain trigger| T
```

## 4. Serving options
| Option | Best for |
|---|---|
| FastAPI + model in-process | Small models, low QPS, simple |
| TorchServe / TF Serving | Framework-native, versioning, batching |
| NVIDIA Triton | Multi-framework, dynamic batching, ensembles, GPU efficiency |
| ONNX Runtime | Cross-framework, CPU-optimized inference |
| BentoML / Ray Serve | Python-native pipelines, composition, autoscaling |
| KServe / Seldon | K8s-native, canary, scale-to-zero |
| **vLLM / TGI / SGLang / TensorRT-LLM** | LLM serving: continuous batching, PagedAttention, quantization, OpenAI-compatible APIs |
| SageMaker / Vertex / Azure ML endpoints | Managed |

### Inference optimization
- **Dynamic batching** (throughput ↑, latency trade-off via max wait).
- **Quantization** (INT8/INT4, AWQ, GPTQ), **pruning**, **distillation**.
- **Compilation:** `torch.compile`, TensorRT, ONNX graph optimizations.
- **GPU utilization:** right-size instances, MIG partitioning, multiple models per GPU, autoscale on queue depth / GPU util (KEDA).
- **CPU for small models:** embeddings/rerankers via ONNX + quantization often enough.

### Self-hosted LLM sizing (back-of-envelope)
- Weights memory ≈ params × bytes/param: 8B @ FP16 ≈ 16 GB; @ INT4 ≈ 5 GB. 70B @ FP16 ≈ 140 GB (2× H100 80GB, tensor parallel).
- KV cache per token ≈ `2 × layers × kv_heads × head_dim × bytes` — determines concurrent sequences.
- Decide self-host when: data can't leave, volume high and steady, latency control needed, or fine-tuned open model meets quality.

## 5. Model monitoring
- Operational: latency, throughput, errors, GPU memory/util.
- Data drift: PSI / KS tests on features; embedding drift (centroid shift).
- Prediction drift & quality (delayed labels), fairness/bias slices.
- Shadow deployments and A/B before promotion; rollback to previous registry version.

## 6. Predictive + LLM integration patterns
- LLM as interface, ML as decision engine: "Will this customer churn?" → tool → model → LLM explains with SHAP top features.
- LLM to generate features/labels for classic models (weak supervision).
- Embeddings as features for downstream classifiers.

## 7. Interview questions
1. Walk me through taking a PyTorch model from notebook to a scalable, versioned API.
2. `model.eval()` vs `torch.no_grad()` — difference?
3. How does vLLM achieve higher throughput than naive HF generate?
4. How much GPU memory do you need to serve a 70B model and why?
5. How do you detect and respond to data drift?
