import {
    NextRequest,
    NextResponse
} from 'next/server';
import {
    getCvInfo,
    sendEmail
} from '@/lib/tools';

// This is a simplified MCP-like protocol.
// A real MCP server would have a more complex spec, but this demonstrates the concept.
const availableTools = {
    get_cv_info: {
        description: 'A tool to answer questions about a resume.',
        parameters: {
            type: 'object',
            properties: {
                question: {
                    type: 'string',
                    description: 'The question to ask about the CV.'
                }
            },
            required: ['question'],
        },
    },
    send_email: {
        description: 'A tool to send an email notification.',
        parameters: {
            type: 'object',
            properties: {
                recipient: {
                    type: 'string',
                    description: 'The email address of the recipient.'
                },
                subject: {
                    type: 'string',
                    description: 'The subject line of the email.'
                },
                body: {
                    type: 'string',
                    description: 'The body of the email.'
                }
            },
            required: ['recipient', 'subject', 'body'],
        },
    },
};

export async function POST(req: NextRequest) {
    try {
        const { action, payload } = await req.json();

        if (action === 'list_tools') {
            // The LLM "client" requests a list of available tools.
            return NextResponse.json(availableTools);
        }

        if (action === 'call_tool' && payload?.tool_name) {
            const { tool_name, args } = payload;

            switch (tool_name) {
                case 'get_cv_info':
                    if (!args.question) {
                        return NextResponse.json({ error: 'Missing required argument: question' }, { status: 400 });
                    }
                    const cvResult = await getCvInfo(args.question);
                    return NextResponse.json({ result: cvResult });

                case 'send_email':
                    if (!args.recipient || !args.subject || !args.body) {
                        return NextResponse.json({ error: 'Missing required arguments: recipient, subject, or body' }, { status: 400 });
                    }
                    const emailResult = await sendEmail(args.recipient, args.subject, args.body);
                    return NextResponse.json({ result: emailResult });

                default:
                    return NextResponse.json({ error: `Unknown tool: ${tool_name}` }, { status: 400 });
            }
        }

        return NextResponse.json({ error: 'Invalid MCP request format' }, { status: 400 });
    } catch (error) {
        console.error('Error in MCP API:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}