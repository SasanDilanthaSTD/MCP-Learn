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

async function post(body: unknown, extra?: Record<string, string>) {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: { ...BASE_HEADERS, ...(extra ?? {}) },
    body: JSON.stringify(body),
  });

  const sid =
    res.headers.get("Mcp-Session-Id") ||
    res.headers.get("mcp-session-id") ||
    undefined;

  // Notifications may return 202/204 with empty body – that's OK.
  if (!res.ok && res.status !== 202 && res.status !== 204) {
    const txt = await res.text().catch(() => "");
    throw new Error(`MCP HTTP ${res.status}${txt ? `: ${txt}` : ""}`);
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const shouldHaveBody =
    res.status !== 202 &&
    res.status !== 204 &&
    !contentType.startsWith("text/event-stream");

  if (!shouldHaveBody) {
    return { result: null, sessionId: sid };
  }

  const text = await res.text().catch(() => "");
  if (!text || !text.trim()) {
    return { result: null, sessionId: sid };
  }

  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`MCP HTTP: invalid JSON response: ${text.slice(0, 200)}`);
  }

  if (json?.error) {
    const { code, message } = json.error;
    throw new Error(`MCP error ${code}: ${message}`);
  }
  return { result: json.result, sessionId: sid };
}

// Full Streamable-HTTP lifecycle per request (init -> initialized -> call)
async function streamableRpc(method: string, params?: any) {
  // 1) initialize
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

  const sessionId = init.sessionId;
  const withSid = sessionId ? { "Mcp-Session-Id": sessionId } : undefined;

  // 2) notifications/initialized (notification; may be 202/204)
  await post(
    { jsonrpc: "2.0", method: "notifications/initialized", params: {} },
    withSid
  );

  // 3) actual request
  const call = await post(
    { jsonrpc: "2.0", id: nextId++, method, params },
    withSid
  );
  return call.result;
}

export type MCPToolMeta = { name: string; description?: string; inputSchema?: unknown };

export async function mcpListTools(): Promise<MCPToolMeta[]> {
  const result = await streamableRpc("tools/list");
  return result?.tools ?? [];
}

export async function mcpCallTool(name: string, args: any) {
  // IMPORTANT: spec method name is "tools/call"
  const result = await streamableRpc("tools/call", { name, arguments: args });
  return result; // { content: [...] }
}
