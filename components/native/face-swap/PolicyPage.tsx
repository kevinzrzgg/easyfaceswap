import type { ReactNode } from "react";
import type { NativeRouteProps } from "@/components/native/registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
import { PageLead, Sections, Faq, Contents, BackToTool, type Page } from "@/components/native/face-swap/InnerParts";

type Kind = "about" | "privacy" | "terms" | "cookies" | "refund";

/** Each policy page opens with the facts its reader came to check, in its own form. */
function Facts({ kind, ui }: { kind: Kind; ui: ReturnType<typeof uiStringsFor> }) {
  const rows: [string, string[]][] = kind === "privacy"
    ? [[ui.privacyFactPhotos, [ui.privacyFactPhotosA]], [ui.privacyFactStored, [ui.privacyFactStoredA]], [ui.privacyFactAccount, [ui.privacyFactAccountA]]]
    : kind === "cookies"
    ? [[ui.cookiesFactOwn, [ui.cookiesFactOwnA]], [ui.cookiesFactSignin, [ui.cookiesFactSigninA]], [ui.cookiesFactControl, [ui.cookiesFactControlA]]]
    : kind === "refund"
    ? [[ui.refundFactFree, [ui.refundFactFreeA]], [ui.refundFactPaid, [ui.refundFactPaidA]], [ui.refundFactAsk, [ui.refundFactAskA]]]
    : [];
  if (rows.length === 0) return null;
  return (
    <dl className="ip-facts">
      {rows.map(([t, [a]]) => (
        <div key={t}>
          <dt>{t}</dt>
          <dd>{a}</dd>
        </div>
      ))}
    </dl>
  );
}

function Steps({ kind, ui }: { kind: Kind; ui: ReturnType<typeof uiStringsFor> }) {
  if (kind !== "refund") return null;
  const steps: [string, string][] = [[ui.refundStep1T, ui.refundStep1], [ui.refundStep2T, ui.refundStep2], [ui.refundStep3T, ui.refundStep3]];
  return (
    <ol className="ip-steps ip-steps-lead">
      {steps.map(([t, a]) => (
        <li key={t}>
          <h2>{t}</h2>
          <p>{a}</p>
        </li>
      ))}
    </ol>
  );
}

export function PolicyPage({ kind, content, config, lead }: NativeRouteProps & { kind: Kind; lead?: ReactNode }) {
  const ui = uiStringsFor(config?.language);
  const c = content as unknown as Page;
  const backLabel = kind === "about" ? ui.toolLabel : ui.privacyBackTool;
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
        {lead}
        <div className="ss-container ip-grid">
          <div className="ip-col">
            <Facts kind={kind} ui={ui} />
            <Steps kind={kind} ui={ui} />
            <Sections sections={c.sections} />
            <Faq faq={c.faq} heading={ui.faqHeading} />
            <BackToTool href={kind === "about" ? "/" : "/#face-swap"} label={backLabel} note={rich(ui.privacyBackNote)} />
          </div>
          <Contents sections={c.sections} label={ui.pageContents} />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
