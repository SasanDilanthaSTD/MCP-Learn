// app/api/chat/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { ChatOllama } from '@langchain/ollama';
import { AgentExecutor, createReactAgent } from 'langchain/agents';
import { TavilySearchResponse } from "@langchain/tavily";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { Tool } from "@langchain/core/tools";
import { BasePromptTemplate } from '@langchain/core/prompts';
import { pull } from "langchain/hub";

// A LangChain tool that wraps the MCP server.
class MCPTool extends Tool {
  name: string;
  description: string;
  constructor(name: string, description: string) {
    super();
    this.name = name;
    this.description = description;
  }
  async _call(arg: string): Promise<string> {
    const parsedArgs = JSON.parse(arg);
    const response = await fetch('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'call_tool',
        payload: {
          tool_name: this.name,
          args: parsedArgs,
        },
      }),
    });

    const result = await response.json();
    if (response.ok) {
      return JSON.stringify(result.result);
    } else {
      throw new Error(result.error || 'MCP tool call failed');
    }
  }
}

let agentExecutor: AgentExecutor;

// Initialize the agent with the MCP tools.
async function initializeAgent() {
  if (agentExecutor) return agentExecutor;

  // The LLM that will do the reasoning.
  const model = new ChatOllama({ model: 'gemma3n', temperature: 0 });

  // Dynamically get the tools from the MCP server.
  const response = await fetch('http://localhost:3000/api/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'list_tools' }),
  });
  const toolsData = await response.json();
  
  const tools = Object.entries(toolsData).map(([name, toolInfo]: any) => {
    return new MCPTool(name, toolInfo.description);
  });
  
  const prompt = await pull<BasePromptTemplate>("hwchase17/react");
  
  const agentRunnable = await createReactAgent({
    llm: model,
    tools,
    prompt,
  });

  agentExecutor = AgentExecutor.fromAgentAndTools({
    agent: agentRunnable,
    tools,
  });
  
  return agentExecutor;
}

export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json();

    if (!question) {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 });
    }
    
    const agent = await initializeAgent();
    
    // The agent will decide whether to call a tool or respond directly.
    const result = await agent.invoke({
      input: question,
    });

    return NextResponse.json({ answer: result.output });
  } catch (error) {
    console.error('Error in agent execution:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}