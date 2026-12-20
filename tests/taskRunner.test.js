import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { runTasks } from "../src/workflows/taskRunner.js";
import {
    loadCheckpoint,
    saveCheckpoint
} from "../src/storage/checkpointStore.js";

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

test("persists task handler results on first execution", async () => {
    const runId = createRunId();
    const tasks = [
        { id: "scan" },
        { id: "analyse" }
    ];
    const expectedResults = {
        scan: { files: 3 },
        analyse: "analysis complete"
    };

    const result = await runTasks(runId, tasks, {
        scan: async () => expectedResults.scan,
        analyse: async () => expectedResults.analyse
    });

    assert.deepEqual(result.taskResults, expectedResults);

    const checkpoint = await loadCheckpoint(runId);
    assert.deepEqual(checkpoint.taskResults, expectedResults);
});

test("returns saved task results without re-executing completed handlers on resume", async () => {
    const runId = createRunId();
    const tasks = [{ id: "scan" }];
    let executions = 0;

    const handlers = {
        scan: async () => {
            executions++;
            return { execution: executions };
        }
    };

    const firstResult = await runTasks(runId, tasks, handlers);
    const resumedResult = await runTasks(runId, tasks, handlers);

    assert.equal(executions, 1);
    assert.deepEqual(firstResult.taskResults, { scan: { execution: 1 } });
    assert.deepEqual(resumedResult.taskResults, firstResult.taskResults);
});

test("persists undefined task results for skipped tasks on resume", async () => {
    const runId = createRunId();
    const tasks = [{ id: "scan" }];
    let executions = 0;

    const handlers = {
        scan: async () => {
            executions++;
            return undefined;
        }
    };

    const firstResult = await runTasks(runId, tasks, handlers);
    const savedCheckpoint = await loadCheckpoint(runId);
    const resumedResult = await runTasks(runId, tasks, handlers);

    assert.ok(Object.hasOwn(firstResult.taskResults, "scan"));
    assert.equal(firstResult.taskResults.scan, undefined);
    assert.ok(Object.hasOwn(savedCheckpoint.taskResults, "scan"));
    assert.deepEqual(savedCheckpoint.undefinedTaskResults, ["scan"]);
    assert.equal(executions, 1);
    assert.ok(Object.hasOwn(resumedResult.taskResults, "scan"));
    assert.equal(resumedResult.taskResults.scan, undefined);
});

test("normalizes older checkpoints without task results", async () => {
    const runId = createRunId();
    const tasks = [{ id: "scan" }];
    let executions = 0;

    await saveCheckpoint(runId, {
        status: "COMPLETED",
        completedTasks: ["scan"],
        pendingTasks: [],
        currentTask: null,
        errors: []
    });

    const result = await runTasks(runId, tasks, {
        scan: async () => {
            executions++;
            return "should not run";
        }
    });

    assert.equal(executions, 0);
    assert.deepEqual(result.taskResults, {});

    const checkpoint = await loadCheckpoint(runId);
    assert.deepEqual(checkpoint.taskResults, {});
});

test("persists __proto__ task results across resume", async () => {
    const runId = createRunId();
    const tasks = [{ id: "__proto__" }];
    let executions = 0;

    const handlers = {
        ["__proto__"]: async () => {
            executions++;
            return { execution: executions };
        }
    };

    const firstResult = await runTasks(runId, tasks, handlers);
    const checkpoint = await loadCheckpoint(runId);
    const resumedResult = await runTasks(runId, tasks, handlers);

    assert.equal(executions, 1);
    assert.ok(Object.hasOwn(firstResult.taskResults, "__proto__"));
    assert.deepEqual(firstResult.taskResults["__proto__"], { execution: 1 });
    assert.ok(Object.hasOwn(checkpoint.taskResults, "__proto__"));
    assert.deepEqual(checkpoint.taskResults["__proto__"], { execution: 1 });
    assert.ok(Object.hasOwn(resumedResult.taskResults, "__proto__"));
    assert.deepEqual(resumedResult.taskResults["__proto__"], { execution: 1 });
});
