"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

export type ChromeProps = {
  /** The site's config: the header renders config.nav, the footer config.footerGroups. */
  config: SiteConfig;
  /** The page's path for aria-current ("/", "/pricing/"); the header reads the live path itself. */
  currentPath?: string;
  language?: string;
};

type NavLink = { label: string; href: string };

/** "/pricing" and "/pricing/" name the same page. */
function normalize(path: string) {
  const clean = path.split(/[?#]/)[0] || "/";
  return clean !== "/" && !clean.endsWith("/") ? `${clean}/` : clean;
}

function navLinksOf(config: SiteConfig): NavLink[] {
  const nav = config.nav as unknown as NavLink[] | { links?: NavLink[] } | undefined;
  return Array.isArray(nav) ? nav : nav?.links ?? [];
}

function ChromeLink({ link, current, className }: { link: NavLink; current: string; className?: string }) {
  return (
    <Link href={link.href} className={className} aria-current={normalize(link.href) === current ? "page" : undefined}>{link.label}</Link>
  );
}

/** The brand mark and name, as one link home. */
export function Brand({ config, className }: { config: SiteConfig; className?: string }) {
  return (
    <Link href="/" className={className ?? "site-brand"} aria-label="Easyfaceswap">
      {config.brandLogo ? <img src={config.brandLogo} alt="" width="30" height="30" /> : null}
      <span>Easyfaceswap</span>
    </Link>
  );
}

/** The site's header: the brand, the page links from config.nav, the menu on narrow screens. Each page renders it. */
export function SiteHeader({ config, currentPath, language = "en" }: ChromeProps) {
  const ui = uiStringsFor(language);
  const pathname = usePathname();
  const current = normalize(pathname || currentPath || "/");
  const navLinks = navLinksOf(config);
  const links = navLinks.filter((link) => link.href !== "/");
  return (
    <header className="ss-header site-header" data-chrome="site">
      <a className="ss-skip" href="#main">{ui.skipToContent || "Skip to main content"}</a>
      <div className="ss-container site-header-row">
        <Brand config={config} />
        <nav className="site-nav" aria-label={ui.siteMenu}>
          {links.map((link) => <ChromeLink key={link.href} link={link} current={current} />)}
        </nav>
        <div className="site-header-actions">
          <details className="site-menu">
            <summary aria-label={ui.menuOpen} aria-expanded={false}>{ui.menuText}</summary>
            <nav className="site-drawer" aria-label={ui.siteMenu}>
              {navLinks.map((link) => <ChromeLink key={link.href} link={link} current={current} />)}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

/** The site's footer: the link groups from config.footerGroups, the contact address and the small print. */
export function SiteFooter({ config, currentPath = "/", language = "en" }: ChromeProps) {
  const ui = uiStringsFor(language);
  const groups = (config.footerGroups ?? []).map((group) => ({ title: String(group.title ?? ""), links: (group.links ?? []) as NavLink[] }));
  const mail = config.footerNote?.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0];
  return (
    <footer className="ss-footer site-footer" data-chrome="site" aria-label={ui.footerMenu}>
      <div className="ss-container">
        <div className="site-footer-grid">
          <div className="site-footer-brand">
            <Brand config={config} />
            <p>{ui.footerPitch}</p>
            {mail ? <a className="site-footer-mail" href={`mailto:${mail}`}>{mail}</a> : null}
          </div>
          {groups.map((group) => (
            <div className="site-footer-col" key={group.title}>
              <p className="site-footer-title">{group.title}</p>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}><ChromeLink link={link} current={normalize(currentPath)} /></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="site-footer-small">
          <p>{ui.footerRights}</p>
          <p>{config.footerNote}</p>
        </div>
      </div>
    </footer>
  );
}
