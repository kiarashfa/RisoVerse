import type { SceneDef, TitleModule } from '@engine/types';
import { INKS } from './inks';
import { interrogation } from './scenes/interrogation';
import { placeholder } from './scenes/placeholder';
import { redPillBluePill } from './scenes/red-pill-blue-pill';
import { rooftopEscape } from './scenes/rooftop-escape';
import { theHarvest } from './scenes/the-harvest';
import { plateRooftop } from './scenes/plate-rooftop';
import { wakeUpNeo } from './scenes/wake-up-neo';
import { theConstruct } from './scenes/the-construct';
import { theDojo } from './scenes/the-dojo';
import { oraclesKitchen } from './scenes/oracles-kitchen';
import { theLobby } from './scenes/the-lobby';
import { theSubway } from './scenes/the-subway';
import { neoSees } from './scenes/neo-sees';
import { zionTemple } from './scenes/zion-temple';
import { burlyBrawl } from './scenes/burly-brawl';
import { theFreeway } from './scenes/the-freeway';
import { theArchitect } from './scenes/the-architect';
import { siegeOfZion } from './scenes/siege-of-zion';
import { superBurlyBrawl } from './scenes/super-burly-brawl';
import { machineCity } from './scenes/machine-city';
import { sunrise } from './scenes/sunrise';

/** Scene ids in story order; they must match the scenes in the film's content entry. */
const ORDER = [
  ['rooftop-escape', 0],
  ['wake-up-neo', 0],
  ['interrogation', 0],
  ['red-pill-blue-pill', 0],
  ['the-harvest', 0],
  ['the-construct', 0],
  ['the-dojo', 0],
  ['oracles-kitchen', 0],
  ['the-lobby', 0],
  ['the-subway', 0],
  ['neo-sees', 0],
  ['zion-temple', 1],
  ['burly-brawl', 1],
  ['the-freeway', 1],
  ['the-architect', 1],
  ['siege-of-zion', 2],
  ['super-burly-brawl', 2],
  ['machine-city', 2],
  ['sunrise', 2],
] as const;

/** Finished rooms by id; any scene not listed here still prints as an empty room. */
const BUILT: Partial<Record<(typeof ORDER)[number][0], SceneDef>> = {
  'rooftop-escape': rooftopEscape,
  'wake-up-neo': wakeUpNeo,
  interrogation,
  'red-pill-blue-pill': redPillBluePill,
  'the-harvest': theHarvest,
  'the-construct': theConstruct,
  'the-dojo': theDojo,
  'oracles-kitchen': oraclesKitchen,
  'the-lobby': theLobby,
  'the-subway': theSubway,
  'neo-sees': neoSees,
  'zion-temple': zionTemple,
  'burly-brawl': burlyBrawl,
  'the-freeway': theFreeway,
  'the-architect': theArchitect,
  'siege-of-zion': siegeOfZion,
  'super-burly-brawl': superBurlyBrawl,
  'machine-city': machineCity,
  sunrise,
};

const title: TitleModule = {
  id: 'the-matrix',
  inks: INKS,
  scenes: ORDER.map(([id, band], i) => BUILT[id] ?? placeholder(id, band, 101 + i * 17)),
  plate: plateRooftop,
};

export default title;
