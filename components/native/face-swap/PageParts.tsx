import { type ReactNode } from "react";
import Link from "next/link";
import { Cards, Points, Section } from "@/components/Layout";
import type { PageContent, PageSection } from "@/lib/content";
import { rich } from "@/lib/rich";
import type { UiStrings } from "@/lib/ui-strings";

export type ContentProps = { content: PageContent; ui: Record<string, string> };

/** One section of approved copy: its lead, then its steps, items, table and picture. */
export function CopySection({ section, tool }: { section: PageSection; tool: string }) {
  const aside = section.aside?.rows?.length ? (
    <div className="fs-facts">
      {section.aside.title ? <h3>{section.aside.title}</h3> : null}
      <dl>
        {section.aside.rows.map((row) => (
          <div key={row.term}><dt>{row.term}</dt><dd>{rich(row.text)}</dd></div>
        ))}
      </dl>
    </div>
  ) : null;
  return (
    <Section id={section.id} title={section.title} lead={rich(section.body)} className="fs-copy" aside={aside}>
      {section.steps?.length ? (
        <ol className="fs-steps-copy">
          {section.steps.map((step, index) => (
            <li key={step.title}><p className="fs-step-title">{index + 1}. {step.title}</p><p>{rich(step.body)}</p></li>
          ))}
        </ol>
      ) : null}
      {section.items?.length ? <Cards className="fs-cards">{section.items.map((item) => <article className="fs-card" key={item.title}><h3>{item.title}</h3><p>{rich(item.body)}</p></article>)}</Cards> : null}
      {section.table ? (
        <div className="fs-table-wrap">
          {section.table.caption ? <p className="fs-table-caption">{section.table.caption}</p> : null}
          {section.table.lastCheckedAt ? <p className="fs-table-caption"><time dateTime={section.table.lastCheckedAt}>{section.table.lastCheckedAt}</time></p> : null}
          <table className="fs-table">
            <caption>{section.title}</caption>
            <thead><tr>{section.table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>{section.table.rows.map((row) => <tr key={row.cells[0]}>{row.cells.map((cell, i) => i === 0 ? <th key={i} scope="row">{rich(cell)}</th> : <td key={i} data-plan={section.table?.columns[i] ?? ""}>{rich(cell)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : null}
      {section.image ? (
        <figure className="fs-figure">
          <img src={section.image.src} alt={section.image.alt} loading="lazy" />
          {section.image.caption ? <figcaption>{rich(section.image.caption)}</figcaption> : null}
        </figure>
      ) : null}
      {section.id === "limitations" ? <p className="fs-figure-link"><a href={`#${tool}`}>Try it with your own photo</a></p> : null}
    </Section>
  );
}

export function Faq({ items }: { items: NonNullable<PageContent["faq"]> }) {
  if (!items.length) return null;
  return (
    <section className="fs-faq" aria-labelledby="fs-faq-title">
      <div className="ss-container">
        <h2 id="fs-faq-title">Common questions</h2>
        {items.map((item) => (
          <details key={item.question}>
            <summary>{item.question}</summary>
            <p>{rich(item.answer)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** The page's last block: one action that says the tool's own verb and returns to the tool on this page. */
export function ToolClosing({ id, title, text, tool, label }: { id: string; title: string; text: ReactNode; tool: string; label: string }) {
  return (
    <section className="fs-closing" id={id}>
      <div className="ss-container">
        <h2>{title}</h2>
        <p>{typeof text === "string" ? rich(text) : text}</p>
        <a className="ss-primary" href={`#${tool}`}>{label}</a>
      </div>
    </section>
  );
}

export function PlainLink({ href, children }: { href: string; children: ReactNode }) {
  return href.startsWith("/") ? <Link href={href}>{children}</Link> : <a href={href}>{children}</a>;
}
