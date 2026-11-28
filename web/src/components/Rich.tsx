import type { ReactNode } from "react";

const inline = (t: string): ReactNode[] =>
  t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b> : p));

/** Mostra o texto do treinador com **negrito** e listas "- item", sem usar HTML cru. */
export function Rich({ text }: { text: string }) {
  const out: ReactNode[] = []; let items: string[] = [];
  const flush = () => { if (items.length) { out.push(<ul key={out.length} style={{ margin: "4px 0", paddingLeft: 20 }}>{items.map((x, i) => <li key={i}>{inline(x)}</li>)}</ul>); items = []; } };
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*[-*•]\s+(.*)$/);
    if (m) { items.push(m[1]); continue; }
    flush();
    if (line.trim()) out.push(<p key={out.length} style={{ margin: "4px 0" }}>{inline(line.replace(/^#+\s*/, ""))}</p>);
  }
  flush();
  return <>{out}</>;
}
