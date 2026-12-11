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
  async fetch(
    request: Request,
    env: Record<string, any>,
    ctx: CfExecutionContext
  ) {
    return openNextHandler.fetch(request, env, ctx);
  },

  async scheduled(
    controller: CfScheduledController,
    env: Record<string, any>,
    ctx: CfExecutionContext
  ) {
    const cronRequest = new Request("https://sherreview.live/api/auth/google/callback", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${env.delicia_cron_2026_secret}`,
      },
    });

    ctx.waitUntil(
      (async () => {
        const response = await openNextHandler.fetch(cronRequest, env, ctx);
        const body = await response.text();
        console.log(`Cron status: ${response.status}`, body);
        if (!response.ok) {
          throw new Error(
            `Cron failed with status ${response.status}: ${body}`
          );
        }
      })()
    );
  },
};
