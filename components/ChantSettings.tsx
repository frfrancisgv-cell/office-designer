'use client';

import React from 'react';
import type { ChantPreference, IbreviarySection, SecondLanguagePreference } from '@/lib/types';
import { IBREVIARY_SECTION_LABELS } from '@/lib/user-preferences';
import { getToneNames, getVariants } from '@/lib/psalm-tones/tone-data';
import { resolveToneFromMode } from '@/lib/psalm-tones/mode-map';

const field = 'mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-400';
const label = 'block text-[10px] font-semibold uppercase tracking-wider text-slate-500';
const check = 'flex items-center gap-2 text-xs text-slate-700';
const heading = 'text-xs font-semibold text-slate-900';
const note = 'mt-1 text-[11px] leading-relaxed text-slate-500';

/** The endings of a mode, as the antiphons name them: `8G`, `8G*`, `8c`. */
const ENDINGS: Record<string, string[]> = Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8'].map(mode => [
  mode,
  ({ '1': ['1D', '1D2', '1f', '1g', '1g2', '1a'], '2': ['2D'], '3': ['3b', '3a', '3a2', '3g'], '4': ['4E', '4g', '4A', '4A*'], '5': ['5a'], '6': ['6F'], '7': ['7a', '7b', '7c', '7c2', '7d'], '8': ['8G', '8G*', '8c'] } as Record<string, string[]>)[mode]
    .filter(ending => resolveToneFromMode(ending).ok),
]));

export function ChantSettings({ value, onChange }: { value: ChantPreference; onChange: (value: ChantPreference) => void }) {
  const set = (changes: Partial<ChantPreference>) => onChange({ ...value, ...changes });
  return <div className="space-y-4">
    <section><h3 className={heading}>Chant</h3>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className={label}>Print notes for<select className={field} value={value.scores} onChange={e => set({ scores: e.target.value as ChantPreference['scores'] })}><option value="all">All the chant</option><option value="antiphons-only">The antiphons only</option><option value="text-only">Nothing: words only</option></select></label>
        <label className={label}>Hymn stanzas with notes<select className={field} value={value.hymnStanzas} onChange={e => set({ hymnStanzas: e.target.value as ChantPreference['hymnStanzas'] })}><option value="full">Every stanza</option><option value="first-verse">The first, the rest as text</option></select></label>
        <label className={`${label} sm:col-span-2`}>English of the hymn<select className={field} value={value.hymnEnglish} onChange={e => set({ hymnEnglish: e.target.value as ChantPreference['hymnEnglish'] })}><option value="read">A plain translation, under the Latin chant</option><option value="rhymed">Rhymed, under the Latin chant</option><option value="sung">Rhymed, sung: the English under the notes</option></select></label>
      </div>
      <p className={note}>For an office in English. The English can also be changed on one hymn alone, in its block. A few melodies have no rhymed English that fits their notes; theirs is printed under the Latin.</p>
    </section>
    <section className="border-t border-slate-100 pt-3"><h3 className={heading}>Psalm tones</h3>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className={label}>Sing psalms to<select className={field} value={value.toneSource} onChange={e => set({ toneSource: e.target.value as ChantPreference['toneSource'] })}><option value="antiphon">The antiphon&rsquo;s tone</option><option value="fixed">One tone always</option></select></label>
        {value.toneSource === 'fixed' && <>
          <label className={label}>Tone<select className={field} value={value.fixedTone} onChange={e => set({ fixedTone: e.target.value, fixedVariant: getVariants(e.target.value)[0] ?? '' })}>{getToneNames().map(tone => <option key={tone}>{tone}</option>)}</select></label>
          <label className={label}>Ending<select className={field} value={value.fixedVariant} disabled={getVariants(value.fixedTone).length < 2} onChange={e => set({ fixedVariant: e.target.value })}>{(getVariants(value.fixedTone).length ? getVariants(value.fixedTone) : ['']).map(v => <option key={v} value={v}>{v || 'Its only one'}</option>)}</select></label>
        </>}
      </div>
      {value.toneSource === 'antiphon' && <label className={`${check} mt-3`}><input type="checkbox" checked={value.oneEndingPerMode} onChange={e => set({ oneEndingPerMode: e.target.checked })} />Sing each mode to one ending only</label>}
      {value.toneSource === 'antiphon' && value.oneEndingPerMode && <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-8">
        {Object.entries(ENDINGS).map(([mode, endings]) => <label key={mode} className={label}>{mode}
          <select className={field} value={value.endingPerMode[mode]} disabled={endings.length < 2} aria-label={`Ending of mode ${mode}`} onChange={e => set({ endingPerMode: { ...value.endingPerMode, [mode]: e.target.value } })}>{endings.map(ending => <option key={ending}>{ending}</option>)}</select>
        </label>)}
      </div>}
      <label className={`${check} mt-3`}><input type="checkbox" checked={value.gloriaPatri} onChange={e => set({ gloriaPatri: e.target.checked })} />Print the Glory Be at the end of each psalm</label>
    </section>
  </div>;
}

export function SecondLanguage({ value, onChange }: { value: SecondLanguagePreference; onChange: (value: SecondLanguagePreference) => void }) {
  return <section className="border-t border-slate-100 pt-3"><h3 className={heading}>English and Latin together</h3>
    <div className="mt-2 grid grid-cols-2 gap-2">
      <label className={label}>Print<select className={field} value={value.layout} onChange={e => onChange({ ...value, layout: e.target.value as SecondLanguagePreference['layout'] })}><option value="none">The office&rsquo;s language only</option><option value="side-by-side">Both, side by side</option><option value="stacked">Both, one under the other</option></select></label>
      {value.layout !== 'none' && <label className={label}>{value.layout === 'stacked' ? 'First' : 'At the left'}<select className={field} value={value.order} onChange={e => onChange({ ...value, order: e.target.value as SecondLanguagePreference['order'] })}><option value="en-la">English</option><option value="la-en">Latin</option></select></label>}
    </div>
    {value.layout !== 'none' && <>
      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">{(Object.entries(IBREVIARY_SECTION_LABELS) as [IbreviarySection, string][]).map(([key, text]) => <label key={key} className={check}><input type="checkbox" checked={value.sections[key]} onChange={e => onChange({ ...value, sections: { ...value.sections, [key]: e.target.checked } })} />{text}</label>)}</div>
      <p className={note}>For an office made with Generate, in English or Latin. Where a chant has its notes, the other language stands under them.</p>
    </>}
  </section>;
}
