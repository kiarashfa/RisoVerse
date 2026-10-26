/**
 * The guided tour as a small state machine. It never touches the camera: it returns
 * commands, and the viewer reports back when a flight lands. Times are in ms.
 *
 *   intro --(introMs)--> flying(0) --arrive--> holding(0) --(holdMs)--> flying(1) ...
 *   any input --> paused --(resumeMs idle)--> flying(next after the scene in view)
 */
export type TourPhase = 'intro' | 'flying' | 'holding' | 'paused' | 'off';

export type TourCommand = { type: 'fly'; index: number } | { type: 'none' };

export interface TourOptions {
  count: number;
  introMs?: number;
  holdMs?: number;
  resumeMs?: number;
  /** Reduced motion: never tour on its own. */
  enabled?: boolean;
}

export class Tour {
  phase: TourPhase;
  index = -1;
  private since: number;
  private readonly count: number;
  private readonly introMs: number;
  private readonly holdMs: number;
  private readonly resumeMs: number;

  constructor(opts: TourOptions, now: number) {
    this.count = opts.count;
    this.introMs = opts.introMs ?? 4500;
    this.holdMs = opts.holdMs ?? 7000;
    this.resumeMs = opts.resumeMs ?? 9000;
    this.phase = opts.enabled === false || opts.count === 0 ? 'off' : 'intro';
    this.since = now;
  }

  /** Call every frame. */
  update(now: number): TourCommand {
    const elapsed = now - this.since;
    switch (this.phase) {
      case 'intro':
        if (elapsed >= this.introMs) return this.fly(0, now);
        break;
      case 'holding':
        if (elapsed >= this.holdMs) return this.fly((this.index + 1) % this.count, now);
        break;
      case 'paused':
        if (elapsed >= this.resumeMs) return this.fly((Math.max(this.index, -1) + 1) % this.count, now);
        break;
      default:
        break;
    }
    return { type: 'none' };
  }

  /** The viewer's camera has landed on the commanded scene. */
  arrived(now: number): void {
    if (this.phase !== 'flying') return;
    this.phase = 'holding';
    this.since = now;
  }

  /**
   * The visitor took over. `inView` is the scene they are looking at, if any, so the
   * tour resumes from there instead of jumping back.
   */
  interrupt(now: number, inView?: number): void {
    if (this.phase === 'off') return;
    this.phase = 'paused';
    this.since = now;
    if (inView !== undefined && inView >= 0) this.index = inView;
  }

  private fly(index: number, now: number): TourCommand {
    this.phase = 'flying';
    this.index = index;
    this.since = now;
    return { type: 'fly', index };
  }
}
