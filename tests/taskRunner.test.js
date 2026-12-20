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

test("persists task results and restores them without rerunning completed tasks", async () => {
    const runId = createRunId();
    let scanCalls = 0;
    let analyseCalls = 0;

    const firstRun = await runTasks(runId, [
        { id: "scan" },
        { id: "analyse" }
    ], {
        scan: async () => {
            scanCalls++;
            return { issues: [{ key: "ISSUE-1" }], total: 1 };
        },
        analyse: async () => {
            analyseCalls++;
            return { selected: ["ISSUE-1"] };
        }
    });

    assert.deepEqual(firstRun.taskResults, {
        scan: { issues: [{ key: "ISSUE-1" }], total: 1 },
        analyse: { selected: ["ISSUE-1"] }
    });

    const resumed = await runTasks(runId, [
        { id: "scan" },
        { id: "analyse" }
    ], {
        scan: async () => {
            throw new Error("Completed scan must not run again");
        },
        analyse: async () => {
            throw new Error("Completed analysis must not run again");
        }
    });

    assert.equal(scanCalls, 1);
    assert.equal(analyseCalls, 1);
    assert.deepEqual(resumed.taskResults, firstRun.taskResults);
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
