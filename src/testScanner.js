import { scanIssues } from "./tools/sonarScanner.js";

const issues = await scanIssues();

console.log("\n===== SONARQUBE SCAN RESULTS =====\n");

for (const issue of issues) {
    console.log(`[${issue.severity}] ${issue.message}`);
    console.log(`File: ${issue.filePath ?? "Not provided by SonarQube"}`);
    console.log(`Line: ${issue.line ?? "Not provided"}`);
    console.log(`Rule: ${issue.rule ?? "Not provided"}`);
    console.log("--------------------------");
}

console.log(`Total issues found: ${issues.length}`);
