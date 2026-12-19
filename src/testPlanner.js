import { scanIssues } from "./tools/sonarScanner.js";
import { prioritizeIssues } from "./agents/planner.js";

async function main() {
    const issues = await scanIssues();
    const prioritized = prioritizeIssues(issues);

    console.log("\n====== DEPENDENCY NIGHT WATCH ======\n");
    console.log(`Issues discovered: ${issues.length}`);
    console.log("Priority plan:\n");

    prioritized.forEach((issue, index) => {
        console.log(`${index + 1}. [${issue.priority}] Score: ${issue.priorityScore}`);
        console.log(`   Severity: ${issue.severity}`);
        console.log(`   Message: ${issue.message}`);
        console.log(`   File: ${issue.filePath ?? "Unknown"}`);
        console.log(`   Line: ${issue.line ?? "Unknown"}`);
        console.log(`   Rule: ${issue.rule ?? "Unknown"}\n`);
    });

    console.log("Priority planning completed.");
}

main().catch(error => {
    console.error("Priority planning failed:", error.message);
    process.exitCode = 1;
});
