import { describe, expect, it } from "vitest";
import fs from "node:fs";

/**
 * Tester round, stage e3cc16e: with annual products configured the Monthly view of the plans showed BOTH big prices
 * ("US$29 a month" and "US$300 a year") on every card. `.lp-bill .lp-when-y { display: none }` (2 classes) was beaten by the
 * stage restyle `.lp-bill .lp-plan2-price { display: block }` (2 classes, later in the file). Only a browser sees it with
 * the catalog env set (scripts/plans-catalog-smoke.mjs); this test catches the cascade mistake without one.
 */
type Rule = { sel: string; body: string; order: number; media: boolean };
function rules(css: string): Rule[] {
  const out: Rule[] = []; let i = 0, order = 0;
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  function block(src: string, media: boolean) {
    let j = 0;
    while (j < src.length) {
      const open = src.indexOf("{", j); if (open < 0) break;
      const head = src.slice(j, open).trim();
      let depth = 1, k = open + 1;
      while (k < src.length && depth) { if (src[k] === "{") depth++; else if (src[k] === "}") depth--; k++; }
      const inner = src.slice(open + 1, k - 1);
      if (head.startsWith("@")) { if (/^@media/.test(head)) block(inner, true); }
      else out.push({ sel: head, body: inner, order: order++, media });
      j = k;
    }
  }
  block(clean, false); void i;
  return out;
}
const classes = (sel: string) => (sel.match(/\.[\w-]+|:(?:checked|has|not|is)\b/g) ?? []).length;

describe("plan toggle cascade (landing.css)", () => {
  const css = fs.readFileSync("src/components/landing/landing.css", "utf8");
  const all = rules(css);
  it("a rule that shows a price block can never beat the rule that hides the yearly one", () => {
    const hide = all.find((r) => r.sel.split(",").some((s) => s.trim() === ".lp-bill .lp-when-y") && /display:\s*none/.test(r.body));
    expect(hide, "the .lp-bill .lp-when-y {display:none} rule must exist").toBeTruthy();
    const hideSpec = classes(".lp-bill .lp-when-y");
    const offenders = all.filter((r) => r.order > hide!.order && !r.media && r.sel.split(",").some((s) => {
      const t = s.trim();
      return /\.lp-plan2-price$/.test(t) && !t.includes(":has(") && !t.includes(":not(") && classes(t) <= hideSpec;
    }) && /display:\s*(block|flex|grid|inline|inline-block)/.test(r.body));
    expect(offenders.map((r) => r.sel), "a later rule of equal or lower specificity sets display on the price line, so the yearly price shows in Monthly view").toEqual([]);
  });
});
