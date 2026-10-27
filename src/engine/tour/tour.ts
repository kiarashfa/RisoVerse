/**
 * The guided tour as a small state machine. It never touches the camera: it returns
 * commands, and the viewer reports back when a flight lands. Times are in ms.
 *
 *   intro --(introMs)--> flying(0) --arrive--> holding(0) --(hold(0))--> flying(1) ...
 *
 * Any visitor input leaves autoplay for good (`paused`); only `play()` resumes it. Stepping
 * with `go()` keeps whichever mode the tour was in.
 */
export type TourPhase = 'intro' | 'flying' | 'holding' | 'paused' | 'off';

export type TourCommand = { type: 'fly'; index: number } | { type: 'none' };

export interface TourOptions {
  count: number;
  introMs?: number;
  /** How long the camera stays on a room once it lands. */
  hold?: (index: number) => number;
  /** Reduced motion: never tour on its own. */
  enabled?: boolean;
}

export class Tour {
  phase: TourPhase;
  index = -1;
  /** True while the tour advances by itself. */
  auto: boolean;
  private since: number;
  private readonly count: number;
  private readonly introMs: number;
  private readonly hold: (index: number) => number;

  constructor(opts: TourOptions, now: number) {
    this.count = opts.count;
    this.introMs = opts.introMs ?? 4500;
    this.hold = opts.hold ?? (() => 7000);
    this.phase = opts.enabled === false || opts.count === 0 ? 'off' : 'intro';
    this.auto = this.phase !== 'off';
    this.since = now;
  }

  /** Call every frame. */
  update(now: number): TourCommand {
    const elapsed = now - this.since;
    if (this.phase === 'intro' && elapsed >= this.introMs) return this.fly(0, now);
    if (this.phase === 'holding' && elapsed >= this.hold(this.index))
      return this.fly((this.index + 1) % this.count, now);
    return { type: 'none' };
  }

  /** The viewer's camera has landed on the commanded scene. */
  arrived(now: number): void {
    if (this.phase !== 'flying') return;
    this.phase = this.auto ? 'holding' : 'paused';
    this.since = now;
  }

  /** The visitor took over; the tour stays put until `play()`. `inView` is the scene they are looking at. */
  interrupt(now: number, inView?: number): void {
    if (this.phase === 'off') return;
    this.auto = false;
    this.phase = 'paused';
    this.since = now;
    if (inView !== undefined && inView >= 0) this.index = inView;
  }

  /** Resume autoplay from the scene the visitor is at. */
  play(now: number): TourCommand {
    if (this.phase === 'off') return { type: 'none' };
    this.auto = true;
    return this.fly((Math.max(this.index, -1) + 1) % this.count, now);
  }

  /** Stop advancing but keep the camera where it is. */
  pause(now: number): void {
    if (this.phase === 'off') return;
    this.auto = false;
    if (this.phase !== 'flying') this.phase = 'paused';
    this.since = now;
  }

  /** Fly to the scene `step` places from `from` (wrapping), keeping the current mode. */
  go(from: number, step: number, now: number): TourCommand {
    if (this.phase === 'off') return { type: 'none' };
    return this.fly((((from + step) % this.count) + this.count) % this.count, now);
  }

  private fly(index: number, now: number): TourCommand {
    this.phase = 'flying';
    this.index = index;
    this.since = now;
    return { type: 'fly', index };
  }
}
