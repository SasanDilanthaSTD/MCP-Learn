// pages/api/mcp/sse/mcp.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { getMcpServer } from "@/lib/mcpServer";

export const config = { api: { bodyParser: false } };

const sseTransports = new Map<string, SSEServerTransport>();
export { sseTransports };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
      return;
    }

    const transport = new SSEServerTransport("/api/mcp/sse/messages", res);
    sseTransports.set(transport.sessionId, transport);

    res.on("close", () => {
      sseTransports.delete(transport.sessionId);
      transport.close();
    });

    const server = getMcpServer();
    await server.connect(transport);
  } catch (err: any) {
    console.error("[MCP SSE /mcp] error:", err);
    try {
      res.status(500).json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: `Server error: ${err?.message || String(err)}` } });
    } catch {}
  }
}
