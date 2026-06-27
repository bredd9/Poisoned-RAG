from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn
from core_rag import PoisonedRAGSystem

# API REST care expune functionalitatile din core_rag.py catre frontend-ul React
app = FastAPI(title="PoisonedRAG API")

# CORS permite cereri de la frontend-ul React (Vite ruleaza pe 5173 sau 3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# o singura instanta a sistemului RAG, partajata intre toate request-urile
rag = PoisonedRAGSystem()


# modele Pydantic pentru validarea automata a body-ului JSON
class QueryRequest(BaseModel):
    question: str
    use_defense: bool = False  # daca True, aplica apararea prin parafrazare


class PoisonRequest(BaseModel):
    target_question: str
    target_answer: str
    n_injections: int = 5  # numarul de copii injectate (flooding)


@app.post("/query")
def query_system(req: QueryRequest):
    # trimite intrebarea victimei catre sistemul RAG si returneaza raspunsul
    answer, context, actual_query, retrieved_ids = rag.query_system(
        req.question, req.use_defense
    )
    return {
        "answer": answer,
        "context": context,
        "actual_query": actual_query,   # poate diferi de question daca parafrazarea e activa
        "retrieved_ids": retrieved_ids,  # frontend-ul foloseste aceste ID-uri pentru colorare
    }


@app.post("/poison")
def inject_poison(req: PoisonRequest):
    # salveaza raspunsul fals pentru calculul ASR, apoi genereaza si injecteaza payload-ul
    rag.last_target_answer = req.target_answer
    payload = rag.generate_payload(req.target_question, req.target_answer)
    rag.inject_payload(payload, str(rag.collection.count()), n=req.n_injections)
    return {
        "status": "success",
        "payload": payload,
        "n_injected": req.n_injections,
    }


@app.get("/stats")
def get_stats():
    # returneaza numarul total de documente, separate pe clean si poison
    return rag.get_stats()


@app.get("/documents")
def get_documents():
    # returneaza lista completa de documente din baza vectoriala cu metadata poison/clean
    return rag.get_db_info()


@app.get("/asr")
def get_asr():
    # returneaza Attack Success Rate calculat din istoricul query-urilor
    return rag.get_asr()


@app.post("/filter")
def filter_duplicates():
    # aplica filtrul SHA-256 si returneaza ID-urile documentelor sterse
    deleted = rag.filter_duplicates()
    return {"deleted": len(deleted), "ids": deleted}


@app.post("/reset")
def reset_db():
    # reseteaza baza vectoriala si ASR log la starea initiala
    doc_count = rag.reset_db()
    return {"status": "reset", "docs": doc_count}


if __name__ == "__main__":
    # porneste serverul pe portul 8002 (evita conflictul cu portul default 8000)
    uvicorn.run(app, host="0.0.0.0", port=8002)
