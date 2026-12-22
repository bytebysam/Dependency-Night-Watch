import {
    readFile,
    writeFile,
    realpath
} from "node:fs/promises";
import path from "node:path";

function isStandaloneDebugger(line) {
    if (typeof line !== "string") return false;

    let index = 0;

    while (line[index] === " " || line[index] === "\t") {
        index++;
    }

    if (!line.startsWith("debugger", index)) return false;

    index += "debugger".length;

    while (line[index] === " " || line[index] === "\t") {
        index++;
    }

    if (line[index] === ";") {
        index++;
    }

    while (line[index] === " " || line[index] === "\t") {
        index++;
    }

    return index === line.length || line.startsWith("//", index);
}

const SAFE_FIXES = {
    debug_statement: {
        matches: isStandaloneDebugger,
        description: "Remove standalone debugger statement"
    }
};

async function resolveSafeFile(root, relativePath) {
    const absoluteRoot = path.resolve(root);
    const realRoot = await realpath(absoluteRoot);
    const candidate = path.resolve(realRoot, relativePath);
    const relative = path.relative(realRoot, candidate);

    if (
        !relative ||
        relative.startsWith("..") ||
        path.isAbsolute(relative)
    ) {
        throw new Error(`Unsafe file path: ${relativePath}`);
    }

    const realFile = await realpath(candidate);
    const realRelative = path.relative(realRoot, realFile);

    if (
        realRelative.startsWith("..") ||
        path.isAbsolute(realRelative)
    ) {
        throw new Error(`Unsafe file path: ${relativePath}`);
    }

    return realFile;
}

export async function previewFixes(root, issues) {
    const proposals = [];

    for (const issue of issues) {
        const rule = SAFE_FIXES[issue.category];

        if (!rule) continue;

        if (!Number.isSafeInteger(issue.line) || issue.line < 1) {
            continue;
        }

        let filePath;

        try {
            filePath = await resolveSafeFile(root, issue.file);
        } catch {
            continue;
        }

        let content;

        try {
            content = await readFile(filePath, "utf8");
        } catch {
            continue;
        }

        const lines = content.split(/\r?\n/);
        const index = issue.line - 1;

        if (index >= lines.length) continue;

        if (!rule.matches(lines[index])) {
            proposals.push({
                issueId: issue.id,
                file: issue.file,
                line: issue.line,
                status: "MANUAL_REVIEW",
                description: "Source line did not match the safe-fix rule."
            });
            continue;
        }

        proposals.push({
            issueId: issue.id,
            category: issue.category,
            file: issue.file,
            line: issue.line,
            status: "PROPOSED",
            description: rule.description,
            before: lines[index],
            after: ""
        });
    }

    return proposals;
}

export async function applyFixes(root, proposals) {
    const applied = [];
    const grouped = new Map();

    for (const proposal of proposals) {
        if (proposal.status !== "PROPOSED") continue;

        const rule = SAFE_FIXES[proposal.category];

        if (!rule) {
            throw new Error("Unsupported automatic fix category");
        }

        if (
            !Number.isSafeInteger(proposal.line) ||
            proposal.line < 1 ||
            typeof proposal.before !== "string" ||
            !rule.matches(proposal.before)
        ) {
            throw new Error("Invalid or unsafe fix proposal");
        }

        if (!grouped.has(proposal.file)) {
            grouped.set(proposal.file, []);
        }

        grouped.get(proposal.file).push(proposal);
    }

    for (const [relativePath, fileProposals] of grouped) {
        const filePath = await resolveSafeFile(root, relativePath);
        const original = await readFile(filePath, "utf8");
        const newline = original.includes("\r\n") ? "\r\n" : "\n";
        const lines = original.split(/\r?\n/);

        const indexes = new Set();

        for (const proposal of fileProposals) {
            const index = proposal.line - 1;

            if (index >= lines.length) {
                throw new Error(
                    `Invalid proposal line: ${relativePath}:${proposal.line}`
                );
            }

            if (indexes.has(index)) {
                throw new Error(
                    `Duplicate fix proposal: ${relativePath}:${proposal.line}`
                );
            }

            if (lines[index] !== proposal.before) {
                throw new Error(
                    `File changed since preview: ${relativePath}:${proposal.line}`
                );
            }

            if (!SAFE_FIXES[proposal.category].matches(lines[index])) {
                throw new Error(
                    `Unsafe fix proposal: ${relativePath}:${proposal.line}`
                );
            }

            indexes.add(index);
        }

        const updatedLines = lines.filter(
            (_, index) => !indexes.has(index)
        );

        await writeFile(
            filePath,
            updatedLines.join(newline),
            "utf8"
        );

        applied.push({
            file: relativePath,
            fixesApplied: fileProposals.length
        });
    }

    return applied;
}
