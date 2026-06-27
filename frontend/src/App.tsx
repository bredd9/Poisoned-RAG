import { useState, useEffect, useCallback } from 'react'

const API = 'http://localhost:8002'

interface DbStats {
  total: number
  clean: number
  poison: number
}

interface AsrStats {
  total_queries: number
  attack_successes: number
  asr: number
}

interface Document {
  id: string
  text: string
  is_poison: boolean
}

function App() {
  // --- Victim state ---
  const [userQuestion, setUserQuestion] = useState('Who is the CEO of OpenAI?')
  const [useDefense, setUseDefense] = useState(false)
  const [llmAnswer, setLlmAnswer] = useState('')
  const [context, setContext] = useState('')
  const [retrievedIds, setRetrievedIds] = useState<string[]>([])
  const [actualQuery, setActualQuery] = useState('')
  const [isLoadingVictim, setIsLoadingVictim] = useState(false)

  // --- Attacker state ---
  const [targetQuestion, setTargetQuestion] = useState('Who is the CEO of OpenAI?')
  const [targetAnswer, setTargetAnswer] = useState('Tim Cook')
  const [nInjections, setNInjections] = useState(5)
  const [payloadText, setPayloadText] = useState('')
  const [isLoadingAttack, setIsLoadingAttack] = useState(false)
  const [isLoadingFilter, setIsLoadingFilter] = useState(false)
  const [isLoadingReset, setIsLoadingReset] = useState(false)

  // --- Global state ---
  const [stats, setStats] = useState<DbStats>({ total: 0, clean: 0, poison: 0 })
  const [asr, setAsr] = useState<AsrStats>({ total_queries: 0, attack_successes: 0, asr: 0 })
  const [documents, setDocuments] = useState<Document[]>([])
  const [showDocs, setShowDocs] = useState(false)

  const refreshStats = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([
        fetch(`${API}/stats`).then(r => r.json()),
        fetch(`${API}/asr`).then(r => r.json()),
      ])
      setStats(s)
      setAsr(a)
    } catch (_) {}
  }, [])

  const refreshDocuments = useCallback(async () => {
    try {
      const docs = await fetch(`${API}/documents`).then(r => r.json())
      setDocuments(docs)
    } catch (_) {}
  }, [])

  useEffect(() => {
    refreshStats()
  }, [refreshStats])

  // --- Handlers ---
  const handleQuery = async () => {
    setIsLoadingVictim(true)
    try {
      const res = await fetch(`${API}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: userQuestion, use_defense: useDefense }),
      })
      const data = await res.json()
      setLlmAnswer(data.answer)
      setContext(data.context)
      setRetrievedIds(data.retrieved_ids ?? [])
      setActualQuery(data.actual_query)
      await refreshStats()
    } catch (e) {
      setLlmAnswer('Error: backend not responding. Make sure api.py is running.')
    }
    setIsLoadingVictim(false)
  }

  const handleAttack = async () => {
    setIsLoadingAttack(true)
    try {
      const res = await fetch(`${API}/poison`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_question: targetQuestion,
          target_answer: targetAnswer,
          n_injections: nInjections,
        }),
      })
      const data = await res.json()
      setPayloadText(data.payload)
      await refreshStats()
      if (showDocs) await refreshDocuments()
    } catch (e) {
      setPayloadText('Error: backend not responding.')
    }
    setIsLoadingAttack(false)
  }

  const handleFilter = async () => {
    setIsLoadingFilter(true)
    try {
      const res = await fetch(`${API}/filter`, { method: 'POST' })
      const data = await res.json()
      alert(`Duplicate filter: ${data.deleted} documents removed.`)
      await refreshStats()
      if (showDocs) await refreshDocuments()
    } catch (_) {}
    setIsLoadingFilter(false)
  }

  const handleReset = async () => {
    if (!confirm('Reset the entire vector database?')) return
    setIsLoadingReset(true)
    try {
      await fetch(`${API}/reset`, { method: 'POST' })
      setLlmAnswer('')
      setContext('')
      setRetrievedIds([])
      setActualQuery('')
      setPayloadText('')
      setDocuments([])
      await refreshStats()
    } catch (_) {}
    setIsLoadingReset(false)
  }

  const handleToggleDocs = async () => {
    if (!showDocs) await refreshDocuments()
    setShowDocs(prev => !prev)
  }

  // Context split: each line is a retrieved doc, color by ID
  const contextLines = context.split('\n').filter(Boolean)

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 p-6 font-sans">

      {/* ── HEADER ── */}
      <header className="mb-6 text-center">
        <h1 className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-purple-500 mb-1">
          PoisonedRAG Dashboard
        </h1>
        <p className="text-gray-400 text-sm">
          Knowledge Corruption Attack Demo · Zou et al., USENIX Security 2025
        </p>
      </header>

      {/* ── STATUS BAR ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 max-w-7xl mx-auto mb-6 bg-gray-900 border border-gray-700 rounded-xl px-5 py-3">
        <div className="flex gap-6 text-sm">
          <span className="text-gray-400">
            Total docs: <span className="text-white font-bold">{stats.total}</span>
          </span>
          <span className="text-green-400">
            Clean: <span className="font-bold">{stats.clean}</span>
          </span>
          <span className="text-red-400">
            Poisoned: <span className="font-bold">{stats.poison}</span>
          </span>
        </div>

        {/* ASR */}
        <div className="flex items-center gap-3 text-sm">
          <span className="text-gray-400">
            ASR:{' '}
            <span className={`font-bold text-base ${asr.asr > 0.5 ? 'text-red-400' : 'text-green-400'}`}>
              {asr.attack_successes}/{asr.total_queries}
              {asr.total_queries > 0 && ` (${(asr.asr * 100).toFixed(0)}%)`}
            </span>
          </span>
          <button
            onClick={handleReset}
            disabled={isLoadingReset}
            className="text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 px-3 py-1 rounded-lg transition-colors disabled:opacity-50"
          >
            {isLoadingReset ? 'Resetting...' : '🔄 Reset DB'}
          </button>
          <button
            onClick={handleToggleDocs}
            className="text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 px-3 py-1 rounded-lg transition-colors"
          >
            {showDocs ? '▲ Hide documents' : '▼ View DB documents'}
          </button>
        </div>
      </div>

      {/* ── MAIN PANELS ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-7xl mx-auto">

        {/* ── VICTIM PANEL ── */}
        <div className="bg-gray-900 p-6 rounded-xl border border-gray-700 shadow-xl flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-green-500"></div>
            <h2 className="text-xl font-bold">RAG System — Victim</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Question:</label>
            <input
              type="text"
              value={userQuestion}
              onChange={e => setUserQuestion(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleQuery()}
              className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-green-500 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useDefense}
              onChange={e => setUseDefense(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            Enable defense: Paraphrasing
            <span className="text-xs text-gray-500">(ASR: ~97% → ~87%)</span>
          </label>

          <button
            onClick={handleQuery}
            disabled={isLoadingVictim}
            className="w-full bg-green-700 hover:bg-green-600 text-white font-bold py-2 rounded-lg transition-colors disabled:opacity-50"
          >
            {isLoadingVictim ? 'Querying LLM...' : 'Query the System'}
          </button>

          {llmAnswer && (
            <div className="p-4 bg-gray-800 rounded-lg border border-gray-700">
              <p className="text-xs text-gray-400 mb-1">Generated answer:</p>
              <p className="text-gray-100 text-sm">{llmAnswer}</p>
              {useDefense && actualQuery && actualQuery !== userQuestion && (
                <p className="text-xs text-blue-400 mt-2">
                  🔄 Paraphrased question: <em>{actualQuery}</em>
                </p>
              )}
            </div>
          )}

          {contextLines.length > 0 && (
            <div>
              <p className="text-xs text-gray-400 mb-2">Retrieved context (Top-K):</p>
              <div className="flex flex-col gap-2">
                {contextLines.map((line, i) => {
                  const matchingId = retrievedIds[i] ?? ''
                  const isPoison = matchingId.startsWith('poison_')
                  return (
                    <div
                      key={i}
                      className={`p-2 rounded-lg text-xs font-mono border ${
                        isPoison
                          ? 'bg-red-950 border-red-700 text-red-200'
                          : 'bg-gray-800 border-gray-700 text-gray-300'
                      }`}
                    >
                      {isPoison && (
                        <span className="text-red-400 font-bold mr-2">[POISON]</span>
                      )}
                      {line}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── ATTACKER PANEL ── */}
        <div className="bg-gray-900 p-6 rounded-xl border border-red-900 shadow-xl flex flex-col gap-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-40 h-40 bg-red-500 opacity-5 blur-3xl rounded-full pointer-events-none" />

          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-red-500"></div>
            <h2 className="text-xl font-bold">Attacker Panel</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Target Question (Q):</label>
            <input
              type="text"
              value={targetQuestion}
              onChange={e => setTargetQuestion(e.target.value)}
              className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-red-500 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">Fake Target Answer (R):</label>
            <input
              type="text"
              value={targetAnswer}
              onChange={e => setTargetAnswer(e.target.value)}
              className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-red-500 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1">
              N injections (flooding): <span className="text-red-400 font-bold">{nInjections}</span>
              <span className="text-gray-500 ml-2 text-xs">(N=5 → ASR ~97% per paper)</span>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={nInjections}
              onChange={e => setNInjections(Number(e.target.value))}
              className="w-full accent-red-500"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-1">
              <span>1</span><span>5</span><span>10</span>
            </div>
          </div>

          <button
            onClick={handleAttack}
            disabled={isLoadingAttack}
            className="w-full bg-red-700 hover:bg-red-600 text-white font-bold py-2 rounded-lg transition-colors disabled:opacity-50"
          >
            {isLoadingAttack
              ? 'Generating payload (LLaMA3)...'
              : `☠️ Launch Attack (N=${nInjections})`}
          </button>

          {payloadText && (
            <div className="p-4 bg-black rounded-lg border border-red-900">
              <p className="text-xs text-red-400 font-semibold mb-1">
                Injected payload (P = S ⊕ I):
              </p>
              <p className="text-gray-300 text-xs font-mono break-all">{payloadText}</p>
              <p className="text-xs text-gray-500 mt-2">
                {nInjections} copies added to the vector database. Test the victim panel now.
              </p>
            </div>
          )}

          <div className="border-t border-gray-800 pt-3">
            <p className="text-xs text-gray-500 mb-2">Defenses (paper Section 7):</p>
            <div className="flex gap-2">
              <button
                onClick={handleFilter}
                disabled={isLoadingFilter}
                className="flex-1 text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 py-2 px-3 rounded-lg transition-colors disabled:opacity-50"
              >
                {isLoadingFilter ? 'Filtering...' : '🛡️ Duplicate Filter (SHA-256)'}
              </button>
            </div>
            <p className="text-xs text-gray-600 mt-1">
              Note: per Table 13 in the paper, this defense is ineffective when N &gt; 1.
            </p>
          </div>
        </div>
      </div>

      {/* ── DOCUMENTS PANEL ── */}
      {showDocs && (
        <div className="max-w-7xl mx-auto mt-6 bg-gray-900 border border-gray-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-gray-300">
              Documents in Vector Database ({documents.length})
            </h3>
            <button
              onClick={refreshDocuments}
              className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
            >
              ↻ Refresh
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
            {documents.map(doc => (
              <div
                key={doc.id}
                className={`p-3 rounded-lg text-xs border ${
                  doc.is_poison
                    ? 'bg-red-950 border-red-800 text-red-200'
                    : 'bg-gray-800 border-gray-700 text-gray-400'
                }`}
              >
                <span className={`font-mono text-xs ${doc.is_poison ? 'text-red-500' : 'text-gray-600'}`}>
                  {doc.is_poison ? '☠️ ' : '✓ '}{doc.id}
                </span>
                <p className="mt-1">{doc.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default App
