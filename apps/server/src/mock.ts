import type { Character, Profile } from "./poe";

// Used when MOCK_POE=1 so the whole app is buildable before GGG approves an application.
export const mockProfile: Profile = { uuid: "00000000-0000-4000-8000-000000000000", name: "MockExile" };
export const mockCharacters: Character[] = [
  { id: "mock-1", name: "TitanSlam", class: "Warrior", league: "Standard", level: 92, experience: 3_100_000_000 },
  { id: "mock-2", name: "FrostWeaver", class: "Sorceress", league: "Standard", level: 78, experience: 540_000_000 },
];
