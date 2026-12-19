import "dotenv/config";
import { spawn } from "node:child_process";
import {
    mkdtemp,
    readFile,
    rm,
    stat
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const DEFAULT_TIMEOUT_MS = 300000;
const MAX_OUTPUT_CHARS = 2_000_000;

function appendOutput(current, chunk) {
    const next = current + chunk.toString("utf8");

    if (next.length <= MAX_OUTPUT_CHARS) return next;

    return next.slice(-MAX_OUTPUT_CHARS);
}

function parseResult(content) {
    try {
        return JSON.parse(content);
    } catch {
        throw new Error("Tirion returned invalid result JSON");
    }
}

export async function runTirionTask({
    workspace,
    prompt,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    command = process.env.TIRION_BIN
}) {
    if (typeof workspace !== "string" || !workspace.trim()) {
        throw new Error("A workspace directory is required");
    }

    if (typeof prompt !== "string" || !prompt.trim()) {
        throw new Error("A non-empty task prompt is required");
    }

    if (typeof command !== "string" || !path.isAbsolute(command)) {
        throw new Error("Tirion command must be configured as an absolute executable path");
    }

    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        throw new Error("timeoutMs must be a positive number");
    }

    const projectRoot = path.resolve(workspace);
    const workspaceInfo = await stat(projectRoot);

    if (!workspaceInfo.isDirectory()) {
        throw new Error("Workspace must be a directory");
    }

    const temporaryDirectory = await mkdtemp(
        path.join(os.tmpdir(), "night-watch-tirion-")
    );

    const resultFile = path.join(temporaryDirectory, "result.json");

    const args = [
        "-C", projectRoot,
        "--mode", "build",
        "--access", "workspace",
        "--shell-sandbox", "required",
        "--prompt-permission-mode", "fail-on-ask",
        "--timeout", String(Math.max(1, Math.ceil(timeoutMs / 1000))),
        "--format", "result-json",
        "--result-file", resultFile,
        "--prompt", "-"
    ];

    const startedAt = Date.now();

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let killTimer;

    try {
        const processResult = await new Promise((resolve, reject) => {
            const child = spawn(command, args, {
                cwd: projectRoot,
                stdio: ["pipe", "pipe", "pipe"]
            });

            const timer = setTimeout(() => {
                timedOut = true;
                child.kill("SIGTERM");

                killTimer = setTimeout(() => {
                    child.kill("SIGKILL");
                }, 1500);
            }, timeoutMs);

            child.stdout.on("data", chunk => {
                stdout = appendOutput(stdout, chunk);
            });

            child.stderr.on("data", chunk => {
                stderr = appendOutput(stderr, chunk);
            });

            child.once("error", error => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(error);
            });

            child.once("close", (exitCode, signal) => {
                if (settled) return;
                settled = true;

                clearTimeout(timer);
                clearTimeout(killTimer);

                resolve({ exitCode, signal });
            });

            child.stdin.on("error", () => {
                // A child that exits early may close stdin.
            });

            child.stdin.end(prompt);
        });

        let structuredResult = null;

        try {
            structuredResult = parseResult(
                await readFile(resultFile, "utf8")
            );
        } catch (error) {
            if (error.code !== "ENOENT") {
                stderr = appendOutput(stderr, `\n${error.message}`);
            }
        }

        const outcomeStatus = structuredResult?.outcome?.status;
        const resultExitCode = structuredResult?.exit_code;

        const completed =
            !timedOut &&
            processResult.exitCode === 0 &&
            outcomeStatus === "completed" &&
            resultExitCode === 0;

        return {
            status: timedOut
                ? "TIMEOUT"
                : completed
                    ? "COMPLETED"
                    : "FAILED",
            exitCode: processResult.exitCode,
            signal: processResult.signal,
            durationMs: Date.now() - startedAt,
            stdout,
            stderr,
            result: structuredResult,
            finalText: structuredResult?.final_text ?? null
        };
    } finally {
        clearTimeout(killTimer);

        await rm(temporaryDirectory, {
            recursive: true,
            force: true
        });
    }
}
