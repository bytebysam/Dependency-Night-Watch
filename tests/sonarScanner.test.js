import test from "node:test";
import assert from "node:assert/strict";

import { scanIssues } from "../src/tools/sonarScanner.js";

function createResponse(issues, total, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => ({
            issues,
            paging: {
                pageIndex: 1,
                pageSize: 500,
                total
            }
        })
    };
}

async function scanSingleIssue(issue) {
    return scanIssues({
        ...config,
        fetchImpl: async () => createResponse([issue], 1)
    });
}

const config = {
    token: "test-token",
    projectKey: "sample-project",
    baseUrl: "https://sonarcloud.io"
};

test("retrieves and normalizes SonarQube issues", async () => {
    const issue = {
        key: "ISSUE-1",
        severity: "CRITICAL",
        message: "Example finding",
        component: "sample-project:src/app.js",
        line: 12
    };

    const result = await scanIssues({
        ...config,
        fetchImpl: async () => createResponse([issue], 1)
    });

    assert.equal(result.length, 1);
    assert.equal(result[0].key, "ISSUE-1");
    assert.equal(result[0].filePath, "src/app.js");
    assert.equal(result[0].line, 12);
    assert.equal(result[0].severity, "CRITICAL");
});

test("retrieves all pages of issues", async () => {
    const requestedPages = [];

    const result = await scanIssues({
        ...config,
        fetchImpl: async url => {
            const page = Number(url.searchParams.get("p"));
            requestedPages.push(page);

            if (page === 1) {
                return createResponse(
                    Array.from({ length: 500 }, (_, index) => ({
                        key: `ISSUE-${index + 1}`
                    })),
                    501
                );
            }

            return createResponse([{ key: "ISSUE-501" }], 501);
        }
    });

    assert.equal(result.length, 501);
    assert.deepEqual(requestedPages, [1, 2]);
});

test("sends authentication and project filters", async () => {
    let requestUrl;
    let requestOptions;

    await scanIssues({
        ...config,
        fetchImpl: async (url, options) => {
            requestUrl = url;
            requestOptions = options;
            return createResponse([], 0);
        }
    });

    assert.equal(
        requestUrl.searchParams.get("componentKeys"),
        "sample-project"
    );
    assert.equal(requestUrl.searchParams.get("resolved"), "false");
    assert.equal(requestUrl.searchParams.get("ps"), "500");
    assert.equal(
        requestOptions.headers.Authorization,
        "Bearer test-token"
    );
});

test("rejects missing credentials", async () => {
    await assert.rejects(
        scanIssues({
            token: "",
            projectKey: "sample-project"
        }),
        /Missing SONAR_TOKEN/
    );

    await assert.rejects(
        scanIssues({
            token: "test-token",
            projectKey: ""
        }),
        /Missing SONAR_PROJECT_KEY/
    );
});

test("rejects authentication failures", async () => {
    await assert.rejects(
        scanIssues({
            ...config,
            fetchImpl: async () => createResponse([], 0, 401)
        }),
        /authentication or project permission failed/
    );
});

test("reports rate limiting clearly", async () => {
    await assert.rejects(
        scanIssues({
            ...config,
            fetchImpl: async () => createResponse([], 0, 429)
        }),
        /rate limit reached/
    );
});

test("rejects invalid API response shapes", async () => {
    await assert.rejects(
        scanIssues({
            ...config,
            fetchImpl: async () => ({
                ok: true,
                status: 200,
                json: async () => ({ unexpected: [] })
            })
        }),
        /missing the issues array/
    );
});

test("rejects issue totals above the search limit", async () => {
    await assert.rejects(
        scanIssues({
            ...config,
            fetchImpl: async () => createResponse([], 12000)
        }),
        /supported search limit is 10000/
    );
});

test("rejects more issues than the reported total", async () => {
    await assert.rejects(
        scanIssues({
            ...config,
            fetchImpl: async () => createResponse(
                [{ key: "ISSUE-1" }, { key: "ISSUE-2" }],
                1
            )
        }),
        /more issues than its reported total/
    );
});

test("rejects empty pages before reaching the reported total", async () => {
    await assert.rejects(
        scanIssues({
            ...config,
            fetchImpl: async () => createResponse([], 10)
        }),
        /empty page before all issues/
    );
});

const componentPathCases = [
    {
        name: "normalizes valid Sonar component paths to repository-relative paths",
        key: "ISSUE-PATH",
        component: "sample-project:src/tools/scanner.js",
        expected: "src/tools/scanner.js"
    },
    {
        name: "rejects component paths from another project",
        key: "ISSUE-PREFIX",
        component: "another-project:src/app.js",
        expected: null
    },
    {
        name: "rejects component paths containing traversal segments",
        key: "ISSUE-TRAVERSAL",
        component: "sample-project:src/../secret.js",
        expected: null
    },
    {
        name: "rejects component paths containing backslashes",
        key: "ISSUE-BACKSLASH",
        component: "sample-project:src\\\\app.js",
        expected: null
    },
    {
        name: "returns null for project-level components without a file path",
        key: "ISSUE-PROJECT",
        component: "sample-project",
        expected: null
    }
];

for (const { name, key, component, expected } of componentPathCases) {
    test(name, async () => {
        const result = await scanSingleIssue({ key, component });
        assert.equal(result[0].filePath, expected);
    });
}
