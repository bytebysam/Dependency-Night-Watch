import {
    saveCheckpoint,
    loadCheckpoint
} from "../storage/checkpointStore.js";

import { logEvent } from "../storage/runLogger.js";

function setTaskResult(taskResults, taskId, result) {
    Object.defineProperty(taskResults, taskId, {
        value: result,
        enumerable: true,
        configurable: true,
        writable: true
    });
}

function normalizeTaskResults(checkpoint) {
    if (
        !checkpoint.taskResults ||
        typeof checkpoint.taskResults !== "object" ||
        Array.isArray(checkpoint.taskResults)
    ) {
        checkpoint.taskResults = {};
    }

    if (Array.isArray(checkpoint.undefinedTaskResults)) {
        for (const taskId of checkpoint.undefinedTaskResults) {
            if (Object.hasOwn(checkpoint.taskResults, taskId)) {
                setTaskResult(checkpoint.taskResults, taskId, undefined);
            }
        }
    }

    delete checkpoint.undefinedTaskResults;
}

async function persistCheckpoint(runId, checkpoint) {
    const taskResults = {};
    const undefinedTaskResults = [];

    for (const [taskId, result] of Object.entries(checkpoint.taskResults)) {
        if (result === undefined) {
            setTaskResult(taskResults, taskId, null);
            undefinedTaskResults.push(taskId);
        } else {
            setTaskResult(taskResults, taskId, result);
        }
    }

    await saveCheckpoint(runId, {
        ...checkpoint,
        taskResults,
        undefinedTaskResults
    });
}

export async function runTasks(runId, tasks, handlers) {
    const taskIds = tasks.map(task => task.id);

    if (new Set(taskIds).size !== taskIds.length) {
        throw new Error("Task IDs must be unique");
    }

    for (const task of tasks) {
        if (!handlers[task.id]) {
            throw new Error(`Missing handler for task: ${task.id}`);
        }
    }

    let checkpoint = await loadCheckpoint(runId);

    if (!checkpoint) {
        checkpoint = {
            status: "PENDING",
            completedTasks: [],
            pendingTasks: taskIds,
            currentTask: null,
            errors: [],
            taskResults: {}
        };

        await logEvent(runId, "RUN_STARTED");
    } else {
        // Backward compatibility with checkpoints created before task results
        // were persisted.
        checkpoint.taskResults ??= {};

        await logEvent(runId, "WORKFLOW_RESUMED", {
            completedTasks: checkpoint.completedTasks
        });
    }

    normalizeTaskResults(checkpoint);

    const completed = new Set(checkpoint.completedTasks);

    checkpoint.pendingTasks = taskIds.filter(id => !completed.has(id));
    checkpoint.status = "RUNNING";

    await persistCheckpoint(runId, checkpoint);

    for (const task of tasks) {
        if (completed.has(task.id)) {
            console.log(`SKIPPING: ${task.id} (already completed)`);
            await logEvent(runId, "TASK_SKIPPED", {
                taskId: task.id
            });
            continue;
        }

        console.log(`STARTING: ${task.id}`);

        checkpoint.currentTask = task.id;
        await persistCheckpoint(runId, checkpoint);

        await logEvent(runId, "TASK_STARTED", {
            taskId: task.id
        });

        try {
            const taskResult = await handlers[task.id](runId);
            setTaskResult(checkpoint.taskResults, task.id, taskResult);

            // Persist each result in the same checkpoint that marks its task
            // complete, so a resumed workflow can consume prior outputs.
            checkpoint.taskResults[task.id] = result ?? null;
            completed.add(task.id);

            checkpoint.completedTasks = [...completed];
            checkpoint.pendingTasks = taskIds.filter(
                id => !completed.has(id)
            );
            checkpoint.currentTask = null;

            await persistCheckpoint(runId, checkpoint);

            await logEvent(runId, "TASK_COMPLETED", {
                taskId: task.id
            });

            console.log(`COMPLETED: ${task.id}`);
        } catch (error) {
            checkpoint.status = "FAILED";
            checkpoint.currentTask = task.id;
            checkpoint.errors.push({
                taskId: task.id,
                message: error.message,
                timestamp: new Date().toISOString()
            });

            await persistCheckpoint(runId, checkpoint);

            await logEvent(runId, "TASK_FAILED", {
                taskId: task.id,
                error: error.message
            });

            console.error(`FAILED: ${task.id}`);
            throw error;
        }
    }

    checkpoint.status = "COMPLETED";
    checkpoint.currentTask = null;

    await persistCheckpoint(runId, checkpoint);
    await logEvent(runId, "RUN_COMPLETED");

    console.log("ALL TASKS COMPLETED");

    return checkpoint;
}
