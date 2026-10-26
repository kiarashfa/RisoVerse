import type { MovieModule } from '@engine/types';
import { INKS } from './inks';
import { placeholder } from './scenes/placeholder';
import { plateRooftop } from './scenes/plate-rooftop';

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

const movie: MovieModule = {
  id: 'the-matrix',
  inks: INKS,
  scenes: ORDER.map(([id, band], i) => placeholder(id, band, 101 + i * 17)),
  plate: plateRooftop,
};

export default movie;
