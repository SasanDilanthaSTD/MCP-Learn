// lib/mcpClient.ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

let mcpClient: Client | null = null;

export const getMcpClient = async () => {
  if (mcpClient) {
    return mcpClient;
  }

  const transport = new SSEClientTransport(new URL('http://localhost:3000/api/mcp'));

  mcpClient = new Client(
    {
      name: 'mcp-client',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: ['get-cv-info', 'send-email'],
      },
    }
  );

  try {
    await mcpClient.connect(transport);
    console.log("Connected to MCP server using SSE transport");
    return mcpClient;
  } catch (error) {
    console.error("Error getting MCP client:", error);
    throw error;
  }
};
