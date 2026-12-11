import { rich } from '@/lib/rich';
import { Container, HeroTool } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import FaceSwapTool from "@/components/native/face-swap/FaceSwapTool";
import { CopySection, Faq, ToolClosing } from "@/components/native/face-swap/PageParts";
import { siteConfig as config } from "@/lib/site-config";
import { pick, uiStringsFor } from "@/lib/ui-strings";
import type { PageContent } from "@/lib/content";

export type HomePageProps = { route?: unknown; content: PageContent };

const TOOL = "face-swap";

/** The home page: the single-face tool on the first screen, then the questions a first-time visitor asks. */
export default function HomePage({ content }: HomePageProps) {
  const ui = uiStringsFor(config.language);
  const closing = content.sections.find((section) => section.id === "closing");
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id={TOOL} title={content.h1} lead="Swap a face between two photos right here. No sign-up, and your pictures never leave your device.">
          <FaceSwapTool ui={pick(ui, "")} mode="single" id={TOOL} />
        </HeroTool>
        <section className="ss-section fs-intro">
          <div className="ss-container ss-feature">
            <p className="ss-updated"><time dateTime="2026-07-16">Updated 16 July 2026</time></p>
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
