"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { track } from "@/lib/shipsite-events";

/** A paid-plan prompt the free visitor sees when a free limit is hit. Paid checkout is not open, so the control is a link, never a checkout button. */
export function UpgradeNote({ reason, title, line, cta, refund }: { reason: string; title: string; line: string; cta: string; refund: string }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    track("limit_hit", { reason, limit: reason });
    track("upgrade_offered", { reason, offer: "pro" });
    // The platform funnel scanner only copies moment, offer and variant. The reason this task asks for is recorded here, once, when the prompt is actually shown.
    track("paywall_shown", { moment: "limit", offer_id: "pro", reason });
  }, [reason]);
  return (
    <aside className="fs-pro" data-shipsite-paywall="" data-shipsite-moment="limit" data-shipsite-offer="pro" role="status">
      <p className="fs-pro-title">{title}</p>
      <p>{line}</p>
      <p>{refund}</p>
      <Link className="ss-primary fs-pro-link" href="/pricing/" data-shipsite-cta="" data-shipsite-moment="limit" data-shipsite-offer="pro">{cta}</Link>
    </aside>
  );
}
