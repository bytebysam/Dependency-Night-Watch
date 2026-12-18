
import { scanIssues } from "./tools/sonarScanner.js";
import { prioritizeIssues } from "./agents/planner.js";

async function main() {
    const issues = await scanIssues();
    const prioritized = prioritizeIssues(issues);

    console.log("\n====== TECH DEBT NIGHT CREW ======\n");
    console.log(`Issues discovered: ${issues.length}\n`);

    prioritized.forEach((issue, index) => {
        console.log(`${index + 1}. ${issue.severity}`);
        console.log(`   ${issue.message}`);
        console.log(`   File: ${issue.file}\n`);
    });

    console.log("Priority planning completed.");
}

main().catch(console.error);
