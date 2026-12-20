import test from "node:test";
import assert from "node:assert/strict";
import {
    mkdtemp, mkdir, writeFile, symlink, rm
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { scanRepository } from "../src/tools/repositoryScanner.js";

async function createFixture() {
    const root = await mkdtemp(path.join(os.tmpdir(), "scanner-test-"));

    await mkdir(path.join(root, "src"));
    await mkdir(path.join(root, "node_modules"));
    await mkdir(path.join(root, "dist"));

    await writeFile(path.join(root, "src", "app.js"), "console.log('hello');");
    await writeFile(path.join(root, "src", "main.py"), "print('hello')");
    await writeFile(path.join(root, "node_modules", "ignored.js"), "");
    await writeFile(path.join(root, "dist", "ignored.js"), "");

    return root;
}

test("discovers repository files", async () => {
    const root = await createFixture();

    try {
        const result = await scanRepository(root);

        assert.equal(result.totalFiles, 2);
        assert.ok(result.files.some(file => file.path === "src/app.js"));
        assert.ok(result.files.some(file => file.path === "src/main.py"));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("counts file extensions correctly", async () => {
    const root = await createFixture();

    try {
        const result = await scanRepository(root);

        assert.equal(result.extensionCounts[".js"], 1);
        assert.equal(result.extensionCounts[".py"], 1);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("ignores configured directories", async () => {
    const root = await createFixture();

    try {
        const result = await scanRepository(root);

        assert.equal(
            result.files.some(file => file.path.includes("node_modules")),
            false
        );

        assert.equal(
            result.files.some(file => file.path.includes("dist")),
            false
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("skips symbolic links", async () => {
    const root = await createFixture();

    try {
        await symlink(
            path.join(root, "src", "app.js"),
            path.join(root, "linked.js")
        );

        const result = await scanRepository(root);

        assert.equal(
            result.files.some(file => file.path === "linked.js"),
            false
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("reports file sizes", async () => {
    const root = await createFixture();

    try {
        const result = await scanRepository(root);
        const file = result.files.find(item => item.path === "src/app.js");

        assert.ok(file);
        assert.equal(file.sizeBytes, Buffer.byteLength("console.log('hello');"));
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test("marks the scan truncated only when files remain beyond the limit", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "scanner-limit-"));

    try {
        for (let index = 0; index < 501; index += 1) {
            await writeFile(path.join(root, `file-${index}.txt`), "");
        }

        const result = await scanRepository(root);

        assert.equal(result.totalFiles, 500);
        assert.equal(result.truncated, true);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
