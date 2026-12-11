"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type ClarityFn = ((...args: unknown[]) => void) & { q?: IArguments[] };

type GtagWindow = Window & {
  dataLayer?: Array<IArguments | Record<string, unknown>>;
  gtag?: (...args: unknown[]) => void;
  clarity?: ClarityFn;
};

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

/** Production-only measurement. Renders nothing; the owner's tags come from siteConfig.analyticsTags. */
export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;
    const w = window as GtagWindow;
    const head = document.head;

    if (tags.ga4) {
      w.dataLayer = w.dataLayer || [];
      function gtag() {
        w.dataLayer!.push(arguments);
      }
      w.gtag = w.gtag || gtag;
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`;
      head.appendChild(script);
    }

    if (tags.clarity) {
      const clarity: ClarityFn = function clarityQueue() {
        const queue = clarity.q ?? [];
        clarity.q = queue;
        queue.push(arguments);
      };
      w.clarity = w.clarity || clarity;
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.clarity.ms/tag/${tags.clarity}`;
      head.appendChild(script);
    }

    if (tags.gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtm.js?id=${tags.gtm}`;
      head.appendChild(script);
    }

    if (tags.cloudflare) {
      const script = document.createElement("script");
      script.defer = true;
      script.src = "https://static.cloudflareinsights.com/beacon.min.js";
      script.setAttribute("data-cf-beacon", JSON.stringify({ token: tags.cloudflare }));
      head.appendChild(script);
    }

    const plausible = tags.plausible;
    if (plausible?.src && plausible.domain) {
      const script = document.createElement("script");
      script.defer = true;
      script.src = plausible.src;
      script.setAttribute("data-domain", plausible.domain);
      head.appendChild(script);
    }
  }, []);

  return null;
}
