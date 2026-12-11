"use client";

import { useEffect, useState } from "react";
import type { NativeRouteProps } from "@/components/native/registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { track } from "@/lib/shipsite-events";
import { rich } from "@/lib/rich";
import { PageLead, Sections, Faq, BackToTool, type Page } from "@/components/native/face-swap/InnerParts";

export default function PricingPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config?.language);
  const [week, setWeek] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/results-week").then((r) => r.json()).then((d: { results?: number }) => setWeek(Number(d.results ?? 0))).catch(() => setWeek(0));
    track("paywall_shown", { moment: "page", offer_id: "pro", reason: "coming_soon" });
  }, []);
  const c = content as unknown as Page;
  const plans = c.sections.find((s) => s.id === "plans") ?? { id: "plans", items: [] };
  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="ip-main">
        <header className="ip-head">
          <div className="ss-container">
            <h1>{c.h1 ?? c.title}</h1>
            <PageLead text={c.heroText ?? c.description} />
          </div>
        </header>
        <div className="ss-container ip-grid ip-grid-wide">
          <div className="ip-col">
            <section id={plans.id} className="ip-sec" aria-label={ui.pricingPlans}>
              <div className="ip-plans">
              {plans?.items?.map((p, i) => (
                <article key={i} className={"ip-plan" + (i === 0 ? " ip-plan-free" : "")}>
                  <h2>{p.title}</h2>
                  <p>{rich(p.body)}</p>
                  {i === 0 ? (
                    <a className="ss-primary" href="/">{ui.pricingStartFree}</a>
                  ) : (
                    <aside className="ip-plan-soon" data-shipsite-paywall="" data-shipsite-moment="page" data-shipsite-offer="pro" role="status">
                      <p className="fs-pro-title">{ui.pricingEntry}</p>
                      <p>{ui.pricingRefund}</p>
                      <p>{week === null ? "" : ui.pricingWeek.replace("{n}", String(week))}</p>
                    </aside>
                  )}
                </article>
              ))}
              </div>
            </section>
            <Sections sections={c.sections} skip={["plans"]} />
            <Faq faq={c.faq} heading={ui.faqHeading} />
            <BackToTool href="/#face-swap" label={ui.pricingStartFree} note={rich(c.sections.find((s) => s.id === "closing")?.body ?? "")} />
          </div>
          <ContentsAside />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function ContentsAside() {
  return (
    <aside className="ip-aside ip-toc" aria-label="Plan facts">
      <p>On this page</p>
      <ol>
        <li><a href="#plans">Plans</a></li>
        <li><a href="#comparison">Compare plans</a></li>
        <li><a href="#faq">Billing questions</a></li>
      </ol>
    </aside>
  );
}
