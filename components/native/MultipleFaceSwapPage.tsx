import { HeroTool } from "@/components/Layout";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import FaceSwapTool from "@/components/native/face-swap/FaceSwapTool";
import { CopySection, Faq, ToolClosing } from "@/components/native/face-swap/PageParts";
import { siteConfig as config } from "@/lib/site-config";
import { pick, uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";

export type MultipleFaceSwapPageProps = { route?: unknown; content: PageContent };

const TOOL = "face-swap";

/** Multiple face swap: the group-photo tool first, then what it does with several faces and where it stops. */
export default function MultipleFaceSwapPage({ content }: MultipleFaceSwapPageProps) {
  const ui = uiStringsFor(config.language);
  const closing = content.sections.find((section) => section.id === "closing");
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id={TOOL} title={content.h1} intro={content.heroText}>
          <FaceSwapTool ui={pick(ui, "")} mode="multiple" id={TOOL} />
        </HeroTool>
        {content.sections.filter((section) => section.id !== "closing").map((section) => (
          <CopySection key={section.id} section={section} tool={TOOL} />
        ))}
        <p className="fs-figure-link">
          Working in Photoshop instead? The <Link href="/face-swap-in-photoshop/">face swap in Photoshop guide</Link> walks
          through the layer-mask workflow step by step.
        </p>
        <Faq items={content.faq ?? []} />
        {closing ? <ToolClosing id={closing.id} title={closing.title} text={closing.body} tool={TOOL} label={ui.btnSwap} /> : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
