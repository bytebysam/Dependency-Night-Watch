import "dotenv/config";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { runNightWatchDryRun } from "./workflows/dryRun.js";

const args = process.argv.slice(2);
const execute = args.includes("--execute");
const target = args.find(arg => !arg.startsWith("--"));

if (!target) {
    console.error(
        "Usage: npm run nightwatch -- <repository-path> [--execute]"
    );
    process.exit(1);
}

const workspace = path.resolve(target);
const runId = `nightwatch-${Date.now()}-${randomUUID().slice(0, 8)}`;

console.log("\nDEPENDENCY NIGHT WATCH");
console.log("======================");
console.log("Target:", workspace);
console.log("Run ID:", runId);
console.log("Mode:", execute ? "EXECUTION" : "DRY RUN");

try {
    if (!execute) {
        const { report, reportPath } = await runNightWatchDryRun({
            workspace,
            runId
        });

        console.log("\nSONARQUBE ANALYSIS COMPLETED");
        console.log("Findings:", report.totalIssues);

        for (const issue of report.prioritizedIssues) {
            console.log(
                `[${issue.priority}] ${issue.severity} ${issue.filePath}:${issue.line} - ${issue.rule}`
            );
        }

        console.log("\nReport:", reportPath);
        console.log("Tirion was not launched.");
        console.log("Target repository was not modified.");
    } else {
        const { createNightWatchWorkflow } = await import(
            "./workflows/nightWatch.js"
        );

        const workflow = createNightWatchWorkflow({
            workspace,
            maxIssues: 20
        });

        await workflow.run(runId);

        console.log("\nWORKFLOW COMPLETED");
        console.log("Run ID:", runId);
    }
} catch (error) {
    console.error("\nWORKFLOW FAILED");
    console.error(error.message);
    console.error("Run ID:", runId);
    process.exitCode = 1;
}
