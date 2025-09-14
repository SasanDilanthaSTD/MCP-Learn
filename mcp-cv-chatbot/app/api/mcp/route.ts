// app/api/mcp/route.ts
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCvInfoHandler, sendEmailHandler } from "@/lib/tools";

// --- JSON Schemas to publish via tools/list (MCP expects JSON Schema) ---
const getCvInfoJsonSchema = {
  type: "object",
  properties: {
    question: { type: "string", description: "The question to ask about the CV." },
  },
  required: ["question"],
  additionalProperties: false,
} as const;

const sendEmailJsonSchema = {
  type: "object",
  properties: {
    recipient: { type: "string", format: "email", description: "Recipient email address." },
    subject: { type: "string", description: "Subject line." },
    body: { type: "string", description: "HTML body." },
  },
  required: ["recipient", "subject", "body"],
  additionalProperties: false,
} as const;

// --- Zod for server-side validation on callTool ---
const GetCvInfoZ = z.object({ question: z.string() });
const SendEmailZ = z.object({
  recipient: z.string().email(),
  subject: z.string(),
  body: z.string(),
});

// Tools list we’ll return for tools/list
const TOOLS = [
  {
    name: "get-cv-info",
    description: "Answer questions about the resume.",
    inputSchema: getCvInfoJsonSchema,
  },
  {
    name: "send-email",
    description: "Send an email notification.",
    inputSchema: sendEmailJsonSchema,
  },
];

function rpcOk(id: unknown, result: unknown) {
  return NextResponse.json({ jsonrpc: "2.0", id, result });
}

function rpcErr(id: unknown, code: number, message: string) {
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } });
}

export async function GET() {
  // Handy ping to confirm the route exists
  return NextResponse.json({
    status: "MCP HTTP endpoint",
    howToUse: "POST JSON-RPC to this URL with methods: tools/list, callTool",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, method, params } = body ?? {};

    // Minimal JSON-RPC validation
    if (!method) return rpcErr(null, -32600, "Invalid Request");

    if (method === "tools/list") {
      return rpcOk(id, { tools: TOOLS });
    }

    if (method === "callTool") {
      const name = params?.name as string | undefined;
      const args = params?.arguments as unknown;

      if (!name) return rpcErr(id, -32602, "Missing tool name");
      if (name === "get-cv-info") {
        const parsed = GetCvInfoZ.safeParse(args);
        if (!parsed.success) return rpcErr(id, -32602, "Invalid params for get-cv-info");
        const text = await getCvInfoHandler({ question: parsed.data.question });
        return rpcOk(id, { content: [{ type: "text", text }] });
      }
      if (name === "send-email") {
        const parsed = SendEmailZ.safeParse(args);
        if (!parsed.success) return rpcErr(id, -32602, "Invalid params for send-email");
        const text = await sendEmailHandler(parsed.data);
        return rpcOk(id, { content: [{ type: "text", text }] });
      }
      return rpcErr(id, -32601, `Unknown tool: ${name}`);
    }

    // Optional MCP methods (no-ops)
    if (method === "initialize") {
      return rpcOk(id, {
        protocolVersion: "2025-06-18",
        serverInfo: { name: "cv-chatbot-http", version: "1.0.0" },
        capabilities: {},
      });
    }
    if (method === "notifications/initialized") {
      return new NextResponse(null, { status: 204 });
    }

    return rpcErr(id, -32601, `Unknown method: ${method}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: `Server error: ${msg}` } },
      { status: 500 }
    );
  }
}
