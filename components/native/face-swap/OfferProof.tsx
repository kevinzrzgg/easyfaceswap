"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { uiStringsFor } from "@/lib/ui-strings";

type LiveProof = {
  results_7d?: number;
  testimonials?: unknown[];
  showcase?: unknown[];
};

/**
 * The real 7-day result count from GET /api/conversion-proof, including zero.
 * Reviews and showcase stay off until a visitor consents. The refund line is a link.
 */
export function OfferProof() {
  const ui = uiStringsFor();
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/conversion-proof")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { proof?: { usage?: string }; usage?: LiveProof | null } | null) => {
        if (cancelled || !body) return;
        const live = body.proof?.usage === "live" && body.usage;
        const n = Number(live ? body.usage?.results_7d : 0);
        if (Number.isFinite(n) && n >= 0) setCount(Math.floor(n));
      })
      .catch(() => { /* a failed read stays an honest zero */ });
    return () => { cancelled = true; };
  }, []);

  if (count === 0) return null;
  const line = ui.proofResults.replace("{n}", String(count));
  return (
    <p className="fs-note" data-shipsite-proof="usage">
      {line}{" "}
      <Link href="/refund/">{ui.refundLine}</Link>
    </p>
  );
}
