import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const SAFE_FIXES = {
    debug_statement: {
        pattern: /^\s*debugger\s*;?\s*(?:\/\/.*)?$/,
        description: "Remove standalone debugger statement"
    }
};

export async function previewFixes(root, issues) {
    const proposals = [];

    for (const issue of issues) {
        const rule = SAFE_FIXES[issue.category];

        if (!rule) continue;

        const absoluteRoot = path.resolve(root);
        const filePath = path.resolve(absoluteRoot, issue.file);
        const relative = path.relative(absoluteRoot, filePath);

        if (relative.startsWith("..") || path.isAbsolute(relative)) {
            continue;
        }

        const content = await readFile(filePath, "utf8");
        const lines = content.split(/\r?\n/);
        const index = issue.line - 1;

        if (index < 0 || index >= lines.length) continue;

        if (!rule.pattern.test(lines[index])) {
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

        if (!grouped.has(proposal.file)) {
            grouped.set(proposal.file, []);
        }

        grouped.get(proposal.file).push(proposal);
    }

    for (const [relativePath, fileProposals] of grouped) {
        const absoluteRoot = path.resolve(root);
        const filePath = path.resolve(absoluteRoot, relativePath);
        const relative = path.relative(absoluteRoot, filePath);

        if (relative.startsWith("..") || path.isAbsolute(relative)) {
            throw new Error(`Unsafe file path: ${relativePath}`);
        }

        const original = await readFile(filePath, "utf8");
        const newline = original.includes("\r\n") ? "\r\n" : "\n";
        const lines = original.split(/\r?\n/);

        for (const proposal of fileProposals) {
            const index = proposal.line - 1;

            if (lines[index] !== proposal.before) {
                throw new Error(
                    `File changed since preview: ${relativePath}:${proposal.line}`
                );
            }
        }

        const indexes = new Set(
            fileProposals.map(proposal => proposal.line - 1)
        );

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
