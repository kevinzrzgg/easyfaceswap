import type { NativeRouteProps } from "@/components/native/registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
import { Plans, PlanCard } from "@/components/Layout";
import { PageLead, Sections, Faq, BackToTool, type Page } from "@/components/native/face-swap/InnerParts";

type PlanItem = {
  id?: string;
  title?: string;
  body?: string;
  price?: string;
  wasPrice?: string;
  period?: string;
  terms?: string;
  features?: string[];
  billing?: "month" | "year";
  featured?: boolean;
  action?: { label: string; href: string };
};

/** The pricing page: billing toggle, the four tiers' cards, the comparison table, billing questions, back to the tool. */
export default function PricingPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config?.language);
  const c = content as unknown as Page;
  const plans = c.sections.find((s) => s.id === "plans");
  const items = ((plans?.items ?? []) as unknown as PlanItem[]).filter((p) => p && p.title);
  const closing = c.sections.find((s) => s.id === "closing");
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
        <div className="ss-container ip-col ip-pricing">
          <section id="plans" className="ip-sec ip-plans-sec" aria-label={ui.pricingPlans}>
            {plans?.title ? <h2>{plans.title}</h2> : null}
            {plans?.body ? <div className="ip-body ip-plans-lede">{rich(plans.body)}</div> : null}
            <Plans periods={{ month: ui.billingMonthly, year: ui.billingYearly, label: ui.billingLabel }} defaultPeriod="month">
              {items.map((p) => (
                <PlanCard
                  key={p.id ?? p.title}
                  name={p.title ?? ""}
                  billing={p.billing}
                  featured={p.featured}
                  price={
                    p.wasPrice ? (
                      <>
                        <s className="ss-plan-was">{p.wasPrice}</s> {p.price}
                      </>
                    ) : (
                      p.price ?? ""
                    )
                  }
                  period={p.period}
                  terms={p.terms ?? p.body}
                  features={p.features}
                  action={
                    p.action ? (
                      <a className="ss-primary" href={p.action.href}>
                        {p.action.label}
                      </a>
                    ) : (
                      <p className="ip-plan-note" data-plan-status="coming-soon">
                        {ui.comingSoon}
                      </p>
                    )
                  }
                />
              ))}
            </Plans>
            <p className="ip-plan-note ip-notonsale" data-plan-status="coming-soon">
              {ui.pricingNotOnSale}
            </p>
          </section>
          <Sections sections={c.sections} skip={["plans", "faq", "closing"]} />
          <Faq faq={c.faq} heading={ui.faqHeading} />
          <BackToTool href="/#face-swap" label={ui.privacyBackTool} note={rich(closing?.body ?? "")} id={closing?.id} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
