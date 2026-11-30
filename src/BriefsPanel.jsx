// AI Intel Briefs (data/briefs.json, written once a day by scripts/make-briefs.mjs). Each
// sentence is followed by the outlets it came from, linked to their own pages. Labelled
// AI-generated everywhere it shows.
import { useEffect, useState } from "react";

const when = (iso) => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const h = Math.round((Date.now() - t) / 3600000);
  return h < 1 ? "less than an hour ago" : h < 48 ? `${h} h ago` : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

// One entry per outlet; a second or third report from the same outlet gets its own small
// numbered link.
function byOutlet(sources) {
  const groups = [];
  for (const src of sources || []) {
    const g = groups.find((x) => x.outlet === src.outlet);
    if (g) g.list.push(src); else groups.push({ outlet: src.outlet, list: [src] });
  }
  return groups;
}

export default function BriefsPanel({ apiBase, onClose, onPin }) {
  const [data, setData] = useState(null);
  const [state, setState] = useState("loading"); // loading | ok | none | error
  const [region, setRegion] = useState(null);

  useEffect(() => {
    let live = true;
    fetch(`${apiBase}/api/briefs`)
      .then((r) => (r.status === 503 ? { none: true } : r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!live) return;
        if (d.none || !Array.isArray(d.regions)) { setState("none"); return; }
        setData(d);
        setRegion((d.regions.find((x) => x.briefs && x.briefs.length) || d.regions[0] || {}).id || null);
        setState("ok");
      })
      .catch(() => live && setState("error"));
    return () => { live = false; };
  }, [apiBase]);

  const shown = data && data.regions.find((r) => r.id === region);

  return (
    <div className="briefs">
      <div className="panel-head">
        <div>
          <div className="eyebrow">Intel briefs <span className="ai-tag">AI-generated</span></div>
          <h1>Daily briefs</h1>
          <p className="source-note">
            Written by AI from the headlines of the reports it links to{data && data.generatedAt ? `, ${when(data.generatedAt)}` : ""}. It can be wrong: open the sources before relying on a brief.
          </p>
        </div>
        <div className="panel-actions">
          <button type="button" onClick={onClose} aria-label="Close panel">×</button>
        </div>
      </div>

      {state === "loading" && <div className="loading">Loading briefs…</div>}
      {state === "none" && <div className="empty">No briefs yet. They're written once a day.</div>}
      {state === "error" && <div className="empty">Couldn't load the briefs. Try again in a moment.</div>}

      {state === "ok" && <>
        <div className="brief-regions" role="tablist" aria-label="Regions">
          {data.regions.map((r) => (
            <button key={r.id} type="button" role="tab" aria-selected={r.id === region} className={r.id === region ? "on" : ""} onClick={() => setRegion(r.id)}>
              {r.name}
            </button>
          ))}
        </div>
        {shown && shown.stale && <p className="source-note">Today's briefs for this region couldn't be written; these are the last ones.</p>}
        {shown && (!shown.briefs || !shown.briefs.length) && <div className="empty">No brief for this region today: too few reports, or none passed the source checks.</div>}
        {shown && (shown.briefs || []).map((b, i) => (
          <article key={i} className="card brief">
            <div className="card-meta">
              <span className="ai-tag">AI-generated</span>
              <span>{b.singleSource ? "1 outlet" : `${b.outlets.length} sources`}</span>
            </div>
            <h3>{b.title}</h3>
            {b.note && <p className="brief-note">{b.note}.</p>}
            {b.sentences.map((s, k) => (
              <p key={k} className="brief-line">
                {s.text}{" "}
                <span className="brief-cites">
                  ({byOutlet(s.sources).map((g, n) => (
                    <span key={n}>
                      {n > 0 && ", "}
                      <a href={g.list[0].url} target="_blank" rel="noopener noreferrer" title={g.list[0].headline}>
                        {g.list[0].type === "official" ? `${g.outlet} (official)` : g.outlet}
                      </a>
                      {g.list.slice(1).map((src, k) => (
                        <a key={k} className="brief-more" href={src.url} target="_blank" rel="noopener noreferrer" title={src.headline}>{k + 2}</a>
                      ))}
                    </span>
                  ))})
                </span>
              </p>
            ))}
            {onPin && <button type="button" className="brief-pin" onClick={() => onPin(b, data.generatedAt)}>Pin to map</button>}
          </article>
        ))}
      </>}
    </div>
  );
}
