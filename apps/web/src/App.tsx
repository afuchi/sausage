import { useEffect, useMemo, useState } from "react";
import TreeCanvas from "./TreeCanvas";
import { type Build, type BuildSkill, type BuildInventorySlot, type TreeIndex, type TreeSummary, areTreeNodesConnected, buildToTreeCode, buildTreeIndex, decodePassiveTree, getClassStartNode, emptyBuild, parseBuild, serializeBuild, summarizeStats, treeCodeToBuildPatch, validateBuild, buildFileName } from "@exile/shared";

interface Character { id: string; name: string; class: string; level: number; league?: string }
interface SavedBuild { id: string; build: Build; updatedAt: string }
type CodexKind = "Creature" | "Location" | "Lore" | "Item";
interface CodexEntry { id: string; title: string; kind: CodexKind; area: string; notes: string; updatedAt: string }
type View = "home" | "workshop" | "codex";
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const passiveIds = (b: Build) => (b.passives ?? []).map((p) => (typeof p === "string" ? p : p.id));

export default function App() {
  const [view, setView] = useState<View>("home");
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
  const [treeHistory, setTreeHistory] = useState<{ patch: Pick<Build, "passives" | "ascendancy">; summary: TreeSummary }[]>([]);
  const [outCode, setOutCode] = useState("");
  const [nodeSearch, setNodeSearch] = useState("");
  const [focusedSkill, setFocusedSkill] = useState<number | undefined>();
  const [savedBuilds, setSavedBuilds] = useState<SavedBuild[]>([]);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [codexEntries, setCodexEntries] = useState<CodexEntry[]>([]);
  const [codexSearch, setCodexSearch] = useState("");
  const [codexKind, setCodexKind] = useState<"All" | CodexKind>("All");
  const [codexDraft, setCodexDraft] = useState<Omit<CodexEntry, "id" | "updatedAt">>({ title: "", kind: "Creature", area: "", notes: "" });
  const [editingCodexId, setEditingCodexId] = useState<string | null>(null);
  const [codexMessage, setCodexMessage] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem("exile-companion-builds-v1");
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      setSavedBuilds(parsed.filter((entry): entry is SavedBuild =>
        !!entry && typeof entry.id === "string" && typeof entry.updatedAt === "string" && validateBuild(entry.build).length === 0
      ));
    } catch { /* Ignore damaged or unavailable local storage. */ }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("exile-companion-codex-v1");
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const kinds: CodexKind[] = ["Creature", "Location", "Lore", "Item"];
      setCodexEntries(parsed.filter((entry): entry is CodexEntry => !!entry && typeof entry.id === "string" && typeof entry.title === "string" && kinds.includes(entry.kind) && typeof entry.area === "string" && typeof entry.notes === "string" && typeof entry.updatedAt === "string"));
    } catch { /* Ignore damaged or unavailable browser storage. */ }
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}tree/data.json`).then((r) => { if (!r.ok) throw 0; return r.json(); })
      .then((d) => { setIdx(buildTreeIndex(d)); setTreeLoad("ready"); }).catch(() => setTreeLoad("missing"));
  }, []);
  const allocated = useMemo(() => new Set((summary?.nodes ?? []).map((n) => n.skill!).filter((h) => h !== undefined)), [summary]);
  const totals = useMemo(() => (summary ? summarizeStats(summary.nodes) : null), [summary]);
  const nodeResults = useMemo(() => {
    const q = nodeSearch.trim().toLocaleLowerCase();
    if (!idx || q.length < 2) return [];
    return Object.values(idx.data.nodes)
      .filter((node) => node.skill !== undefined && node.name && `${node.name} ${(node.stats ?? []).join(" ")}`.toLocaleLowerCase().includes(q))
      .sort((a, b) => {
        const an = (a.name ?? "").toLocaleLowerCase(), bn = (b.name ?? "").toLocaleLowerCase();
        return Number(!an.startsWith(q)) - Number(!bn.startsWith(q)) || an.localeCompare(bn);
      })
      .slice(0, 8);
  }, [idx, nodeSearch]);
  const focusedNode = focusedSkill === undefined ? undefined : idx?.byHash.get(focusedSkill);
  const filteredCodex = useMemo(() => {
    const q = codexSearch.trim().toLocaleLowerCase();
    return codexEntries.filter((entry) => (codexKind === "All" || entry.kind === codexKind) && (!q || `${entry.title} ${entry.area} ${entry.notes}`.toLocaleLowerCase().includes(q)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [codexEntries, codexKind, codexSearch]);

  useEffect(() => {
    if (!API_BASE_URL) return;
    fetch(`${API_BASE_URL}/api/me`).then((r) => (r.ok ? r.json() : null)).then((p) => {
      if (!p) return;
      setMe(p.name);
      fetch(`${API_BASE_URL}/api/characters`).then((r) => r.json()).then((d) => setChars(d.characters ?? []));
    }).catch(() => {});
  }, []);

  const errors = validateBuild(build);
  const set = <K extends keyof Build>(k: K, v: Build[K]) => setBuild((b) => ({ ...b, [k]: v }));
  const updateSkill = (index: number, patch: Partial<BuildSkill>) => setBuild((b) => ({
    ...b, skills: (b.skills ?? []).map((skill, i) => i === index ? { ...(typeof skill === "string" ? { id: skill } : skill), ...patch } : skill),
  }));
  const updateEquipment = (index: number, patch: Partial<BuildInventorySlot>) => setBuild((b) => ({
    ...b, inventory_slots: (b.inventory_slots ?? []).map((slot, i) => i === index ? { ...slot, ...patch } : slot),
  }));

  const persistSavedBuilds = (next: SavedBuild[]) => {
    setSavedBuilds(next);
    try {
      localStorage.setItem("exile-companion-builds-v1", JSON.stringify(next));
      setSaveMessage("Saved in this browser.");
    } catch {
      setSaveMessage("Could not save. Browser storage may be full or disabled.");
    }
  };
  const saveBuild = (asNew = false) => {
    const id = !asNew && activeSavedId ? activeSavedId : `build-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const entry: SavedBuild = { id, build: structuredClone(build), updatedAt: new Date().toISOString() };
    const next = savedBuilds.some((saved) => saved.id === id)
      ? savedBuilds.map((saved) => saved.id === id ? entry : saved)
      : [entry, ...savedBuilds];
    setActiveSavedId(id);
    persistSavedBuilds(next);
  };
  const openSavedBuild = (entry: SavedBuild) => {
    setBuild(structuredClone(entry.build));
    setActiveSavedId(entry.id);
    setImportErrors([]);
    setSaveMessage(`Opened ${entry.build.name}.`);
    setView("workshop");
  };
  const removeSavedBuild = (id: string) => {
    persistSavedBuilds(savedBuilds.filter((entry) => entry.id !== id));
    if (activeSavedId === id) setActiveSavedId(null);
  };
  const exportSavedBuilds = () => {
    const blob = new Blob([JSON.stringify({ version: 1, builds: savedBuilds }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: "exile-companion-builds.json" }).click();
    URL.revokeObjectURL(url);
    setSaveMessage("Build library exported.");
  };
  const importSavedBuilds = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rawBuilds = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && "builds" in parsed ? (parsed as { builds: unknown }).builds : null;
      if (!Array.isArray(rawBuilds)) throw new Error("This file is not an Exile Companion build-library backup.");
      const valid = rawBuilds.filter((entry): entry is SavedBuild => !!entry && typeof entry.id === "string" && typeof entry.updatedAt === "string" && validateBuild(entry.build).length === 0);
      if (valid.length === 0 && rawBuilds.length > 0) throw new Error("No valid saved builds were found in this file.");
      const merged = new Map(savedBuilds.map((entry) => [entry.id, entry]));
      for (const entry of valid) merged.set(entry.id, entry);
      persistSavedBuilds([...merged.values()]);
      setSaveMessage(`Imported ${valid.length} saved build${valid.length === 1 ? "" : "s"}.`);
    } catch (error) { setSaveMessage(error instanceof Error ? error.message : "Could not read this build-library file."); }
  };
  const persistCodex = (next: CodexEntry[]) => {
    setCodexEntries(next);
    try { localStorage.setItem("exile-companion-codex-v1", JSON.stringify(next)); setCodexMessage("Entry saved on this device."); }
    catch { setCodexMessage("Could not save. Browser storage may be full or disabled."); }
  };
  const saveCodexEntry = () => {
    const title = codexDraft.title.trim();
    if (!title) return;
    const entry: CodexEntry = { ...codexDraft, title, area: codexDraft.area.trim(), notes: codexDraft.notes.trim(), id: editingCodexId ?? `codex-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, updatedAt: new Date().toISOString() };
    const next = editingCodexId ? codexEntries.map((item) => item.id === editingCodexId ? entry : item) : [entry, ...codexEntries];
    persistCodex(next);
    setCodexDraft({ title: "", kind: "Creature", area: "", notes: "" });
    setEditingCodexId(null);
  };
  const editCodexEntry = (entry: CodexEntry) => {
    setCodexDraft({ title: entry.title, kind: entry.kind, area: entry.area, notes: entry.notes });
    setEditingCodexId(entry.id);
    setCodexMessage(`Editing ${entry.title}.`);
  };
  const deleteCodexEntry = (id: string) => {
    persistCodex(codexEntries.filter((entry) => entry.id !== id));
    if (editingCodexId === id) { setEditingCodexId(null); setCodexDraft({ title: "", kind: "Creature", area: "", notes: "" }); }
  };
  const exportCodex = () => {
    const blob = new Blob([JSON.stringify({ version: 1, entries: codexEntries }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: "exile-companion-codex.json" }).click();
    URL.revokeObjectURL(url);
    setCodexMessage("Codex backup exported.");
  };
  const importCodex = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rawEntries = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && "entries" in parsed ? (parsed as { entries: unknown }).entries : null;
      if (!Array.isArray(rawEntries)) throw new Error("This file is not an Exile Companion Codex backup.");
      const kinds: CodexKind[] = ["Creature", "Location", "Lore", "Item"];
      const valid = rawEntries.filter((entry): entry is CodexEntry => !!entry && typeof entry.id === "string" && typeof entry.title === "string" && kinds.includes(entry.kind) && typeof entry.area === "string" && typeof entry.notes === "string" && typeof entry.updatedAt === "string");
      if (valid.length === 0 && rawEntries.length > 0) throw new Error("No valid Codex records were found in this file.");
      const merged = new Map(codexEntries.map((entry) => [entry.id, entry]));
      for (const entry of valid) merged.set(entry.id, entry);
      persistCodex([...merged.values()]);
      setCodexMessage(`Imported ${valid.length} record${valid.length === 1 ? "" : "s"}.`);
    } catch (error) { setCodexMessage(error instanceof Error ? error.message : "Could not read this Codex file."); }
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    const r = parseBuild(await f.text());
    setImportErrors(r.errors);
    if (r.build) { setBuild(r.build); setActiveSavedId(null); setSaveMessage("Imported build. Save it to keep a local copy."); }
  };
  const onExport = () => {
    const url = URL.createObjectURL(new Blob([serializeBuild(build)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: buildFileName(build) }).click();
    URL.revokeObjectURL(url);
  };
  const applyTreeEdit = (nextPatch: Pick<Build, "passives" | "ascendancy">, nextSummary: TreeSummary) => {
    if (patch && summary) setTreeHistory((history) => [...history, { patch, summary }]);
    setPatch(nextPatch);
    setSummary(nextSummary);
    setBuild((current) => ({ ...current, ...nextPatch }));
    setTreeMsg("");
  };
  const startTreePlan = (selectedClass: number) => {
    if (!idx) return;
    const start = getClassStartNode(idx, selectedClass);
    if (!start?.id) { setTreeMsg("The loaded tree has no start node for this class."); return; }
    const nextPatch: Pick<Build, "passives" | "ascendancy"> = { passives: [start.id], ascendancy: undefined };
    const nextSummary: TreeSummary = { className: idx.data.classes[selectedClass]?.name, nodes: [start], unknownHashes: [] };
    setClassId(selectedClass);
    setActiveSavedId(null);
    setTreeHistory([]);
    setTreeCode("");
    setOutCode("");
    setPatch(nextPatch);
    setSummary(nextSummary);
    setBuild((current) => ({ ...current, ...nextPatch }));
    setTreeMsg("Class start selected. Click connected nodes to allocate them.");
  };
  const handleTreeNodeClick = (skill: number) => {
    if (!idx || !patch || !summary) { setTreeMsg("Choose a class or paste a tree code before allocating nodes."); return; }
    const node = idx.byHash.get(skill);
    if (!node?.id) return;
    const allocatedIds = new Set(summary.nodes.map((entry) => entry.id).filter((id): id is string => !!id));
    if (allocatedIds.has(node.id)) {
      const activeClass = idx.data.classes.findIndex((entry) => entry.name === summary.className);
      if (node.classStartIndex?.includes(activeClass)) { setTreeMsg("The class starting node cannot be removed."); return; }
      const neighbours = summary.nodes.filter((entry) => areTreeNodesConnected(node, entry));
      if (neighbours.length !== 1) { setTreeMsg("Only outer nodes can be removed. Work inward from the edge of the allocation."); return; }
      const nextSummary = { ...summary, nodes: summary.nodes.filter((entry) => entry.id !== node.id) };
      const nextPatch = { ...patch, passives: (patch.passives ?? []).filter((entry) => (typeof entry === "string" ? entry : entry.id) !== node.id) };
      applyTreeEdit(nextPatch, nextSummary);
      return;
    }
    const connected = summary.nodes.some((entry) => areTreeNodesConnected(node, entry));
    if (!connected) { setTreeMsg("That node is not connected to your allocated passives."); return; }
    applyTreeEdit(
      { ...patch, passives: [...(patch.passives ?? []), node.id] },
      { ...summary, nodes: [...summary.nodes, node] },
    );
  };
  const undoTreeEdit = () => {
    const previous = treeHistory[treeHistory.length - 1];
    if (!previous) return;
    setTreeHistory((history) => history.slice(0, -1));
    setPatch(previous.patch);
    setSummary(previous.summary);
    setBuild((current) => ({ ...current, ...previous.patch }));
    setTreeMsg("Last passive tree change undone.");
  };
  const onTree = (v: string) => {
    setTreeCode(v); setSummary(null); setPatch(null); setTreeHistory([]);
    if (!v.trim()) return setTreeMsg("");
    try {
      if (!idx) { const t = decodePassiveTree(v); return setTreeMsg(`${t.nodes.length} nodes (load the tree data to see details)`); }
      const r = treeCodeToBuildPatch(v, idx);
      setSummary(r.summary); setPatch(r.patch); setTreeHistory([]); const foundClass = idx.data.classes.findIndex((c) => c.name === r.summary.className); setClassId(foundClass >= 0 ? foundClass : undefined); setTreeMsg("");
    } catch (e) { setTreeMsg((e as Error).message); }
  };
  useEffect(() => {
    if (!idx || !treeCode.trim()) return;
    try {
      const result = treeCodeToBuildPatch(treeCode, idx);
      setSummary(result.summary);
      setPatch(result.patch);
      setTreeHistory([]);
      const foundClass = idx.data.classes.findIndex((entry) => entry.name === result.summary.className);
      setClassId(foundClass >= 0 ? foundClass : undefined);
      setTreeMsg("");
    } catch (error) { setTreeMsg((error as Error).message); }
  }, [idx]);
  const makeCode = () => {
    if (!idx) return;
    const r = buildToTreeCode(build, idx, classId);
    setOutCode(r.error ?? (r.code! + (r.unknownIds.length ? `\n\nNot in the loaded tree: ${r.unknownIds.join(", ")}` : "")));
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView("home")} aria-label="Exile Companion home">
          <span className="brand-mark">EC</span>
          <span className="brand-copy"><strong>EXILE COMPANION</strong><small>YOUR WORLD BETWEEN SESSIONS</small></span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={view === "home" ? "nav-item active" : "nav-item"} onClick={() => setView("home")}>Overview</button>
          <button className={view === "workshop" ? "nav-item active" : "nav-item"} onClick={() => setView("workshop")}>Build workshop</button>
          <button className={view === "codex" ? "nav-item active" : "nav-item"} onClick={() => setView("codex")}>Codex</button>
        </nav>
        <div className="account-area">
          {me ? <><span className="account-name">{me}</span><button className="text-button" onClick={() => fetch(`${API_BASE_URL}/auth/logout`, { method: "POST" }).then(() => location.reload())}>Sign out</button></>
            : API_BASE_URL ? <a className="connect-button" href={`${API_BASE_URL}/auth/login`}>Connect account <span aria-hidden="true">↗</span></a> : <span className="account-offline">LOCAL MODE</span>}
        </div>
      </header>

      {view === "home" ? (
        <main className="home-page">
          <section className="welcome-panel">
            <div className="welcome-copy">
              <div className="eyebrow"><span className="eyebrow-line" /> THE EXILE'S JOURNAL</div>
              <h1>The world doesn't<br /><em>stop</em> when you log out.</h1>
              <p>Keep your plans close, follow your characters, and stay connected to Wraeclast between sessions.</p>
              <button className="gold-button" onClick={() => setView("workshop")}>Enter the workshop <span aria-hidden="true">→</span></button>
            </div>
            <div className="welcome-art" aria-hidden="true">
              <div className="sigil sigil-one" /><div className="sigil sigil-two" />
              <div className="art-caption"><span>WRAECLAST</span><small>THE JOURNEY CONTINUES</small></div>
            </div>
          </section>

          <div className="section-heading">
            <div><div className="eyebrow">YOUR ACCOUNT</div><h2>Your corner of Wraeclast</h2></div>
            <span className="section-note">{me ? "ACCOUNT CONNECTED" : "LOCAL WORKSPACE"}</span>
          </div>
          <section className="status-grid">
            <article className="status-card character-card">
              <div className="card-kicker">CHARACTERS</div>
              {me ? chars.length > 0 ? (
                <div className="character-list">{chars.slice(0, 3).map((c) => <div className="character-row" key={c.id}><span className="character-level">{c.level}</span><span className="character-details"><strong>{c.name}</strong><small>{c.class}{c.league ? ` · ${c.league}` : ""}</small></span></div>)}</div>
              ) : <p className="muted-copy">No characters were returned by the connected account.</p>
                : <><h3>Bring your characters along.</h3><p className="muted-copy">{API_BASE_URL ? "Connect your Path of Exile account to see character snapshots when API access is available." : "Character sync needs a separately hosted API. Your local build tools work without it."}</p>{API_BASE_URL && <a className="inline-link" href={`${API_BASE_URL}/auth/login`}>Connect account →</a>}</>}
            </article>
            <article className="status-card">
              <div className="card-kicker">BUILD WORKSHOP</div>
              <div className="status-icon">✳</div>
              <h3>Plans worth pursuing.</h3>
              <p className="muted-copy">Create and edit builds, inspect passive trees, and export plans to the game.</p>
              <button className="inline-link" onClick={() => setView("workshop")}>Open workshop →</button>
            </article>
            <article className="status-card">
              <div className="card-kicker">PASSIVE TREE DATA</div>
              <div className={treeLoad === "ready" ? "data-state ready" : "data-state"}><span />{treeLoad === "ready" ? "TREE DATA LOADED" : treeLoad === "loading" ? "LOADING TREE DATA" : "TREE DATA UNAVAILABLE"}</div>
              <p className="muted-copy">{treeLoad === "ready" ? "The official tree export is available for build planning." : treeLoad === "missing" ? "Run the tree fetch task to enable passive tree previews." : "Checking the local tree export."}</p>
            </article>
          </section>

          <div className="section-heading next-heading saved-library-heading">
            <div><div className="eyebrow">YOUR WORKSPACE</div><h2>Saved builds</h2></div>
            <div className="saved-library-actions"><span className="section-note">STORED ON THIS DEVICE</span><button className="btn" disabled={!savedBuilds.length} onClick={exportSavedBuilds}>Export library</button><label className="btn file">Import library<input type="file" accept=".json,application/json" hidden onChange={(e) => { importSavedBuilds(e.target.files?.[0]); e.currentTarget.value = ""; }} /></label></div>
          </div>
          <section className="saved-builds-panel">
            {saveMessage && <p className="save-message saved-library-message" role="status">{saveMessage}</p>}
            {savedBuilds.length === 0 ? <div className="saved-empty"><p>No saved builds yet.</p><span>Build plans are kept in this browser. Save one from the workshop and it will be waiting here next time.</span><button className="inline-link" onClick={() => setView("workshop")}>Create your first build →</button></div>
              : <div className="saved-build-list">{savedBuilds.map((entry) => <article className="saved-build-row" key={entry.id}>
                <div className="saved-build-info"><strong>{entry.build.name}</strong><span>{entry.build.ascendancy || "Unassigned class"} · {passiveIds(entry.build).length} passives · Updated {new Date(entry.updatedAt).toLocaleDateString()}</span></div>
                <div className="saved-build-actions"><button className="inline-link" onClick={() => openSavedBuild(entry)}>Open →</button><button className="remove-build" aria-label={`Delete ${entry.build.name}`} onClick={() => removeSavedBuild(entry.id)}>Delete</button></div>
              </article>)}</div>}
          </section>

          <div className="section-heading next-heading">
            <div><div className="eyebrow">BEYOND THE BUILD</div><h2>A wider world, one step at a time</h2></div>
            <span className="section-note">THE ROAD AHEAD</span>
          </div>
          <section className="feature-grid">
            <article className="feature-card"><span className="feature-number">01</span><div><h3>The Codex</h3><p>Bestiary, lore, item knowledge, and discoveries worth keeping.</p></div><button className="feature-status feature-open" onClick={() => setView("codex")}>OPEN CODEX →</button></article>
            <article className="feature-card"><span className="feature-number">02</span><div><h3>Guild Hall</h3><p>Your people, shared plans, recruitment, and guild activity.</p></div><span className="feature-status">PLANNED</span></article>
            <article className="feature-card"><span className="feature-number">03</span><div><h3>Community</h3><p>Guides, creators, discussions, and the ideas that shape a build.</p></div><span className="feature-status">PLANNED</span></article>
            <article className="feature-card"><span className="feature-number">04</span><div><h3>Collection</h3><p>Character showcases, cosmetics, and things you want to keep an eye on.</p></div><span className="feature-status">PLANNED</span></article>
          </section>
          <footer className="site-footer"><span>EXILE COMPANION</span><span>Not affiliated with or endorsed by Grinding Gear Games.</span></footer>
        </main>
      ) : view === "codex" ? (
        <main className="codex-page">
          <div className="page-intro"><button className="back-link" onClick={() => setView("home")}>← Overview</button><div className="eyebrow">PERSONAL FIELD RECORDS</div><h1>The Codex</h1><p>A field book for creatures, places, lore and items you want to remember. Your entries stay in this browser.</p></div>
          <div className="codex-layout">
            <section className="tool-panel codex-editor">
              <div className="panel-heading"><div><div className="eyebrow">FIELD NOTES</div><h2>{editingCodexId ? "Edit record" : "Record a discovery"}</h2></div><span className="panel-mark">LOCAL</span></div>
              <label>Entry name<input value={codexDraft.title} onChange={(e) => setCodexDraft((d) => ({ ...d, title: e.target.value }))} placeholder="A creature, place, relic…" /></label>
              <label>Record type<select value={codexDraft.kind} onChange={(e) => setCodexDraft((d) => ({ ...d, kind: e.target.value as CodexKind }))}><option>Creature</option><option>Location</option><option>Lore</option><option>Item</option></select></label>
              <label>Area / source<input value={codexDraft.area} onChange={(e) => setCodexDraft((d) => ({ ...d, area: e.target.value }))} placeholder="Where you found it, or where the story came from" /></label>
              <label>Notes<textarea rows={7} value={codexDraft.notes} onChange={(e) => setCodexDraft((d) => ({ ...d, notes: e.target.value }))} placeholder="Record what you noticed, learned, or want to look up later…" /></label>
              <div className="row"><button className="btn primary" disabled={!codexDraft.title.trim()} onClick={saveCodexEntry}>{editingCodexId ? "Update record" : "Save record"}</button>{editingCodexId && <button className="btn" onClick={() => { setEditingCodexId(null); setCodexDraft({ title: "", kind: "Creature", area: "", notes: "" }); setCodexMessage(""); }}>Cancel</button>}</div>
              {codexMessage && <p className="save-message" role="status">{codexMessage}</p>}
            </section>
            <section className="codex-index">
              <div className="panel-heading codex-index-heading"><div><div className="eyebrow">YOUR COLLECTION</div><h2>Field index</h2></div><div className="codex-tools"><span className="panel-mark">{codexEntries.length} RECORDS</span><button className="btn" onClick={exportCodex} disabled={!codexEntries.length}>Export</button><label className="btn file">Import<input type="file" accept=".json,application/json" hidden onChange={(e) => { importCodex(e.target.files?.[0]); e.currentTarget.value = ""; }} /></label></div></div>
              <input aria-label="Search Codex" value={codexSearch} onChange={(e) => setCodexSearch(e.target.value)} placeholder="Search names, areas and notes…" />
              <div className="codex-filters"><button className={codexKind === "All" ? "filter-chip active" : "filter-chip"} onClick={() => setCodexKind("All")}>All</button>{(["Creature", "Location", "Lore", "Item"] as CodexKind[]).map((kind) => <button key={kind} className={codexKind === kind ? "filter-chip active" : "filter-chip"} onClick={() => setCodexKind(kind)}>{kind}</button>)}</div>
              {filteredCodex.length ? <div className="codex-entry-list">{filteredCodex.map((entry) => <article className="codex-entry" key={entry.id}>
                <div className="codex-entry-top"><span className="codex-kind">{entry.kind}</span><small>{new Date(entry.updatedAt).toLocaleDateString()}</small></div>
                <h3>{entry.title}</h3>{entry.area && <div className="codex-area">{entry.area}</div>}{entry.notes && <p>{entry.notes}</p>}
                <div className="codex-entry-actions"><button className="inline-link" onClick={() => editCodexEntry(entry)}>Edit</button><button className="remove-build" onClick={() => deleteCodexEntry(entry.id)}>Delete</button></div>
              </article>)}</div> : <div className="codex-empty"><span>✧</span><strong>{codexEntries.length ? "No matching records." : "Your field book is empty."}</strong><p>{codexEntries.length ? "Try another search or record type." : "Add your first discovery. The Codex grows with what you encounter."}</p></div>}
            </section>
          </div>
          <footer className="site-footer"><span>EXILE COMPANION</span><span>Personal records are stored in this browser only.</span></footer>
        </main>
      ) : (
        <main className="workshop-page">
          <div className="page-intro"><button className="back-link" onClick={() => setView("home")}>← Overview</button><div className="eyebrow">CHARACTER PLANNING</div><h1>Build workshop</h1><p>Shape a build, inspect a passive tree, and take your plan back into the game.</p><button className="new-build-button" onClick={() => { setBuild(emptyBuild()); setActiveSavedId(null); setImportErrors([]); setSaveMessage("New unsaved build."); }}>＋ New build</button></div>
          <div className="workshop-grid">
            <section className="tool-panel">
              <div className="panel-heading"><div><div className="eyebrow">01 / BUILD FILE</div><h2>Build planner</h2></div><span className="panel-mark">.BUILD</span></div>
              <p className="hint">Create a PoE2 <code>.build</code> file. Upload it at pathofexile2.com/my-account/builds and the game loads it on any platform.</p>
              <label>Name<input value={build.name} onChange={(e) => set("name", e.target.value)} /></label>
              <label>Author<input value={build.author ?? ""} onChange={(e) => set("author", e.target.value || undefined)} /></label>
              <label>Ascendancy id<input value={build.ascendancy ?? ""} placeholder="Warrior1" onChange={(e) => set("ascendancy", e.target.value || undefined)} /></label>
              <label>Description<textarea rows={3} value={build.description ?? ""} onChange={(e) => set("description", e.target.value || undefined)} /></label>
              <label>Passive ids, one per line<textarea rows={8} value={passiveIds(build).join("\n")} onChange={(e) => set("passives", e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))} /></label>
              <details className="build-subsection">
                <summary>Skills &amp; support gems <span>{(build.skills ?? []).length} SKILLS</span></summary>
                <p className="hint">Enter the gem metadata IDs used by the game’s .build format. Support gems belong to each skill.</p>
                {(build.skills ?? []).map((skill, i) => {
                  const value = typeof skill === "string" ? { id: skill } : skill;
                  const supports = (value.support_skills ?? []).map((support) => typeof support === "string" ? support : support.id).join("\n");
                  return <div className="build-item-card" key={i}>
                    <div className="build-item-heading"><strong>Skill {i + 1}</strong><button className="remove-build" onClick={() => set("skills", (build.skills ?? []).filter((_, j) => j !== i))}>Remove</button></div>
                    <label>Skill gem metadata ID<input value={value.id} placeholder="Metadata/Items/Gems/SkillGem…" onChange={(e) => updateSkill(i, { id: e.target.value })} /></label>
                    <label>Support gem IDs, one per line<textarea rows={3} value={supports} onChange={(e) => updateSkill(i, { support_skills: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} placeholder="Metadata/Items/Gems/SupportGem…" /></label>
                    <label>Notes<input value={value.additional_text ?? ""} onChange={(e) => updateSkill(i, { additional_text: e.target.value || undefined })} placeholder="Optional reminder" /></label>
                  </div>;
                })}
                <button className="btn" onClick={() => set("skills", [...(build.skills ?? []), { id: "" }])}>＋ Add skill</button>
              </details>
              <details className="build-subsection">
                <summary>Equipment slots <span>{(build.inventory_slots ?? []).length} ITEMS</span></summary>
                <p className="hint">Add equipment entries using the inventory slot IDs expected by the .build format.</p>
                {(build.inventory_slots ?? []).map((slot, i) => <div className="build-item-card" key={i}>
                  <div className="build-item-heading"><strong>Equipment {i + 1}</strong><button className="remove-build" onClick={() => set("inventory_slots", (build.inventory_slots ?? []).filter((_, j) => j !== i))}>Remove</button></div>
                  <label>Inventory slot ID<input value={slot.inventory_id} placeholder="Weapon1" onChange={(e) => updateEquipment(i, { inventory_id: e.target.value })} /></label>
                  <label>Item / unique name<input value={slot.unique_name ?? ""} onChange={(e) => updateEquipment(i, { unique_name: e.target.value || undefined })} placeholder="Optional item name" /></label>
                  <label>Notes<input value={slot.additional_text ?? ""} onChange={(e) => updateEquipment(i, { additional_text: e.target.value || undefined })} placeholder="Optional reminder" /></label>
                </div>)}
                <button className="btn" onClick={() => set("inventory_slots", [...(build.inventory_slots ?? []), { inventory_id: "Weapon1" }])}>＋ Add equipment slot</button>
              </details>
              {errors.length > 0 && <ul className="errors">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
              <div className="row">
                <label className="btn file">Import .build<input type="file" accept=".build,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} /></label>
                <button className="btn primary" disabled={errors.length > 0} onClick={onExport}>Download .build</button>
                <button className="btn" disabled={errors.length > 0} onClick={() => saveBuild(false)}>{activeSavedId ? "Update saved build" : "Save build"}</button>
                {activeSavedId && <button className="btn" disabled={errors.length > 0} onClick={() => saveBuild(true)}>Save a copy</button>}
              </div>
              {saveMessage && <p className="save-message" role="status">{saveMessage}</p>}
              {importErrors.length > 0 && <ul className="errors">{importErrors.map((e) => <li key={e}>{e}</li>)}</ul>}
            </section>

            <section className="tool-panel tree-panel">
              <div className="panel-heading"><div><div className="eyebrow">02 / PASSIVE TREE</div><h2>Passive tree planner</h2></div><span className="panel-mark">POE2</span></div>
              <p className="hint">Choose a class to start at its official starting node, or paste a tree code. Click connected nodes to allocate. Undo reverses your last change.</p>
              {treeLoad === "missing" && <p className="errors">Tree data not found. Run <code>npm run fetch-tree</code> and reload.</p>}
              {treeLoad === "loading" && <p className="hint">Loading tree data…</p>}
              <input value={treeCode} placeholder="Paste a passive tree URL or code…" onChange={(e) => onTree(e.target.value)} />
              {treeMsg && <p className="errors">{treeMsg}</p>}
              {idx && <div className="node-finder">
                <label htmlFor="node-search">Find a passive</label>
                <input id="node-search" value={nodeSearch} onChange={(e) => setNodeSearch(e.target.value)} placeholder="Search node names or modifiers…" autoComplete="off" />
                {nodeSearch.trim().length >= 2 && <div className="node-search-results">
                  {nodeResults.length ? nodeResults.map((node) => <button className="node-result" key={node.skill} onClick={() => setFocusedSkill(node.skill)}>
                    <strong>{node.name}</strong><span>{node.isKeystone ? "Keystone" : node.isNotable ? "Notable" : node.isJewelSocket ? "Jewel socket" : "Passive"}</span>
                  </button>) : <p className="hint">No matching passives in this tree export.</p>}
                </div>}
                {focusedNode && <div className="node-detail"><div><strong>{focusedNode.name}</strong><span>{focusedNode.isKeystone ? "Keystone" : focusedNode.isNotable ? "Notable passive" : focusedNode.isJewelSocket ? "Jewel socket" : "Passive node"}</span></div>
                  {(focusedNode.stats ?? []).length > 0 ? <ul>{focusedNode.stats!.map((stat, i) => <li key={`${i}-${stat}`}>{stat}</li>)}</ul> : <p className="hint">No stat description in the loaded tree data.</p>}
                  <small>Node ID: {focusedNode.id ?? "Unavailable"} · Hash: {focusedSkill}</small>
                  {focusedNode.id && <button className="btn node-plan-action" onClick={() => handleTreeNodeClick(focusedSkill!)}>{allocated.has(focusedSkill!) ? "Remove outer node" : "Allocate node"}</button>}
                </div>}
              </div>}
              {idx && <TreeCanvas idx={idx} allocated={allocated} focusSkill={focusedSkill} onNodeClick={handleTreeNodeClick} />}
              {summary && totals && patch && (
                <>
                  <p className="hint">{summary.className}{summary.ascendancyName ? ` · ${summary.ascendancyName}` : ""} · {summary.nodes.length} nodes{summary.unknownHashes.length > 0 && ` · ${summary.unknownHashes.length} not in loaded tree (version mismatch?)`}</p>
                  <p>Strength {totals.attributes.str} · Dexterity {totals.attributes.dex} · Intelligence {totals.attributes.int}</p>
                  <div className="row"><button className="btn primary" onClick={() => setBuild((b) => ({ ...b, ...patch }))}>Use in build</button></div>
                  <ul className="stats">{totals.lines.map((l) => <li key={l.text}>{l.text}{l.count > 1 && <span className="hint"> ×{l.count}</span>}</li>)}</ul>
                </>
              )}
              {idx && <div className="row">
                <select aria-label="Class" value={classId ?? ""} onChange={(e) => setClassId(e.target.value === "" ? undefined : Number(e.target.value))}>
                  <option value="">Choose class</option>
                  {idx.data.classes.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}
                </select>
                <button className="btn" disabled={classId === undefined} onClick={() => startTreePlan(classId!)}>Start class tree</button>
                <button className="btn" disabled={!treeHistory.length} onClick={undoTreeEdit}>Undo ({treeHistory.length})</button>
                <button className="btn" onClick={makeCode}>Build → tree code</button>
              </div>}
              {outCode && <textarea readOnly rows={4} value={outCode} onFocus={(e) => e.currentTarget.select()} />}
            </section>
          </div>
          <section className="character-panel">
            <div className="panel-heading"><div><div className="eyebrow">03 / ACCOUNT</div><h2>Characters</h2></div></div>
            {!me ? <p className="hint">{API_BASE_URL ? "Connect your account to list your PoE2 characters." : "Account character sync is unavailable in static-only mode."}</p>
              : chars.length === 0 ? <p className="hint">No characters returned.</p>
              : <ul className="chars">{chars.map((c) => <li key={c.id}><b>{c.name}</b> level {c.level} {c.class}{c.league ? ` · ${c.league}` : ""}</li>)}</ul>}
          </section>
          <footer className="site-footer"><span>EXILE COMPANION</span><span>Not affiliated with or endorsed by Grinding Gear Games.</span></footer>
        </main>
      )}
    </div>
  );
}
