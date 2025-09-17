// pages/api/mcp/sse/messages.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { sseTransports } from "./mcp";

export const config = { api: { bodyParser: false } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
      return;
    }

    const sessionId = (req.query.sessionId as string) || "";
    const transport = sseTransports.get(sessionId);
    if (!transport) {
      res.status(400).json({ jsonrpc: "2.0", error: { code: -32000, message: "No transport for sessionId" }, id: null });
      return;
    }

    await transport.handlePostMessage(req, res);
  } catch (err: any) {
    console.error("[MCP SSE /messages] error:", err);
    try {
      res.status(500).json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: `Server error: ${err?.message || String(err)}` } });
    } catch {}
  }
}
