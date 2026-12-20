import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { previewFixes, applyFixes } from "../src/core/fixEngine.js";

async function createFixture() {
    const root = await mkdtemp(path.join(os.tmpdir(), "night-watch-"));
    await mkdir(path.join(root, "src"));
    await writeFile(
        path.join(root, "src", "app.js"),
        "const ready = true;\\ndebugger;\\nconsole.log(ready);\\n"
    );
    return root;
}

test("previews a standalone debugger removal", async () => {
    const root = await createFixture();
    try {
        const proposals = await previewFixes(root, [{
            id: "issue-1", category: "debug_statement",
            file: "src/app.js", line: 2
        }]);

        assert.equal(proposals[0].status, "PROPOSED");
        assert.equal(proposals[0].before, "debugger;");
        assert.equal(proposals[0].after, "");
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("applies an approved debugger removal", async () => {
    const root = await createFixture();
    try {
        const proposals = await previewFixes(root, [{
            id: "issue-1", category: "debug_statement",
            file: "src/app.js", line: 2
        }]);

        const applied = await applyFixes(root, proposals);
        const content = await readFile(path.join(root, "src/app.js"), "utf8");

        assert.equal(applied.length, 1);
        assert.equal(content.includes("debugger;"), false);
        assert.equal(content.includes("console.log(ready);"), true);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("rejects a source line changed after preview", async () => {
    const root = await createFixture();
    try {
        const proposals = await previewFixes(root, [{
            id: "issue-1", category: "debug_statement",
            file: "src/app.js", line: 2
        }]);

        await writeFile(
            path.join(root, "src/app.js"),
            "const ready = true;\\nconsole.log('changed');\\n"
        );

        await assert.rejects(
            applyFixes(root, proposals),
            /File changed since preview/
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("prevents directory traversal during preview", async () => {
    const root = await createFixture();
    try {
        const proposals = await previewFixes(root, [{
            id: "issue-1", category: "debug_statement",
            file: "../outside.js", line: 1
        }]);

        assert.deepEqual(proposals, []);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("ignores unsupported fix categories", async () => {
    const root = await createFixture();
    try {
        const proposals = await previewFixes(root, [{
            id: "issue-1", category: "unsafe_type",
            file: "src/app.js", line: 1
        }]);

        assert.deepEqual(proposals, []);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("ignores duplicate identical proposals for the same line", async () => {
    const root = await createFixture();
    try {
        const issue = {
            id: "issue-1", category: "debug_statement",
            file: "src/app.js", line: 2
        };
        const proposals = await previewFixes(root, [issue, { ...issue, id: "issue-2" }]);
        const applied = await applyFixes(root, proposals);

        assert.equal(applied[0].fixesApplied, 1);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("rejects invalid line numbers", async () => {
    const root = await createFixture();
    try {
        const proposals = await previewFixes(root, [{
            id: "issue-1", category: "debug_statement",
            file: "src/app.js", line: 0
        }]);

        assert.deepEqual(proposals, []);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
