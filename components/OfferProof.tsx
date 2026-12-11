"use client";

import { useEffect, useState } from "react";
import { fill } from "@/lib/ui-strings";

type ProofBody = {
  proof?: { usage?: string; testimonials?: string; showcase?: string };
  usage?: { results_7d?: number };
  testimonials?: Array<{ id?: string; comment?: string; name?: string }>;
};

// Beside a paid offer: the refund and cancel line from the terms, plus only
// the proof blocks GET /api/conversion-proof marks "live". The count is the
// response's number, never a typed one. Reviews are never invented.
export default function OfferProof({ refund, empty, countLabel }: { refund: string; empty: string; countLabel: string }) {
  const [proof, setProof] = useState<ProofBody | null>(null);
  useEffect(() => {
    let live = true;
    void fetch("/api/conversion-proof", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: ProofBody | null) => { if (live) setProof(body); })
      .catch(() => { if (live) setProof(null); });
    return () => { live = false; };
  }, []);
  // The 7-day count is a real stored number, shown as soon as the route answers,
  // including zero. The usage switch only hides it; it never invents a figure.
  const reviewsLive = proof?.proof?.testimonials === "live";
  const count = proof ? Number(proof.usage?.results_7d) : null;
  const shown = count !== null && Number.isFinite(count) && count >= 0 ? count : null;
  const reviews = reviewsLive ? (proof?.testimonials ?? []).filter((item) => item.comment) : [];
  return (
    <div className="fs-offer-proof" data-shipsite-proof="" data-results-7d={shown ?? ""}>
      <p className="fs-offer-refund">{refund}</p>
      {shown !== null ? (
        <p className="fs-offer-count" data-shipsite-proof-usage="">{shown === 0 ? empty : fill(countLabel, { n: shown })}</p>
      ) : null}
      {reviews.length > 0 ? (
        <ul className="fs-offer-reviews" data-shipsite-proof-testimonials="">
          {reviews.map((item) => (
            <li key={item.id ?? item.comment}>{item.name ? `${item.name}: ` : ""}{item.comment}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
