// @ts-ignore - generated during build
import openNextHandler from "./.open-next/worker.js";

interface CfScheduledController {
  cron: string;
  scheduledTime: number;
  noRetry(): void;
}

interface CfExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export default {
  async fetch(request: Request, env: Record<string, any>, ctx: CfExecutionContext) {
    return openNextHandler.fetch(request, env, ctx);
  },

  async scheduled(controller: CfScheduledController, env: Record<string, any>, ctx: CfExecutionContext) {
    const cronRequest = new Request(
      "https://workers.dev",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${env.delicia_cron_2026_secret}`,
        },
      }
    );

    ctx.waitUntil(openNextHandler.fetch(cronRequest, env, ctx));
  },
};
