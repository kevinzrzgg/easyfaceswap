import type { ReactNode } from "react";
import type { NativeRouteProps } from "@/components/native/registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
import { PageLead, Sections, BackToTool, type Page, type Sec } from "@/components/native/face-swap/InnerParts";
import { Plans, PlanCard } from "@/components/Layout";
import { OfferProof } from "@/components/native/face-swap/OfferProof";

type CardSpec = {
  name: string;
  price: string;
  period?: string;
  terms?: ReactNode;
  features: string[];
  billing?: "month" | "year";
  featured?: boolean;
};

export default function PricingPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config?.language);
  const c = content as unknown as Page;
  const plans = c.sections.find((s) => s.id === "plans");
  const faqSec = c.sections.find((s) => s.id === "faq");
  const soon = (
    <span aria-disabled="true" data-plan-status="coming-soon">
      {ui.comingSoon}
    </span>
  );

  // Each tier's contract facts, stated once on the card: a big price figure, a terms
  // line, and what it includes. Paid checkout is not wired yet (not on sale), so paid
  // cards carry the kit's disabled action slot instead of a checkout link.
  const cards: CardSpec[] = [
    {
      name: "Free",
      price: "$0",
      terms: "Photos processed on your device.",
      features: ["Swap one face per photo", "Before/after slider and download", "No sign-up"],
    },
    {
      name: "Pro",
      price: "$2",
      period: "first month",
      terms: (
        <>
          Then <s>$9</s> a month. New customers only, once.
        </>
      ),
      features: ["300 swaps a month", "Up to 5 faces per run", "10 batch photos per run", "Exports up to 2048px"],
      billing: "month",
      featured: true,
    },
    {
      name: "Pro yearly",
      price: "$6.58",
      period: "a month",
      terms: "Billed $79 yearly. Save 27% against monthly.",
      features: ["300 swaps a month", "Up to 5 faces per run", "10 batch photos per run", "Exports up to 2048px"],
      billing: "year",
      featured: true,
    },
    {
      name: "Studio",
      price: "$19",
      period: "a month",
      features: ["2,000 swaps a month", "Up to 10 faces per run", "50 batch photos per run", "Exports up to 4096px"],
      billing: "month",
    },
    {
      name: "Studio yearly",
      price: "$14.92",
      period: "a month",
      terms: "Billed $179 yearly. Save 21% against monthly.",
      features: ["2,000 swaps a month", "Up to 10 faces per run", "50 batch photos per run", "Exports up to 4096px"],
      billing: "year",
    },
    {
      name: "Credit pack",
      price: "$12",
      period: "once",
      terms: "One-time purchase, no subscription.",
      features: ["250 swaps, never expire", "Up to 5 faces per swap", "Exports up to 2048px"],
    },
  ];

  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="ip-main">
        <header className="ip-head">
          <div className="ss-container">
            <h1>{c.h1 ?? c.title}</h1>
            <PageLead text={c.heroText ?? c.description} />
            {c.ctas?.length ? (
              <p className="ip-ctas">
                {c.ctas.map((cta, i) => (
                  <a key={i} className={cta.primary ? "ss-primary" : "ip-cta"} href={cta.href}>
                    {cta.label}
                  </a>
                ))}
              </p>
            ) : null}
          </div>
        </header>
        <section id="plans" className="ip-sec ss-container ip-plans-sec" aria-label={ui.pricingPlans}>
          <h2>{plans?.title ?? ui.pricingPlans}</h2>
          {plans?.body ? <div className="ip-body">{rich(plans.body)}</div> : null}
          <Plans periods={{ month: ui.pricingPeriodMonthly, year: ui.pricingPeriodYearly, label: ui.pricingBillingLabel }}>
            {cards.map((card, i) => (
              <PlanCard
                key={i}
                name={
                  card.featured ? (
                    <>
                      {card.name} <span className="ss-plan-rec">{ui.pricingRecommended}</span>
                    </>
                  ) : (
                    card.name
                  )
                }
                price={card.price}
                period={card.period}
                terms={card.terms}
                features={card.features}
                featured={card.featured}
                billing={card.billing}
                action={card.name === "Free" ? <a className="ss-primary" href="/#face-swap">{ui.pricingStartFree}</a> : soon}
              />
            ))}
          </Plans>
          <p className="ip-notsale" data-plan-status="not-on-sale">
            {ui.pricingNotOnSale}
          </p>
          <OfferProof />
        </section>
        <div className="ss-container ip-grid">
          <div className="ip-col">
            <Sections sections={c.sections} skip={["plans", "faq"]} checkedNote={ui.tableChecked} />
            <FaqBlock sec={faqSec} faq={c.faq} />
            <BackToTool href="/#face-swap" label={ui.privacyBackTool} note={ui.privacyBackNote} />
          </div>
          <ContentsAside sections={c.sections} label={ui.pageContents} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function FaqBlock({ sec, faq }: { sec?: Sec; faq?: { question: string; answer: string }[] }) {
  if (!sec && !faq?.length) return null;
  return (
    <section id="faq" className="ip-sec ip-faq">
      {sec?.title ? <h2>{sec.title}</h2> : null}
      {sec?.body ? <div className="ip-body">{rich(sec.body)}</div> : null}
      {faq?.map((f, i) => (
        <details key={i}>
          <summary>{f.question}</summary>
          <p>{rich(f.answer)}</p>
        </details>
      ))}
    </section>
  );
}

function ContentsAside({ sections, label }: { sections: Sec[]; label: string }) {
  const list = sections.filter((s) => s.title && ["plans", "comparison", "faq"].includes(s.id));
  if (list.length < 2) return null;
  return (
    <aside className="ip-aside ip-toc" aria-label={label}>
      <p>{label}</p>
      <ol>
        {list.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`}>{s.title}</a>
          </li>
        ))}
      </ol>
    </aside>
  );
}
