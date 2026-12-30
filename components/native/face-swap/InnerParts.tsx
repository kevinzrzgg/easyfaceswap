import type { ReactNode } from "react";
import { rich } from "@/lib/rich";
import type { UiStrings } from "@/lib/ui-strings";

export type Sec = {
  id: string;
  title?: string;
  body: string;
  items?: { title?: string; body: string; include?: string[] }[];
  steps?: { title?: string; body: string }[];
  table?: { columns?: string[]; rows?: { cells: string[]; status?: string }[]; caption?: string; lastCheckedAt?: string };
};
export type Page = {
  h1?: string;
  title?: string;
  description?: string;
  heroText?: string;
  sections: Sec[];
  faq?: { question: string; answer: string }[];
  ctas?: { label: string; href?: string; primary?: boolean }[];
};

export function PageLead({ text }: { text?: string }) {
  if (!text) return null;
  return <p className="ip-lead">{rich(text)}</p>;
}

/** Sections in the approved order; each is rendered from its own shape. */
export function Sections({ sections, skip = [] as string[], checkedNote }: { sections: Sec[]; skip?: string[]; checkedNote?: string }) {
  return (
    <>
      {sections.filter((s) => !skip.includes(s.id)).map((s) => (
        <section key={s.id} id={s.id} className="ip-sec">
          {s.title && <h2>{s.title}</h2>}
          {s.body && <div className="ip-body">{rich(s.body)}</div>}
          {s.steps && s.steps.length > 0 && (
            <ol className="ip-steps">
              {s.steps.map((st, i) => (
                <li key={i}>
                  {st.title && <h3>{st.title}</h3>}
                  <p>{rich(st.body)}</p>
                </li>
              ))}
            </ol>
          )}
          {s.items && s.items.length > 0 && (
            <ul className="ip-items">
              {s.items.map((it, i) => (
                <li key={i}>
                  {it.title && <h3>{it.title}</h3>}
                  {it.body && <p>{rich(it.body)}</p>}
                  {it.include?.length ? (
                    <ul className="ip-include">
                      {it.include.map((line, j) => (
                        <li key={j}>{rich(line)}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {s.table && s.table.rows && (
            <div className="ip-table-wrap">
              <table className="ip-table">
                {s.table.caption ? <caption className="ip-table-cap">{s.table.caption}</caption> : null}
                {s.table.columns && (
                  <thead>
                    <tr>
                      {s.table.columns.map((c, i) => (
                        <th key={i} scope="col">{c}</th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {s.table.rows.map((r, i) => (
                    <tr key={i}>
                      {r.cells.map((cell, j) => (j === 0 ? <th scope="row" key={j}>{cell}</th> : <td key={j} data-plan={s.table?.columns?.[j] ?? ""}>{cell}</td>))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {s.table.lastCheckedAt ? (
                <p className="ip-table-note">
                  {checkedNote ?? ""} <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time>
                </p>
              ) : null}
            </div>
          )}
        </section>
      ))}
    </>
  );
}

export function Faq({ faq, heading }: { faq?: { question: string; answer: string }[]; heading: string }) {
  if (!faq || faq.length === 0) return null;
  return (
    <section className="ip-sec ip-faq" id="faq">
      <h2>{heading}</h2>
      {faq.map((f, i) => (
        <details key={i}>
          <summary>{f.question}</summary>
          <p>{rich(f.answer)}</p>
        </details>
      ))}
    </section>
  );
}

/** A table of contents from the page's own section titles. */
export function Contents({ sections, label }: { sections: Sec[]; label: string }) {
  const list = sections.filter((s) => s.title);
  if (list.length < 3) return null;
  return (
    <nav className="ip-toc" aria-label={label}>
      <p>{label}</p>
      <ol>
        {list.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`}>{s.title}</a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function BackToTool({ href, label, note }: { href: string; label: string; note: ReactNode }) {
  return (
    <section className="ip-back">
      <p>{note}</p>
      <a className="ss-primary" href={href}>{label}</a>
    </section>
  );
}

export function useStrings(ui: Record<string, string>, key: string): string {
  return String(ui[key]);
}
