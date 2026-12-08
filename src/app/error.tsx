"use client";
import Oops from "@/components/app/Oops";

/** A page crashed while loading. Calm words, one retry, one way home. The error itself is never shown to the family. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Oops title="Uh-oh. Something broke." line="That one is on us, not you. Nothing in your account was lost. Please try again.">
      <button className="ap-btn" type="button" onClick={() => reset()} data-testid="oops-retry">Try again</button>
      <p className="ap-fine"><a href="/">Back to Gleeful</a></p>
    </Oops>
  );
}
