/** Ink ids for The Matrix, in print order. The key ink, Carbon Black, prints last. */
export const INKS = ['red', 'green', 'blue', 'black'] as const;
export type MatrixInk = (typeof INKS)[number];
