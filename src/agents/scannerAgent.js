import { agent, tool } from "@future-agi/omega-sdk";
import { scanRepository } from "../tools/repositoryScanner.js";

export const repositoryScanTool = tool({
    name: "scan_repository",
    description: "Read-only scan of the project repository. Returns file paths, extensions, sizes, and scan errors.",
    execute: async () => {
        return await scanRepository(process.cwd());
    }
});

export const scannerAgent = agent({
    name: "Repository Scanner",
    id: "repository-scanner",
    description: "Inspects a code repository and reports its structure.",
    instructions: `
You are the Repository Scanner for Tech Debt Night Crew.

Your responsibility is to inspect the repository using the scan_repository tool.

Report:
1. Total files discovered.
2. Distribution of file extensions.
3. Important project directories.
4. Any scan errors.

Do not modify, create, or delete files.
Do not invent scan results. Only report information returned by the tool.
`,
    tools: [repositoryScanTool]
});
