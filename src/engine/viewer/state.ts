import { writable } from '../store';

/** What the page chrome needs to know about the viewer. Nothing else crosses over. */
export interface ViewerState {
  /** Index of the scene the camera has settled on, or null while moving or zoomed out. */
  focus: number | null;
  /** The visitor's card toggle (C). */
  cardOpen: boolean;
  /** True once every scene has come off the press. */
  printed: boolean;
  /** True while the guided tour is driving the camera. */
  touring: boolean;
}

export const viewerState = writable<ViewerState>(
  { focus: null, cardOpen: true, printed: false, touring: false },
  (a, b) =>
    a.focus === b.focus && a.cardOpen === b.cardOpen && a.printed === b.printed && a.touring === b.touring,
);
