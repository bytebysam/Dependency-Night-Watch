import { runTirionTask } from "../core/tirionRunner.js";
import { logEvent } from "../storage/runLogger.js";

export function createTirionTaskHandler({
    workspace,
    prompt,
    timeoutMs,
    command,
    runner = runTirionTask,
    logger = logEvent
}) {
    return async function executeTirionTask(runId) {
        await logger(runId, "TIRION_STARTED", {
            workspace,
            timeoutMs: timeoutMs ?? 300000
        });

        let result;

        try {
            result = await runner({
                workspace,
                prompt,
                timeoutMs,
                command
            });
        } catch (error) {
            await logger(runId, "TIRION_FAILED", {
                error: error.message
            });

            throw error;
        }

        if (result.status !== "COMPLETED") {
            await logger(runId, "TIRION_FAILED", {
                status: result.status,
                exitCode: result.exitCode,
                signal: result.signal,
                stderr: result.stderr
            });

            throw new Error(
                `Tirion task failed: ${result.status} (exit code: ${result.exitCode})`
            );
        }

        await logger(runId, "TIRION_COMPLETED", {
            durationMs: result.durationMs,
            exitCode: result.exitCode,
            finalText: result.finalText
        });

        return result;
    };
}
