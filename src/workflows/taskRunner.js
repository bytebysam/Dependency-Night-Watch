import {
    saveCheckpoint,
    loadCheckpoint
} from "../storage/checkpointStore.js";

import { logEvent } from "../storage/runLogger.js";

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
            taskResults: {},
            errors: []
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

    const completed = new Set(checkpoint.completedTasks);

    checkpoint.pendingTasks = taskIds.filter(id => !completed.has(id));
    checkpoint.status = "RUNNING";

    await saveCheckpoint(runId, checkpoint);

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
        await saveCheckpoint(runId, checkpoint);

        await logEvent(runId, "TASK_STARTED", {
            taskId: task.id
        });

        try {
            const result = await handlers[task.id](runId);

            // Persist each result in the same checkpoint that marks its task
            // complete, so a resumed workflow can consume prior outputs.
            checkpoint.taskResults[task.id] = result ?? null;
            completed.add(task.id);

            checkpoint.completedTasks = [...completed];
            checkpoint.pendingTasks = taskIds.filter(
                id => !completed.has(id)
            );
            checkpoint.currentTask = null;

            await saveCheckpoint(runId, checkpoint);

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

            await saveCheckpoint(runId, checkpoint);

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

    await saveCheckpoint(runId, checkpoint);
    await logEvent(runId, "RUN_COMPLETED");

    console.log("ALL TASKS COMPLETED");

    return checkpoint;
}
