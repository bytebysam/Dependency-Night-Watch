import { scanRepository } from "./tools/repositoryScanner.js";

const result = await scanRepository();

console.log("\nREPOSITORY SCAN");
console.log("================");
console.log("Root:", result.root);
console.log("Files found:", result.totalFiles);
console.log("Truncated:", result.truncated);
console.log("\nFile types:");

for (const [extension, count] of Object.entries(result.extensionCounts)) {
    console.log(`  ${extension}: ${count}`);
}

console.log("\nFirst 20 files:");

for (const file of result.files.slice(0, 20)) {
    console.log(`  ${file.path} (${file.sizeBytes} bytes)`);
}

if (result.errors.length > 0) {
    console.log("\nScan errors:", result.errors.length);
}

console.log("\nREPOSITORY SCANNER TEST PASSED");
