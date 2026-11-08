import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import completions from '@/data/hymn-completions.json' with { type: 'json' };
import { isOpeningStanzaOnly } from '@/lib/liturgy/hymn-text';

// Run Chant Tools' browser-era functions in an isolated context. They retain
// their Latin syllabifier and elision handling without browser globals or UI.
let transcriber: vm.Context | undefined;
function engine(): vm.Context {
  if (!transcriber) {
    transcriber = vm.createContext({ localStorage: {}, location: { search: '' },
      $: () => ({ prop: () => false, val: () => 'la' }) });
    vm.runInContext(fs.readFileSync(path.join(process.cwd(), 'psalmtone.js'), 'utf8') + '\n' +
      fs.readFileSync(path.join(process.cwd(), 'lib/chant-tools/vendor/transcriber.js'), 'utf8'), transcriber);
  }
  return transcriber;
}

export function firstHymnStanza(score: string): string {
  const at = score.indexOf('%%');
  const start = at < 0 ? 0 : at + 2;
  const end = score.indexOf('(::)', start);
  return end < 0 ? score : score.slice(0, end + 4).replace(/\s+\d+\.\s*\(::\)$/, ' (::)');
}

/** Expand only validated strophic underlays; a mismatch keeps the source score
 * and leaves all unnotated words available to the mandatory text renderer. */
export function fullHymnScore(score: string, scoreId: number, amenScore?: string): string {
  if (!isOpeningStanzaOnly(score)) return score;
  const entry = (completions as Record<string, { text: string; underlayText?: string }>)[String(scoreId)];
  if (!entry) return score;
  const at = score.indexOf('%%');
  const header = at < 0 ? '' : score.slice(0, at + 2) + '\n';
  const body = at < 0 ? score : score.slice(at + 2);
  const notes = [...body.matchAll(/\(([^)]*)\)/g)].map(m => m[1]).join(' ');
  const clef = body.match(/\([cf]b?[1-4]\)/)?.[0] || '';
  const e = engine();
  const melody = e.splitGabc(notes, 0);
  const count = melody.filter((s: { hasSyllable: boolean }) => s.hasSyllable).length;
  const stanzas = (entry.underlayText || entry.text).replace(/\s*Amen\.?$/i, '')
    .replace(/^[ \t]*\d+\.[ \t]*/gm, '').trim().split(/\n\s*\n/);
  const rendered: string[] = [];
  for (const stanza of stanzas) {
    const syllables = e.splitText(stanza.replace(/\n/g, ' '));
    if (syllables.filter((s: { syl: string; elision: boolean }) => s.syl && !s.elision).length !== count) return score;
    e._hymnGabcMap = []; e._textGabcMap = [];
    rendered.push(e.applyGabc(syllables, melody, false, 0, 0));
  }
  // An Amen is copied only when a complete edition of this very tune exists.
  const amenBody = amenScore?.slice(amenScore.indexOf('%%') + 2);
  const amen = amenBody?.match(/(?:^|\(::\))\s*(A\([^)]*\)men[^]*?)$/)?.[1];
  return header + clef + rendered.map(s => s.replace(/^\([cf]b?[1-4]\)/, '')).join('\n') + (amen ? '\n' + amen : '');
}

export function hymnAmenSource(scoreId: number): number | undefined {
  return (completions as Record<string, { amenScoreId?: number }>)[String(scoreId)]?.amenScoreId;
}
