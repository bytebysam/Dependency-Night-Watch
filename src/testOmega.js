
import { runAgent } from "@future-agi/omega-sdk";
import { scannerAgent } from "./agents/scannerAgent.js";

const workspace = process.cwd();

console.log("Starting Dependency Night Watch...");
console.log("Running Repository Scanner through Omega...");
console.log("Workspace:", workspace);

try {
    const result = await runAgent(
        scannerAgent,
        [
            "Inspect the repository using the scan_repository tool.",
            `The absolute workspace path is: ${workspace}`,
            "You MUST call scan_repository with this exact argument:",
            JSON.stringify({ workspace }),
            "Report:",
            "1. Total files discovered.",
            "2. Distribution of file extensions.",
            "3. Important project directories.",
            "4. Any scan errors.",
            "Do not modify any files."
        ].join("\n"),
        {
            maxToolCalls: 5
        }
    );

    console.log("\nOMEGA AGENT RESULT");
    console.log("==================");
    console.dir(result, { depth: 5 });

    const scanCalled = result.toolResults?.some(
        item => item.name === "scan_repository"
    );

    if (!scanCalled) {
        throw new Error("Repository scan tool was not executed.");
    }

    console.log("\nOMEGA TOOL EXECUTION VERIFIED");
} catch (error) {
    console.error("\nOMEGA INTEGRATION FAILED");
    console.error(error);
    process.exitCode = 1;
}
