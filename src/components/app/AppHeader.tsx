/**
 * The top of every signed-in-flow screen (sign up, consent, add child, card ...): the wordmark, and on set-up screens a quiet
 * "Sign out" (Kiko, 8 Dec 2026: a parent signed in with the wrong account was stuck). No menu, no "Try free": a parent in the
 * middle of setting up has one thing to do. The logo goes home.
 */
export default function AppHeader({ signOut = false, light = false }: { signOut?: boolean; light?: boolean }) {
  return (
    <header className="ap-top">
      <a className="ap-logo" href="/">
        <img src={light ? "/brand/gleeful-wordmark-light.svg" : "/brand/gleeful-wordmark-dark.svg"} alt="Gleeful home" width={142} height={48} />
      </a>
      {signOut ? (
        <form action="/auth/sign-out" method="post" className="ap-out">
          <button type="submit" data-testid="start-signout">Sign out</button>
        </form>
      ) : null}
    </header>
  );
}
