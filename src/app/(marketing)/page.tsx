import Landing from "@/components/landing/Landing";
import { audienceOf } from "@/components/landing/scenes";

/** `?for=kids` swaps the words only (same page, same scenes); the canonical URL stays "/" (root layout). */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  return <Landing aud={audienceOf(q.for)} />;
}
