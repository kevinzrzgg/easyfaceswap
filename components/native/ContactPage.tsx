import type { NativeRouteProps } from "@/components/native/registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
import { PageLead, Sections, Faq, BackToTool, type Page } from "@/components/native/face-swap/InnerParts";
import { pick } from "@/lib/ui-strings";
import { ContactForm } from "@/components/native/face-swap/ContactForm";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config?.language);
  const c = content as unknown as Page;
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
        <div className="ss-container ip-contact">
          <ContactForm ui={pick(ui, "contact")} />
          <div className="ip-col">
            <Sections sections={c.sections} />
            <Faq faq={c.faq} heading={ui.faqHeading} />
            <BackToTool href="/#face-swap" label={ui.toolLabel} note={rich(ui.contactBackNote)} />
          </div>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
