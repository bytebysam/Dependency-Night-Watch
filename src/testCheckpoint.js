import {
    saveCheckpoint,
    loadCheckpoint
} from "./storage/checkpointStore.js";

async function testCheckpoint() {
    const runId = "night-crew-test-001";

    console.log("1. Saving checkpoint...");

    await saveCheckpoint(runId, {
        status: "RUNNING",
        completedTasks: [
            "scan-repository",
            "analyse-issues"
        ],
        pendingTasks: [
            "fix-issue",
            "run-tests"
        ]
    });

    console.log("2. Loading saved checkpoint...");

    const restored = await loadCheckpoint(runId);

    console.log("\n3. Restored data:");
    console.log(JSON.stringify(restored, null, 2));

    if (
        restored &&
        restored.status === "RUNNING" &&
        restored.completedTasks.length === 2 &&
        restored.pendingTasks.length === 2
    ) {
        console.log("\nCHECKPOINT TEST PASSED");
    } else {
        throw new Error("Checkpoint recovery failed");
    }
}

testCheckpoint().catch(error => {
    console.error("CHECKPOINT TEST FAILED:", error);
    process.exitCode = 1;
});
