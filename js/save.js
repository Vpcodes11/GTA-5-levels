// Saving in this browser only. Progress does not follow the player to another device.
import { S } from './state.js';

const KEY = 'sunreach-bay-save-v1';
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, money: S.money, missionIdx: S.missionIdx, owned: S.owned, ammo: S.ammo, armor: S.armor, hour: S.hour, collected: S.collected, station: S.station, best: S.best, texts: S.texts || [], outfit: S.outfit || null }));
    return true;
  } catch (e) { return false; }
}
export function loadSave() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && d.v === 1 ? d : null; } catch (e) { return null; }
}
export function applySave(d) {
  S.money = d.money ?? 500; S.missionIdx = d.missionIdx ?? 0; S.owned = d.owned || [true, false, false];
  S.ammo = d.ammo || { pistol: 0, smg: 0 }; S.armor = d.armor ?? 0; S.hour = d.hour ?? 17; S.collected = d.collected || []; S.station = d.station ?? 0; S.best = d.best || {}; S.texts = d.texts || []; S.outfit = d.outfit || null;
}
export function wipeSave() { try { localStorage.removeItem(KEY); } catch (e) { } }
