// Starts the assistant in the page. The page works without it.
const GREETING = "Ask about violations, permits, food inspections or 311 requests at an address, or about other public records in a city, county or state. Or paste a rental listing with its city and street address, and I check what it claims. I name the dataset behind every answer.";

async function start() {
  const status = document.querySelector("#assistant-status");
  const base = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
    // The same test as the runtime's "API key required" badge.
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    status.textContent = needsKey ? "The chat needs an AI provider. Connect one in AI model settings below. The rest of the page works without it." : "The chat is ready.";
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (!needsKey && first) first.textContent = GREETING;
  } catch (error) {
    status.textContent = "The chat could not load. The rest of the page still works.";
    console.error("Assistant startup failed", error);
  }
}

await start();
