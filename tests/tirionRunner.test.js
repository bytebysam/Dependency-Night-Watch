import test from "node:test";
import assert from "node:assert/strict";
import {
    mkdtemp,
    mkdir,
    writeFile,
    chmod,
    rm
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { runTirionTask } from "../src/core/tirionRunner.js";

async function createFixture() {
    const root = await mkdtemp(
        path.join(os.tmpdir(), "tirion-runner-test-")
    );

    const bin = path.join(root, "bin");
    await mkdir(bin);

    return { root, bin };
}

async function createCommand(bin, script) {
    const file = path.join(bin, "tirion");

    await writeFile(file, `#!/bin/sh\n${script}\n`);
    await chmod(file, 0o755);

    return file;
}

function successfulResult() {
    return JSON.stringify({
        outcome: { status: "completed" },
        exit_code: 0,
        final_text: "Task completed successfully."
    });
}

test("accepts a completed structured Tirion result", async () => {
    const fixture = await createFixture();

    try {
        const resultFile = successfulResult();

        const command = await createCommand(
            fixture.bin,
            `while [ "$1" != "--result-file" ]; do shift; done
RESULT="$2"
cat >/dev/null
cat > "$RESULT" <<'JSON'
${resultFile}
JSON
echo "Tirion finished"`
        );

        const result = await runTirionTask({
            workspace: fixture.root,
            prompt: "Inspect the project.",
            command
        });

        assert.equal(result.status, "COMPLETED");
        assert.equal(result.exitCode, 0);
        assert.equal(result.finalText, "Task completed successfully.");
        assert.match(result.stdout, /Tirion finished/);
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("rejects a zero exit code without a completed structured result", async () => {
    const fixture = await createFixture();

    try {
        const command = await createCommand(
            fixture.bin,
            "cat >/dev/null\nexit 0"
        );

        const result = await runTirionTask({
            workspace: fixture.root,
            prompt: "Run a task.",
            command
        });

        assert.equal(result.status, "FAILED");
        assert.equal(result.exitCode, 0);
        assert.equal(result.result, null);
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("reports a non-zero Tirion exit as failure", async () => {
    const fixture = await createFixture();

    try {
        const command = await createCommand(
            fixture.bin,
            "cat >/dev/null\necho 'provider failed' >&2\nexit 75"
        );

        const result = await runTirionTask({
            workspace: fixture.root,
            prompt: "Run a task.",
            command
        });

        assert.equal(result.status, "FAILED");
        assert.equal(result.exitCode, 75);
        assert.match(result.stderr, /provider failed/);
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("reports process timeout", async () => {
    const fixture = await createFixture();

    try {
        const command = await createCommand(
            fixture.bin,
            "cat >/dev/null\nexec sleep 5"
        );

        const result = await runTirionTask({
            workspace: fixture.root,
            prompt: "Run a task.",
            timeoutMs: 200,
            command
        });

        assert.equal(result.status, "TIMEOUT");
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("rejects a missing workspace", async () => {
    await assert.rejects(
        runTirionTask({
            workspace: "/path/that/does/not/exist",
            prompt: "Run a task."
        })
    );
});

test("rejects an empty prompt", async () => {
    const fixture = await createFixture();

    try {
        await assert.rejects(
            runTirionTask({
                workspace: fixture.root,
                prompt: "   "
            }),
            /non-empty task prompt/
        );
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("rejects an invalid timeout", async () => {
    const fixture = await createFixture();

    try {
        await assert.rejects(
            runTirionTask({
                workspace: fixture.root,
                prompt: "Run a task.",
                timeoutMs: 0
            }),
            /positive number/
        );
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("rejects a bare Tirion command name", async () => {
    const fixture = await createFixture();

    try {
        await assert.rejects(
            runTirionTask({
                workspace: fixture.root,
                prompt: "Run a task.",
                command: "tirion"
            }),
            /absolute executable path/
        );
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});

test("rejects an empty Tirion executable path", async () => {
    const fixture = await createFixture();

    try {
        await assert.rejects(
            runTirionTask({
                workspace: fixture.root,
                prompt: "Run a task.",
                command: ""
            }),
            /absolute executable path/
        );
    } finally {
        await rm(fixture.root, { recursive: true, force: true });
    }
});
