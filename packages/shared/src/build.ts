// PoE2 Build Planner file format (version 1, experimental).
// Spec: https://www.pathofexile.com/developer/docs/game#buildplanner
// The game loads *.build JSON files from its BuildPlanner folder, or from builds
// subscribed to / uploaded on pathofexile2.com. Re-check the spec when the game patches.

export type LevelInterval = number | number[];

export interface BuildPassive {
  id: string; // PassiveSkills table id, e.g. "strength89"
  level_interval?: LevelInterval;
  weapon_set?: number; // 0..2
  additional_text?: string;
}
export interface BuildSupport {
  id: string; // e.g. "Metadata/Items/Gems/SupportGemFastForward"
  level_interval?: LevelInterval;
  additional_text?: string;
}
export interface BuildSkill {
  id: string; // e.g. "Metadata/Items/Gems/SkillGemEarthquake"
  level_interval?: LevelInterval;
  additional_text?: string;
  support_skills?: (string | BuildSupport)[];
}
export interface BuildInventorySlot {
  inventory_id: string; // e.g. "Weapon1"
  slot_x?: number;
  slot_y?: number;
  level_interval?: LevelInterval;
  unique_name?: string;
  additional_text?: string;
}
export interface Build {
  name: string;
  author?: string;
  link?: string;
  description?: string;
  ascendancy?: string;
  passives?: (string | BuildPassive)[];
  skills?: (string | BuildSkill)[];
  inventory_slots?: BuildInventorySlot[];
}

export function emptyBuild(): Build {
  return { name: "Untitled build", passives: [] };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function checkInterval(v: unknown, where: string, errs: string[]) {
  if (v === undefined) return;
  const ok =
    (typeof v === "number" && Number.isInteger(v) && v >= 0) ||
    (Array.isArray(v) && v.every((n) => Number.isInteger(n) && n >= 0));
  if (!ok) errs.push(`${where}: level_interval must be a non-negative integer or array of them`);
}

/** Returns a list of problems; empty means the object looks like a valid Build. */
export function validateBuild(input: unknown): string[] {
  const errs: string[] = [];
  if (!isObj(input)) return ["Build must be a JSON object"];
  if (typeof input.name !== "string" || !input.name.trim()) errs.push("name is required");
  for (const k of ["author", "link", "description", "ascendancy"] as const) {
    if (input[k] !== undefined && typeof input[k] !== "string") errs.push(`${k} must be a string`);
  }
  if (input.passives !== undefined) {
    if (!Array.isArray(input.passives)) errs.push("passives must be an array");
    else
      input.passives.forEach((p, i) => {
        if (typeof p === "string") return;
        if (!isObj(p) || typeof p.id !== "string") return void errs.push(`passives[${i}]: needs an id`);
        if (p.weapon_set !== undefined && !(Number.isInteger(p.weapon_set) && (p.weapon_set as number) >= 0 && (p.weapon_set as number) <= 2))
          errs.push(`passives[${i}]: weapon_set must be 0, 1 or 2`);
        checkInterval(p.level_interval, `passives[${i}]`, errs);
      });
  }
  if (input.skills !== undefined) {
    if (!Array.isArray(input.skills)) errs.push("skills must be an array");
    else
      input.skills.forEach((s, i) => {
        if (typeof s === "string") return;
        if (!isObj(s) || typeof s.id !== "string") return void errs.push(`skills[${i}]: needs an id`);
        checkInterval(s.level_interval, `skills[${i}]`, errs);
      });
  }
  if (input.inventory_slots !== undefined) {
    if (!Array.isArray(input.inventory_slots)) errs.push("inventory_slots must be an array");
    else
      input.inventory_slots.forEach((s, i) => {
        if (!isObj(s) || typeof s.inventory_id !== "string") errs.push(`inventory_slots[${i}]: needs an inventory_id`);
      });
  }
  return errs;
}

export function parseBuild(json: string): { build?: Build; errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { errors: ["File is not valid JSON"] };
  }
  const errors = validateBuild(data);
  return errors.length ? { errors } : { build: data as Build, errors };
}

export const serializeBuild = (b: Build): string => JSON.stringify(b, null, 4);

export const buildFileName = (b: Build): string =>
  (b.name.trim().replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").toLowerCase() || "build") + ".build";
