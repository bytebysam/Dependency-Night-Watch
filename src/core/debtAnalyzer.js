import { readFile } from "node:fs/promises";
import path from "node:path";
import { scanRepository } from "../tools/repositoryScanner.js";

const EXTENSIONS = new Set([
    ".js", ".jsx", ".ts", ".tsx", ".java",
    ".cpp", ".c", ".h", ".hpp", ".py", ".go", ".rs"
]);

export async function analyzeRepository(root = process.cwd()) {
    const absoluteRoot = path.resolve(root);
    const scan = await scanRepository(absoluteRoot);
    const issues = [];

    for (const file of scan.files) {
        if (!EXTENSIONS.has(file.extension)) continue;

        let content;

        try {
            content = await readFile(
                path.join(absoluteRoot, file.path), "utf8"
            );
        } catch {
            continue;
        }

        const lines = content.split(/\r?\n/);

        function report(line, category, severity, message, suggestion) {
            issues.push({
                id: `ISSUE-${String(issues.length + 1).padStart(4, "0")}`,
                file: file.path,
                line,
                category,
                severity,
                message,
                suggestion
            });
        }

        lines.forEach((text, index) => {
            const line = index + 1;

            if (/\b(TODO|FIXME|HACK)\b/i.test(text)) {
                report(line, "unfinished_work",
                    /FIXME|HACK/i.test(text) ? "medium" : "low",
                    "Unfinished work marker found.",
                    "Review and complete or remove this marker.");
            }

            if (/\bconsole\.log\s*\(/.test(text)) {
                report(line, "debug_statement", "low",
                    "Console logging found.",
                    "Remove temporary debugging output or use structured logging.");
            }

            if (/\bdebugger\s*;?/.test(text)) {
                report(line, "debug_statement", "medium",
                    "Debugger statement found.",
                    "Remove debugger statements before production.");
            }

            if (/\bany\b/.test(text) &&
                /\.(ts|tsx)$/.test(file.path) &&
                /:\s*any\b|<any>/.test(text)) {
                report(line, "unsafe_type", "medium",
                    "Explicit TypeScript any type found.",
                    "Use a specific type or unknown with type checks.");
            }

            if (text.length > 180) {
                report(line, "long_line", "low",
                    `Long line detected (${text.length} characters).`,
                    "Consider splitting the expression.");
            }
        });

        if (lines.length > 500) {
            report(1, "large_file", "medium",
                `Large file contains ${lines.length} lines.`,
                "Consider splitting it into smaller modules.");
        }
    }

    const severityCounts = { high: 0, medium: 0, low: 0 };

    for (const issue of issues) {
        severityCounts[issue.severity]++;
    }

    return {
        repository: absoluteRoot,
        analyzedAt: new Date().toISOString(),
        filesScanned: scan.totalFiles,
        totalIssues: issues.length,
        severityCounts,
        issues
    };
}
