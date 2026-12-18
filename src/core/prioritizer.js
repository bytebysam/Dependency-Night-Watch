const SEVERITY_POINTS = {
    high: 60,
    medium: 35,
    low: 15
};

const CATEGORY_POINTS = {
    empty_error_handler: 25,
    unsafe_type: 15,
    debug_statement: 10,
    unfinished_work: 10,
    large_file: 8,
    long_line: 5
};

function calculateScore(issue) {
    const severity = SEVERITY_POINTS[issue.severity] ?? 0;
    const category = CATEGORY_POINTS[issue.category] ?? 0;

    return Math.min(100, severity + category);
}

function getPriority(score) {
    if (score >= 80) return "CRITICAL";
    if (score >= 60) return "HIGH";
    if (score >= 35) return "MEDIUM";
    return "LOW";
}

export function prioritizeIssues(issues) {
    return issues
        .map(issue => {
            const score = calculateScore(issue);

            return {
                ...issue,
                priorityScore: score,
                priority: getPriority(score)
            };
        })
        .sort((a, b) => b.priorityScore - a.priorityScore);
}
