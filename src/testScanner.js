import { scanIssues } from "./tools/sonarScanner.js";

const issues = await scanIssues();

console.log("\n===== SCAN RESULTS =====\n");

for (const issue of issues) {
  console.log(`[${issue.severity}] ${issue.message}`);
  console.log(`File: ${issue.file}`);
  console.log("--------------------------");
}

console.log(`Total issues found: ${issues.length}`);
