// lib/tools.ts
import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { OllamaEmbeddings, ChatOllama } from '@langchain/ollama';
import { MemoryVectorStore } from 'langchain/vectorstores/memory';
import nodemailer from 'nodemailer';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { RunnablePassthrough, RunnableSequence } from '@langchain/core/runnables';
import { StringOutputParser } from '@langchain/core/output_parsers';
import fs from 'node:fs/promises';
import path from 'node:path';

let vectorStore: MemoryVectorStore | null = null;
let cvIndexed = false;
let embeddingsError: string | null = null;

const CV_PATH = process.env.CV_PATH
  ? path.resolve(process.env.CV_PATH)
  : path.resolve(process.cwd(), 'data', 'my-cv.pdf');

const EMBEDDINGS_MODEL = process.env.EMBEDDINGS_MODEL || 'nomic-embed-text';

async function fileExists(p: string) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function getVectorStore() {
  if (vectorStore) return vectorStore;

  try {
    const embeddings = new OllamaEmbeddings({
      model: EMBEDDINGS_MODEL,
      baseUrl: 'http://localhost:11434',
    });

    // sanity check the model really supports embeddings
    await embeddings.embedQuery('ping');

    vectorStore = new MemoryVectorStore(embeddings);

    if (await fileExists(CV_PATH)) {
      const loader = new PDFLoader(CV_PATH);
      const docs = await loader.load();
      const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 500, chunkOverlap: 50 });
      const splitDocs = await splitter.splitDocuments(docs);
      await vectorStore.addDocuments(splitDocs);
      cvIndexed = true;
    } else {
      cvIndexed = false;
    }

    return vectorStore;
  } catch (e: any) {
    embeddingsError = e?.message || String(e);
    vectorStore = null;
    return null;
  }
}

export const getCvInfoHandler = async ({ question }: { question: string }) => {
  const store = await getVectorStore();

  if (embeddingsError) {
    return `Embedding model error: ${embeddingsError}. Set EMBEDDINGS_MODEL to a supported Ollama embedding model (e.g., "nomic-embed-text", "all-minilm:33m", or "mxbai-embed-large") and ensure it’s pulled.`;
  }
  if (!store) {
    return 'Embeddings are unavailable right now. Please check your embedding model and try again.';
  }
  if (!cvIndexed) {
    return `I don’t have a CV loaded yet. Add a PDF at: ${CV_PATH} (or set CV_PATH in .env.local) and ask again.`;
  }

  const retriever = store.asRetriever();
  const promptTemplate = ChatPromptTemplate.fromMessages([
    ['system', 'You are a chatbot that answers questions about a resume. Use the provided context to answer the user’s question. If you do not know the answer, say you do not have enough information.'],
    ['user', 'Context: {context}\nQuestion: {question}'],
  ]);

  const model = new ChatOllama({ model: 'gemma3n', baseUrl: 'http://localhost:11434' });
  const outputParser = new StringOutputParser();

  const chain = RunnableSequence.from([
    { context: retriever.pipe((docs: any[]) => docs.map(d => d.pageContent).join('\n')), question: new RunnablePassthrough() },
    promptTemplate,
    model,
    outputParser,
  ]);

  return await chain.invoke(question);
};

// email tool unchanged
export const sendEmailHandler = async ({ recipient, subject, body }: { recipient: string; subject: string; body: string }) => {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  await transporter.sendMail({ from: process.env.EMAIL_USER, to: recipient, subject, html: body });
  return 'Email sent successfully.';
};
