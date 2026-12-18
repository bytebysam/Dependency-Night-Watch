import { spawn } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";

async function exists(file) {
    try {
        await access(file);
        return true;
    } catch {
        return false;
    }
}

export async function detectTestRunner(root) {
    const projectRoot = path.resolve(root);

    if (await exists(path.join(projectRoot, "pom.xml"))) {
        return {
            type: "maven",
            command: "mvn",
            args: ["test"],
            cwd: projectRoot
        };
    }

    const packagePath = path.join(projectRoot, "package.json");

    if (await exists(packagePath)) {
        const pkg = JSON.parse(await readFile(packagePath, "utf8"));

        if (pkg.scripts?.test) {
            return {
                type: "npm",
                command: "npm",
                args: ["test"],
                cwd: projectRoot
            };
        }
    }

    throw new Error("No supported test runner found.");
}

export async function runTests(root, timeoutMs = 300000) {
    const config = await detectTestRunner(root);

    console.log(`Detected test runner: ${config.type}`);
    console.log(`Working directory: ${config.cwd}`);
    console.log(`Command: ${config.command} ${config.args.join(" ")}`);

    const startedAt = Date.now();

    return new Promise((resolve, reject) => {
        const child = spawn(config.command, config.args, {
            cwd: config.cwd,
            stdio: ["ignore", "pipe", "pipe"]
        });

        let output = "";
        let timedOut = false;

        function capture(data) {
            const text = data.toString();
            output += text;
            process.stdout.write(text);
        }

        child.stdout.on("data", capture);
        child.stderr.on("data", capture);

        const timer = setTimeout(() => {
            timedOut = true;
            child.kill("SIGTERM");
        }, timeoutMs);

        child.on("error", error => {
            clearTimeout(timer);
            reject(error);
        });

        child.on("close", exitCode => {
            clearTimeout(timer);

            resolve({
                runner: config.type,
                status: timedOut
                    ? "TIMEOUT"
                    : exitCode === 0
                        ? "PASSED"
                        : "FAILED",
                exitCode,
                durationMs: Date.now() - startedAt,
                output
            });
        });
    });
}
