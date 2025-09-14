// app/api/mcp/route.ts
import { z } from "zod";
import { getCvInfoHandler, sendEmailHandler } from "@/lib/tools";
// Create a single Next.js handler that supports:
// - POST /api/mcp   (Streamable HTTP / JSON-RPC)
// - GET  /api/mcp   with Accept: text/event-stream (SSE)
import { createMcpHandler } from "@vercel/mcp-adapter";

// Function-style initializer (adapter makes the McpServer internally)
const handler = createMcpHandler((server) => {
  server.tool(
    "get-cv-info",
    "Answer questions about the resume.",
    {
      // Zod RAW SHAPE (not z.object(...))
      question: z.string().describe("The question to ask about the CV."),
    },
    async ({ question }) => {
      const answer = await getCvInfoHandler({ question });
      return { content: [{ type: "text", text: answer }] };
    }
  );

  server.tool(
    "send-email",
    "Send an email notification.",
    {
      recipient: z.string().email().describe("Recipient email address."),
      subject: z.string().describe("Subject line."),
      body: z.string().describe("HTML body."),
    },
    async ({ recipient, subject, body }) => {
      const result = await sendEmailHandler({ recipient, subject, body });
      return { content: [{ type: "text", text: result }] };
    }
  );
});

// Export same handler for both verbs
export { handler as GET, handler as POST };
