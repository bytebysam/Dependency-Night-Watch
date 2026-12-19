import test from "node:test";
import assert from "node:assert/strict";

import {
    createTirionTaskHandler
} from "../src/workflows/tirionTask.js";

function createMocks(result) {
    const events = [];

    const logger = async (runId, event, details = {}) => {
        events.push({ runId, event, details });
    };

    const runner = async options => {
        return typeof result === "function"
            ? result(options)
            : result;
    };

    return { events, logger, runner };
}

test("logs and returns a successful Tirion task", async () => {
    const mocks = createMocks({
        status: "COMPLETED",
        exitCode: 0,
        durationMs: 1200,
        finalText: "Changes completed."
    });

    const handler = createTirionTaskHandler({
        workspace: "/tmp/example",
        prompt: "Fix the identified issue.",
        runner: mocks.runner,
        logger: mocks.logger
    });

    const result = await handler("run-success");

    assert.equal(result.status, "COMPLETED");
    assert.deepEqual(
        mocks.events.map(event => event.event),
        ["TIRION_STARTED", "TIRION_COMPLETED"]
    );
    assert.ok(mocks.events.every(
        event => event.runId === "run-success"
    ));
});

test("logs and rejects a failed Tirion task", async () => {
    const mocks = createMocks({
        status: "FAILED",
        exitCode: 1,
        stderr: "Build failed"
    });

    const handler = createTirionTaskHandler({
        workspace: "/tmp/example",
        prompt: "Fix the identified issue.",
        runner: mocks.runner,
        logger: mocks.logger
    });

    await assert.rejects(
        handler("run-failure"),
        /Tirion task failed: FAILED/
    );

    assert.deepEqual(
        mocks.events.map(event => event.event),
        ["TIRION_STARTED", "TIRION_FAILED"]
    );

    assert.equal(
        mocks.events[1].details.stderr,
        "Build failed"
    );
});

test("logs and propagates runner exceptions", async () => {
    const events = [];

    const handler = createTirionTaskHandler({
        workspace: "/tmp/example",
        prompt: "Inspect the repository.",
        runner: async () => {
            throw new Error("Tirion could not start");
        },
        logger: async (runId, event, details) => {
            events.push({ runId, event, details });
        }
    });

    await assert.rejects(
        handler("run-error"),
        /Tirion could not start/
    );

    assert.deepEqual(
        events.map(event => event.event),
        ["TIRION_STARTED", "TIRION_FAILED"]
    );
});

test("passes execution settings to the Tirion runner", async () => {
    let receivedOptions;

    const handler = createTirionTaskHandler({
        workspace: "/tmp/worker",
        prompt: "Review the code.",
        timeoutMs: 60000,
        command: "/usr/local/bin/tirion",
        runner: async options => {
            receivedOptions = options;

            return {
                status: "COMPLETED",
                exitCode: 0,
                durationMs: 500,
                finalText: "Review complete."
            };
        },
        logger: async () => {}
    });

    await handler("run-options");

    assert.equal(receivedOptions.workspace, "/tmp/worker");
    assert.equal(receivedOptions.prompt, "Review the code.");
    assert.equal(receivedOptions.timeoutMs, 60000);
    assert.equal(
        receivedOptions.command,
        "/usr/local/bin/tirion"
    );
});
