import {
    saveCheckpoint,
    loadCheckpoint
} from "../storage/checkpointStore.js";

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
            errors: []
        };
    }

    const completed = new Set(checkpoint.completedTasks);

    checkpoint.pendingTasks = taskIds.filter(id => !completed.has(id));
    checkpoint.status = "RUNNING";

    await saveCheckpoint(runId, checkpoint);

    for (const task of tasks) {
        if (completed.has(task.id)) {
            console.log(`SKIPPING: ${task.id} (already completed)`);
            continue;
        }

        console.log(`STARTING: ${task.id}`);

        checkpoint.currentTask = task.id;
        await saveCheckpoint(runId, checkpoint);

        try {
            await handlers[task.id]();

            completed.add(task.id);

            checkpoint.completedTasks = [...completed];
            checkpoint.pendingTasks = taskIds.filter(
                id => !completed.has(id)
            );
            checkpoint.currentTask = null;

            await saveCheckpoint(runId, checkpoint);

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

            console.error(`FAILED: ${task.id}`);
            throw error;
        }
    }

    checkpoint.status = "COMPLETED";
    checkpoint.currentTask = null;

    await saveCheckpoint(runId, checkpoint);

    console.log("ALL TASKS COMPLETED");

    return checkpoint;
}
