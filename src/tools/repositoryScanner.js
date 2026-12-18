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

export async function scanRepository(root = process.cwd()) {
    const files = [];
    const errors = [];
    const MAX_FILES = 500;

    async function walk(directory) {
        if (files.length >= MAX_FILES) return;

        let entries;

        try {
            entries = await readdir(directory, { withFileTypes: true });
        } catch (error) {
            errors.push({
                path: path.relative(root, directory),
                message: error.message
            });
            return;
        }

        for (const entry of entries) {
            if (files.length >= MAX_FILES) break;

            const fullPath = path.join(directory, entry.name);

            if (entry.isSymbolicLink()) continue;

            if (entry.isDirectory()) {
                if (!IGNORED_DIRECTORIES.has(entry.name)) {
                    await walk(fullPath);
                }
                continue;
            }

            if (!entry.isFile()) continue;

            try {
                const details = await stat(fullPath);

                files.push({
                    path: path.relative(root, fullPath),
                    extension: path.extname(entry.name) || "[no extension]",
                    sizeBytes: details.size
                });
            } catch (error) {
                errors.push({
                    path: path.relative(root, fullPath),
                    message: error.message
                });
            }
        }
    }

    await walk(root);

    const extensionCounts = {};

    for (const file of files) {
        extensionCounts[file.extension] =
            (extensionCounts[file.extension] || 0) + 1;
    }

    return {
        root,
        scannedAt: new Date().toISOString(),
        totalFiles: files.length,
        truncated: files.length >= MAX_FILES,
        extensionCounts,
        files,
        errors
    };
}
