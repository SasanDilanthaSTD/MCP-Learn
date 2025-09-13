import { NextRequest, NextResponse } from 'next/server';
import { ChatOllama } from '@langchain/ollama';
import { createReactAgent } from 'langchain/agents';
import { pull } from 'langchain/hub';
import { tool, Tool } from '@langchain/core/tools';
import { BasePromptTemplate } from '@langchain/core/prompts';
import { getMcpClient } from '@/lib/mcpClient';
import { AgentRunnableSequence } from 'langchain/agents';
import { AgentAction, AgentFinish, AgentStep } from '@langchain/core/agents';


import { z } from "zod";

interface MCPTool {
  id: string;
  description: { text: string };
  schema: any;
}

// initialize chat ollama object
const llm = new ChatOllama({
  model: "gemma3n",
  baseUrl: 'http://localhost:11434',
  temperature: 0.0,
});

function jsonSchemaToZod(inputSchema: { type: "object"; properties?: z.objectOutputType<{}, z.ZodTypeAny, "passthrough"> | undefined; required?: string[] | undefined; } & { [k: string]: unknown; }): any {
  throw new Error("Function not implemented.");
}
let agentExecutor: AgentRunnableSequence<{ steps: AgentStep[] }, AgentAction | AgentFinish>;
let initialized = false;

async function initializeAgent() {
  if (initialized) return agentExecutor;

  try {
    console.log('Initializing MCP client...');
    const mcpClient = await getMcpClient();
    console.log('MCP client initialized successfully');

    console.log('Fetching available tools...');
    const rawTools = await mcpClient?.listTools();
    console.log('Raw tools fetched from MCP server:', rawTools);
    rawTools?.tools.forEach((tool) => {
      console.log(`- Tool Name: ${tool.name}`);
      console.log(`  Description: ${tool.description || 'No description provided'}`);
      console.log(`  Schema: ${JSON.stringify(tool.inputSchema)}`);
    });
    // const availableTools: MCPTool[] = Array.isArray(rawTools)
    //   ? rawTools.map((tool) => ({
    //     id: tool.name,
    //     description: { text: tool.description || '' },
    //     schema: tool.inputSchema,
    //   }))
    //   : [];
    // console.log('Discovered tools from MCP server:', availableTools);

    // const tools = availableTools.map((tool: MCPTool) => {
    //   return new (class extends Tool {
    //     name = tool.id;
    //     description = tool.description.text;
    //     schema = tool.schema;
    //     async _call(arg: string): Promise<string> {
    //       try {
    //         console.log(`Calling MCP tool ${this.name} with args:`, arg);
    //         const result = await mcpClient?.callTool({
    //           name: this.name,
    //           arguments: JSON.parse(arg),
    //           schema: this.schema,
    //         });
    //         console.log(`Tool ${this.name} result:`, result);
    //         return JSON.stringify(result);
    //       } catch (error) {
    //         console.error(`Error calling MCP tool ${this.name}:`, error);
    //         return JSON.stringify({
    //           error: `Tool call failed: ${error instanceof Error ? error.message : String(error)}`,
    //         });
    //       }
    //     }
    //   })();
    // });


    const langchainTools = rawTools.tools.map((mcpTool) => {
      return tool(async (input) => input, {
        name: mcpTool.name,
        description: mcpTool.description || "No description provided",
        schema: jsonSchemaToZod(mcpTool.inputSchema),
      })
    });

    // console.log('Initializing ChatOllama model...');
    // const model = new ChatOllama({ model: 'gemma2:9b', temperature: 0 });
    console.log('Pulling ReAct prompt...');
    const prompt = await pull<BasePromptTemplate>('hwchase17/react');
    console.log('Prompt pulled successfully');

    console.log('Creating ReAct agent...');
    agentExecutor = await createReactAgent({
      llm: llm,
      tools: langchainTools as Tool[],
      prompt,
    });
    console.log('Agent initialized successfully');

    initialized = true;
    return agentExecutor;
  } catch (error) {
    console.error('Failed to initialize agent:', error);
    throw new Error(`Agent initialization failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json();
    console.log('Received question:', question);

    if (!question) {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 });
    }

    console.log('Initializing agent...');
    const agent = await initializeAgent();
    console.log('Invoking agent with input:', question);
    const result = await agent.invoke({ input: question } as any);
    console.log('Agent result:', result);

    // --- Fallback handling ---
    let answer: string | null = null;

    if (result && typeof result === 'object' && 'output' in result) {
      answer = typeof result.output === 'string' ? result.output : null;
    }

    // If nothing useful came back, default to a friendly response
    if (!answer || answer.trim() === '' || answer === '[]') {
      if (/^(hi|hello|hey)\b/i.test(question)) {
        answer = "Hi there! 👋 How can I help you with your CV or email today?";
      } else {
        answer = "I didn’t quite catch that. Do you want me to check something in your CV or send an email?";
      }
    }

    return NextResponse.json({ answer });
  } catch (error) {
    console.error('Error in /api/chat POST:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: `Failed to process request: ${errorMessage}` }, { status: 500 });
  }
}