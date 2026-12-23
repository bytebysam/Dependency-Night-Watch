import { agent, tool } from "@future-agi/omega-sdk";
import path from "node:path";
import { scanRepository } from "../tools/repositoryScanner.js";

export const repositoryScanTool = tool({
    name: "scan_repository",
    description: "Scans a repository and returns a compact project summary.",

    inputSchema: {
        type: "object",
        properties: {
            workspace: {
                type: "string",
                description: "Absolute repository path."
            }
        },
        required: ["workspace"],
        additionalProperties: false
    },

    annotations: {
        readOnly: true
    },

    execute: async ({ workspace }) => {
        if (!path.isAbsolute(workspace)) {
            throw new Error("Workspace must be an absolute path.");
        }

        const result = await scanRepository(workspace);

        const directories = [
            ...new Set(
                result.files.map(file => file.path.split(/[\\/]/)[0])
            )
        ].slice(0, 10);

        return {
            totalFiles: result.totalFiles,
            extensionCounts: result.extensionCounts,
            importantDirectories: directories,
            errors: result.errors.slice(0, 5)
        };
    }
});

export const scannerAgent = agent({
    name: "Repository Scanner",
    id: "repository-scanner",
    description: "Provides a quick overview of a code repository.",

    model: "groq:openai/gpt-oss-120b",

    instructions: `
You are the Repository Scanner for Dependency Night Watch.

1. Call scan_repository.
2. Report the total files discovered.
3. Summarise file extensions.
4. List important directories.
5. Mention any scan errors.

Use only the tool results.
Never modify repository files.
Never invent information.
`,

    tools: [repositoryScanTool]
});