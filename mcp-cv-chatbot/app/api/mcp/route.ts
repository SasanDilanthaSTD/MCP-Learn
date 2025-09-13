import { NextRequest, NextResponse } from 'next/server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  getCvInfoHandler,
  getCvInfoInputSchema,
  sendEmailHandler,
  sendEmailInputSchema
} from '@/lib/tools';

const server = new McpServer({
  name: 'cv-chatbot-server',
  version: '1.0.0',
});

// Register tools
server.registerTool(
  'get-cv-info',
  {
    title: 'Get CV Information',
    description: 'A tool that answers questions about the resume.',
    inputSchema: getCvInfoInputSchema,
  },
  async ({ question }: { question: string }) => {
    console.log('get-cv-info tool called with question:', question);
    const answer = await getCvInfoHandler({ question });
    return {
      content: [{ type: 'text', text: answer }]
    };
  }
);

server.registerTool(
  'send-email',
  {
    title: 'Send Email',
    description: 'A tool to send an email notification.',
    inputSchema: sendEmailInputSchema,
  },
  async ({ recipient, subject, body }: { recipient: string; subject: string; body: string }) => {
    console.log('send-email tool called with recipient:', recipient);
    const result = await sendEmailHandler({ recipient, subject, body });
    return {
      content: [{ type: 'text', text: result }]
    };
  }
);

export async function GET(req: NextRequest) {
  // Check if the request is for SSE
  if (req.headers.get('accept')?.includes('text/event-stream')) {
    const headers = {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    };

    const stream = new ReadableStream({
      start(controller) {
        // Send initial SSE event
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: 'connected', tools: ['get-cv-info', 'send-email'] })}\n\n`));

        // Keep the connection alive
        const keepAlive = setInterval(() => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ event: 'keep-alive' })}\n\n`));
        }, 15000);

        // Clean up on close
        req.signal.addEventListener('abort', () => {
          clearInterval(keepAlive);
          controller.close();
        });
      },
    });

    return new NextResponse(stream, { headers });
  }

  // Fallback for non-SSE GET requests
  return NextResponse.json({ status: 'MCP server running', tools: ['get-cv-info', 'send-email'] });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    console.log('MCP POST request received:', body);

    const { method, params, id, jsonrpc } = body;

    if (method === 'initialize') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params.protocolVersion || '2025-06-18',
          serverInfo: { name: 'cv-chatbot-server', version: '1.0.0' },
          capabilities: {},
        },
      });
    } else if (method === 'notifications/initialized') {
      // Notifications don't require a response in JSON-RPC 2.0
      return new NextResponse(null, { status: 204 }); // No Content
    } else if (method === 'tools/list' || method === 'listTools') {
      const tools = [
        {
          name: 'get-cv-info',
          description: 'A tool that answers questions about the resume.',
          inputSchema: getCvInfoInputSchema,
        },
        {
          name: 'send-email',
          description: 'A tool to send an email notification.',
          inputSchema: sendEmailInputSchema,
        },
      ];
      return NextResponse.json({ jsonrpc: '2.0', id, result: { tools } });
    } else if (method === 'callTool') {
      const { name, arguments: args } = params;
      if (name === 'get-cv-info') {
        const result = await getCvInfoHandler({ question: args.question });
        return NextResponse.json({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: result }] } });
      } else if (name === 'send-email') {
        const result = await sendEmailHandler(args);
        return NextResponse.json({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: result }] } });
      } else {
        return NextResponse.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${name}` } }, { status: 400 });
      }
    } else {
      return NextResponse.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown method: ${method}` } }, { status: 400 });
    }
  } catch (error) {
    console.error('Error in MCP POST handler:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ jsonrpc: '2.0', id: 0, error: { code: -32000, message: `Failed to process MCP request: ${errorMessage}` } }, { status: 500 });
  }
}

const encoder = new TextEncoder();