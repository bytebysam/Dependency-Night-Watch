import { randomUUID } from "node:crypto";
import { runTasks } from "./workflows/taskRunner.js";
import { loadCheckpoint } from "./storage/checkpointStore.js";

const runId = `recovery-test-${randomUUID()}`;

const executionCount = {
    scan: 0,
    analyse: 0,
    fix: 0
};

const tasks = [
    { id: "scan" },
    { id: "analyse" },
    { id: "fix" }
];

let shouldFail = true;

const handlers = {
    scan: async () => {
        executionCount.scan++;
        console.log("Scanning repository...");
    },

    analyse: async () => {
        executionCount.analyse++;
        console.log("Analysing issues...");

        if (shouldFail) {
            shouldFail = false;
            throw new Error("Simulated interruption");
        }
    },

    fix: async () => {
        executionCount.fix++;
        console.log("Fixing issues...");
    }
};

async function testRecovery() {
    console.log("\n========== FIRST RUN ==========\n");

    try {
        await runTasks(runId, tasks, handlers);
    } catch (error) {
        console.log("\nWorkflow interrupted:", error.message);
    }

    console.log("\n========== RESTARTING ==========\n");

    const result = await runTasks(runId, tasks, handlers);
    const checkpoint = await loadCheckpoint(runId);

    console.log("\n========== FINAL RESULTS ==========\n");
    console.log("Execution counts:", executionCount);
    console.log("Final status:", result.status);

    if (
        result.status === "COMPLETED" &&
        executionCount.scan === 1 &&
        executionCount.analyse === 2 &&
        executionCount.fix === 1 &&
        checkpoint.pendingTasks.length === 0
    ) {
        console.log("\nRECOVERY TEST PASSED");
    } else {
        throw new Error("Recovery test failed");
    }
}

testRecovery().catch(error => {
    console.error("TEST FAILED:", error);
    process.exitCode = 1;
});
