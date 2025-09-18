# MCP CV Chatbot (Next.js + MCP Server)

A lightweight resume (CV) assistant with a **real MCP server** built on `@modelcontextprotocol/sdk`, a **Next.js** chat UI, and two tools:

- **`get-cv-info`** — RAG over your PDF CV (Ollama embeddings + retrieval → LLM answer).  
- **`send-email`** — send an email via Gmail App Password (HTML body supported).

Transport: **MCP Streamable HTTP** (spec-transported).  
Client: first-party HTTP client that performs the **initialize → notifications/initialized → tools/list/tools/call** lifecycle and auto-recovers from stale sessions.

---

## Features

- ✅ **Spec-compliant MCP server** using `@modelcontextprotocol/sdk` (Streamable HTTP).  
- ✅ **Embeddings RAG** over a local PDF (`CV_PATH`) using **Ollama** embedding models.  
- ✅ **Chat generation** with an Ollama chat model (default: `gemma3n`).  
- ✅ **Email tool** via `nodemailer` (Gmail App Password).  
- ✅ Robust client: Accept headers, session handshake, notification responses (202/204), auto-reinit.

---

## Architecture

```
Browser (app/page.tsx)
  └── POST /api/chat  →  app/api/chat/route.ts (agentless handler)
        └── lib/mcpHttp.ts   (Streamable HTTP client, init + call)
              └── POST /api/mcp/http  →  pages/api/mcp/http.ts
                    └── StreamableHTTPServerTransport (singleton)
                          └── lib/mcpServer.ts (McpServer)
                                ├── get-cv-info → lib/tools.ts (RAG chain)
                                └── send-email  → lib/tools.ts (nodemailer)
```

- **Server**: singleton `StreamableHTTPServerTransport` keeps the MCP session map in memory; body parsing is disabled so the SDK reads the raw stream.  
- **Client**: adds the required **Accept** header and performs **initialize → notifications/initialized → tools/list/tools/call**; re-initializes if the session becomes invalid after hot reloads.

---

## Directory Structure

```
mcp-cv-chatbot/
├─ app/
│  └─ api/
│     └─ chat/
│        └─ route.ts          # chat controller (agentless: calls MCP tools)
├─ lib/
│  ├─ mcpHttp.ts              # Streamable HTTP client (handshake, headers, retry)
│  ├─ mcpServer.ts            # McpServer (register tools)
│  └─ tools.ts                # get-cv-info (RAG), send-email (nodemailer)
├─ pages/
│  └─ api/
│     └─ mcp/
│        └─ http.ts           # MCP Streamable HTTP endpoint (SDK transport)
├─ public/
├─ app/page.tsx               # chat UI (premium look)
├─ package.json
└─ .env.local                 # secrets & configuration
```

> ⚠️ **Do not** keep any extra/mismatched MCP routes (e.g. `app/api/mcp/[transport]/route.ts`). Use only `pages/api/mcp/http.ts`.

---

## Requirements

- **Node.js 18+**
- **Next.js 15** (Turbopack OK)
- **Ollama** installed and running (`http://localhost:11434`)
- **Gmail App Password** (2FA enabled on your Gmail account)
- A **PDF CV** available on disk

---

## Setup

### 1) Install deps

```bash
npm i
# if needed / pinned (examples):
# npm i @modelcontextprotocol/sdk zod #   @langchain/community @langchain/core @langchain/ollama #   nodemailer
```

### 2) Pull an **embedding** model for Ollama

```bash
ollama pull nomic-embed-text
# alternatives: all-minilm:33m  or  mxbai-embed-large
```

> Note: **chat** models such as `gemma3n` do **not** provide embeddings; use an embedding model for the RAG store.

### 3) Add `.env.local`

```ini
# Absolute or relative path to your PDF CV
CV_PATH=C:/Users/Sasan - CS/Sasan_Per/MCP-Learn/mcp-cv-chatbot/lib/data/my-cv.pdf

# Name of an Ollama EMBEDDING model you pulled
EMBEDDINGS_MODEL=nomic-embed-text

# Gmail app creds (2FA → App Password)
EMAIL_USER=your@gmail.com
EMAIL_PASS=your-app-password

# MCP Streamable HTTP endpoint (client uses this)
MCP_URL=http://localhost:3000/api/mcp/http
```

### 4) Run dev

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## Verifying the MCP endpoint (optional)

The client handles the handshake automatically. To test manually in **PowerShell**:

```powershell
$headers = @{
  "Content-Type" = "application/json"
  "Accept"       = "application/json, text/event-stream"
  "Mcp-Protocol-Version" = "2025-06-18"
  "Mcp-Client-Name"      = "ps"
  "Mcp-Client-Version"   = "1.0.0"
}

# 1) initialize
$init = @{
  jsonrpc = "2.0"; id = 1; method = "initialize";
  params  = @{ protocolVersion = "2025-06-18"; clientInfo = @{ name="ps"; version="1.0.0" } }
} | ConvertTo-Json
$res = Invoke-WebRequest -Uri "http://localhost:3000/api/mcp/http" -Method POST -Headers $headers -Body $init
$headers["Mcp-Session-Id"] = $res.Headers["Mcp-Session-Id"]

# 2) notifications/initialized (notification → may return 202/204 empty body)
$notif = @{ jsonrpc="2.0"; method="notifications/initialized"; params=@{} } | ConvertTo-Json
Invoke-WebRequest -Uri "http://localhost:3000/api/mcp/http" -Method POST -Headers $headers -Body $notif

# 3) tools/list
$tools = @{ jsonrpc="2.0"; id=2; method="tools/list" } | ConvertTo-Json
Invoke-WebRequest -Uri "http://localhost:3000/api/mcp/http" -Method POST -Headers $headers -Body $tools

# 4) tools/call
$call = @{
  jsonrpc = "2.0"; id = 3; method = "tools/call";
  params = @{ name="get-cv-info"; arguments=@{ question="What skills are highlighted?" } }
} | ConvertTo-Json -Depth 6
Invoke-WebRequest -Uri "http://localhost:3000/api/mcp/http" -Method POST -Headers $headers -Body $call
```

> The Next.js dev console may log:  
> *“API resolved without sending a response for /api/mcp/http”* — harmless for notifications (202/204 with no body).

---

## Using the Chat UI

- Ask any question about your CV:  
  `What technologies do I emphasize?`
- Send an email (two ways):
  - **JSON**:
    ```json
    {"recipient":"you@example.com","subject":"Hello","body":"<p>Test email</p>"}
    ```
  - **Natural**:
    ```
    send email to you@example.com subject: Hello body: <p>Test email</p>
    ```

> The agentless chat handler:
> - If the message looks like an email instruction (recipient + subject + body), it calls **`send-email`**.  
> - Otherwise, it calls **`get-cv-info`**.

---

## MCP API (what the server exposes)

**Transport:** Streamable HTTP (single endpoint)

- `POST /api/mcp/http`
- Required headers from the client:
  ```
  Accept: application/json, text/event-stream
  Mcp-Protocol-Version: 2025-06-18
  Mcp-Client-Name: <anything>
  Mcp-Client-Version: <semver>
  ```
- Lifecycle:
  1) `initialize` → server returns **Mcp-Session-Id** header  
  2) `notifications/initialized` (notification; 202/204 OK)  
  3) `tools/list` / `tools/call` using **Mcp-Session-Id**

**Methods implemented:**
- `initialize` / `notifications/initialized`
- `tools/list` — returns all registered tools (schema + description)
- `tools/call` — execute a tool by `name` with `arguments`

---

## Tools

### `get-cv-info`
- **Input JSON Schema**
  ```json
  { "type":"object", "properties": { "question": { "type":"string" } }, "required": ["question"] }
  ```
- **Behavior**
  - Loads and chunks `CV_PATH` (PDF).
  - Builds a memory vector store using **EMBEDDINGS_MODEL** (Ollama).
  - Retrieves relevant chunks, drafts answer with **`gemma3n`**.
- **Returns**
  - `content: [{ "type":"text", "text":"..." }]`

### `send-email`
- **Input JSON Schema**
  ```json
  {
    "type":"object",
    "properties":{
      "recipient":{"type":"string","format":"email"},
      "subject":{"type":"string"},
      "body":{"type":"string"}
    },
    "required":["recipient","subject","body"]
  }
  ```
- **Behavior**
  - Uses Gmail’s SMTP with **App Password** (`EMAIL_USER` / `EMAIL_PASS`).
  - Sends HTML body verbatim.
- **Returns**
  - `content: [{ "type":"text", "text":"Email sent successfully." }]`

---

## Customization

### Change models
- **Embedding**: set `EMBEDDINGS_MODEL` (e.g., `nomic-embed-text`), then:
  ```bash
  ollama pull nomic-embed-text
  ```
- **LLM** (generator in `get-cv-info`): edit `lib/tools.ts` (ChatOllama model name).

### Add a new MCP tool
1) Implement a handler in `lib/tools.ts`:
   ```ts
   export const summarizeCv = async ({ words }: { words: number }) => {
     // use vectorStore, build prompt, return string
     return `Summary in ${words} words ...`;
   };
   ```
2) Register it in `lib/mcpServer.ts`:
   ```ts
   server.registerTool(
     "summarize-cv",
     { title: "Summarize CV", description: "Short CV summary.", inputSchema: { words: z.number().min(30).max(200) } },
     async ({ words }) => ({ content: [{ type: "text", text: await summarizeCv({ words }) }] })
   );
   ```
3) Call it from the UI (via `mcpCallTool("summarize-cv", { words: 60 })`).

---

## Troubleshooting

| Symptom / Error | Cause | Fix |
|---|---|---|
| `ENOENT: ... my-cv.pdf` | Missing CV file | Set `CV_PATH` to a real path or place `data/my-cv.pdf`. |
| `this model does not support embeddings` | Using a chat model for embeddings | Pull an **embedding** model and set `EMBEDDINGS_MODEL` (e.g., `nomic-embed-text`). |
| `406 Not Acceptable` | Missing Accept header | Ensure client sends `Accept: application/json, text/event-stream`. |
| `400 Bad Request: Server not initialized` | Handshake not completed | Client must run initialize → notifications/initialized before tools. |
| `MCP error -32601: Method not found` | Wrong method name | Use `tools/list` and **`tools/call`** (not `callTool`). |
| `Unexpected end of JSON input` | Notification returns 202/204 with **no body** | Client must treat 202/204/no-body as success. |
| Gmail fails to send | Missing/invalid app password | Enable 2FA, create **App Password**, set `EMAIL_USER` and `EMAIL_PASS`. |

> Next dev log “API resolved without sending a response…” is expected for notifications.

---

## Security Notes

- Keep `.env.local` **out of version control**.
- Use a **Gmail App Password** (never your real password).
- CV files may contain personal data; store locally and avoid accidental commits.

---

## Scripts

```bash
npm run dev     # start Next dev (Turbopack)
npm run build   # build for production
npm run start   # start production server
```

---

## License

This project is provided as-is for internal/testing use. Add your preferred license if you plan to distribute.

---

### Credits

- MCP spec & SDK: `@modelcontextprotocol/sdk`  
- LangChain Ollama integrations: `@langchain/*`  
- Email: `nodemailer`

---

### Notes

The server currently uses Streamable HTTP only. SSE endpoints can be added similarly if you need legacy clients.
