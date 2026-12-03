// Bridges three representations of a PoE2 passive tree, using GGG's official export:
//   https://github.com/grindinggear/poe2-skilltree-export  (data.json)
//   tree share code  <->  node hashes (numbers)  <->  PassiveSkills ids ("strength89") used by .build files
import type { Build, BuildPassive } from "./build";
import { type DecodedTree, type TreeNode, decodePassiveTree, encodePassiveTree } from "./passiveTree";

export interface TreeNodeData {
  id: string | null;
  skill?: number;
  name?: string;
  stats?: string[];
  x?: number;
  y?: number;
  ascendancyId?: string;
  isNotable?: boolean;
  isKeystone?: boolean;
  isJewelSocket?: boolean;
  isMastery?: boolean;
  classStartIndex?: number[];
  grantedStrength?: number;
  grantedDexterity?: number;
  grantedIntelligence?: number;
  out: string[];
  in: string[];
}
export interface TreeData {
  classes: { name: string; ascendancies: { id: string; name: string }[] }[];
  nodes: Record<string, TreeNodeData>;
  edges: { from: string | number; to: string | number }[];
  skillOverrides: Record<string, TreeNodeData>;
  min_x: number; min_y: number; max_x: number; max_y: number;
}

export interface TreeIndex {
  data: TreeData;
  byHash: Map<number, TreeNodeData>;
  byId: Map<string, TreeNodeData>;
}

export function buildTreeIndex(data: TreeData): TreeIndex {
  const byHash = new Map<number, TreeNodeData>();
  const byId = new Map<string, TreeNodeData>();
  for (const n of Object.values(data.nodes)) {
    if (n.skill === undefined) continue; // the synthetic "root" node has no hash
    byHash.set(n.skill, n);
    if (n.id) byId.set(n.id, n);
  }
  return { data, byHash, byId };
}

/** The official export marks each class's starting passive with classStartIndex. */
export function getClassStartNode(idx: TreeIndex, classIndex: number): TreeNodeData | undefined {
  return [...idx.byHash.values()].find((node) => node.classStartIndex?.includes(classIndex));
}

/** Adjacency from the export's directed in/out lists, treated as an undirected path. */
export function areTreeNodesConnected(a: TreeNodeData, b: TreeNodeData): boolean {
  if (a.skill === undefined || b.skill === undefined) return false;
  const aKey = String(a.skill), bKey = String(b.skill);
  return a.out.includes(bKey) || a.in.includes(bKey) || b.out.includes(aKey) || b.in.includes(aKey);
}

export interface TreeSummary {
  className?: string;
  ascendancy?: string; // e.g. "Warrior1"
  ascendancyName?: string; // e.g. "Titan"
  nodes: TreeNodeData[]; // resolved, non-override nodes
  unknownHashes: number[]; // in the code but absent from the loaded export (wrong tree version?)
}

/** Resolve a decoded share code against the export. */
export function resolveTree(t: DecodedTree, idx: TreeIndex): TreeSummary {
  const nodes: TreeNodeData[] = [];
  const unknownHashes: number[] = [];
  for (const n of t.nodes) {
    const hit = idx.byHash.get(n.hash);
    hit ? nodes.push(hit) : unknownHashes.push(n.hash);
  }
  // The ascendancy byte's numbering isn't documented, so infer it from the allocated nodes instead.
  const counts = new Map<string, number>();
  for (const n of nodes) if (n.ascendancyId) counts.set(n.ascendancyId, (counts.get(n.ascendancyId) ?? 0) + 1);
  const ascendancy = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const asc = idx.data.classes.flatMap((c) => c.ascendancies).find((a) => a.id === ascendancy);
  return { className: idx.data.classes[t.classId]?.name, ascendancy, ascendancyName: asc?.name, nodes, unknownHashes };
}

const ATTR_LABEL: Record<string, string> = {
  generic_attribute_strength: "Strength",
  generic_attribute_dexterity: "Dexterity",
  generic_attribute_intelligence_: "Intelligence",
};

/** Share code -> .build fields. Weapon sets carry over; attribute choices become a hover note. */
export function treeCodeToBuildPatch(code: string, idx: TreeIndex): { patch: Pick<Build, "passives" | "ascendancy">; summary: TreeSummary } {
  const decoded = decodePassiveTree(code);
  const summary = resolveTree(decoded, idx);
  const passives: (string | BuildPassive)[] = [];
  for (const n of decoded.nodes) {
    const node = idx.byHash.get(n.hash);
    if (!node?.id) continue;
    const override = n.skillOverride !== undefined ? idx.data.skillOverrides[String(n.skillOverride)] : undefined;
    const label = override?.id ? ATTR_LABEL[override.id] ?? override.name : undefined;
    if (n.weaponSet === undefined && !label) passives.push(node.id);
    else passives.push({ id: node.id, ...(n.weaponSet !== undefined && { weapon_set: n.weaponSet }), ...(label && { additional_text: `Allocate as ${label}` }) });
  }
  return { patch: { passives, ascendancy: summary.ascendancy }, summary };
}

/** .build passives -> share code. Needs a class: derived from the ascendancy when possible. */
export function buildToTreeCode(build: Build, idx: TreeIndex, classId?: number): { code?: string; error?: string; unknownIds: string[] } {
  const unknownIds: string[] = [];
  const nodes: TreeNode[] = [];
  for (const p of build.passives ?? []) {
    const id = typeof p === "string" ? p : p.id;
    const node = idx.byId.get(id);
    if (!node || node.skill === undefined) { unknownIds.push(id); continue; }
    nodes.push({ hash: node.skill, flags: 0, ...(typeof p !== "string" && p.weapon_set !== undefined && { weaponSet: p.weapon_set }) });
  }
  let cls = classId;
  if (cls === undefined && build.ascendancy) {
    const i = idx.data.classes.findIndex((c) => c.ascendancies.some((a) => a.id === build.ascendancy));
    if (i >= 0) cls = i;
  }
  if (cls === undefined) return { error: "Pick a class: the ascendancy doesn't identify one", unknownIds };
  // Ascendancy byte numbering is undocumented; 0 means "none". The game re-derives it from nodes.
  return { code: encodePassiveTree({ classId: cls, ascendancyId: 0, nodes }), unknownIds };
}

// --- Stat totals ---
// Stat lines carry markup like "[Hit|Hits]" or "[Strength]"; keep the display text.
export const cleanStat = (s: string) => s.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1");

export interface StatTotals {
  attributes: { str: number; dex: number; int: number };
  lines: { text: string; total: number | null; count: number }[];
}

/** Sum identical stat lines across nodes ("+5 to Strength" x12 -> "+60 to Strength"). */
export function summarizeStats(nodes: TreeNodeData[]): StatTotals {
  const attributes = { str: 0, dex: 0, int: 0 };
  const agg = new Map<string, { template: string; total: number | null; count: number; text: string }>();
  for (const n of nodes) {
    attributes.str += n.grantedStrength ?? 0;
    attributes.dex += n.grantedDexterity ?? 0;
    attributes.int += n.grantedIntelligence ?? 0;
    for (const raw of n.stats ?? []) {
      const line = cleanStat(raw);
      const nums = line.match(/\d+(?:\.\d+)?/g);
      const single = nums?.length === 1; // multi-number lines (ranges) aren't merged
      const template = single ? line.replace(/\d+(?:\.\d+)?/, "#") : line;
      const e = agg.get(template) ?? { template, total: single ? 0 : null, count: 0, text: line };
      if (single) e.total = (e.total ?? 0) + parseFloat(nums![0]);
      e.count++;
      agg.set(template, e);
    }
  }
  const lines = [...agg.values()].map((e) => ({
    text: e.total === null ? e.text : e.template.replace("#", String(Math.round(e.total * 100) / 100)),
    total: e.total,
    count: e.count,
  }));
  return { attributes, lines: lines.sort((a, b) => a.text.localeCompare(b.text)) };
}
