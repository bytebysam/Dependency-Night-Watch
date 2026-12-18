import { omega } from "./omega.js";

console.log("Starting Tech Debt Night Crew...");
console.log("Registering Repository Scanner with Omega...");

const result = await omega.run(
    "repository-scanner",
    "Inspect this repository and report its structure."
);

console.log("\nOMEGA AGENT RESULT");
console.log("==================");
console.dir(result, { depth: 5 });

console.log("\nOMEGA INTEGRATION TEST COMPLETED");
