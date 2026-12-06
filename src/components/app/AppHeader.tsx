/**
 * The top of every signed-in-flow screen (sign up, consent, add child, card ...): the wordmark and nothing else.
 * No menu, no "Try free": a parent in the middle of setting up has one thing to do. The logo goes home.
 */
export default function AppHeader() {
  return (
    <header className="ap-top">
      <a className="ap-logo" href="/">
        <img src="/brand/gleeful-wordmark-dark.svg" alt="Gleeful home" width={142} height={48} />
      </a>
    </header>
  );
}
