import { type ReactNode } from "react";

/**
 * Renders the inline marks approved copy uses: **bold**, `code`, and [text](https://…) links
 * (same-origin paths open in the same tab; other sites open in a new tab with rel).
 */
const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\))/g;

export function rich(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(part);
    if (!link) return part;
    const href = link[2];
    const offSite = /^[a-z]+:/i.test(href);
    return offSite
      ? <a key={index} href={href} target="_blank" rel="noopener noreferrer">{link[1]}</a>
      : <a key={index} href={href}>{link[1]}</a>;
  });
}
