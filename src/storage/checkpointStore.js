import {
    mkdir,
    readFile,
    rename,
    unlink,
    writeFile
} from "node:fs/promises";

import path from "node:path";
import { randomUUID } from "node:crypto";

const CHECKPOINT_DIR = path.resolve("runs", "checkpoints");

function getCheckpointPath(runId) {
    if (!/^[a-zA-Z0-9_-]+$/.test(runId)) {
        throw new Error("Invalid run ID");
    }

    return path.join(CHECKPOINT_DIR, `${runId}.json`);
}

export async function saveCheckpoint(runId, data) {
    await mkdir(CHECKPOINT_DIR, { recursive: true });

    const filePath = getCheckpointPath(runId);
    const tempPath = `${filePath}.${randomUUID()}.tmp`;

    const checkpoint = {
        version: 1,
        runId,
        ...data,
        updatedAt: new Date().toISOString()
    };

    try {
        await writeFile(tempPath, JSON.stringify(checkpoint, null, 2), "utf8");
        await rename(tempPath, filePath);
    } catch (error) {
        await unlink(tempPath).catch(() => {});
        throw error;
    }

    return checkpoint;
}

export async function loadCheckpoint(runId) {
    try {
        const content = await readFile(getCheckpointPath(runId), "utf8");
        return JSON.parse(content);
    } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
    }
}
