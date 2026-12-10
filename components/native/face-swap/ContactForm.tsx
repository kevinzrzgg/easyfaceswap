"use client";
import { useState } from "react";
import type { FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

export function ContactForm({ ui }: { ui: Record<string, string> }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setStatus(ui.contactSending);
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: String(data.get("name") ?? ""), email: String(data.get("email") ?? ""), message: String(data.get("message") ?? ""), page: location.pathname }),
      });
      const body = await res.json().catch(() => ({}) as { error?: string });
      if (res.ok && body.error !== "rate_limited" && !body.error) {
        form.reset();
        setStatus(ui.contactSent);
      } else if (res.status === 429 || body.error === "rate_limited") setStatus(ui.contactRateLimited);
      else if (res.status === 400) setStatus(ui.contactInvalid);
      else setStatus(ui.contactFailed);
    } catch {
      setStatus(ui.contactFailed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="ip-form" data-shipsite-contact onSubmit={submit}>
      <h2>{ui.contactFormTitle}</h2>
      <p className="ip-form-note">{ui.contactFormNote}</p>
      <label htmlFor="c-name">{ui.contactName}</label>
      <input id="c-name" name="name" type="text" autoComplete="name" maxLength={120} />
      <label htmlFor="c-email">{ui.contactEmail}</label>
      <input id="c-email" name="email" type="email" autoComplete="email" required maxLength={200} />
      <label htmlFor="c-message">{ui.contactMessage}</label>
      <textarea id="c-message" name="message" rows={7} required minLength={10} maxLength={5000} />
      <button className="ss-primary" type="submit" aria-busy={busy}>{busy ? ui.contactSending : ui.contactSend}</button>
      <p className="ip-status" data-shipsite-status role="status" aria-live="polite">{status}</p>
    </form>
  );
}
