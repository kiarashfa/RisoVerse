import type { TitleModule } from '@engine/types';

interface TitleData {
  inks: { id: string }[];
  scenes: { id: string }[];
}

/**
 * Fails the build when a title's code and its content entry disagree: different inks,
 * or scenes missing, extra or out of order.
 */
export function validateTitle(id: string, data: TitleData, mod: TitleModule): void {
  const problems: string[] = [];
  if (mod.id !== id) problems.push(`module id "${mod.id}" does not match entry "${id}"`);
  const inks = data.inks.map((i) => i.id).join(',');
  if (inks !== mod.inks.join(','))
    problems.push(`inks differ: content [${inks}] vs code [${mod.inks.join(',')}]`);
  const want = data.scenes.map((s) => s.id);
  const have = mod.scenes.map((s) => s.id);
  if (want.join(',') !== have.join(',')) {
    const missing = want.filter((s) => !have.includes(s));
    const extra = have.filter((s) => !want.includes(s));
    problems.push(
      `scenes differ${missing.length ? `; missing in code: ${missing.join(', ')}` : ''}${extra.length ? `; not in content: ${extra.join(', ')}` : ''}${!missing.length && !extra.length ? '; order differs' : ''}`,
    );
  }
  if (problems.length)
    throw new Error(`Title "${id}" is inconsistent:\n  - ${problems.join('\n  - ')}`);
}
