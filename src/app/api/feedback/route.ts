import "server-only";
import { handleFeedback, makeFeedbackLimiter } from "@/lib/feedback/handler";
import { feedbackConfigured, saveFeedback } from "@/lib/feedback/store";
import { notifyFeedback } from "@/lib/feedback/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const limiter = makeFeedbackLimiter();
export async function POST(req: Request) {
  return handleFeedback(req, { configured: feedbackConfigured, save: saveFeedback, notify: notifyFeedback, limiter, now: () => Date.now() });
}
