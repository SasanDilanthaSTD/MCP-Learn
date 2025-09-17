export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { mcpCallTool } from "@/lib/mcpHttp";

function extractText(result: any): string {
  try {
    if (Array.isArray(result?.content)) {
      return result.content
        .map((c: any) => (c?.type === "text" ? c.text : JSON.stringify(c)))
        .join("\n")
        .trim();
    }
  } catch {}
  return "";
}

function tryParseEmailCommand(input: string):
  | { recipient: string; subject: string; body: string }
  | null {
  try {
    const obj = JSON.parse(input);
    if (obj && obj.recipient && obj.subject && obj.body) {
      return { recipient: String(obj.recipient), subject: String(obj.subject), body: String(obj.body) };
    }
  } catch {}
  const to = input.match(/send\s+email\s+to\s+([^\s]+@[^\s]+)\b/i)?.[1];
  const subject = input.match(/subject\s*:\s*([^\n]+)$/im)?.[1]?.trim();
  const body = input.match(/body\s*:\s*([\s\S]+)/im)?.[1]?.trim();
  if (to && subject && body) return { recipient: to, subject, body };
  return null;
}

function isGreeting(s: string) { return /^(hi|hello|hey)\b/i.test(s.trim()); }

export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json();
    if (!question) return NextResponse.json({ error: "Question is required" }, { status: 400 });

    const emailArgs = tryParseEmailCommand(question);
    if (emailArgs) {
      const result = await mcpCallTool("send-email", emailArgs);
      const text = extractText(result) || "Email sent.";
      return NextResponse.json({ answer: text });
    }

    const result = await mcpCallTool("get-cv-info", { question });
    let answer = extractText(result);

    if (!answer) {
      answer = isGreeting(question)
        ? "Hi there! 👋 How can I help you with your CV or email today?"
        : "I couldn’t find that in the CV. Ask about skills/experience/education, or send an email JSON with { recipient, subject, body }.";
    }
    return NextResponse.json({ answer });
  } catch (error) {
    console.error("[/api/chat] error:", error);
    const msg = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: `Failed to process request: ${msg}` }, { status: 500 });
  }
}
