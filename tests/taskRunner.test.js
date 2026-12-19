import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { runTasks } from "../src/workflows/taskRunner.js";
import { loadCheckpoint } from "../src/storage/checkpointStore.js";

const createRunId = () => `runner-test-${randomUUID()}`;

test("executes tasks in order and completes the workflow", async () => {
    const runId = createRunId();
    const executed = [];

    const tasks = [
        { id: "scan" },
        { id: "analyse" },
        { id: "verify" }
    ];

    const handlers = {
        scan: async () => executed.push("scan"),
        analyse: async () => executed.push("analyse"),
        verify: async () => executed.push("verify")
    };

    const result = await runTasks(runId, tasks, handlers);

    assert.deepEqual(executed, ["scan", "analyse", "verify"]);
    assert.equal(result.status, "COMPLETED");
    assert.deepEqual(result.pendingTasks, []);
});

test("skips completed tasks when resuming a workflow", async () => {
    const runId = createRunId();
    const executed = [];

    const tasks = [
        { id: "scan" },
        { id: "analyse" }
    ];

    const handlers = {
        scan: async () => executed.push("scan"),
        analyse: async () => executed.push("analyse")
    };

    await runTasks(runId, tasks, handlers);

    executed.length = 0;

    const result = await runTasks(runId, tasks, handlers);

    assert.deepEqual(executed, []);
    assert.equal(result.status, "COMPLETED");
    assert.deepEqual(result.completedTasks, ["scan", "analyse"]);
});

test("retries a failed task without repeating completed tasks", async () => {
    const runId = createRunId();

    const counts = {
        scan: 0,
        analyse: 0
    };

    let shouldFail = true;

    const tasks = [
        { id: "scan" },
        { id: "analyse" }
    ];

    const handlers = {
        scan: async () => {
            counts.scan++;
        },
        analyse: async () => {
            counts.analyse++;

            if (shouldFail) {
                shouldFail = false;
                throw new Error("Simulated failure");
            }
        }
    };

    await assert.rejects(
        runTasks(runId, tasks, handlers),
        /Simulated failure/
    );

    const failedCheckpoint = await loadCheckpoint(runId);

    assert.equal(failedCheckpoint.status, "FAILED");

    const result = await runTasks(runId, tasks, handlers);

    assert.equal(result.status, "COMPLETED");
    assert.equal(counts.scan, 1);
    assert.equal(counts.analyse, 2);
});

test("rejects duplicate task IDs", async () => {
    const tasks = [
        { id: "scan" },
        { id: "scan" }
    ];

    await assert.rejects(
        runTasks(createRunId(), tasks, {
            scan: async () => {}
        }),
        /Task IDs must be unique/
    );
});

test("rejects tasks without handlers", async () => {
    const tasks = [{ id: "scan" }];

    await assert.rejects(
        runTasks(createRunId(), tasks, {}),
        /Missing handler for task/
    );
});
