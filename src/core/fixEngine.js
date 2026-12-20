import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const SAFE_FIXES = {
    debug_statement: {
        pattern: /^\\s*debugger\\s*;?\\s*(?:\\/\\/.*)?$/,
        description: "Remove standalone debugger statement"
    }
};

function resolveInsideRoot(root, relativePath) {
    const absoluteRoot = path.resolve(root);
    const filePath = path.resolve(absoluteRoot, relativePath);
    const relative = path.relative(absoluteRoot, filePath);

    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
        throw new Error(`Unsafe file path: ${relativePath}`);
    }

    return { absoluteRoot, filePath, relative };
}

export async function previewFixes(root, issues) {
    const proposals = [];

    for (const issue of issues) {
        const rule = SAFE_FIXES[issue.category];

        if (!rule || !Number.isInteger(issue.line) || issue.line < 1 ||
            typeof issue.file !== "string") {
            continue;
        }

        let filePath;

        try {
            ({ filePath } = resolveInsideRoot(root, issue.file));
        } catch {
            continue;
        }

        const content = await readFile(filePath, "utf8");
        const lines = content.split(/\\r?\\n/);
        const index = issue.line - 1;

        if (index >= lines.length) continue;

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

        if (!Number.isInteger(proposal.line) || proposal.line < 1 ||
            typeof proposal.file !== "string" ||
            typeof proposal.before !== "string") {
            throw new Error("Invalid fix proposal.");
        }

        const { relative } = resolveInsideRoot(root, proposal.file);

        if (!grouped.has(relative)) {
            grouped.set(relative, new Map());
        }

        const fileProposals = grouped.get(relative);
        const existing = fileProposals.get(proposal.line);

        if (existing && existing.before !== proposal.before) {
            throw new Error(
                `Conflicting proposals for ${relative}:${proposal.line}`
            );
        }

        fileProposals.set(proposal.line, proposal);
    }

    for (const [relativePath, proposalMap] of grouped) {
        const { filePath } = resolveInsideRoot(root, relativePath);
        const fileProposals = [...proposalMap.values()];
        const original = await readFile(filePath, "utf8");
        const newline = original.includes("\\r\\n") ? "\\r\\n" : "\\n";
        const lines = original.split(/\\r?\\n/);

        for (const proposal of fileProposals) {
            const index = proposal.line - 1;

            if (index >= lines.length || lines[index] !== proposal.before) {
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

        await writeFile(filePath, updatedLines.join(newline), "utf8");

        applied.push({
            file: relativePath,
            fixesApplied: fileProposals.length
        });
    }

    return applied;
}
