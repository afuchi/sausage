import { test } from "node:test";
import assert from "node:assert/strict";
import { decodePassiveTree, encodePassiveTree, validateBuild, buildFileName } from "../src/index";

// Example URL straight from GGG's developer docs.
const DOC_EXAMPLE = "https://pathofexile2.com/game/passive-skill-tree/AAAABwoAAAXO9AAArTcAAjpP1-wAAjpPNGMAAjpPvEYAAA==";

test("decodes the documented PoE2 v7 example", () => {
  const t = decodePassiveTree(DOC_EXAMPLE);
  assert.equal(t.version, 7);
  assert.equal(t.classId, 10);
  assert.equal(t.nodes.length, 5);
  assert.equal(t.nodes[1].skillOverride, 0x3a4f);
});

test("encode(decode(x)) round-trips", () => {
  const t = decodePassiveTree(DOC_EXAMPLE);
  assert.equal(encodePassiveTree(t), DOC_EXAMPLE.split("/").pop()!.replace(/=+$/, ""));
});

test("rejects other versions and truncated codes", () => {
  assert.throws(() => decodePassiveTree("AAAABgAAAAAA"), /Unsupported/);
  assert.throws(() => decodePassiveTree("AAAABwoAAAXO"), /truncated/);
});

test("validates builds", () => {
  assert.deepEqual(validateBuild({ name: "x", passives: ["melee17", { id: "a", weapon_set: 1 }] }), []);
  assert.ok(validateBuild({ passives: [] }).length > 0);
  assert.ok(validateBuild({ name: "x", passives: [{ id: "a", weapon_set: 5 }] }).length > 0);
});

test("file names are safe", () => {
  assert.equal(buildFileName({ name: "Titan Warrior!" }), "titan-warrior.build");
});
