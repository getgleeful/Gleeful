import "server-only";
import type { FeedbackInput } from "./validate";

/**
 * E-mails each saved feedback message to the founder through Resend (Kiko, 8 Dec 2026: "it should land on my email").
 * - The message is already saved when this runs; a failed e-mail never fails the request and is never retried here.
 * - Plain text only (no HTML), so nothing a visitor types can become markup. The message is never logged.
 * - Off (does nothing) until RESEND_API_KEY is set on the server. Volume is bounded by the database cap (100 saved an hour).
 */
const TO_DEFAULT = "kiko@getgleeful.com";
const FROM = "Gleeful feedback <feedback@getgleeful.com>";

export const notifyConfigured = () => Boolean(process.env.RESEND_API_KEY?.trim());

export function feedbackEmail(f: FeedbackInput): { from: string; to: string[]; subject: string; text: string; reply_to?: string } {
  const first = f.message.split("\n")[0].replace(/\s+/g, " ").trim();
  return {
    from: FROM,
    to: [process.env.FEEDBACK_NOTIFY_TO?.trim() || TO_DEFAULT],
    subject: `Gleeful feedback: ${first.length > 60 ? `${first.slice(0, 57)}...` : first}`,
    text: `${f.message}\n\n--\nFrom: ${f.contactEmail ?? "no e-mail given"}\nPage: ${f.page ?? "not sent"}\nAll messages: https://getgleeful.com/admin`,
    ...(f.contactEmail ? { reply_to: f.contactEmail } : {}),
  };
}

export async function notifyFeedback(f: FeedbackInput, fetcher: typeof fetch = fetch): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return false;
  try {
    const r = await fetcher("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(feedbackEmail(f)), signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) console.error(`feedback e-mail not sent: ${r.status}`);
    return r.ok;
  } catch { console.error("feedback e-mail not sent: network"); return false; }
}
