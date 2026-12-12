import type { Metadata } from "next";
import SiteHeader from "@/components/landing/SiteHeader";
import { pageSeo } from "@/lib/seo/site";
import { InfoHero, InfoToc, type TocItem } from "@/components/landing/InfoPage";
import { InfoFooter } from "@/components/landing/InfoFooter";

export const metadata: Metadata = {
  title: { absolute: "Privacy notice | Gleeful" },
  ...pageSeo("/privacy", "Privacy notice | Gleeful", "What Gleeful collects, why, how parental consent works and how to have your family's data deleted."),
};

const COLLECTED = [
  "Your child's nickname, grade (kindergarten is grade 0), language and chosen teacher, and, if your child picks one, a profile picture chosen from our own fixed set of pictures (we store only which picture). Never a surname, birth date, school, photo or location.",
  "Up to 5 interests a parent picks from a fixed list (for example animals, space or football), and, if the parent chooses to give it, how to say the child's name (a respelling the parent types, like GAD-dee). A child never types these. The tutor uses the nickname, grade, interests and lesson language to greet your child by name, to fit lessons and examples to them and to reply in the language the parent chose (other languages than English are in beta). The name respelling is stored for the voice and is not used yet.",
  "What happened in a lesson, saved to the parent's account so the parent area can show a child's progress: when each lesson took place and about how long it lasted, which pretend places the child visited, which of our prepared questions were answered and whether a hint helped, and quick-game scores (the kind of game, the place and the score; not the game's questions). Never what the child typed or said, and never the tutor's words.",
  "A parent's sign-in email (and, if they choose a password, a password that only the sign-in service can check; we never see it in plain form).",
  "The record of a parent's permission: which version of the wording they agreed to, and when they agreed or withdrew.",
];

/** The contents list beside the text. Each id is an h2 below; tests/infoPages.test.ts reads this file and checks that they match. */
const TOC: readonly TocItem[] = [
  { id: "today", label: "Today" },
  { id: "what-we-collect", label: "What we collect when a parent has an account" },
  { id: "how-we-count", label: "How we count what happens in the product" },
  { id: "parental-consent", label: "Parental consent" },
  { id: "deleting-your-data", label: "Deleting your data" },
  { id: "feedback", label: "Feedback" },
  { id: "payments", label: "Payments" },
  { id: "contact", label: "Contact" },
];

export default function Privacy() {
  return (
    <div className="lp lp-v2 lp-info">
      <a className="lp-skip" href="#main">Skip to content</a>
      <SiteHeader tone="night" cta={{ label: "Try the demo", href: "/learn" }} />
      <main id="main">
        <InfoHero tone="dusk" title="Privacy notice">What we collect, why we need it, and how you stay in control of your family&apos;s data. Last updated 12 December 2026.</InfoHero>
        <div className="lp-wrap lp-ib">
          <InfoToc items={TOC} />
          <article className="lp-prose">

          <h2 id="today">Today</h2>
          <ul>
            <li>The demo lesson at /learn is scripted and needs no account. A visitor who only tries it gives Gleeful no personal data: there is no waitlist, tracking form or advertising. Our hosting provider (Vercel) keeps ordinary server logs, which include network addresses, under its own terms.</li>
            <li>The public pages (home, pricing, FAQ, about, terms, refunds and this notice) and the sign-in page use Vercel Web Analytics to count page views and visitors. It sets no cookie, stores nothing in your browser, builds no profile that follows you around other sites and shows no ads. It is not used in the lesson, the parent area or the feedback page.</li>
            <li>If you use the Sound button on the home page, your on or off choice is kept in your browser on that device (the key is gleeful.sound). It stays on your device and is not sent to Gleeful. The analytics above does not read it.</li>
            <li>In a lesson, the names and first questions of the last few quick games your child played are kept in your browser on that device (the key is gleeful.games.v1), so the tutor does not repeat a game. They are sent with each lesson turn to the tutor and are not saved in Gleeful&apos;s database.</li>
            <li>So that a page refresh does not end a lesson, the browser tab keeps the tutor, the place, when the lesson began, the last few lines of the chat, and the ids of the child&apos;s profile and of the lesson (the key is gleeful.lesson.v1). It is kept in that tab only. It is removed when the lesson is ended, when you sign out there, when the lesson page is opened afresh, or when the tab is closed, and it is not used after 30 minutes. In a lesson with the AI tutor, those recent lines are the same ones each lesson turn already sends to the tutor.</li>
            <li>If you arrive from a link that carries campaign tags (such as utm_source) or from another website, we keep a small first-party cookie named gl_src for 30 days. It holds only those tags and the name of the website you came from (for example facebook or news.example.com), never a full address, an e-mail or an ID. Only if you later create an account is it used, once, to count which link that sign-up came from. Clearing your cookies removes it.</li>
            <li>Parent accounts exist only once a parent signs up. If you cannot sign in, nothing about you is collected.</li>
            <li>The tutor&apos;s spoken voice can come from ElevenLabs. We send ElevenLabs only the tutor&apos;s own reply text to produce the audio. In a signed-in lesson the tutor greets your child by the nickname you chose, so that nickname can be part of the text. We do not send an account detail or recorded speech. A reply can mention the topic a child asked about, so please don&apos;t type private details. ElevenLabs may keep that text under its own terms, and its service is not intended for under-18s as users: the audio is generated by us, and children only listen to it. If the voice is unavailable, your browser&apos;s built-in voice is used instead.</li>
            <li>The live tutor (Leo or Mia) on the home page is the real AI. The question you type there (up to 140 characters, with no account) is sent to Anthropic (the Claude AI service) to write one reply. Gleeful does not save it, but Anthropic may keep it for a limited time under its own terms. It is meant for a parent or an older child to try, and asks you not to type private details. Your network address is held in the server&apos;s memory for a day only to count how many questions have been asked, and is not stored. Your browser keeps one small cookie that only counts how many of your 3 free tries you have used (they come back a day after your first one); it holds no personal data. When the live tutor is paused, the page says so and nothing is sent anywhere.</li>
            <li>We do not record audio, and we do not store transcripts of what a child says on our servers. The browser tab keeps the last few lines of the chat only so a refresh can carry the lesson on, as described above.</li>
            <li>If the child turns the microphone on, their own browser's speech service turns speech into text. That service belongs to the browser's maker (for Chrome, Google) and may receive the audio under its own policy. Gleeful does not record voice. The lesson says so the first time the microphone is used, and in its info panel (tap the tutor's name). Typing works instead.</li>
          </ul>

          <h2 id="what-we-collect">What we collect when a parent has an account</h2>
          <ul>{COLLECTED.map((c) => <li key={c}>{c}</li>)}</ul>
          <p>A child's voice and answers are personal data, and we treat them that way. Children never have their own accounts: a parent owns every child profile. Voice is not collected by Gleeful in this version.</p>
          <p>Accounts and profiles are stored with Supabase (database and sign-in), and the site is hosted on Vercel. When the AI tutor is on for a signed-in parent who has given permission, what the child types or taps in a lesson, together with the child&apos;s nickname, grade, interests and lesson language, is sent to Anthropic (the Claude AI service) to write the tutor&apos;s reply. Gleeful does not save those messages.</p>

          <h2 id="how-we-count">How we count what happens in the product</h2>
          <p>To learn what works and what breaks, our server keeps a short list of plain events. Each one is a fixed word with a date: a parent signed up, gave permission, added a child, sent a message to the live teacher on a given day, or opened the checkout; or that an error happened (the teacher or the voice failed). A parent event carries a random account ID (not your e-mail) and, for a sign-up only, the campaign tags and referring website described above. Error events carry no ID at all. We never put a child&apos;s name, nickname, answers, questions, what the tutor said, an e-mail address or a network address in these events. They are counted in aggregate in the founder&apos;s private admin page and are kept while they are useful to run the service. To have the events linked to your account deleted, write to the privacy contact below and we will delete them by account ID.</p>

          <p>We also keep two short lists, so we know what to build next: the names of things the tutor wanted to show but had no picture of (for example &quot;dog&quot;), and the topics children asked about that none of our pretend worlds shows yet (for example &quot;volcanoes&quot;). Each entry is only a short name chosen by the tutor, how many times it came up, and when. It says nothing about who asked: no child, parent, session or message is attached, and names of people are not kept.</p>

          <h2 id="parental-consent">Parental consent</h2>
          <p>A parent must read and agree to a short permission before adding a child or before the AI tutor answers that family. They can withdraw it at any time in the parent area, which turns the AI tutor off for them. The wording is versioned, and a change to it asks for permission again.</p>

          <h2 id="deleting-your-data">Deleting your data</h2>
          <p>In the parent area a parent can edit a child, or delete a child, which deletes that child&apos;s lesson history. Deleting a whole parent account deletes everything under it, including the permission record. A button for deleting the account and for exporting data in one step is not built yet. Until it is, ask us at the contact below and we will do it. Lesson history kept only in a browser (from before lessons were saved to the account) can be cleared from the parent area on that device.</p>

          <h2 id="feedback">Feedback</h2>
          <p>If you send feedback from the feedback page, we store your message, the e-mail address if you give one, and the page you sent it from. Only the Gleeful founder reads it. Please do not write a child&apos;s name or other personal details in it. To have a message deleted, write to the privacy contact below and say roughly when you sent it. We delete feedback we no longer need.</p>

          <h2 id="payments">Payments</h2>
          <p>Payments are handled by Dodo Payments, which is the merchant of record (it sells you the subscription and handles sales tax) and the payment processor. You enter your card on Dodo Payments&apos; own checkout page. Gleeful never sees, receives or stores your card details.</p>
          <p>To give your family access, Dodo Payments sends our server the e-mail you checked out with, the plan, its customer and subscription IDs, the country of your billing address (the country only, we do not keep the rest of the address), the payment ID of any one-time top-up (extra hours), and whether a trial started, a payment went through or failed, or the plan or a top-up was cancelled or refunded. We keep that with your plan and the estimated lesson time used. We never send Dodo Payments anything about your child. Dodo Payments handles your payment details under its own privacy policy.</p>

          <h2 id="contact">Contact</h2>
          <p>Privacy contact email: <a href="mailto:privacy@getgleeful.com">privacy@getgleeful.com</a>.</p>
          </article>
        </div>
      </main>
      <InfoFooter />
    </div>
  );
}
