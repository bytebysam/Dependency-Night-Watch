import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const originalDirectory = process.cwd();
const temporaryDirectory = await mkdtemp(
    path.join(os.tmpdir(), "logger-test-")
);

process.chdir(temporaryDirectory);

const { logEvent } = await import("../src/storage/runLogger.js");

test("writes a timestamped JSONL event", async () => {
    const entry = await logEvent("test-run-001", "TASK_STARTED", {
        taskId: "scan"
    });

    const logPath = path.join(
        "runs", "logs", "test-run-001.jsonl"
    );

    const content = await readFile(logPath, "utf8");
    const restored = JSON.parse(content.trim());

    assert.equal(restored.event, "TASK_STARTED");
    assert.equal(restored.taskId, "scan");
    assert.equal(restored.runId, "test-run-001");
    assert.ok(restored.timestamp);
    assert.equal(entry.event, "TASK_STARTED");
});

test("appends multiple events to the same log", async () => {
    await logEvent("test-run-002", "RUN_STARTED");
    await logEvent("test-run-002", "RUN_COMPLETED");

    const content = await readFile(
        path.join("runs", "logs", "test-run-002.jsonl"),
        "utf8"
    );

    const events = content.trim().split("\n").map(JSON.parse);

    assert.equal(events.length, 2);
    assert.equal(events[0].event, "RUN_STARTED");
    assert.equal(events[1].event, "RUN_COMPLETED");
});

test("rejects invalid run IDs", async () => {
    await assert.rejects(
        logEvent("../unsafe", "TASK_STARTED"),
        /Invalid run ID/
    );
});

test.after(async () => {
    process.chdir(originalDirectory);
    await rm(temporaryDirectory, { recursive: true, force: true });
});
