import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { areTreeNodesConnected, buildTreeIndex, buildToTreeCode, cleanStat, decodePassiveTree, getClassStartNode, summarizeStats, treeCodeToBuildPatch, type TreeData } from "../src/index";

const load = (p: string) => buildTreeIndex(JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as TreeData);
const fixture = load("./fixture-tree.json");
// Example share code from GGG's docs: a Monk with dexterity attribute picks.
const CODE = "AAAABwoAAAXO9AAArTcAAjpP1-wAAjpPNGMAAjpPvEYAAA==";

test("class starts and adjacency are resolved from official tree fields", () => {
  const data: TreeData = {
    classes: [{ name: "Marauder", ascendancies: [] }],
    nodes: {
      root: { id: null, out: ["100"], in: [] },
      "100": { id: "marauder_start", skill: 100, classStartIndex: [0], out: ["101"], in: [] },
      "101": { id: "strength_path", skill: 101, out: [], in: ["100"] },
      "102": { id: "distant_node", skill: 102, out: [], in: [] },
    },
    edges: [], skillOverrides: {}, min_x: 0, min_y: 0, max_x: 1, max_y: 1,
  };
  const idx = buildTreeIndex(data);
  const start = getClassStartNode(idx, 0)!;
  assert.equal(start.id, "marauder_start");
  assert.equal(areTreeNodesConnected(start, idx.byHash.get(101)!), true);
  assert.equal(areTreeNodesConnected(start, idx.byHash.get(102)!), false);
});

test("share code -> build ids, with attribute choice noted", () => {
  const { patch, summary } = treeCodeToBuildPatch(CODE, fixture);
  assert.equal(summary.className, "Monk");
  assert.equal(summary.unknownHashes.length, 0);
  assert.deepEqual(patch.passives?.[0], "evasion_and_energy_shield1");
  assert.deepEqual(patch.passives?.[1], { id: "dexterity1", additional_text: "Allocate as Dexterity" });
  assert.equal(patch.passives?.[4], "shadow_monk_notable2");
});

test("build ids -> share code round-trips node hashes", () => {
  const { patch } = treeCodeToBuildPatch(CODE, fixture);
  const r = buildToTreeCode({ name: "x", passives: patch.passives }, fixture, 10);
  assert.equal(r.unknownIds.length, 0);
  const back = decodePassiveTree(r.code!);
  assert.deepEqual(back.nodes.map((n) => n.hash), decodePassiveTree(CODE).nodes.map((n) => n.hash));
});

test("unknown ids are reported, not dropped silently", () => {
  const r = buildToTreeCode({ name: "x", passives: ["nope123"] }, fixture, 0);
  assert.deepEqual(r.unknownIds, ["nope123"]);
});

test("needs a class when the ascendancy doesn't give one", () => {
  assert.match(buildToTreeCode({ name: "x", passives: [] }, fixture).error ?? "", /class/);
});

test("stat markup is cleaned and identical lines are summed", () => {
  assert.equal(cleanStat("5% increased [Attack] Speed with [Hit|Hits]"), "5% increased Attack Speed with Hits");
  const s = summarizeStats([
    { id: "a", stats: ["+5 to [Strength]"], grantedStrength: 5, out: [], in: [] },
    { id: "b", stats: ["+5 to [Strength]", "Adds 1 to 3 Damage"], grantedStrength: 5, out: [], in: [] },
  ]);
  assert.equal(s.attributes.str, 10);
  assert.ok(s.lines.some((l) => l.text === "+10 to Strength" && l.count === 2));
  assert.ok(s.lines.some((l) => l.text === "Adds 1 to 3 Damage" && l.total === null));
});

// Runs only after `npm run fetch-tree`, against the full official export.
const FULL = new URL("../../../apps/web/public/tree/data.json", import.meta.url);
test("full export: documented example ids all resolve", { skip: !existsSync(FULL) }, () => {
  const idx = load("../../../apps/web/public/tree/data.json");
  for (const id of ["strength89", "melee17", "marauder_brute_notable1", "jewel_slot1956", "AscendancyWarrior1Notable4", "attributes65"])
    assert.ok(idx.byId.has(id), id);
  const { summary } = treeCodeToBuildPatch(CODE, idx);
  assert.equal(summary.unknownHashes.length, 0);
});
