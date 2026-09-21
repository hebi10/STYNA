// Firebase Admin 초기화 (반드시 첫 번째 import)
import "./utils/firebaseInit";

import { onRequest } from "firebase-functions/v2/https";
import * as path from "path";
import {
  loadNextRuntimeConfig,
  type NextRuntimeConfig,
} from "./config/nextRuntimeConfig";
import { ALLOWED_WEB_ORIGINS } from "./config/httpPolicy";
import { applyNextResponseCachePolicy } from "./utils/nextResponseCachePolicy";

// ── 핸들러 ──
export { points } from "./handlers/points";
export { coupon } from "./handlers/coupon";
export { config } from "./handlers/config";
export { chat } from "./handlers/chat";
export { adminUsers } from "./handlers/adminUsers";
export { qna } from "./handlers/qna";
export { order } from "./handlers/order";
export { event } from "./handlers/event";
export { review } from "./handlers/review";
export { demoLogin } from "./handlers/demoLogin";
export { syncReviewProductStats } from "./triggers/reviewStats";

// ── 크론 ──
export { expirePoints } from "./cron/expirePoints";
export { cleanupExpiredCoupons } from "./cron/cleanupExpiredCoupons";

/* ============================
   Next.js SSR 서버
============================ */

interface NextApp {
  prepare(): Promise<void>;
  getRequestHandler(): (req: unknown, res: unknown) => void | Promise<void>;
}

let app: NextApp | undefined;
let handler: ((req: unknown, res: unknown) => void | Promise<void>) | undefined;
let prepared = false;

export const nextjsServer = onRequest(
  {
    region: "us-central1",
    memory: "2GiB",
    timeoutSeconds: 60,
    invoker: "public",
    cors: [...ALLOWED_WEB_ORIGINS],
  },
  async (req, res) => {
    if (req.method === "OPTIONS") {
      res.status(204).send("");
      return;
    }

    applyNextResponseCachePolicy(req.url, res);

    try {
      if (!prepared) {
        const next = require("next") as (options: {
          dev: boolean;
          dir: string;
          conf: NextRuntimeConfig;
        }) => NextApp;

        const appDir = path.join(__dirname, "..");

        app = next({
          dev: false,
          dir: appDir,
          conf: loadNextRuntimeConfig(appDir),
        });

        await app.prepare();
        handler = app.getRequestHandler();
        prepared = true;
      }

      if (!handler) {
        throw new Error("Next.js handler was not initialized.");
      }

      await handler(req, res);
    } catch (error) {
      console.error("Next.js server error:", error);
      res.status(500).json({
        error: "Internal Server Error",
      });
    }
  }
);
