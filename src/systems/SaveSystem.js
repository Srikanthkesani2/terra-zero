import { makeWorld } from './RippleEngine.js';
import { locations, missions } from './MissionSystem.js';

const slot = 'terra-zero-save';
export const defaultSettings = { graphics: 'high', music: .3, effects: .55, ambience: .4 };
export function newGame() {
  return { version: 1, money: 20, xp: 0, mission: 0, step: 0, recycled: [],
    litterIndex: null, carry: null, cargo: null, choice: null, player: [...locations.home],
    truck: [...locations.truck], heading: Math.PI, cameraYaw: Math.PI, driving: false,
    fuel: 100, upgraded: false, scrap: false, world: makeWorld(), settings: { ...defaultSettings } };
}
export function saveGame(state, storage = globalThis.localStorage) {
  try { storage.setItem(slot, JSON.stringify(state)); return true; }
  catch { return false; }
}
export function loadGame(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(slot));
    if (saved?.version !== 1 || !Number.isInteger(saved.mission) || saved.mission < 0 ||
      saved.mission > missions.length || !Number.isInteger(saved.step) || saved.step < 0 ||
      saved.step >= (missions[saved.mission]?.steps.length ?? 1) || !Number.isFinite(saved.money) ||
      !Number.isFinite(saved.world?.time) || saved.world.time < 0 ||
      ![saved.player, saved.truck].every(pos => pos?.length === 2 && pos.every(Number.isFinite))) return null;
    const defaults = newGame();
    return { ...defaults, ...saved, world: { ...defaults.world, ...saved.world },
      settings: { ...defaultSettings, ...saved.settings } };
  } catch { return null; }
}
