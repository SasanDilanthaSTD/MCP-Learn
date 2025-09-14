// lib/mcpHttp.ts
let nextId = 1;

// IMPORTANT: dynamic transport path
const MCP_URL = process.env.MCP_URL ?? "http://localhost:3000/api/mcp/http";

async function rpc(method: string, params?: any) {
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`MCP HTTP ${res.status}${text ? `: ${text}` : ""}`);
  }
  const json = await res.json();
  if (json.error) {
    throw new Error(`MCP error ${json.error.code}: ${json.error.message}`);
  }
  return json.result;
}

export type MCPToolMeta = {
  name: string;
  description?: string;
  inputSchema?: unknown;
};

export async function mcpListTools(): Promise<MCPToolMeta[]> {
  const result = await rpc("tools/list");
  return result.tools ?? [];
}

export async function mcpCallTool(name: string, args: any) {
  const result = await rpc("callTool", { name, arguments: args });
  return result; // { content: [...] }
}
