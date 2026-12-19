import test from "node:test";
import assert from "node:assert/strict";

import { prioritizeIssues } from "../src/core/prioritizer.js";

test("calculates priority scores correctly", () => {
    const issues = [
        { id: "1", severity: "high", category: "debug_statement" },
        { id: "2", severity: "medium", category: "unsafe_type" },
        { id: "3", severity: "low", category: "long_line" },
        { id: "4", severity: "high", category: "empty_error_handler" }
    ];

    const result = prioritizeIssues(issues);

    assert.equal(result.find(issue => issue.id === "1").priorityScore, 70);
    assert.equal(result.find(issue => issue.id === "2").priorityScore, 50);
    assert.equal(result.find(issue => issue.id === "3").priorityScore, 20);
    assert.equal(result.find(issue => issue.id === "4").priorityScore, 85);
});

test("assigns the correct priority levels", () => {
    const issues = [
        { id: "critical", severity: "high", category: "empty_error_handler" },
        { id: "high", severity: "high", category: "debug_statement" },
        { id: "medium", severity: "medium", category: "unsafe_type" },
        { id: "low", severity: "low", category: "long_line" }
    ];

    const result = prioritizeIssues(issues);
    const priorities = Object.fromEntries(
        result.map(issue => [issue.id, issue.priority])
    );

    assert.equal(priorities.critical, "CRITICAL");
    assert.equal(priorities.high, "HIGH");
    assert.equal(priorities.medium, "MEDIUM");
    assert.equal(priorities.low, "LOW");
});

test("sorts issues by descending priority score", () => {
    const issues = [
        { id: "low", severity: "low", category: "long_line" },
        { id: "critical", severity: "high", category: "empty_error_handler" },
        { id: "medium", severity: "medium", category: "unsafe_type" }
    ];

    const result = prioritizeIssues(issues);

    assert.deepEqual(
        result.map(issue => issue.id),
        ["critical", "medium", "low"]
    );
});

test("caps priority scores at 100", () => {
    const issues = [
        { id: "1", severity: "high", category: "empty_error_handler" }
    ];

    const result = prioritizeIssues(issues);

    assert.equal(result[0].priorityScore, 85);
    assert.ok(result[0].priorityScore <= 100);
});

test("handles unknown severity and category values", () => {
    const issues = [
        { id: "1", severity: "unknown", category: "unknown" }
    ];

    const result = prioritizeIssues(issues);

    assert.equal(result[0].priorityScore, 0);
    assert.equal(result[0].priority, "LOW");
});

test("handles an empty issue list", () => {
    assert.deepEqual(prioritizeIssues([]), []);
});

test("does not modify the original issue objects", () => {
    const issue = {
        id: "1",
        severity: "high",
        category: "debug_statement"
    };

    const original = { ...issue };

    prioritizeIssues([issue]);

    assert.deepEqual(issue, original);
});
