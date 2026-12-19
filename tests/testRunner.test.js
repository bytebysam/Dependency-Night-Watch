import test from "node:test";
import assert from "node:assert/strict";
import {
    mkdtemp, mkdir, writeFile, chmod, rm
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import {
    detectTestRunner,
    runTests
} from "../src/core/testRunner.js";

async function createFixture() {
    const root = await mkdtemp(path.join(os.tmpdir(), "runner-test-"));
    await mkdir(path.join(root, "bin"));
    return root;
}

async function createCommand(root, name, script) {
    const file = path.join(root, "bin", name);
    await writeFile(file, `#!/bin/sh\n${script}\n`);
    await chmod(file, 0o755);
    return file;
}

async function withPath(root, callback) {
    const originalPath = process.env.PATH;

    try {
        process.env.PATH = `${path.join(root, "bin")}:${originalPath}`;
        return await callback();
    } finally {
        process.env.PATH = originalPath;
    }
}

test("detects Maven projects", async () => {
    const root = await createFixture();

    try {
        await writeFile(path.join(root, "pom.xml"), "<project/>");

        const config = await detectTestRunner(root);

        assert.equal(config.type, "maven");
        assert.equal(config.command, "mvn");
        assert.deepEqual(config.args, ["test"]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("detects npm projects with a test script", async () => {
    const root = await createFixture();

    try {
        await writeFile(
            path.join(root, "package.json"),
            JSON.stringify({ scripts: { test: "node --test" } })
        );

        const config = await detectTestRunner(root);

        assert.equal(config.type, "npm");
        assert.equal(config.command, "npm");
        assert.deepEqual(config.args, ["test"]);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("rejects projects without a supported test runner", async () => {
    const root = await createFixture();

    try {
        await assert.rejects(
            detectTestRunner(root),
            /No supported test runner found/
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("reports successful test execution", async () => {
    const root = await createFixture();

    try {
        await writeFile(
            path.join(root, "package.json"),
            JSON.stringify({ scripts: { test: "test" } })
        );

        await createCommand(root, "npm", "echo 'Tests passed'; exit 0");

        const result = await withPath(root, () => runTests(root));

        assert.equal(result.runner, "npm");
        assert.equal(result.status, "PASSED");
        assert.equal(result.exitCode, 0);
        assert.match(result.output, /Tests passed/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("reports failed test execution", async () => {
    const root = await createFixture();

    try {
        await writeFile(
            path.join(root, "package.json"),
            JSON.stringify({ scripts: { test: "test" } })
        );

        await createCommand(root, "npm", "echo 'Tests failed'; exit 1");

        const result = await withPath(root, () => runTests(root));

        assert.equal(result.status, "FAILED");
        assert.equal(result.exitCode, 1);
        assert.match(result.output, /Tests failed/);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("reports test execution timeout", async () => {
    const root = await createFixture();

    try {
        await writeFile(
            path.join(root, "package.json"),
            JSON.stringify({ scripts: { test: "test" } })
        );

        await createCommand(root, "npm", "exec sleep 5");

        const result = await withPath(
            root,
            () => runTests(root, 200)
        );

        assert.equal(result.status, "TIMEOUT");
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
