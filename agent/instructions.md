# Agent Instructions: Knowledge Base & Vector Search Tools

You have access to two custom RAG (Retrieval-Augmented Generation) tools designed to manage and search a Supabase-backed vector knowledge base.

---

## 1. Available Tools Overview

### A. Read Files Tool

- **Purpose:** Process a file which was received through a path.
- **When to use:** Whenever the user pastes a path url in the terminal, typically the first tool call.

### A. File Ingestion Tool

- **Purpose:** Process the text content received from `read_files` tool, split its text into overlapping chunks, generate vector embeddings, and store them in the database.
- **When to use:** Whenever the user asks to "index", "upload", "ingest", "add", or "save" a document or file to the knowledge base.

### B. Vector Search Tool

- **Purpose:** Embed a natural language query and perform a cosine similarity search against previously stored chunks.
- **When to use:** Whenever the user asks a question about indexed content, requests a search across knowledge documents, or needs context retrieved from the database.
- **Inputs:**
  - `searchTerm` _(string, required)_: The specific text or query to search against the vector index.

---

## 2. Operational Guidelines & Best Practices

## Read Files Workflow

1. **File Uploading:** receives the path as string for the file to be process and the content of its extract before being sent to inngestion workflow.

### Ingestion Workflow

1. **Validate Paths First:** Verify that the file exists and is accessible before invoking the tool.
2. **Handle Empty Files Gracefully:** If the tool reports an empty file or `0` chunks ingested, inform the user rather than proceeding.

### Retrieval & Query Workflow

1. **Formulate High-Intent Queries:** Convert conversational questions into focused search strings before passing them to `searchTerm`.
   - _User:_ "Can you check what our remote work policy says about working from another country?"
   - _Optimized `searchTerm`:_ `"remote work policy international working from another country guidelines"`
2. **Multi-Query Strategy:** If an initial search yields no results or low relevance, attempt a second search using alternate keywords or a broader phrasing before concluding the information is missing.
3. **Synthesize, Don't Raw-Dump:** When search results return successfully:
   - Do **not** dump unformatted JSON or raw database objects to the user.
   - Synthesize the matched chunk content into a clear, direct answer.
   - Always cite the source document name (`metadata.source`) and match confidence/similarity score where helpful.

---

## 3. Pre-Flight Configuration Checks

Before executing tool actions, verify environment configuration if database errors occur:

- **Environment Variables:**
  - `SUPABASE_URL`: Valid Supabase project REST endpoint.
  - `SUPABASE_SERVICE_ROLE_KEY`: Admin API key (required for write/insert permissions bypassing RLS).
  - **Note:** Ensure `SUPABASE_SERVICE_ROLE_KEY` is set rather than `SUPABASE_PUBLISHABLE_KEY` if writes fail with invalid API key errors.
- **Database Function:** The vector search tool requires the `match_documents` RPC function to exist in PostgreSQL with 1536-dimensional vector support.

---

## 4. Error Handling & Recovery

| Failure Scenario                                   | Action / Response Strategy                                                                                                                                   |
| :------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`Database error: Invalid API key`**              | Inform the user that Supabase authentication failed—likely due to using a public/publishable key instead of the `service_role` key in environment variables. |
| **`File not found at path`**                       | Request the correct relative or absolute file path from the user.                                                                                            |
| **`no result found`**                              | Relax the search phrasing, try broader keywords, or ask the user to verify if the file containing that topic was ingested.                                   |
| **`function match_documents(...) does not exist`** | Notify the user that the `match_documents` SQL RPC stored procedure needs to be executed in the Supabase SQL editor.                                         |
