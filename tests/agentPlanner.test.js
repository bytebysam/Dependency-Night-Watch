import test from "node:test";
import assert from "node:assert/strict";

import { prioritizeIssues } from "../src/agents/planner.js";

test("assigns scores to SonarQube severities", () => {
    const result = prioritizeIssues([
        { id: "1", severity: "BLOCKER" },
        { id: "2", severity: "CRITICAL" },
        { id: "3", severity: "MAJOR" },
        { id: "4", severity: "MINOR" },
        { id: "5", severity: "INFO" }
    ]);

    const scores = Object.fromEntries(
        result.map(issue => [issue.id, issue.priorityScore])
    );

    assert.deepEqual(scores, {
        "1": 100,
        "2": 90,
        "3": 70,
        "4": 40,
        "5": 10
    });
});

test("gives security rules an additional priority bonus", () => {
    const result = prioritizeIssues([
        { id: "security", severity: "MAJOR", rule: "jssecurity:S5145" },
        { id: "normal", severity: "MAJOR", rule: "javascript:S8786" }
    ]);

    assert.equal(result[0].id, "security");
    assert.equal(result[0].priorityScore, 80);
    assert.equal(result[1].priorityScore, 70);
});

test("sorts issues by descending priority", () => {
    const result = prioritizeIssues([
        { id: "minor", severity: "MINOR" },
        { id: "major", severity: "MAJOR" },
        { id: "critical", severity: "CRITICAL" }
    ]);

    assert.deepEqual(
        result.map(issue => issue.id),
        ["critical", "major", "minor"]
    );
});

test("preserves original SonarQube metadata", () => {
    const issue = {
        key: "issue-123",
        severity: "MAJOR",
        rule: "javascript:S8786",
        filePath: "src/example.js",
        line: 12
    };

    const result = prioritizeIssues([issue]);

    assert.equal(result[0].key, "issue-123");
    assert.equal(result[0].filePath, "src/example.js");
    assert.equal(result[0].line, 12);
});

test("does not modify the original array or issue objects", () => {
    const issue = { id: "1", severity: "MAJOR" };
    const input = [issue];

    const result = prioritizeIssues(input);

    assert.notEqual(result, input);
    assert.equal(input[0].priorityScore, undefined);
});

test("rejects non-array input", () => {
    assert.throws(
        () => prioritizeIssues(null),
        /Issues must be an array/
    );
});
