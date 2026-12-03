// Downloads GGG's official PoE2 passive tree export into apps/web/public/tree/ (gitignored).
// The data is GGG's property; fetch it rather than committing it, and re-run after each patch.
import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main";
const out = new URL("../apps/web/public/tree/", import.meta.url);
await mkdir(out, { recursive: true });

const res = await fetch(`${BASE}/data.json`);
if (!res.ok) throw new Error(`data.json: HTTP ${res.status}`);
const text = await res.text();
const data = JSON.parse(text); // fail early if the download is truncated or not JSON
await writeFile(new URL("data.json", out), text);
await writeFile(new URL("meta.json", out), JSON.stringify({ fetchedAt: new Date().toISOString(), source: BASE, nodes: Object.keys(data.nodes).length }, null, 2));
console.log(`Saved data.json (${(text.length / 1e6).toFixed(1)} MB, ${Object.keys(data.nodes).length} nodes)`);
