
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
    createNightWatchWorkflow
} from "../src/workflows/nightWatch.js";

test("runs Omega scan, SonarQube scan, planning, Tirion and verification in order", async () => {
    const events = [];
    let tirionPrompt = "";

    const workflow = createNightWatchWorkflow({
        workspace: "/tmp/night-watch-fixture",

        omegaRunAgent: async (_agent, prompt, options) => {
            events.push("omega_scan");

            assert.match(prompt, /\/tmp\/night-watch-fixture/);
            assert.equal(options.maxToolCalls, 5);

            return {
                status: "COMPLETED",
                finalText: "Repository scan completed"
            };
        },

        scan: async () => {
            events.push("scan");

            return [
                {
                    key: "ISSUE-1",
                    severity: "CRITICAL",
                    message: "Unsafe input handling"
                }
            ];
        },

        planner: issues => {
            events.push("plan");

            return issues.map(issue => ({
                ...issue,
                priority: "CRITICAL"
            }));
        },

        tirion: {
            runner: async ({ prompt }) => {
                events.push("tirion");
                tirionPrompt = prompt;

                return {
                    status: "COMPLETED",
                    exitCode: 0,
                    durationMs: 100,
                    finalText: "Changes completed"
                };
            },
            logger: async () => {}
        },

        verification: {
            runner: async () => {
                events.push("verify");

                return {
                    runner: "npm",
                    status: "PASSED",
                    exitCode: 0,
                    durationMs: 100
                };
            },
            logger: async () => {}
        }
    });

    const result = await workflow.run(`night-watch-${randomUUID()}`);

    assert.deepEqual(events, [
        "omega_scan",
        "scan",
        "plan",
        "tirion",
        "verify"
    ]);

    assert.match(tirionPrompt, /ISSUE-1/);
    assert.equal(result.status, "COMPLETED");
    assert.equal(result.taskResults.plan.total, 1);
    assert.equal(result.taskResults.verify.status, "PASSED");
});

test("does not complete workflow when verification fails", async () => {
    const workflow = createNightWatchWorkflow({
        workspace: "/tmp/night-watch-fixture",

        omegaRunAgent: async () => ({
            status: "COMPLETED",
            finalText: "Repository scan completed"
        }),

        scan: async () => [],
        planner: issues => issues,

        tirion: {
            runner: async () => ({
                status: "COMPLETED",
                exitCode: 0
            }),
            logger: async () => {}
        },

        verification: {
            runner: async () => ({
                runner: "npm",
                status: "FAILED",
                exitCode: 1
            }),
            logger: async () => {}
        }
    });

    const runId = `night-watch-${randomUUID()}`;

    await assert.rejects(
        workflow.run(runId),
        /Verification failed: FAILED/
    );
});
