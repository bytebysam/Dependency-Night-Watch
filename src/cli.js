import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { analyzeRepository } from "./core/debtAnalyzer.js";
import { prioritizeIssues } from "./core/prioritizer.js";
import { previewFixes, applyFixes } from "./core/fixEngine.js";

const target = process.argv[2];
const shouldApply = process.argv.includes("--apply");

if (!target) {
    console.error("Usage: node src/cli.js <repository-path> [--apply]");
    process.exit(1);
}

const root = path.resolve(target);

console.log("\nTECH DEBT NIGHT CREW");
console.log("====================");
console.log("Repository:", root);
console.log("Mode:", shouldApply ? "APPLY" : "PREVIEW");

let report = await analyzeRepository(root);
let issues = prioritizeIssues(report.issues);

console.log("\nANALYSIS COMPLETE");
console.log("Files scanned:", report.filesScanned);
console.log("Issues found:", issues.length);

console.log("\nPRIORITIZED ISSUES");

for (const issue of issues) {
    console.log(
        `[${issue.priority}] ${issue.file}:${issue.line} - ${issue.message}`
    );
}

const proposals = await previewFixes(root, issues);

console.log("\nFIX PROPOSALS");
console.log("-------------");

if (proposals.length === 0) {
    console.log("No automatic fixes available.");
}

for (const proposal of proposals) {
    console.log(`\n${proposal.status}: ${proposal.file}:${proposal.line}`);
    console.log(proposal.description);

    if (proposal.status === "PROPOSED") {
        console.log("Before:", proposal.before);
        console.log("After: ", proposal.after || "[line removed]");
    }
}

let appliedFixes = [];

if (shouldApply) {
    appliedFixes = await applyFixes(root, proposals);

    console.log("\nAPPLIED FIXES");

    if (appliedFixes.length === 0) {
        console.log("No eligible fixes were applied.");
    }

    for (const item of appliedFixes) {
        console.log(`${item.file}: ${item.fixesApplied} fix(es)`);
    }

    console.log("\nRe-scanning repository...");
    report = await analyzeRepository(root);
    issues = prioritizeIssues(report.issues);
}

const finalReport = {
    ...report,
    issues,
    fixMode: shouldApply ? "APPLY" : "PREVIEW",
    proposedFixes: proposals,
    appliedFixes
};

await mkdir("reports", { recursive: true });

const filename = `debt-report-${Date.now()}.json`;

await writeFile(
    path.join("reports", filename),
    JSON.stringify(finalReport, null, 2)
);

console.log("\nFINAL SUMMARY");
console.log("Files scanned:", report.filesScanned);
console.log("Remaining issues:", issues.length);
console.log("Fixes applied:", appliedFixes.length);
console.log("Report saved:", `reports/${filename}`);
