import path from "node:path";
import { mkdir, writeFile, stat } from "node:fs/promises";

import { scanIssues } from "../tools/sonarScanner.js";
import { prioritizeIssues } from "../agents/planner.js";

export async function runNightWatchDryRun({
    workspace,
    runId,
    scan = scanIssues,
    planner = prioritizeIssues,
    reportDirectory = "reports"
}) {
    if (!workspace || !runId) {
        throw new Error("A workspace and run ID are required.");
    }

    const workspacePath = path.resolve(workspace);

    let workspaceInfo;
    try {
        workspaceInfo = await stat(workspacePath);
    } catch {
        throw new Error(`Target repository does not exist: ${workspacePath}`);
    }

    if (!workspaceInfo.isDirectory()) {
        throw new Error(`Target path is not a directory: ${workspacePath}`);
    }

    const issues = await scan();

    if (!Array.isArray(issues)) {
        throw new Error("Scanner must return an array of issues.");
    }

    const prioritizedIssues = planner(issues);

    if (!Array.isArray(prioritizedIssues)) {
        throw new Error("Planner must return an array of prioritized issues.");
    }

    const report = {
        runId,
        projectKey: process.env.SONAR_PROJECT_KEY,
        workspace: workspacePath,
        mode: "DRY_RUN",
        scannedAt: new Date().toISOString(),
        totalIssues: issues.length,
        prioritizedIssues
    };

    await mkdir(reportDirectory, { recursive: true });

    const filename = `nightwatch-${runId}.json`;
    const reportPath = path.join(reportDirectory, filename);

    await writeFile(reportPath, JSON.stringify(report, null, 2));

    return { report, reportPath };
}
