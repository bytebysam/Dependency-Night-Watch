const SEVERITY_WEIGHT = {
    BLOCKER: 100,
    CRITICAL: 90,
    MAJOR: 70,
    MINOR: 40,
    INFO: 10
};

const SECURITY_RULE_PREFIXES = [
    "jssecurity:",
    "security:"
];

function calculatePriorityScore(issue) {
    const severity = String(issue.severity ?? "").toUpperCase();
    const baseScore = SEVERITY_WEIGHT[severity] ?? 0;

    const rule = String(issue.rule ?? "").toLowerCase();
    const securityBonus = SECURITY_RULE_PREFIXES.some(prefix =>
        rule.startsWith(prefix)
    ) ? 10 : 0;

    return Math.min(100, baseScore + securityBonus);
}

function getPriority(score) {
    if (score >= 90) return "CRITICAL";
    if (score >= 70) return "HIGH";
    if (score >= 40) return "MEDIUM";
    return "LOW";
}

export function prioritizeIssues(issues) {
    if (!Array.isArray(issues)) {
        throw new TypeError("Issues must be an array");
    }

    return issues
        .map(issue => {
            const priorityScore = calculatePriorityScore(issue);

            return {
                ...issue,
                priorityScore,
                priority: getPriority(priorityScore)
            };
        })
        .sort((a, b) => b.priorityScore - a.priorityScore);
}
