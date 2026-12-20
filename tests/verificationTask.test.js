import test from "node:test";
import assert from "node:assert/strict";

import {
    createVerificationTaskHandler
} from "../src/workflows/verificationTask.js";

test("returns successful verification results", async () => {
    const events = [];

    const handler = createVerificationTaskHandler({
        workspace: "/tmp/example",
        runner: async (workspace, timeoutMs) => ({
            runner: "npm",
            status: "PASSED",
            exitCode: 0,
            durationMs: 120,
            workspace,
            timeoutMs
        }),
        logger: async (runId, event, details) => {
            events.push({ runId, event, details });
        }
    });

    const result = await handler("verification-success");

    assert.equal(result.status, "PASSED");
    assert.deepEqual(
        events.map(event => event.event),
        ["VERIFICATION_STARTED", "VERIFICATION_COMPLETED"]
    );
});

test("rejects failed verification", async () => {
    const events = [];

    const handler = createVerificationTaskHandler({
        workspace: "/tmp/example",
        runner: async () => ({
            runner: "npm",
            status: "FAILED",
            exitCode: 1
        }),
        logger: async (runId, event, details) => {
            events.push({ event, details });
        }
    });

    await assert.rejects(
        handler("verification-failed"),
        /Verification failed: FAILED/
    );

    assert.equal(events[1].event, "VERIFICATION_FAILED");
    assert.equal(events[1].details.exitCode, 1);
});

test("rejects timed-out verification", async () => {
    const handler = createVerificationTaskHandler({
        workspace: "/tmp/example",
        runner: async () => ({
            runner: "maven",
            status: "TIMEOUT",
            exitCode: null
        }),
        logger: async () => {}
    });

    await assert.rejects(
        handler("verification-timeout"),
        /Verification failed: TIMEOUT/
    );
});

test("logs and propagates test runner exceptions", async () => {
    const events = [];

    const handler = createVerificationTaskHandler({
        workspace: "/tmp/example",
        runner: async () => {
            throw new Error("Test runner unavailable");
        },
        logger: async (runId, event, details) => {
            events.push({ event, details });
        }
    });

    await assert.rejects(
        handler("verification-error"),
        /Test runner unavailable/
    );

    assert.equal(events[1].event, "VERIFICATION_FAILED");
    assert.equal(events[1].details.error, "Test runner unavailable");
});

test("rejects a missing workspace", () => {
    assert.throws(
        () => createVerificationTaskHandler({}),
        /verification workspace is required/
    );
});
