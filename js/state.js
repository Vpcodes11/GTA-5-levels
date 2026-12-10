// One object holds the game's live state so every module reads the same values.
import { T } from './util.js';

export const S = {
  playing: false, freeze: false, shopOpen: false, t: 0, hour: 17,
  yaw: 0.25, pitch: 0.28, face: Math.PI, onGround: true, camDist: 5.4, shake: 0, lookIdle: 9, hurt: 0,
  myCar: null, wanted: 0, escape: 0, crimeCD: 0, bustT: 0,
  health: 100, armor: 0, money: 500,
  weapon: 0, owned: [true, false, false], ammo: { pistol: 0, smg: 0 }, aiming: false, firing: false, fireCD: 0, punchT: 0,
  station: 0, stats: { shots: 0, hits: 0, dmg: 0 }, texts: [], collected: [], missionIdx: 0, best: {}, activity: null,
  pos: new T.Vector3(22, 0, 100), vel: new T.Vector3(),
  keys: {}, joy: { x: 0, y: 0 }, jumpQ: false, useQ: false, hand: false, touchRun: false,
};
// Where the player is in the city. Indoors (a room built outside the city) that is the door they came in by, so
// the map, the GPS and the city around them stay where they are.
export const plPos = () => S.myCar ? { x: S.myCar.x, z: S.myCar.z } : S.inside && S.outside ? { x: S.outside.x, z: S.outside.z } : { x: S.pos.x, z: S.pos.z };
