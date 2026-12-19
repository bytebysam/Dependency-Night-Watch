import "dotenv/config";

const DEFAULT_BASE_URL = "https://sonarcloud.io";
const PAGE_SIZE = 500;
const MAX_SEARCH_RESULTS = 10000;

function normalizeComponentPath(component, projectKey) {
    if (typeof component !== "string") return null;

    const prefix = `${projectKey}:`;
    if (!component.startsWith(prefix)) return null;

    const relativePath = component.slice(prefix.length);
    const segments = relativePath.split("/");

    if (
        !relativePath ||
        relativePath.startsWith("/") ||
        relativePath.includes("\\") ||
        segments.some(segment => segment === ".." || segment === "")
    ) {
        return null;
    }

    return relativePath;
}

function normalizeIssue(issue, projectKey) {
    if (!issue || typeof issue !== "object" || !issue.key) {
        throw new Error("SonarQube returned an invalid issue record");
    }

    return {
        ...issue,
        filePath: normalizeComponentPath(issue.component, projectKey),
        line: issue.line ?? null,
        rule: issue.rule ?? null
    };
}

export async function scanIssues({
    token = process.env.SONAR_TOKEN,
    projectKey = process.env.SONAR_PROJECT_KEY,
    baseUrl = process.env.SONAR_URL ?? DEFAULT_BASE_URL,
    fetchImpl = globalThis.fetch
} = {}) {
    if (!token) {
        throw new Error("Missing SONAR_TOKEN environment variable");
    }

    if (!projectKey) {
        throw new Error("Missing SONAR_PROJECT_KEY environment variable");
    }

    if (typeof fetchImpl !== "function") {
        throw new Error("A valid fetch implementation is required");
    }

    let parsedBaseUrl;

    try {
        parsedBaseUrl = new URL(baseUrl);
    } catch {
        throw new Error("Invalid SonarQube base URL");
    }

    if (parsedBaseUrl.protocol !== "https:" && parsedBaseUrl.hostname !== "localhost") {
        throw new Error("SonarQube API URL must use HTTPS");
    }

    const allIssues = [];
    let page = 1;
    let total = null;

    while (true) {
        const url = new URL("/api/issues/search", parsedBaseUrl);

        url.searchParams.set("componentKeys", projectKey);
        url.searchParams.set("resolved", "false");
        url.searchParams.set("p", String(page));
        url.searchParams.set("ps", String(PAGE_SIZE));

        const response = await fetchImpl(url, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json"
            }
        });

        if (!response.ok) {
            const message = response.status === 401 || response.status === 403
                ? "SonarQube authentication or project permission failed"
                : response.status === 429
                    ? "SonarQube rate limit reached; retry later"
                    : `SonarQube API request failed: HTTP ${response.status}`;

            throw new Error(message);
        }

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("SonarQube returned invalid JSON");
        }

        if (!Array.isArray(data.issues)) {
            throw new Error("SonarQube response is missing the issues array");
        }

        const reportedTotal = data.paging?.total ?? data.total;

        if (!Number.isInteger(reportedTotal) || reportedTotal < 0) {
            throw new Error("SonarQube response contains an invalid issue total");
        }

        if (total === null) {
            total = reportedTotal;

            if (total > MAX_SEARCH_RESULTS) {
                throw new Error(
                    `SonarQube issue search returned ${total} issues; ` +
                    `the supported search limit is ${MAX_SEARCH_RESULTS}. ` +
                    "Narrow the scan using project or issue filters."
                );
            }
        }

        if (reportedTotal !== total) {
            throw new Error("SonarQube issue total changed during pagination");
        }

        allIssues.push(...data.issues.map(issue => normalizeIssue(issue, projectKey)));

        if (allIssues.length > total) {
            throw new Error("SonarQube returned more issues than its reported total");
        }

        if (allIssues.length === total) {
            break;
        }

        if (data.issues.length === 0) {
            throw new Error(
                "SonarQube returned an empty page before all issues were retrieved"
            );
        }

        page += 1;
    }

    return allIssues;
}
