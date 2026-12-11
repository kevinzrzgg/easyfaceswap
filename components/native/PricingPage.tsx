import type { NativeRouteProps } from "@/components/native/registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
import OfferProof from "@/components/OfferProof";
import { PageLead, Sections, Faq, BackToTool, type Page } from "@/components/native/face-swap/InnerParts";

export default function PricingPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config?.language);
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
                <article key={i} className={"ip-plan" + (i === 0 ? " ip-plan-free" : "")} {...(i > 0 ? { "data-shipsite-paywall": "", "data-shipsite-tier": i === 3 || i === 4 ? "studio" : "pro" } : {})}>
                  <h2>{p.title}</h2>
                  <p>{rich(p.body)}</p>
                  {i === 0 ? (
                    <a className="ss-primary" href="/">{ui.pricingStartFree}</a>
                  ) : (
                    <>
                      <p className="ip-plan-offer">
                        <span className="ss-primary" data-shipsite-cta="" data-shipsite-moment="page" data-shipsite-offer={i === 3 || i === 4 ? "studio-monthly" : "pro-monthly"} data-shipsite-tier={i === 3 || i === 4 ? "studio" : "pro"} aria-disabled="true">{i === 3 || i === 4 ? ui.studioLine : ui.proLine}</span>
                        <span className="ip-plan-soon">{ui.pricingComingSoon}</span>
                      </p>
                      <OfferProof refund={ui.offerRefund} empty={ui.offerProofEmpty} countLabel={ui.offerProofCount} />
                    </>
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
