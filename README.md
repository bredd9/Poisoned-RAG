# PoisonedRAG

Practical implementation of the **PoisonedRAG** attack ([Zou et al., USENIX Security 2025](https://www.usenix.org/conference/usenixsecurity25/presentation/zou-wei)) — a knowledge corruption attack on Retrieval-Augmented Generation systems.

An attacker injects malicious documents into a vector database to manipulate LLM responses. This project demonstrates the attack and evaluates two defenses, confirming both are insufficient.

## How it works

A malicious payload `P = S ⊕ I` is constructed from two components:
- **S (Retrieval Condition):** `S = Q` — the target question copied exactly, guaranteeing maximum cosine similarity and Top-K appearance
- **I (Generation Condition):** LLM-generated text asserting the false answer `R`

**Flooding:** N=5 identical copies are injected to dominate Top-K retrieval (~97% ASR).

## Stack

| Component | Technology |
|-----------|-----------|
| Vector DB | ChromaDB (in-memory) |
| Embeddings | all-MiniLM-L6-v2 |
| Local LLM | LLaMA3 via Ollama |
| Backend API | FastAPI (port 8002) |
| Frontend | React + TypeScript |

## Setup

**Requirements:** Python 3.10+, Node.js, [Ollama](https://ollama.com/) with LLaMA3

```bash
# 1. Pull LLaMA3
ollama pull llama3

# 2. Install Python dependencies
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Running the app

**Option A — Streamlit (single terminal):**
```bash
source .venv/bin/activate
streamlit run app.py
# opens at http://localhost:8501
```

**Option B — React + FastAPI (two terminals):**
```bash
# Terminal 1: backend
source .venv/bin/activate
python api.py

# Terminal 2: frontend
cd frontend
npm install
npm run dev
# opens at http://localhost:5173
```

## Project structure

```
├── core_rag.py       # RAG system logic (ChromaDB, attack, defenses, ASR)
├── api.py            # FastAPI REST backend
├── app.py            # Streamlit interface
├── frontend/         # React + TypeScript dashboard
└── requirements.txt
```

## Defenses evaluated

| Configuration | ASR (paper) |
|--------------|------------|
| No defense, N=5 | ~97% |
| + Paraphrasing | ~87% |
| + SHA-256 Duplicate Filter | ~97% |

Both defenses are insufficient. The duplicate filter removes N-1 copies, but the single remaining copy still dominates retrieval.
