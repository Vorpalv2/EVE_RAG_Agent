import { defineTool } from "eve/tools";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { embedMany } from "ai";

// Helper function to chunk text
function chunkText(text: string, chunkSize = 1000, overlap = 150): string[] {
  const paragraphs = text.split(/\n\n+/);
  const chunks: string[] = [];
  let currentChunk = "";

  for (const para of paragraphs) {
    if ((currentChunk + para).length > chunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.trim());
      currentChunk = currentChunk.slice(-overlap);
    }
    currentChunk += (currentChunk ? "\n\n" : "") + para;
  }

  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

export default defineTool({
  description:
    "Takes the received content text, generates vector embeddings via AI Gateway, and ingests chunks into the Supabase knowledge base.",
  inputSchema: z.object({
    content: z.string().describe("Received Content Text String"),
    filename: z.string().describe("File Name of the file."),
    path: z.string().describe("Path received"),
  }),
  async execute({ content, filename, path }) {
    const URL = process.env.SUPABASE_URL!;
    const ServiceRoleKey = process.env.SUPABASE_PUBLISHABLE_KEY!;

    try {
      // 1. Initialize Supabase safely inside execution context
      const supabase = createClient(URL, ServiceRoleKey);

      if (!URL || !ServiceRoleKey) {
        return {
          success: false,
          message: `Missing env vars: SUPABASE_URL (${!!URL}), SUPABASE_SERVICE_ROLE_KEY (${!!ServiceRoleKey})`,
        };
      }

      // 2. Initialize Vercel AI Gateway OpenAI provider
      // const gatewayOpenAI = createOpenAI({
      //   baseURL: 'https://ai-gateway.vercel.sh/v1',
      //   apiKey: process.env.AI_GATEWAY_TOKEN,
      // });

      // const resolvedPath = path.resolve(filePath);

      // console.log(resolvedPath, "path llm is trying to read");

      // if (!fs.existsSync(resolvedPath)) {
      //   return {
      //     success: false,
      //     message: `File not found at path: ${filePath}`,
      //   };
      // }

      // Read file content
      // const rawText = fs.readFileSync(resolvedPath, "utf-8");
      // const filename = path.basename(resolvedPath);

      // Chunk file
      const chunks = chunkText(content);
      if (chunks.length === 0) {
        return { success: false, message: "File was empty." };
      }

      // 3. Generate Embeddings via AI Gateway
      const { embeddings } = await embedMany({
        model: "openai/text-embedding-3-small",
        values: chunks,
      });

      // Prepare records for Supabase
      const records = chunks.map((chunk, index) => ({
        content: chunk,
        embedding: embeddings[index],
        metadata: {
          source: filename,
          chunkIndex: index,
          totalChunks: chunks.length,
          uploadedAt: new Date().toISOString(),
        },
      }));

      // Upload to Supabase 'documents' table
      const { error } = await supabase.from("documents").insert(records);

      if (error) {
        return { success: false, message: `Database error: ${error.message}` };
      }

      return {
        success: true,
        filename,
        chunksIngested: chunks.length,
        message: `Successfully uploaded and vector-indexed ${chunks.length} chunks from "${filename}".`,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err.message || "An error occurred during file ingestion.",
      };
    }
  },
});
