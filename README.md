# Dependency Night Watch

**Dependency Night Watch** is a repository analysis and technical-debt workflow that helps developers identify, prioritise, and review code-quality issues.

It retrieves findings from SonarCloud, analyses technical debt, and can prepare proposed fixes for review. A controlled Tirion execution component supports scoped task execution, while checkpoints and structured event logs make workflow progress traceable.

## Features

- Repository scanning with file metadata and scan-error reporting.
- SonarCloud issue retrieval with pagination and response validation.
- Repository-relative issue path normalization and traversal-path rejection.
- Severity-based issue prioritization.
- Technical-debt analysis with fix previews and optional apply mode.
- Tirion task execution with workspace-scoped access and required shell sandboxing.
- Configurable execution timeouts and structured result validation.
- Captured process output and explicit task success/failure events.
- Checkpoint persistence and workflow resumption.
- JSONL event logs for workflow observability.
- Automated tests using Node.js's built-in test runner.

## Architecture

```text
src/
├── agents/
│   ├── planner.js
│   └── scannerAgent.js
├── core/
│   ├── debtAnalyzer.js
│   ├── fixEngine.js
│   ├── prioritizer.js
│   ├── testRunner.js
│   └── tirionRunner.js
├── storage/
│   ├── checkpointStore.js
│   └── runLogger.js
├── tools/
│   ├── repositoryScanner.js
│   └── sonarScanner.js
├── workflows/
│   ├── taskRunner.js
│   └── tirionTask.js
└── cli.js

tests/
```

## Requirements

- Node.js 22 or later
- npm
- A SonarCloud project and access token
- Tirion installed with a trusted absolute executable path

## Installation

Install the project dependencies:

    npm install

Create your local environment file:

    cp .env.example .env

Configure SONAR_TOKEN, SONAR_PROJECT_KEY, SONAR_URL, and TIRION_BIN in `.env`.

Never commit `.env` or expose your access tokens.

## Running Tests

Run the automated test suite:

    npm test

## Local Repository Analysis CLI

Run repository analysis in preview mode:

    node src/cli.js /absolute/path/to/target-repository

To apply eligible proposed fixes:

    node src/cli.js /absolute/path/to/target-repository --apply

The CLI generates a JSON report under the `reports/` directory.

## Tirion Execution

The Tirion runner supports controlled task execution with:

- An explicitly configured absolute executable path.
- A specified workspace.
- Workspace-scoped access and required shell sandboxing.
- Configurable execution timeouts.
- Structured JSON result validation.
- Captured standard output and error output.

Failed or invalid execution results are reported as failures.

## Workflow Persistence

Workflow state and execution events are stored locally:

- `runs/checkpoints/` stores workflow checkpoints.
- `runs/logs/` stores JSONL execution logs.

These runtime files are excluded from Git tracking.

## Omega Integration

The repository includes a read-only repository-scanner agent definition using the Omega SDK. It provides an integration point for repository inspection; it does not establish a fully autonomous end-to-end Omega orchestration workflow.

## Security

- Keep API tokens in local environment variables.
- Configure Tirion using a trusted absolute executable path.
- Use workspace-scoped execution and the required shell sandbox.
- Review proposed fixes before enabling apply mode.
- Only inspect or modify repositories you are authorized to access.

## License

This project is licensed under the ISC License.
