import type { NativeRouteProps } from "@/components/native/registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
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
        <div className="ss-container ip-plans-full">
            <section id={plans.id} className="ip-plans" aria-label={ui.pricingPlans}>
              {plans?.items?.map((p, i) => (
                <article key={i} className={"ip-plan" + (i === 0 ? " ip-plan-free" : "")}>
                  <h2>{p.title}</h2>
                  <p>{rich(p.body)}</p>
                  {i === 0 ? (
                    <a className="ss-primary" href="/">{ui.pricingStartFree}</a>
                  ) : (
                    <p className="ip-plan-note">{ui.pricingComingSoon}</p>
                  )}
                </article>
              ))}
              <p className="ip-plans-note">{ui.pricingNotOnSale}</p>
            </section>
          </div>
        <div className="ss-container ip-grid">
          <div className="ip-col">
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
  return <aside className="ip-aside" aria-label="Plan facts" />;
}
