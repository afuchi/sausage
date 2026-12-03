// Passive tree share-code codec, PoE2 "version 7" format.
// Spec: https://www.pathofexile.com/developer/docs/reference#extra-PassiveSkillTreeUrl
// All integers are big-endian. Layout:
//   u32 version(=7) | u8 class | u8 ascendancy | u16 n | n * entry
//   entry: u16 hash | u16 flags | [u8 weaponSet if flags&1] | [u16 skillOverride if flags&2]

export interface TreeNode {
  hash: number;
  flags: number;
  weaponSet?: number;
  skillOverride?: number;
}
export interface DecodedTree {
  version: number;
  classId: number;
  ascendancyId: number;
  nodes: TreeNode[];
}

const FLAG_WEAPON_SET = 0b01;
const FLAG_OVERRIDE = 0b10;

function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}
function bytesToB64url(bytes: number[]): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Accepts a full tree URL or just the trailing base64url code. */
export function decodePassiveTree(urlOrCode: string): DecodedTree {
  const code = urlOrCode.trim().split(/[/?#]/).filter(Boolean).pop() ?? "";
  const bytes = b64urlToBytes(code);
  const view = new DataView(bytes.buffer);
  let o = 0;
  const need = (n: number) => {
    if (o + n > bytes.length) throw new Error("Passive tree code is truncated");
  };
  need(8);
  const version = view.getUint32(o); o += 4;
  if (version !== 7) throw new Error(`Unsupported passive tree version ${version} (expected 7)`);
  const classId = view.getUint8(o++);
  const ascendancyId = view.getUint8(o++);
  const count = view.getUint16(o); o += 2;
  const nodes: TreeNode[] = [];
  for (let i = 0; i < count; i++) {
    need(4);
    const hash = view.getUint16(o); o += 2;
    const flags = view.getUint16(o); o += 2;
    const node: TreeNode = { hash, flags };
    if (flags & FLAG_WEAPON_SET) { need(1); node.weaponSet = view.getUint8(o++); }
    if (flags & FLAG_OVERRIDE) { need(2); node.skillOverride = view.getUint16(o); o += 2; }
    nodes.push(node);
  }
  return { version, classId, ascendancyId, nodes };
}

export function encodePassiveTree(t: Omit<DecodedTree, "version">): string {
  const out: number[] = [0, 0, 0, 7, t.classId, t.ascendancyId, t.nodes.length >> 8, t.nodes.length & 0xff];
  for (const n of t.nodes) {
    let flags = 0;
    if (n.weaponSet !== undefined) flags |= FLAG_WEAPON_SET;
    if (n.skillOverride !== undefined) flags |= FLAG_OVERRIDE;
    out.push(n.hash >> 8, n.hash & 0xff, flags >> 8, flags & 0xff);
    if (n.weaponSet !== undefined) out.push(n.weaponSet);
    if (n.skillOverride !== undefined) out.push(n.skillOverride >> 8, n.skillOverride & 0xff);
  }
  return bytesToB64url(out);
}
