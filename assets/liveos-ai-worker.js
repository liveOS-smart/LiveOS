import { WebWorkerMLCEngineHandler } from "https://esm.run/@mlc-ai/web-llm@0.2.89";

// Keep WebGPU compilation, model downloads and inference away from Safari's UI thread.
const handler = new WebWorkerMLCEngineHandler();

self.addEventListener("message", event => {
  handler.onmessage(event);
});
