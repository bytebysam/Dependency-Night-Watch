import { readdir, stat } from "node:fs/promises";
import path from "node:path";

const IGNORED_DIRECTORIES = new Set([
    ".git",
    "node_modules",
    "dist",
    "build",
    "coverage",
    ".next"
]);

const MAX_FILES = 500;

export async function scanRepository(root = process.cwd()) {
    const absoluteRoot = path.resolve(root);
    const files = [];
    const errors = [];
    let truncated = false;

    async function walk(directory) {
        if (truncated) return;

        let entries;

        try {
            entries = await readdir(directory, { withFileTypes: true });
        } catch (error) {
            errors.push({
                path: path.relative(absoluteRoot, directory),
                message: error.message
            });
            return;
        }

        for (const entry of entries) {
            if (truncated) break;

            const fullPath = path.join(directory, entry.name);

            if (entry.isSymbolicLink()) continue;

            if (entry.isDirectory()) {
                if (!IGNORED_DIRECTORIES.has(entry.name)) {
                    await walk(fullPath);
                }
                continue;
            }

            if (!entry.isFile()) continue;

            if (files.length >= MAX_FILES) {
                truncated = true;
                break;
            }

            try {
                const details = await stat(fullPath);

                files.push({
                    path: path.relative(absoluteRoot, fullPath),
                    extension: path.extname(entry.name) || "[no extension]",
                    sizeBytes: details.size
                });
            } catch (error) {
                errors.push({
                    path: path.relative(absoluteRoot, fullPath),
                    message: error.message
                });
            }
        }
    }

    await walk(absoluteRoot);

    const extensionCounts = {};

    for (const file of files) {
        extensionCounts[file.extension] =
            (extensionCounts[file.extension] || 0) + 1;
    }

    return {
        root: absoluteRoot,
        scannedAt: new Date().toISOString(),
        totalFiles: files.length,
        truncated,
        extensionCounts,
        files,
        errors
    };
}
