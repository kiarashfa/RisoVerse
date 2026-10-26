/**
 * A minimal observable value. It follows the Svelte store contract (`subscribe` returns
 * an unsubscribe function and calls back immediately), so UI islands can read it with
 * `$store` while the engine stays framework-free.
 */
export interface Readable<T> {
  subscribe(run: (value: T) => void): () => void;
  get(): T;
}

export interface Writable<T> extends Readable<T> {
  set(value: T): void;
  update(fn: (value: T) => T): void;
}

export function writable<T>(initial: T, equal: (a: T, b: T) => boolean = Object.is): Writable<T> {
  let value = initial;
  const subs = new Set<(v: T) => void>();
  return {
    get: () => value,
    set(next) {
      if (equal(value, next)) return;
      value = next;
      for (const s of subs) s(value);
    },
    update(fn) {
      this.set(fn(value));
    },
    subscribe(run) {
      subs.add(run);
      run(value);
      return () => subs.delete(run);
    },
  };
}
