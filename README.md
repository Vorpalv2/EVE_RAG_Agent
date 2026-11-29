Most RAG demos die the second you need real ingestion, real retrieval, and real deployment.

I built **EVE_RAG_Agent** to fix that — not another LangChain wrapper, but a proper agent-native RAG system.

### 🧠 The Baseline Architecture

It's built on **Eve v1.6.0** with TypeScript + Node 24.

Three focused tools handle the entire lifecycle. `read_files` validates and extracts any pasted path. `inngest_file` chunks (1000 chars / 150 overlap), embeds with Gemini `gemini-embedding-001` at 1536 dims, and writes to Supabase pgvector. `retrieval_search` embeds queries as `RETRIEVAL_QUERY` and calls the `match_documents` RPC for cosine similarity search.

All wired with Zod validation and deployed to Vercel via `eveChannel` with `vercelOidc()` + `localDev()`.

### ⚡️ Why This Stack?

This isn't cobbling together Pinecone + FastAPI + custom auth.

It's Supabase as your single source of truth (DB + vector store), Google GenAI direct for embeddings, and Eve handling agent runtime, channels, and tool orchestration. Less glue code. More reliability.

### 🔄 The Old Way vs. The New Way

**The Old Way:**
• 400+ lines of LangChain chains just to chunk & embed
• Separate Pinecone/Weaviate + separate Postgres
• Manual FastAPI/Express server for every tool endpoint
• Auth bolted on after the fact
• No input validation standard

**The New Way — EVE_RAG_Agent:**
• `defineAgent` + `defineTool` — 3 declarative tools with Zod schemas built-in
• Supabase pgvector + `match_documents` RPC as one unified store
• Gemini embeddings natively via `@google/genai` — no gateway hop
• `eveChannel` with Vercel OIDC in 10 lines of code
• `callstack/apex` as the reasoning model, production-ready

### 🎯 What it actually does well:

✅ Graceful error handling for bad paths, empty files, invalid API keys
✅ Multi-query retry if initial search returns low relevance
✅ Synthesizes answers with source + similarity score — no raw JSON dumps
✅ Paragraph-aware chunking that preserves context

If you're building RAG in 2025, stop fighting infrastructure.

Build on primitives made for agents.

🔗 Repo: github.com/Vorpalv2/EVE_RAG_Agent

#RAG #AIAgents #VectorSearch #Supabase #GeminiAI #TypeScript #Vercel #EveFramework #BuildInPublic #AI
