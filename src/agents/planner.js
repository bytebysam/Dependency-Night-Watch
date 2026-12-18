
const severityWeight = {
    BLOCKER: 5,
    CRITICAL: 4,
    MAJOR: 3,
    MINOR: 2,
    INFO: 1
};

export function prioritizeIssues(issues) {
    return [...issues].sort((a, b) => {
        const weightA = severityWeight[a.severity] ?? 0;
        const weightB = severityWeight[b.severity] ?? 0;

        return weightB - weightA;
    });
}
