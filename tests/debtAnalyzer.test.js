import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { analyzeRepository } from "../src/core/debtAnalyzer.js";

async function createFixture() {
    const root = await mkdtemp(path.join(os.tmpdir(), "debt-test-"));
    await mkdir(path.join(root, "src"));

    await writeFile(
        path.join(root, "src", "app.js"),
        [
            "// TODO: complete this feature",
            "debugger;",
            "console.log('temporary');",
            "const result = " + "x".repeat(190) + ";"
        ].join("\n")
    );

    await writeFile(
        path.join(root, "src", "types.ts"),
        "function process(value: any) { return value; }\n"
    );

    return root;
}

test("detects unfinished work markers", async () => {
    const root = await createFixture();

    try {
        const result = await analyzeRepository(root);
        assert.ok(result.issues.some(issue => issue.category === "unfinished_work"));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("detects debugger statements and console logging", async () => {
    const root = await createFixture();

    try {
        const result = await analyzeRepository(root);

        const debugIssues = result.issues.filter(
            issue => issue.category === "debug_statement"
        );

        assert.equal(debugIssues.length, 2);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("detects explicit TypeScript any types", async () => {
    const root = await createFixture();

    try {
        const result = await analyzeRepository(root);

        assert.ok(result.issues.some(issue => issue.category === "unsafe_type"));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("detects long lines", async () => {
    const root = await createFixture();

    try {
        const result = await analyzeRepository(root);

        assert.ok(result.issues.some(issue => issue.category === "long_line"));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("returns accurate issue counts and file metadata", async () => {
    const root = await createFixture();

    try {
        const result = await analyzeRepository(root);

        assert.equal(result.filesScanned, 2);
        assert.equal(result.totalIssues, result.issues.length);

        const countedIssues = Object.values(result.severityCounts)
            .reduce((sum, count) => sum + count, 0);

        assert.equal(countedIssues, result.totalIssues);

        for (const issue of result.issues) {
            assert.ok(issue.file);
            assert.ok(issue.line > 0);
            assert.ok(issue.category);
        }
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
