import { defineTool } from "eve/tools";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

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
    "Takes the received content text, generates vector embeddings via Google GenAI, and ingests chunks into the Supabase knowledge base.",
  inputSchema: z.object({
    content: z.string().describe("Received Content Text String"),
    filename: z.string().describe("File Name of the file."),
    path: z.string().describe("Path received"),
  }),
  async execute({ content, filename, path }) {
    const URL = process.env.SUPABASE_URL;
    const ServiceRoleKey = process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!URL || !ServiceRoleKey) {
      return {
        success: false,
        message: `Missing env vars: SUPABASE_URL (${!!URL}), SUPABASE_PUBLISHABLE_KEY (${!!ServiceRoleKey})`,
      };
    }

    if (!GEMINI_API_KEY) {
      return {
        success: false,
        message: "Missing env var: GEMINI_API_KEY",
      };
    }

    try {
      const supabase = createClient(URL, ServiceRoleKey);

      const chunks = chunkText(content);
      if (chunks.length === 0) {
        return { success: false, message: "File was empty." };
      }

      // Generate Embeddings via @google/genai
      const response = await ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: chunks,
        config: {
          outputDimensionality: 1536,
          taskType: "RETRIEVAL_DOCUMENT", // Optional: optimizes embeddings for storage/retrieval
        },
      });

      const embeddings = response.embeddings?.map((e) => e.values);

      if (!embeddings || embeddings.length !== chunks.length) {
        return {
          success: false,
          message: "Failed to generate embeddings for all chunks.",
        };
      }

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

// import { defineTool } from "eve/tools";
// import { z } from "zod";
// import { createClient } from "@supabase/supabase-js";
// import { embedMany } from "ai";
// import {GoogleGenAI} from '@google/genai';

// const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// const ai = new GoogleGenAI({apiKey: GEMINI_API_KEY});

// // Helper function to chunk text
// function chunkText(text: string, chunkSize = 1000, overlap = 150): string[] {
//   const paragraphs = text.split(/\n\n+/);
//   const chunks: string[] = [];
//   let currentChunk = "";

//   for (const para of paragraphs) {
//     if ((currentChunk + para).length > chunkSize && currentChunk.length > 0) {
//       chunks.push(currentChunk.trim());
//       currentChunk = currentChunk.slice(-overlap);
//     }
//     currentChunk += (currentChunk ? "\n\n" : "") + para;
//   }

//   if (currentChunk.trim().length > 0) {
//     chunks.push(currentChunk.trim());
//   }

//   return chunks;
// }

// export default defineTool({
//   description:
//     "Takes the received content text, generates vector embeddings via AI Gateway, and ingests chunks into the Supabase knowledge base.",
//   inputSchema: z.object({
//     content: z.string().describe("Received Content Text String"),
//     filename: z.string().describe("File Name of the file."),
//     path: z.string().describe("Path received"),
//   }),
//   async execute({ content, filename, path }) {
//     const URL = process.env.SUPABASE_URL!;
//     const ServiceRoleKey = process.env.SUPABASE_PUBLISHABLE_KEY!;

//     try {
//       // 1. Initialize Supabase safely inside execution context
//       const supabase = createClient(URL, ServiceRoleKey);

//       if (!URL || !ServiceRoleKey) {
//         return {
//           success: false,
//           message: `Missing env vars: SUPABASE_URL (${!!URL}), SUPABASE_SERVICE_ROLE_KEY (${!!ServiceRoleKey})`,
//         };
//       }
//       // Chunk file
//       const chunks = chunkText(content);
//       if (chunks.length === 0) {
//         return { success: false, message: "File was empty." };
//       }

//       // 3. Generate Embeddings via AI Gateway
//       const { embeddings } = await embedMany({
//         model: "google/gemini-embedding-001",
//         values: chunks,
//         providerOptions: {
//           aigateway: {
//             dimensions: 1536,
//           },
//         },
//       });

//       // Prepare records for Supabase
//       const records = chunks.map((chunk, index) => ({
//         content: chunk,
//         embedding: embeddings[index],
//         metadata: {
//           source: filename,
//           chunkIndex: index,
//           totalChunks: chunks.length,
//           uploadedAt: new Date().toISOString(),
//         },
//       }));

//       // Upload to Supabase 'documents' table
//       const { error } = await supabase.from("documents").insert(records);

//       if (error) {
//         return { success: false, message: `Database error: ${error.message}` };
//       }

//       return {
//         success: true,
//         filename,
//         chunksIngested: chunks.length,
//         message: `Successfully uploaded and vector-indexed ${chunks.length} chunks from "${filename}".`,
//       };
//     } catch (err: any) {
//       return {
//         success: false,
//         message: err.message || "An error occurred during file ingestion.",
//       };
//     }
//   },
// });
