import { defineTool } from "eve/tools";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";

export default defineTool({
  description:
    "Reads a local file from disk given a file path pasted by the user and returns its text content.",
  inputSchema: z.object({
    filePath: z
      .string()
      .describe("The absolute or relative path to the local file to read."),
    maxCharacters: z
      .number()
      .optional()
      .default(50000)
      .describe(
        "Optional character cap to prevent overflowing context limits on huge files.",
      ),
  }),
  async execute({ filePath, maxCharacters }) {
    try {
      // 1. Clean quote characters if pasted directly from terminal (e.g. 'path/file.txt' or "path/file.txt")
      const cleanedPath = filePath.trim().replace(/^['"]|['"]$/g, "");

      // 2. Resolve to absolute path
      const resolvedPath = path.resolve(cleanedPath);

      // 3. Verify existence
      if (!fs.existsSync(resolvedPath)) {
        return {
          success: false,
          error: `File not found at path: ${cleanedPath} (resolved: ${resolvedPath})`,
        };
      }

      // 4. Verify it is a file and not a directory
      const stats = fs.statSync(resolvedPath);
      if (stats.isDirectory()) {
        return {
          success: false,
          error: `The path ${cleanedPath} is a directory, not a file.`,
        };
      }

      // 5. Read content
      const rawContent = fs.readFileSync(resolvedPath, "utf-8");
      const filename = path.basename(resolvedPath);
      const isTruncated = rawContent.length > maxCharacters;
      const content = isTruncated
        ? rawContent.slice(0, maxCharacters) +
          "\n\n...[Content truncated due to length]"
        : rawContent;

      return {
        success: true,
        filename,
        path: resolvedPath,
        sizeBytes: stats.size,
        totalCharacters: rawContent.length,
        isTruncated,
        content,
      };
    } catch (err: any) {
      return {
        success: false,
        error:
          err.message || "An unexpected error occurred while reading the file.",
      };
    }
  },
});
