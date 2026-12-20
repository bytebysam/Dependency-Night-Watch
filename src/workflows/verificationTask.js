import { runTests } from "../core/testRunner.js";
import { logEvent } from "../storage/runLogger.js";

export function createVerificationTaskHandler({
    workspace,
    timeoutMs = 300000,
    runner = runTests,
    logger = logEvent
}) {
    if (typeof workspace !== "string" || !workspace.trim()) {
        throw new Error("A verification workspace is required");
    }

    return async function verifyTask(runId) {
        await logger(runId, "VERIFICATION_STARTED", {
            workspace,
            timeoutMs
        });

        let result;

        try {
            result = await runner(workspace, timeoutMs);
        } catch (error) {
            await logger(runId, "VERIFICATION_FAILED", {
                error: error.message
            });

            throw error;
        }

        if (result.status !== "PASSED") {
            await logger(runId, "VERIFICATION_FAILED", {
                status: result.status,
                exitCode: result.exitCode,
                runner: result.runner
            });

            throw new Error(
                `Verification failed: ${result.status} ` +
                `(exit code: ${result.exitCode})`
            );
        }

        await logger(runId, "VERIFICATION_COMPLETED", {
            runner: result.runner,
            durationMs: result.durationMs,
            exitCode: result.exitCode
        });

        return result;
    };
}
