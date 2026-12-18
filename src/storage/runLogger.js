import { mkdir, appendFile } from "node:fs/promises";
import path from "node:path";

const LOG_DIR = path.resolve("runs", "logs");

export async function logEvent(runId, event, details = {}) {
    if (!/^[a-zA-Z0-9_-]+$/.test(runId)) {
        throw new Error("Invalid run ID");
    }

    await mkdir(LOG_DIR, { recursive: true });

    const entry = {
        timestamp: new Date().toISOString(),
        runId,
        event,
        ...details
    };

    const logPath = path.join(LOG_DIR, `${runId}.jsonl`);

    await appendFile(
        logPath,
        JSON.stringify(entry) + "\n",
        "utf8"
    );

    return entry;
}
