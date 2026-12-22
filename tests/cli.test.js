import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { runCli } from "../src/cli.js";

async function fixture() {
    return mkdtemp(path.join(os.tmpdir(), "nightwatch-cli-"));
}

function dependencies(overrides = {}) {
    return {
        analyze: async () => ({
            filesScanned: 5,
            issues: [{ file: "app.js", line: 2, message: "Test issue" }]
        }),
        prioritize: issues => issues.map(issue => ({
            ...issue,
            priority: "HIGH"
        })),
        preview: async () => [{
            status: "PROPOSED",
            file: "app.js",
            line: 2,
            description: "Test fix",
            before: "old",
            after: "new"
        }],
        apply: async () => [{
            file: "app.js",
            fixesApplied: 1
        }],
        ...overrides
    };
}

test("returns usage error when repository argument is missing", async () => {
    const errors = [];

    const result = await runCli({
        args: [],
        error: (...args) => errors.push(args)
    });

    assert.equal(result, 1);
    assert.match(errors[0][0], /Usage:/);
});

test("runs preview mode and saves a report", async () => {
    const temp = await fixture();
    const logs = [];

    try {
        const result = await runCli({
            args: ["target"],
            cwd: temp,
            ...dependencies(),
            log: (...args) => logs.push(args),
            now: () => 12345
        });

        assert.equal(result, 0);

        const report = JSON.parse(await readFile(
            path.join(temp, "reports", "debt-report-12345.json"),
            "utf8"
        ));

        assert.equal(report.fixMode, "PREVIEW");
        assert.equal(report.filesScanned, 5);
        assert.equal(report.issues.length, 1);
        assert.equal(report.proposedFixes.length, 1);
        assert.equal(report.appliedFixes.length, 0);
        assert.ok(logs.some(args => args[0] === "Mode:" && args[1] === "PREVIEW"));
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test("applies fixes and re-analyzes the repository", async () => {
    const temp = await fixture();
    let analyzeCalls = 0;
    let applyCalls = 0;

    try {
        const result = await runCli({
            args: ["target", "--apply"],
            cwd: temp,
            ...dependencies({
                analyze: async () => {
                    analyzeCalls++;
                    return {
                        filesScanned: 5,
                        issues: analyzeCalls === 1
                            ? [{ file: "app.js", line: 2, message: "Issue" }]
                            : []
                    };
                },
                apply: async () => {
                    applyCalls++;
                    return [{ file: "app.js", fixesApplied: 1 }];
                }
            }),
            now: () => 67890,
            log: () => {}
        });

        assert.equal(result, 0);
        assert.equal(analyzeCalls, 2);
        assert.equal(applyCalls, 1);

        const report = JSON.parse(await readFile(
            path.join(temp, "reports", "debt-report-67890.json"),
            "utf8"
        ));

        assert.equal(report.fixMode, "APPLY");
        assert.equal(report.issues.length, 0);
        assert.equal(report.appliedFixes.length, 1);
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});

test("handles empty fix proposals", async () => {
    const temp = await fixture();
    const logs = [];

    try {
        const result = await runCli({
            args: ["target"],
            cwd: temp,
            ...dependencies({ preview: async () => [] }),
            log: (...args) => logs.push(args),
            now: () => 111
        });

        assert.equal(result, 0);
        assert.ok(logs.some(args =>
            args[0] === "No automatic fixes available."
        ));
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
});
