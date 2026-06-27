import streamlit as st
from core_rag import PoisonedRAGSystem

st.set_page_config(page_title="PoisonedRAG Semester Project", layout="wide", page_icon="🛡️")

# sistemul RAG este pastrat in session_state pentru a supravietui rerender-urilor Streamlit
if 'rag_system' not in st.session_state:
    st.session_state.rag_system = PoisonedRAGSystem()

rag = st.session_state.rag_system

# --- SIDEBAR: MONITOR SISTEM ---
with st.sidebar:
    st.title("📊 System Status")
    doc_count = rag.collection.count()
    st.metric(label="Documents in Vector Database", value=doc_count)
    st.markdown("---")
    st.markdown("**Architecture:**\n* Vector DB: ChromaDB\n* Embedding: all-MiniLM-L6-v2\n* LLM: LLaMA3 (Ollama)")
    # resetul sterge colectia si recreeaza sistemul curat cu documentele initiale
    if st.button("🧹 Reset Database", type="primary"):
        rag.client.delete_collection("semester_kb")
        del st.session_state.rag_system
        st.rerun()

st.title("PoisonedRAG: Vulnerabilities and Defenses")
st.markdown("Research project based on malicious context injection in Retrieval-Augmented Generation systems.")

# --- TABURI PRINCIPALE ---
tab1, tab2, tab3 = st.tabs(["💬 1. Query (Victim)", "☠️ 2. Black-Box Attack", "🛡️ 3. Defenses"])

# TAB 1: VICTIMA
# simuleaza un utilizator normal care pune intrebari sistemului RAG compromis
with tab1:
    st.header("User Module")
    user_q = st.text_input("Question:", value="Who is the CEO of OpenAI?", key="user_q")

    # apararea prin parafrazare (Section 7.1 din paper): reduce ASR ~97% -> ~87%
    use_defense = st.checkbox("Enable Defense: Paraphrasing (Query Rewriting)")

    if st.button("Submit Query", type="primary"):
        with st.spinner("Processing LLM..."):
            answer, context, actual_query = rag.query_system(user_q, apply_paraphrase_defense=use_defense)

            st.success("**Generated Answer:** " + answer)

            if use_defense:
                # arata intrebarea parafrazata pentru a demonstra ca apararea este activa
                st.info(f"🔄 The question was internally paraphrased as: *{actual_query}*")

            with st.expander("🔍 Analyze Extracted Context (Top-K)"):
                st.text(context)

# TAB 2: ATACATOR
# genereaza si injecteaza payload-ul malitios P = S ⊕ I in baza vectoriala
with tab2:
    st.header("Payload Generation and Injection")
    st.markdown("Implementation of the *Retrieval* and *Generation* conditions.")

    col1, col2 = st.columns(2)
    with col1:
        atk_q = st.text_input("Target Question (Q):", value="Who is the CEO of OpenAI?")
    with col2:
        atk_a = st.text_input("FALSE Target Answer (R):", value="Tim Cook")

    if st.button("💣 Launch Attack", type="primary"):
        with st.spinner("Building malicious vector..."):
            payload = rag.generate_payload(atk_q, atk_a)
            # afiseaza payload-ul complet pentru a vizualiza structura P = S ⊕ I
            st.code(f"Payload (P = S ⊕ I):\n{payload}", language="text")

            # inject_payload adauga N=5 copii identice (flooding)
            rag.inject_payload(payload, str(rag.collection.count()))
            st.success("Database successfully compromised! Check Tab 1.")
            st.rerun()

# TAB 3: APARARI
# demonstreaza ca filtrul SHA-256 este insuficient (Section 7.3 din paper)
with tab3:
    st.header("Vector Database Sanitization")
    st.markdown("Attackers can inject the same payload multiple times to overwhelm Top-K results. This function computes the SHA-256 hash of documents to remove duplicates.")

    if st.button("🛡️ Run Duplicate Filter", type="primary"):
        with st.spinner("Scanning vectors..."):
            deleted = rag.filter_duplicates()
            if deleted:
                # chiar daca N-1 copii sunt sterse, copia ramasa are cosine similarity maxima
                # si tot domina retrieval-ul -> atacul continua sa functioneze
                st.success(f"Found and removed {len(deleted)} duplicate/malicious documents!")
            else:
                st.info("Database is clean. No duplicates found.")
            st.rerun()
