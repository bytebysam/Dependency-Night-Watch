import { createOmega } from "@future-agi/omega-sdk";
import { scannerAgent } from "./agents/scannerAgent.js";

export const omega = createOmega({
    agents: [scannerAgent],
    defaultAgent: "repository-scanner"
});
