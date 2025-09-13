// lib/tools.ts

import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { OllamaEmbeddings } from '@langchain/ollama';
import { MemoryVectorStore } from 'langchain/vectorstores/memory';
import nodemailer from 'nodemailer';
import { ChatOllama } from '@langchain/ollama';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { RunnablePassthrough, RunnableSequence } from '@langchain/core/runnables';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { z } from 'zod';

// RAG tool logic (same as before)
let vectorStore: MemoryVectorStore | null = null;

async function getVectorStore() {
  if (vectorStore) return vectorStore;
  
  const pdfLoader = new PDFLoader('./data/my-cv.pdf');
  const docs = await pdfLoader.load();
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,
    chunkOverlap: 50,
  });
  const splitDocs = await splitter.splitDocuments(docs);
  const embeddings = new OllamaEmbeddings({ model: 'gemma3n', baseUrl: 'http://localhost:11434' });
  
  vectorStore = new MemoryVectorStore(embeddings);
  await vectorStore.addDocuments(splitDocs);
  
  return vectorStore;
}

export const getCvInfoHandler = async ({ question }: { question: string }) => {
  const store = await getVectorStore();
  const retriever = store.asRetriever();
  const promptTemplate = ChatPromptTemplate.fromMessages([
    ['system', 'You are a chatbot that answers questions about a resume. Use the provided context to answer the user’s question. If you do not know the answer, state that you do not have enough information.'],
    ['user', 'Context: {context}\nQuestion: {question}'],
  ]);

  const model = new ChatOllama({ model: 'gemma3n' });
  const outputParser = new StringOutputParser();

  const chain = RunnableSequence.from([
    {
      context: retriever.pipe(docs => docs.map(doc => doc.pageContent).join('\n')),
      question: new RunnablePassthrough(),
    },
    promptTemplate,
    model,
    outputParser,
  ]);
  
  const result = await chain.invoke(question);
  return result;
};

// Email tool logic
export const sendEmailHandler = async ({ recipient, subject, body }: { recipient: string, subject: string, body: string }) => {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: recipient,
    subject: subject,
    html: body,
  };

  try {
    await transporter.sendMail(mailOptions);
    return  'Email sent successfully.';
  } catch (error) {
    console.error('Failed to send email:', error);
    throw new Error(`Failed to send email: ${error instanceof Error ? error.message : String(error)}`);
  }
};

// Schemas for input validation (recommended by MCP)
export const getCvInfoInputSchema = {
  question: z.string().describe('The question to ask about the CV.'),
};

export const sendEmailInputSchema = {
  recipient: z.string().email().describe('The email address of the recipient.'),
  subject: z.string().describe('The subject line of the email.'),
  body: z.string().describe('The body of the email.'),
};