import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { analyzeRepository } from "./core/debtAnalyzer.js";
import { prioritizeIssues } from "./core/prioritizer.js";
import { previewFixes, applyFixes } from "./core/fixEngine.js";

export async function runCli({
    args = process.argv.slice(2),
    cwd = process.cwd(),
    analyze = analyzeRepository,
    prioritize = prioritizeIssues,
    preview = previewFixes,
    apply = applyFixes,
    log = console.log,
    error = console.error,
    now = Date.now,
    makeDirectory = mkdir,
    saveFile = writeFile
} = {}) {
    const target = args[0];
    const shouldApply = args.includes("--apply");

    if (!target) {
        error("Usage: node src/cli.js <repository-path> [--apply]");
        return 1;
    }

    const root = path.resolve(cwd, target);

    log("\nTECH DEBT NIGHT CREW");
    log("====================");
    log("Repository:", root);
    log("Mode:", shouldApply ? "APPLY" : "PREVIEW");

    let report = await analyze(root);
    let issues = prioritize(report.issues);

    log("\nANALYSIS COMPLETE");
    log("Files scanned:", report.filesScanned);
    log("Issues found:", issues.length);
    log("\nPRIORITIZED ISSUES");

    for (const issue of issues) {
        log(`[${issue.priority}] ${issue.file}:${issue.line} - ${issue.message}`);
    }

    const proposals = await preview(root, issues);

    log("\nFIX PROPOSALS");
    log("-------------");

    if (proposals.length === 0) {
        log("No automatic fixes available.");
    }

    for (const proposal of proposals) {
        log(`\n${proposal.status}: ${proposal.file}:${proposal.line}`);
        log(proposal.description);

        if (proposal.status === "PROPOSED") {
            log("Before:", proposal.before);
            log("After: ", proposal.after || "[line removed]");
        }
    }

    let appliedFixes = [];

    if (shouldApply) {
        appliedFixes = await apply(root, proposals);

        log("\nAPPLIED FIXES");

        if (appliedFixes.length === 0) {
            log("No eligible fixes were applied.");
        }

        for (const item of appliedFixes) {
            log(`${item.file}: ${item.fixesApplied} fix(es)`);
        }

        log("\nRe-scanning repository...");
        report = await analyze(root);
        issues = prioritize(report.issues);
    }

    const finalReport = {
        ...report,
        issues,
        fixMode: shouldApply ? "APPLY" : "PREVIEW",
        proposedFixes: proposals,
        appliedFixes
    };

    await makeDirectory(path.resolve(cwd, "reports"), {
        recursive: true
    });

    const filename = `debt-report-${now()}.json`;
    const reportPath = path.resolve(cwd, "reports", filename);

    await saveFile(
        reportPath,
        JSON.stringify(finalReport, null, 2)
    );

    log("\nFINAL SUMMARY");
    log("Files scanned:", report.filesScanned);
    log("Remaining issues:", issues.length);
    log("Fixes applied:", appliedFixes.length);
    log("Report saved:", path.relative(cwd, reportPath));

    return 0;
}

const isDirectExecution =
    process.argv[1] &&
    import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
    try {
        process.exitCode = await runCli();
    } catch (err) {
        console.error("CLI FAILED:", err.message);
        process.exitCode = 1;
    }
}
