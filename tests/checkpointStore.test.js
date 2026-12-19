import test from "node:test";
import assert from "node:assert/strict";

import {
    saveCheckpoint,
    loadCheckpoint
} from "../src/storage/checkpointStore.js";

import { randomUUID } from "node:crypto";

const createRunId = () => `test-${randomUUID()}`;

test("saves and restores a checkpoint", async () => {
    const runId = createRunId();

    const data = {
        status: "RUNNING",
        completedTasks: ["scan"],
        pendingTasks: ["analyse", "fix"]
    };

    await saveCheckpoint(runId, data);

    const restored = await loadCheckpoint(runId);

    assert.equal(restored.status, "RUNNING");
    assert.deepEqual(restored.completedTasks, ["scan"]);
    assert.deepEqual(restored.pendingTasks, ["analyse", "fix"]);
    assert.equal(restored.runId, runId);
    assert.equal(restored.version, 1);
    assert.ok(restored.updatedAt);
});

test("returns null for a nonexistent checkpoint", async () => {
    const restored = await loadCheckpoint(createRunId());

    assert.equal(restored, null);
});

test("overwrites an existing checkpoint", async () => {
    const runId = createRunId();

    await saveCheckpoint(runId, {
        status: "RUNNING",
        completedTasks: ["scan"]
    });

    await saveCheckpoint(runId, {
        status: "COMPLETED",
        completedTasks: ["scan", "analyse"]
    });

    const restored = await loadCheckpoint(runId);

    assert.equal(restored.status, "COMPLETED");
    assert.deepEqual(restored.completedTasks, ["scan", "analyse"]);
});

test("rejects invalid run IDs when saving", async () => {
    await assert.rejects(
        saveCheckpoint("../unsafe", { status: "RUNNING" }),
        /Invalid run ID/
    );
});

test("rejects invalid run IDs when loading", async () => {
    await assert.rejects(
        loadCheckpoint("../unsafe"),
        /Invalid run ID/
    );
});
