import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { OllamaEmbeddings } from '@langchain/ollama';
import { MemoryVectorStore } from 'langchain/vectorstores/memory';
import nodemailer from 'nodemailer';
import { BaseLLM } from '@langchain/core/language_models/llms';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RunnableSequence } from '@langchain/core/runnables';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { ChatOllama } from '@langchain/ollama';

// A simple in-memory cache for the vector store
let vectorStore: MemoryVectorStore | null = null;

async function getVectorStore() {
  if (vectorStore) {
    return vectorStore;
  }
  
  console.log('Creating new vector store...');
  const pdfLoader = new PDFLoader('./data/my-cv.pdf');
  const docs = await pdfLoader.load();
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,
    chunkOverlap: 50,
  });
  const splitDocs = await splitter.splitDocuments(docs);
  const embeddings = new OllamaEmbeddings({
    model: 'gemma3n',
    baseUrl: 'http://localhost:11434',
  });
  
  vectorStore = new MemoryVectorStore(embeddings);
  await vectorStore.addDocuments(splitDocs);
  
  return vectorStore;
}

/**
 * Tool to answer questions about a user's CV using RAG.
 */
export async function getCvInfo(question: string): Promise<string> {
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
      question: (input: string) => input, // Pass through the question
    },
    promptTemplate,
    model,
    outputParser,
  ]);
  
  return await chain.invoke(question);
}

/**
 * Tool to send an email notification.
 */
export async function sendEmail(recipient: string, subject: string, body: string): Promise<string> {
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
    return 'Email sent successfully.';
  } catch (error) {
    console.error('Failed to send email:', error);
    return `Failed to send email: ${error instanceof Error ? error.message : String(error)}`;
  }
}