// import { Client } from "@modelcontextprotocol/sdk/client/index.js";
// import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
// import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

// import { ChatOllama } from "@langchain/ollama";
// import { z } from "zod";
// import { tool } from "@langchain/core/tools";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";


// set SSE transport
const transport = new SSEClientTransport(new URL('http://localhost:3000/api/mcp'));

// Creaate MCP client
const mcpClient = new Client(
  {
    name: 'mcp-client',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools:{}
    }
  }
);

export const getMcpClient = async () => {
  try {
    await mcpClient.connect(transport);
    console.log("Connected to MCP server using SSE transport");
    return mcpClient;
  } catch (error) {
    console.error("Error getting MCP client:", error);
  }
}

// const llm = new ChatOllama({
//   model: 'gemma3n',
//   baseUrl: 'http://localhost:11434',
//   temperature: 0.0,
// });







// fetch the all tools from the MCP server
// const fetchTools = async () => {
//   try{
//     const getAllTools = await mcpClient.listTools();
//     console.log("Fetched tools from MCP server:", getAllTools);
//     return getAllTools;
//   }catch(error){
//     console.error("Error fetching tools from MCP server:", error);
//   }
// }

// export const getMcpClient = async () => {
//   // Connect the client using the SSE transport
//   await mcpClient.connect(transport);

//   // Fetch and log all available tools from the MCP server
//   const getTools = await fetchTools();
//   console.log("Available tools: ---->");
//   getTools?.tools.forEach((tool) => {
//     console.log(`- Tool Name: ${tool.name}`);
//     console.log(`  Schema: ${tool.inputSchema}`);
//   });

//   // Transform MCP Tools list to a tools list understandable by the LLM
//   // Use the DynamicTool (Langchain Tools)
//   const langchainTools = getTools?.tools.map((mcpTool) => {
//     return tool(async (input) => input, {
//       name: mcpTool.name,
//       description: mcpTool.description || "No description provided",
//       schema: jsonSchemaToZod(mcpTool.inputSchema),
//     });
//   });

//   // Bind the dynamic tools to the LLM instance
//   const llmWithTools = llm.bindTools(langchainTools || []);
  
//   return { client: mcpClient, llm: llmWithTools };
// }


// function jsonSchemaToZod(inputSchema: { type: "object"; properties?: z.objectOutputType<{}, z.ZodTypeAny, "passthrough"> | undefined; required?: string[] | undefined; } & { [k: string]: unknown; }): any {
//   throw new Error("Function not implemented.");
// }
// let client: Client | undefined = undefined;
// const baseUrl = new URL('http://localhost:3000/api/mcp');

// export const getMcpClient = async () => {
//   if (client) return client;

//   try {
//     client = new Client({
//       name: 'mcp-client',
//       version: '1.0.0'
//     });
//     const transport = new StreamableHTTPClientTransport(new URL(baseUrl));
//     await client.connect(transport);
//     console.log("Connected using Streamable HTTP transport");
//     return client;
//   } catch (error) {
//     console.error("Streamable HTTP connection failed:", error);
//     try {
//       console.log("Falling back to SSE transport");
//       client = new Client({
//         name: 'sse-client',
//         version: '1.0.0'
//       });
//       const sseTransport = new SSEClientTransport(baseUrl);
//       await client.connect(sseTransport);
//       console.log("Connected using SSE transport");
//       return client;
//     } catch (sseError) {
//       console.error("SSE transport connection failed:", sseError);
//       throw new Error("Failed to connect to MCP server at http://localhost:3000/api/mcp. Ensure the server is running.");
//     }
//   }
// };