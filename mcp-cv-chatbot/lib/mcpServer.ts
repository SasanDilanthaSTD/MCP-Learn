// lib/mcpServer.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getCvInfoHandler, sendEmailHandler } from "@/lib/tools";

let serverSingleton: McpServer | null = null;

export function getMcpServer() {
  if (serverSingleton) return serverSingleton;

  const server = new McpServer({ name: "cv-chatbot-server", version: "1.0.0" });

  // Zod RAW SHAPES (NOT z.object(...))
  server.registerTool(
    "get-cv-info",
    {
      title: "Get CV Information",
      description: "Answer questions about the resume.",
      inputSchema: { question: z.string().describe("The question to ask about the CV.") },
    },
    async ({ question }) => {
      const text = await getCvInfoHandler({ question });
      return { content: [{ type: "text", text }] };
    }
  );

  server.registerTool(
    "send-email",
    {
      title: "Send Email",
      description: "Send an email notification.",
      inputSchema: {
        recipient: z.string().email().describe("Recipient email address."),
        subject: z.string().describe("Subject line."),
        body: z.string().describe("HTML body."),
      },
    },
    async ({ recipient, subject, body }) => {
      const text = await sendEmailHandler({ recipient, subject, body });
      return { content: [{ type: "text", text }] };
    }
  );

  serverSingleton = server;
  return serverSingleton;
}
