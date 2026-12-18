
import "dotenv/config";

const demoIssues = [
  {
    key: "ISSUE-001",
    severity: "CRITICAL",
    message: "Hardcoded password detected",
    file: "src/config.js",
    status: "OPEN"
  },
  {
    key: "ISSUE-002",
    severity: "MAJOR",
    message: "Unused variable detected",
    file: "src/utils.js",
    status: "OPEN"
  },
  {
    key: "ISSUE-003",
    severity: "MINOR",
    message: "Function is too complex",
    file: "src/app.js",
    status: "OPEN"
  }
];

export async function scanIssues() {
  const token = process.env.SONAR_TOKEN;
  const projectKey = process.env.SONAR_PROJECT_KEY;

  if (!token || !projectKey) {
    console.log("Running in DEMO mode.");
    return demoIssues;
  }

  const url = new URL("https://sonarcloud.io/api/issues/search");
  url.searchParams.set("componentKeys", projectKey);
  url.searchParams.set("resolved", "false");

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new Error(`SonarQube API error: ${response.status}`);
  }

  const data = await response.json();
  return data.issues;
}
