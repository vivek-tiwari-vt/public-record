// Starts the assistant in the page. The page works without it.
import { showLog } from "./js/app.js";
import { watchChat } from "./js/partner.js";

const GREETING = "Paste a rental listing with its city and street address. I pick out the claims that city records can check, and this page checks them after you agree.";

async function start() {
  const status = document.querySelector("#assistant-status");
  const base = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
    watchChat(engine, showLog);
    // The same test as the runtime's "API key required" badge.
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    status.textContent = needsKey ? "The chat needs an AI provider. Connect one in AI model settings below. The check above works without it." : "The chat is ready.";
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (!needsKey && first) first.textContent = GREETING;
  } catch (error) {
    status.textContent = "The chat could not load. The check above still works.";
    console.error("Assistant startup failed", error);
  }
}

await start();
