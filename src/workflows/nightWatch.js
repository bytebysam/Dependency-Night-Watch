
import { scanIssues } from "../tools/sonarScanner.js";
import { prioritizeIssues } from "../agents/planner.js";
import { scannerAgent } from "../agents/scannerAgent.js";
import { runAgent } from "@future-agi/omega-sdk";

import { runTasks } from "./taskRunner.js";
import { createTirionTaskHandler } from "./tirionTask.js";
import { createVerificationTaskHandler } from "./verificationTask.js";

function buildPrompt(issues) {
    return [
        "You are the code-maintenance agent in Dependency Night Watch.",
        "Review the following prioritized SonarQube findings.",
        "Fix only issues that can be addressed safely and correctly.",
        "Preserve existing behavior and avoid unrelated refactoring.",
        "Do not modify tests merely to make them pass.",
        "Do not commit, push, or merge changes.",
        "After making changes, summarize every file modified and every fix.",
        "",
        "Prioritized findings:",
        JSON.stringify(issues, null, 2)
    ].join("\n");
}

export function createNightWatchWorkflow({
    workspace,
    sonarOptions = {},
    maxIssues = 20,
    scan = scanIssues,
    planner = prioritizeIssues,
    omegaRunAgent = runAgent,
    repositoryAgent = scannerAgent,
    tirion = {},
    verification = {}
}) {
    if (typeof workspace !== "string" || !workspace.trim()) {
        throw new Error("A workflow workspace is required");
    }

    if (!Number.isInteger(maxIssues) || maxIssues < 1) {
        throw new Error("maxIssues must be a positive integer");
    }

    const tasks = [
        { id: "omega_scan" },
        { id: "scan" },
        { id: "plan" },
        { id: "tirion" },
        { id: "verify" }
    ];

    const handlers = {
        omega_scan: async () => {
            const prompt = [
                "Inspect the repository using the scan_repository tool.",
                `The absolute workspace path is: ${workspace}`,
                "You MUST call scan_repository with this workspace path.",
                "Report total files, extension distribution, important directories, and scan errors.",
                "Do not modify any files."
            ].join("\n");

            return omegaRunAgent(
                repositoryAgent,
                prompt,
                {
                    maxToolCalls: 5
                }
            );
        },

        scan: async () => scan(sonarOptions),

        plan: async (_runId, results) => {
            if (!Array.isArray(results.scan)) {
                throw new Error("SonarQube scan results are unavailable");
            }

            const prioritized = planner(results.scan);

            return {
                total: prioritized.length,
                selected: prioritized.slice(0, maxIssues)
            };
        },

        tirion: async (runId, results) => {
            const selected = results.plan?.selected;

            if (!Array.isArray(selected)) {
                throw new Error("Prioritized findings are unavailable");
            }

            const handler = createTirionTaskHandler({
                ...tirion,
                workspace,
                prompt: buildPrompt(selected)
            });

            return handler(runId);
        },

        verify: createVerificationTaskHandler({
            workspace,
            ...verification
        })
    };

    return {
        tasks,
        handlers,
        run: runId => runTasks(runId, tasks, handlers)
    };
}
