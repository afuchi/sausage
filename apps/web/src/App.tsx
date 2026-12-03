import { useEffect, useMemo, useState } from "react";
import TreeCanvas from "./TreeCanvas";
import { type Build, type TreeIndex, type TreeSummary, buildToTreeCode, buildTreeIndex, decodePassiveTree, emptyBuild, parseBuild, serializeBuild, summarizeStats, treeCodeToBuildPatch, validateBuild, buildFileName } from "@exile/shared";

interface Character { id: string; name: string; class: string; level: number; league?: string }
const passiveIds = (b: Build) => (b.passives ?? []).map((p) => (typeof p === "string" ? p : p.id));

export default function App() {
  const [build, setBuild] = useState<Build>(emptyBuild());
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [chars, setChars] = useState<Character[]>([]);
  const [treeCode, setTreeCode] = useState("");
  const [treeMsg, setTreeMsg] = useState("");
  const [idx, setIdx] = useState<TreeIndex | null>(null);
  const [treeLoad, setTreeLoad] = useState<"loading" | "ready" | "missing">("loading");
  const [summary, setSummary] = useState<TreeSummary | null>(null);
  const [patch, setPatch] = useState<Pick<Build, "passives" | "ascendancy"> | null>(null);
  const [classId, setClassId] = useState<number | undefined>();
  const [outCode, setOutCode] = useState("");

  useEffect(() => {
    fetch("/tree/data.json").then((r) => { if (!r.ok) throw 0; return r.json(); })
      .then((d) => { setIdx(buildTreeIndex(d)); setTreeLoad("ready"); }).catch(() => setTreeLoad("missing"));
  }, []);
  const allocated = useMemo(() => new Set((summary?.nodes ?? []).map((n) => n.skill!).filter((h) => h !== undefined)), [summary]);
  const totals = useMemo(() => (summary ? summarizeStats(summary.nodes) : null), [summary]);

  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then((p) => {
      if (!p) return;
      setMe(p.name);
      fetch("/api/characters").then((r) => r.json()).then((d) => setChars(d.characters ?? []));
    }).catch(() => {});
  }, []);

  const errors = validateBuild(build);
  const set = <K extends keyof Build>(k: K, v: Build[K]) => setBuild((b) => ({ ...b, [k]: v }));

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    const r = parseBuild(await f.text());
    setImportErrors(r.errors);
    if (r.build) setBuild(r.build);
  };
  const onExport = () => {
    const url = URL.createObjectURL(new Blob([serializeBuild(build)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: buildFileName(build) }).click();
    URL.revokeObjectURL(url);
  };
  const onTree = (v: string) => {
    setTreeCode(v); setSummary(null); setPatch(null);
    if (!v.trim()) return setTreeMsg("");
    try {
      if (!idx) { const t = decodePassiveTree(v); return setTreeMsg(`${t.nodes.length} nodes (load the tree data to see details)`); }
      const r = treeCodeToBuildPatch(v, idx);
      setSummary(r.summary); setPatch(r.patch); setTreeMsg("");
    } catch (e) { setTreeMsg((e as Error).message); }
  };
  const makeCode = () => {
    if (!idx) return;
    const r = buildToTreeCode(build, idx, classId);
    setOutCode(r.error ?? (r.code! + (r.unknownIds.length ? `

Not in the loaded tree: ${r.unknownIds.join(", ")}` : "")));
  };

  return (
    <main>
      <header>
        <h1>Exile Companion</h1>
        {me ? <span>{me} · <button className="link" onClick={() => fetch("/auth/logout", { method: "POST" }).then(() => location.reload())}>Sign out</button></span>
            : <a className="btn" href="/auth/login">Connect Path of Exile account</a>}
      </header>

      <section>
        <h2>Build planner</h2>
        <p className="hint">Write a PoE2 <code>.build</code> file. Upload it at pathofexile2.com/my-account/builds and the game loads it on any platform.</p>
        <label>Name<input value={build.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label>Author<input value={build.author ?? ""} onChange={(e) => set("author", e.target.value || undefined)} /></label>
        <label>Ascendancy id<input value={build.ascendancy ?? ""} placeholder="Warrior1" onChange={(e) => set("ascendancy", e.target.value || undefined)} /></label>
        <label>Description<textarea rows={3} value={build.description ?? ""} onChange={(e) => set("description", e.target.value || undefined)} /></label>
        <label>Passive ids, one per line
          <textarea rows={8} value={passiveIds(build).join("\n")} onChange={(e) => set("passives", e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))} />
        </label>
        {errors.length > 0 && <ul className="errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        <div className="row">
          <label className="btn file">Import .build<input type="file" accept=".build,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} /></label>
          <button className="btn primary" disabled={errors.length > 0} onClick={onExport}>Download .build</button>
        </div>
        {importErrors.length > 0 && <ul className="errors">{importErrors.map((e) => <li key={e}>{e}</li>)}</ul>}
      </section>

      <section>
        <h2>Passive tree</h2>
        <p className="hint">Paste a PoE2 passive tree URL or code to see it, total its stats, and copy it into the build above.</p>
        {treeLoad === "missing" && <p className="errors">Tree data not found. Run <code>npm run fetch-tree</code> and reload.</p>}
        {treeLoad === "loading" && <p className="hint">Loading tree data…</p>}
        <input value={treeCode} placeholder="https://pathofexile2.com/game/passive-skill-tree/…" onChange={(e) => onTree(e.target.value)} />
        {treeMsg && <p className="errors">{treeMsg}</p>}
        {idx && <TreeCanvas idx={idx} allocated={allocated} />}
        {summary && totals && patch && (
          <>
            <p className="hint">{summary.className}{summary.ascendancyName ? ` · ${summary.ascendancyName}` : ""} · {summary.nodes.length} nodes
              {summary.unknownHashes.length > 0 && ` · ${summary.unknownHashes.length} not in loaded tree (version mismatch?)`}</p>
            <p>Strength {totals.attributes.str} · Dexterity {totals.attributes.dex} · Intelligence {totals.attributes.int}</p>
            <div className="row"><button className="btn primary" onClick={() => setBuild((b) => ({ ...b, ...patch }))}>Use in build</button></div>
            <ul className="stats">{totals.lines.map((l) => <li key={l.text}>{l.text}{l.count > 1 && <span className="hint"> ×{l.count}</span>}</li>)}</ul>
          </>
        )}
        {idx && (
          <div className="row">
            <select aria-label="Class" value={classId ?? ""} onChange={(e) => setClassId(e.target.value === "" ? undefined : Number(e.target.value))}>
              <option value="">Class from ascendancy</option>
              {idx.data.classes.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}
            </select>
            <button className="btn" onClick={makeCode}>Build → tree code</button>
          </div>
        )}
        {outCode && <textarea readOnly rows={4} value={outCode} onFocus={(e) => e.currentTarget.select()} />}
      </section>

      <section>
        <h2>Characters</h2>
        {!me ? <p className="hint">Connect your account to list your PoE2 characters.</p>
          : chars.length === 0 ? <p className="hint">No characters returned.</p>
          : <ul className="chars">{chars.map((c) => <li key={c.id}><b>{c.name}</b> level {c.level} {c.class}{c.league ? ` · ${c.league}` : ""}</li>)}</ul>}
      </section>

      <footer>This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</footer>
    </main>
  );
}
