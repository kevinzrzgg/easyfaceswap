import { rich } from '@/lib/rich';
import { HeroTool } from "@/components/Layout";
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
        <HeroTool id={TOOL} title={content.h1} lead="Swap every face in a group photo. Pick the photo, pick the faces to bring in, run it on your device.">
          <FaceSwapTool ui={pick(ui, "")} mode="multiple" id={TOOL} />
        </HeroTool>
        <section className="fs-intro">
          <div className="ss-container">
            <p>{rich(content.heroText)}</p>
          </div>
        </section>
        {content.sections.filter((section) => section.id !== "closing").map((section) => (
          <CopySection key={section.id} section={section} tool={TOOL} />
        ))}
        <Faq items={content.faq ?? []} />
        {closing ? <ToolClosing id={closing.id} title={closing.title} text={closing.body} tool={TOOL} label={ui.btnSwap} /> : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
