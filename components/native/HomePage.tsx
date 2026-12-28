import { Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import FaceSwapTool from "@/components/native/face-swap/FaceSwapTool";
import { CopySection, Faq, ToolClosing } from "@/components/native/face-swap/PageParts";
import { siteConfig as config } from "@/lib/site-config";
import { pick, uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
import type { PageContent } from "@/lib/content";

export type HomePageProps = { route?: unknown; content: PageContent };

const TOOL = "face-swap";
/** The first screen's display line: the comp's approved title, drawn above the tool on the crimson field. */
const DISPLAY = "Easy Face Swap Online – Free, No Sign-Up";
/** The comp's how-it-works picture: a column-width portrait beside the steps, with its source credit. */
const PORTRAIT = {
  src: "/images/well-lit-portrait.jpg",
  alt: "A person looking straight into the camera in even, soft light",
  caption:
    "A well-lit face looking straight at the camera is the cleanest start for a swap. Andrea Piacquadio via [Pexels](https://www.pexels.com/@andrea-piacquadio)",
};

/** The home page: the single-face tool on the first screen, then the questions a first-time visitor asks. */
export default function HomePage({ content }: HomePageProps) {
  const ui = uiStringsFor(config.language);
  const how = content.sections.find((section) => section.id === "how-it-works");
  const closing = content.sections.find((section) => section.id === "closing");
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <section className="ss-hero" id="home-hero" aria-labelledby="home-title">
          <div className="ss-hero-head">
            <p className="ss-hero-display">{DISPLAY}</p>
            <h1 id="home-title" className="ss-hero-title-quiet">
              {content.h1}
            </h1>
          </div>
          <div className="ss-hero-tool">
            <FaceSwapTool ui={pick(ui, "")} mode="single" id={TOOL} />
          </div>
          <div className="ss-hero-intro">
            <p>{rich(content.heroText)}</p>
          </div>
        </section>
        {how ? (
          <Section id={how.id} title={how.title} lead={rich(how.body)} className="fs-copy" aside={
            <figure className="fs-figure fs-how-figure">
              <img src={PORTRAIT.src} alt={PORTRAIT.alt} loading="lazy" width="800" height="1067" />
              <figcaption>{rich(PORTRAIT.caption)}</figcaption>
            </figure>
          }>
            {how.steps?.length ? (
              <ol className="fs-steps-copy">
                {how.steps.map((step, index) => (
                  <li key={step.title}>
                    <p className="fs-step-title">{index + 1}. {step.title}</p>
                    <p>{rich(step.body)}</p>
                  </li>
                ))}
              </ol>
            ) : null}
          </Section>
        ) : null}
        {content.sections
          .filter((section) => section.id !== "closing" && section.id !== "how-it-works")
          .map((section) => (
            <CopySection key={section.id} section={section} tool={TOOL} />
          ))}
        <Faq items={content.faq ?? []} />
        {closing ? (
          <ToolClosing id={closing.id} title={closing.title} text={closing.body} tool={TOOL} label={ui.btnSwap} />
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
