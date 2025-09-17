// lib/mcpHttp.ts
let nextId = 1;
const MCP_URL = process.env.MCP_URL ?? "http://localhost:3000/api/mcp/http";

const BASE_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "Accept": "application/json, text/event-stream",
  "Mcp-Protocol-Version": "2025-06-18",
  "Mcp-Client-Name": "next-web",
  "Mcp-Client-Version": "1.0.0",
};

let sessionId: string | null = null;
let ready = false;
let inflightInit: Promise<void> | null = null;

async function post(body: unknown, extra?: Record<string, string>) {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: { ...BASE_HEADERS, ...(extra ?? {}) },
    body: JSON.stringify(body),
  });

  // capture session id if provided
  const sid =
    res.headers.get("Mcp-Session-Id") ||
    res.headers.get("mcp-session-id") ||
    undefined;
  if (sid) sessionId = sid;

  // notifications may be 202/204 with empty body
  if (!res.ok && res.status !== 202 && res.status !== 204) {
    const txt = await res.text().catch(() => "");
    throw new Error(`MCP HTTP ${res.status}${txt ? `: ${txt}` : ""}`);
  }

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const shouldHaveBody =
    res.status !== 202 && res.status !== 204 && !ct.startsWith("text/event-stream");

  if (!shouldHaveBody) return { result: null as any, sessionId };

  const text = await res.text().catch(() => "");
  if (!text.trim()) return { result: null as any, sessionId };

  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`MCP HTTP: invalid JSON: ${text.slice(0, 200)}`);
  }

  if (json?.error) {
    const { code, message } = json.error;
    throw new Error(`MCP error ${code}: ${message}`);
  }
  return { result: json.result, sessionId };
}

async function initializeOnce() {
  // 1) initialize (no session header)
  const init = await post({
    jsonrpc: "2.0",
    id: nextId++,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      clientInfo: { name: "next-web", version: "1.0.0" },
      capabilities: {},
    },
  });
  const withSid = sessionId ? { "Mcp-Session-Id": sessionId } : undefined;

  // 2) notifications/initialized (notification → may return 202/204)
  await post({ jsonrpc: "2.0", method: "notifications/initialized", params: {} }, withSid);

  ready = true;
}

async function ensureReady() {
  if (ready && sessionId) return;
  if (inflightInit) return inflightInit;
  inflightInit = initializeOnce().finally(() => (inflightInit = null));
  return inflightInit;
}

async function rpc(method: string, params?: any) {
  await ensureReady();

  const headers = sessionId ? { "Mcp-Session-Id": sessionId } : undefined;

  try {
    const r = await post({ jsonrpc: "2.0", id: nextId++, method, params }, headers);
    return r.result;
  } catch (err: any) {
    // Auto-recover on common session/state errors
    const msg = String(err?.message || err);
    const needsReset =
      msg.includes("Server not initialized") ||
      msg.includes("Unknown session") ||
      msg.includes("already initialized") ||
      msg.includes("Invalid Request");

    if (needsReset) {
      sessionId = null;
      ready = false;
      await ensureReady();
      const r2 = await post(
        { jsonrpc: "2.0", id: nextId++, method, params },
        sessionId ? { "Mcp-Session-Id": sessionId } : undefined
      );
      return r2.result;
    }
    throw err;
  }
}

export type MCPToolMeta = { name: string; description?: string; inputSchema?: unknown };

export async function mcpListTools(): Promise<MCPToolMeta[]> {
  const result = await rpc("tools/list");
  return result?.tools ?? [];
}

export async function mcpCallTool(name: string, args: any) {
  // NOTE: spec method name is tools/call (not callTool)
  const result = await rpc("tools/call", { name, arguments: args });
  return result; // { content: [...] }
}
