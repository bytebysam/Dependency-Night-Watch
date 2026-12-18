import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { runTasks } from "./workflows/taskRunner.js";
import { loadCheckpoint } from "./storage/checkpointStore.js";

const runId = `crash-test-${randomUUID()}`;
const logPath = path.resolve("runs", "logs", `${runId}.jsonl`);
const scriptPath = path.resolve("src", "testCrashRecovery.js");

function startWorker(mode) {
    return spawn(process.execPath, [scriptPath, "--worker", mode, runId], {
        stdio: "inherit"
    });
}

async function waitForEvent(event, timeout = 15000) {
    const deadline = Date.now() + timeout;

    while (Date.now() < deadline) {
        try {
            const content = await readFile(logPath, "utf8");
            const events = content
                .trim()
                .split("\n")
                .filter(Boolean)
                .map(line => JSON.parse(line));

            if (events.some(entry => entry.event === event)) {
                return;
            }
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
        }

        await new Promise(resolve => setTimeout(resolve, 100));
    }

    throw new Error(`Timed out waiting for ${event}`);
}

async function worker(mode, id) {
    const tasks = [
        { id: "scan" },
        { id: "analyse" }
    ];

    const handlers = {
        scan: async () => {
            console.log("Scanning repository...");
        },

        analyse: async () => {
            if (mode === "crash") {
                console.log("Analysis started. Waiting for forced termination...");
                await new Promise(() => {});
            }

            console.log("Analysis resumed and completed.");
        }
    };

    await runTasks(id, tasks, handlers);
}

async function main() {
    console.log("Run ID:", runId);

    console.log("\n=== FIRST PROCESS ===");

    const first = startWorker("crash");

    await waitForEvent("TASK_STARTED");

    // Wait specifically until the analyse task starts.
    const deadline = Date.now() + 15000;

    while (Date.now() < deadline) {
        const content = await readFile(logPath, "utf8");
        const entries = content.trim().split("\n").filter(Boolean)
            .map(line => JSON.parse(line));

        if (entries.some(entry =>
            entry.event === "TASK_STARTED" &&
            entry.taskId === "analyse"
        )) {
            break;
        }

        await new Promise(resolve => setTimeout(resolve, 100));
    }

    console.log("\nKilling first process with SIGKILL...");
    first.kill("SIGKILL");

    await new Promise(resolve => first.once("exit", resolve));

    console.log("\n=== RESTARTED PROCESS ===");

    const second = startWorker("resume");

    const exitCode = await new Promise(resolve =>
        second.once("exit", resolve)
    );

    if (exitCode !== 0) {
        throw new Error(`Restarted worker exited with code ${exitCode}`);
    }

    const checkpoint = await loadCheckpoint(runId);
    const content = await readFile(logPath, "utf8");
    const entries = content.trim().split("\n").filter(Boolean)
        .map(line => JSON.parse(line));

    const scanStarts = entries.filter(entry =>
        entry.event === "TASK_STARTED" && entry.taskId === "scan"
    ).length;

    const analysisStarts = entries.filter(entry =>
        entry.event === "TASK_STARTED" && entry.taskId === "analyse"
    ).length;

    if (
        checkpoint.status === "COMPLETED" &&
        checkpoint.completedTasks.includes("scan") &&
        checkpoint.completedTasks.includes("analyse") &&
        scanStarts === 1 &&
        analysisStarts === 2
    ) {
        console.log("\nREAL CRASH RECOVERY TEST PASSED");
        console.log("Scan executions:", scanStarts);
        console.log("Analysis attempts:", analysisStarts);
        console.log("Final status:", checkpoint.status);
    } else {
        throw new Error("Crash recovery verification failed");
    }
}

if (process.argv[2] === "--worker") {
    await worker(process.argv[3], process.argv[4]);
} else {
    main().catch(error => {
        console.error("CRASH RECOVERY TEST FAILED:", error);
        process.exitCode = 1;
    });
}
