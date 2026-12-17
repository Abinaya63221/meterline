"use client";
import { useState } from "react";
import type { Line } from "../src/engine";
import type { Parsed } from "../src/intake";

export default function Intake({ onLines }: { onLines: (lines: Line[]) => void }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/intake", { method: "POST", body: JSON.stringify({ text }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const parsed = data.lines as Parsed[];
      onLines(parsed.map((p) => p.line));
      setMessage("Please review the form. Guessed values: " +
        parsed.map((p, i) => `workload ${i + 1}: ${p.inferred.join(", ") || "none"}`).join("; "));
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : "AI is unavailable. Please use the form below.");
    }
    setBusy(false);
  }

  return (
    <section>
      <label htmlFor="intake">Describe your usage in plain English</label>
      <textarea id="intake" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} style={{ width: "100%" }} />
      <button onClick={send} disabled={busy || !text.trim()}>{busy ? "Reading..." : "Fill the form"}</button>
      <p role="status">{message}</p>
    </section>
  );
}
