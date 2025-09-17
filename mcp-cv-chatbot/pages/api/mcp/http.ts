// pages/api/mcp/http.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { getMcpServer } from "@/lib/mcpServer";

// IMPORTANT: Let the SDK read the raw request stream
export const config = { api: { bodyParser: false } };

// Reuse one transport across requests so its session map persists
let transport: StreamableHTTPServerTransport | null = null;
let connected = false;

const EXPOSE_HEADERS = "Mcp-Session-Id, Content-Type";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      res
        .status(405)
        .json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
      return;
    }

    // Create transport once (your SDK version requires sessionIdGenerator)
    if (!transport) {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        enableJsonResponse: true, // respond as JSON (easier to consume)
        // enableDnsRebindingProtection: true, // optional; disable on LAN if it bothers you
      });
    }

    // Connect the server once
    const server = getMcpServer();
    if (!connected) {
      await server.connect(transport);
      connected = true;
    }

    // CRITICAL: Let browsers read the new session id header
    res.setHeader("Access-Control-Expose-Headers", EXPOSE_HEADERS);

    // Hand the raw req/res to the SDK transport (do NOT pass req.body)
    await transport.handleRequest(req, res);
  } catch (err: any) {
    console.error("[MCP HTTP] error:", err);
    try {
      res.status(500).json({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32000, message: `Server error: ${err?.message || String(err)}` },
      });
    } catch {}
  }
}
