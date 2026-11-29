import { createClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import { defineTool } from "eve/tools";
import z from "zod";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

async function embedAndSearchVectorStore(
  queryText: string,
  topK = 5,
  threshold = 0.3,
) {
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

    console.log(`\n🔍 Generating embedding for: "${queryText}"...`);

    try {
      // 1. Embed the query text via @google/genai
      const response = await ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: queryText,
        config: {
          outputDimensionality: 1536,
          taskType: "RETRIEVAL_QUERY",
        },
      });

      const embedding = response.embeddings?.[0]?.values;

      if (!embedding) {
        return {
          success: false,
          message: "Failed to generate query embedding.",
        };
      }

      // 2. Query Supabase using pgvector match function
      const { data: results, error } = await supabase.rpc("match_documents", {
        query_embedding: embedding,
        match_threshold: threshold,
        match_count: topK,
      });

      if (error) {
        console.error("❌ Database query error:", error.message);
        return {
          success: false,
          message: "database query error",
          error,
        };
      }

      if (!results || results.length === 0) {
        console.log("⚠️ No relevant documents found above the threshold.");
        return {
          success: false,
          message: "no result found",
        };
      }

      const formattedResults = results
        .map((item: any, idx: number) => {
          const matchScore = (item.similarity * 100).toFixed(1);
          return `--- [Match ${idx + 1}] (Score: ${matchScore}%) ---
Source: ${item.metadata?.source || "Unknown"}
Content:
${item.content}`;
        })
        .join("\n\n");

      return {
        success: true,
        message: `retrieved answer:\n${formattedResults}`,
        results,
      };
    } catch (err: any) {
      console.error("❌ Error running search:", err.message);
      return {
        success: false,
        message: `${err} something went wrong during embedding`,
      };
    }
  } catch (error) {
    return {
      success: false,
      message: `${error} something went wrong in searchVectorStore`,
    };
  }
}

export default defineTool({
  description:
    "Takes user entered text, generates vector embeddings via Google GenAI, runs a vector search by matching the new embeddings through already saved embeddings in supabase vector database",
  inputSchema: z.object({
    searchTerm: z.string().describe("user entered text"),
  }),
  execute: async ({ searchTerm }) => {
    const cleanTerm = searchTerm.trim();
    if (!cleanTerm) {
      return {
        success: false,
        message: "Search term cannot be empty.",
      };
    }

    const response = await embedAndSearchVectorStore(cleanTerm);
    if (!response.success) {
      return {
        success: false,
        message: response.message || "No results returned.",
      };
    }

    return {
      success: true,
      message: response.message,
    };
  },
});

// import { createClient } from "@supabase/supabase-js";
// import { embed } from "ai";
// import { defineTool } from "eve/tools";
// import z from "zod";

// async function embedAndSearchVectorStore(
//   queryText: string,
//   topK = 5,
//   threshold = 0.3,
// ) {
//   const URL = process.env.SUPABASE_URL!;
//   const ServiceRoleKey = process.env.SUPABASE_PUBLISHABLE_KEY!;

//   try {
//     // 1. Initialize Supabase safely inside execution context
//     const supabase = createClient(URL, ServiceRoleKey);

//     if (!URL || !ServiceRoleKey) {
//       return {
//         success: false,
//         message: `Missing env vars: SUPABASE_URL (${!!URL}), SUPABASE_SERVICE_ROLE_KEY (${!!ServiceRoleKey})`,
//       };
//     }

//     console.log(`\n🔍 Generating embedding for: "${queryText}"...`);

//     try {
//       // 1. Embed the query text
//       const { embedding } = await embed({
//         model: "text-embedding-3-small",
//         value: queryText,
//       });

//       // 2. Query Supabase using pgvector match function
//       const { data: results, error } = await supabase.rpc("match_documents", {
//         query_embedding: embedding,
//         match_threshold: threshold,
//         match_count: topK,
//       });

//       if (error) {
//         console.error("❌ Database query error:", error.message);
//         return {
//           success: false,
//           message: "database query error",
//           error,
//         };
//       }

//       if (!results || results.length === 0) {
//         console.log("⚠️ No relevant documents found above the threshold.");
//         return {
//           success: false,
//           message: "no result found",
//         };
//       }

//       // 3. Display Results
//       // console.log(`\n✅ Found ${results.length} matching result(s):\n`);
//       // results.forEach((item: any, idx: number) => {
//       //   const matchScore = (item.similarity * 100).toFixed(1);
//       //   console.log(`--- [Match ${idx + 1}] (Score: ${matchScore}%) ---`);
//       //   console.log(`Source: ${item.metadata?.source || "Unknown"}`);
//       //   console.log(`Content:\n${item.content}\n`);
//       // });

//       // return {
//       //   success: true,
//       //   message: `retrieved answer : ${results.forEach(
//       //     (item: any, idx: number) => {
//       //       const matchScore = (item.similarity * 100).toFixed(1);
//       //       `--- [Match ${idx + 1}] (Score: ${matchScore}%) ---
//       //       Source: ${item.metadata?.source || "Unknown"}
//       //       Content:\n${item.content}\n`;
//       //     },
//       //   )}`,
//       // };

//       // ✅ CORRECT: map returns an array of strings, join combines them
//       const formattedResults = results
//         .map((item: any, idx: number) => {
//           const matchScore = (item.similarity * 100).toFixed(1);
//           return `--- [Match ${idx + 1}] (Score: ${matchScore}%) ---
// Source: ${item.metadata?.source || "Unknown"}
// Content:
// ${item.content}`;
//         })
//         .join("\n\n");

//       return {
//         success: true,
//         message: `retrieved answer:\n${formattedResults}`,
//         results, // Returning raw data too can be useful for the agent!
//       };
//     } catch (err: any) {
//       console.error("❌ Error running search:", err.message);
//       return {
//         success: false,
//         message: `${err} something went wrong during embedding`,
//       };
//     }
//   } catch (error) {
//     return {
//       success: false,
//       message: `${error} something went wrong in searchVectorStore`,
//     };
//   }
// }

// export default defineTool({
//   description:
//     "Takes user entered text, generates vector embeddings via AI Gateway, runs a vector search by matching the new embeddings through already saved embeddings in supabase vector database",
//   inputSchema: z.object({
//     searchTerm: z.string().describe("user entered text"),
//   }),
//   // execute: async ({ searchTerm }) => {
//   //   if (searchTerm.trim()) {
//   //     const response = await embedAndSearchVectorStore(searchTerm.trim());
//   //     if (response.success == false) {
//   //       return {
//   //         success: false,
//   //         message: "no text returned",
//   //       };
//   //     }
//   //     return {
//   //       success: true,
//   //       message: response?.message,
//   //     };
//   //   }
//   // },
//   execute: async ({ searchTerm }) => {
//     const cleanTerm = searchTerm.trim();
//     if (!cleanTerm) {
//       return {
//         success: false,
//         message: "Search term cannot be empty.",
//       };
//     }

//     const response = await embedAndSearchVectorStore(cleanTerm);
//     if (!response.success) {
//       return {
//         success: false,
//         message: response.message || "No results returned.",
//       };
//     }

//     return {
//       success: true,
//       message: response.message,
//     };
//   },
// });
