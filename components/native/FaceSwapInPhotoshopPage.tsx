import Link from "next/link";
import { Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CopySection, Faq } from "@/components/native/face-swap/PageParts";
import { rich } from "@/lib/rich";
import { siteConfig as config } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

export type FaceSwapInPhotoshopPageProps = { route?: unknown; content: PageContent };

/** Photoshop guide: the manual layer-mask workflow and the same job in the browser, straight from the page's own copy. */
export default function FaceSwapInPhotoshopPage({ content }: FaceSwapInPhotoshopPageProps) {
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <Section id="face-swap-in-photoshop" level={1} title={content.h1} lead={rich(content.heroText)}>
          <p className="fs-ctas">
            {content.ctas.map((cta) => {
              const className = cta.primary ? "ss-primary" : "ss-secondary";
              return cta.href.startsWith("/") ? (
                <Link key={cta.label} className={className} href={cta.href}>{cta.label}</Link>
              ) : (
                <a key={cta.label} className={className} href={cta.href}>{cta.label}</a>
              );
            })}
          </p>
        </Section>
        {content.sections.map((section) => (
          <CopySection key={section.id} section={section} tool="face-swap-tool" />
        ))}
        <Faq items={content.faq ?? []} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
