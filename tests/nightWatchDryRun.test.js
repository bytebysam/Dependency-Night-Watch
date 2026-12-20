import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";

import { runNightWatchDryRun } from "../src/workflows/dryRun.js";

async function makeTempDir() {
    return mkdtemp(path.join(os.tmpdir(), "nightwatch-dry-run-"));
}

test("dry run scans, prioritizes, and writes a valid report", async () => {
    const temp = await makeTempDir();

    try {
        const workspace = path.join(temp, "target");
        const reports = path.join(temp, "reports");
        await mkdir(workspace);

        const issues = [
            { severity: "MAJOR", rule: "test-rule", filePath: "src/app.js", line: 4 }
        ];

        const result = await runNightWatchDryRun({
            workspace,
            runId: "test-run-1",
            reportDirectory: reports,
            scan: async () => issues,
            planner: found => found.map(issue => ({
                ...issue,
                priority: "HIGH"
            }))
        });

        const saved = JSON.parse(await readFile(result.reportPath, "utf8"));

        assert.equal(saved.runId, "test-run-1");
        assert.equal(saved.mode, "DRY_RUN");
        assert.equal(saved.totalIssues, 1);
        assert.equal(saved.prioritizedIssues[0].priority, "HIGH");
        assert.equal(saved.workspace, workspace);
        assert.equal(result.reportPath, path.join(reports, "nightwatch-test-run-1.json"));
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test("dry run leaves the target repository unchanged", async () => {
    const temp = await makeTempDir();

    try {
        const workspace = path.join(temp, "target");
        const reports = path.join(temp, "reports");
        await mkdir(workspace);
        await writeFile(path.join(workspace, "keep.txt"), "original content");

        const before = await readdir(workspace);

        await runNightWatchDryRun({
            workspace,
            runId: "safety-test",
            reportDirectory: reports,
            scan: async () => [],
            planner: issues => issues
        });

        const after = await readdir(workspace);
        const content = await readFile(path.join(workspace, "keep.txt"), "utf8");

        assert.deepEqual(after, before);
        assert.equal(content, "original content");
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test("dry run rejects a missing repository path", async () => {
    const temp = await makeTempDir();

    try {
        await assert.rejects(
            runNightWatchDryRun({
                workspace: path.join(temp, "missing"),
                runId: "missing-test",
                scan: async () => [],
                planner: issues => issues
            }),
            /Target repository does not exist/
        );
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test("dry run rejects a file instead of a repository directory", async () => {
    const temp = await makeTempDir();

    try {
        const file = path.join(temp, "not-a-directory");
        await writeFile(file, "not a repository");

        await assert.rejects(
            runNightWatchDryRun({
                workspace: file,
                runId: "file-test",
                scan: async () => [],
                planner: issues => issues
            }),
            /Target path is not a directory/
        );
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test("dry run rejects invalid scanner output", async () => {
    const temp = await makeTempDir();

    try {
        const workspace = path.join(temp, "target");
        await mkdir(workspace);

        await assert.rejects(
            runNightWatchDryRun({
                workspace,
                runId: "invalid-scan",
                reportDirectory: path.join(temp, "reports"),
                scan: async () => null
            }),
            /Scanner must return an array/
        );
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test("dry run rejects invalid planner output", async () => {
    const temp = await makeTempDir();

    try {
        const workspace = path.join(temp, "target");
        await mkdir(workspace);

        await assert.rejects(
            runNightWatchDryRun({
                workspace,
                runId: "invalid-plan",
                reportDirectory: path.join(temp, "reports"),
                scan: async () => [],
                planner: () => null
            }),
            /Planner must return an array/
        );
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});
