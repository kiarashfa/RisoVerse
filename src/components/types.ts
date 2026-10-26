/** A scene as the chapter card shows it. */
export interface CardScene {
  number: number;
  film: string;
  title: string;
  /** Accent ink id. */
  ink: string;
  pull: { kind: 'quote'; text: string; by: string } | { kind: 'description'; text: string };
}
