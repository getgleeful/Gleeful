"use client";
import { useEffect, useState } from "react";
import { topupHref } from "@/lib/billing/links";
import { fetchCanTopUp } from "@/lib/billing/usageClient";
import { HOURS_ESTIMATE_NOTE, TOPUP_PACKS, type TopupPack } from "@/lib/billing/plans";
import { useSignedIn } from "./AccountLinks";

/**
 * "Need extra hours?" on /pricing and the landing plans (Kiko, 12 Dec 2026): extra hours are for PAID plans only (not trials).
 * Everyone sees one plain line. A signed-in family whose plan can buy a pack right now (the server's own top-up rule, from
 * /api/billing/usage) also gets the two buttons, which go straight to checkout. The checkout route still checks again.
 */
export default function ExtraHours({ packs }: { packs: readonly TopupPack[] }) {
  const signedIn = useSignedIn();
  const [can, setCan] = useState(false);
  useEffect(() => { if (signedIn) fetchCanTopUp().then(setCan); }, [signedIn]);
  const hours = packs.map((p) => TOPUP_PACKS[p].minutes / 60).join(" or ");
  return (
    <div className="lp-extra2" data-testid="pricing-packs">
      <p className="lp-extra2-h">Need extra hours?</p>
      {can ? (
        <div className="lp-extra2-row" data-testid="pack-buttons">
          {packs.map((p) => (
            <a key={p} className={`lp-extra2-btn${p === "topup10" ? " lp-extra2-best" : ""}`} href={topupHref(p)} data-testid={`buy-${p}`}>
              <b>{TOPUP_PACKS[p].minutes / 60} extra hours</b><span>US${TOPUP_PACKS[p].priceUsd}{p === "topup10" ? " · best value" : ""}</span>
            </a>
          ))}
        </div>
      ) : null}
      <p className="lp-extra2-fine">{can
        ? `Extra hours end when your monthly hours reset. ${HOURS_ESTIMATE_NOTE}`
        : `Paid plans can add ${hours} extra hours from the parent area. ${HOURS_ESTIMATE_NOTE}`}</p>
    </div>
  );
}
