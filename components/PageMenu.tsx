'use client';

import React from 'react';
import type { BookFont, OfficeMargins, OfficeSettings, PaperSize } from '@/lib/types';
import { BOOK_FONTS, DEFAULT_OFFICE_SETTINGS, PAPERS, fontOf, marginsOf, paperOf } from '@/lib/office-settings';

const field = 'mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800';
const label = 'block text-[10px] font-semibold uppercase tracking-wider text-slate-500';
const check = 'flex items-center gap-2 text-xs text-slate-700';

/**
 * A number kept as typed until it is left, so that «0.» on the way to «0.5» is
 * not taken for nought.
 */
function Inches({ value, onChange, min, max, step = 0.05 }: {
  value: number; onChange: (value: number) => void; min: number; max: number; step?: number;
}) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const settle = () => {
    const n = Number(draft);
    if (draft?.trim() && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
    setDraft(null);
  };
  return <input type="number" className={field} min={min} max={max} step={step}
    value={draft ?? Number(value.toFixed(2))}
    onChange={e => setDraft(e.target.value)} onBlur={settle}
    onKeyDown={e => { if (e.key === 'Enter') settle(); }} />;
}

export function PageMenu({ settings, setSettings }: { settings: OfficeSettings; setSettings: (settings: OfficeSettings) => void }) {
  const set = (changes: Partial<OfficeSettings>) => setSettings({ ...settings, ...changes });
  const paper = paperOf(settings);
  const margins = marginsOf(settings);
  const setMargin = (side: keyof OfficeMargins, value: number) => set({ marginsIn: { ...margins, [side]: value } });
  const sides: [keyof OfficeMargins, string][] = [
    ['top', 'Top'], ['bottom', 'Bottom'],
    ['inner', settings.twoSide ? 'Inner' : 'Left'], ['outer', settings.twoSide ? 'Outer' : 'Right'],
  ];
  return <div className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
    <label className={label}>Paper size
      <select className={field} value={settings.paperSize} onChange={e => {
        const paperSize = e.target.value as PaperSize;
        // Margins belong to the paper they were set on; a custom page starts from the one before it.
        set({ paperSize, marginsIn: undefined, ...(paperSize === 'Custom' ? { paperWidthIn: paper.widthIn, paperHeightIn: paper.heightIn } : {}) });
      }}>
        {Object.entries(PAPERS).map(([key, { label: name }]) => <option key={key} value={key}>{name}</option>)}
        <option value="Custom">Custom…</option>
      </select>
    </label>
    {settings.paperSize === 'Custom' && <div className="grid grid-cols-2 gap-3">
      <label className={label}>Width, inches<Inches value={paper.widthIn} min={3} max={17} onChange={paperWidthIn => set({ paperWidthIn })} /></label>
      <label className={label}>Height, inches<Inches value={paper.heightIn} min={4} max={22} onChange={paperHeightIn => set({ paperHeightIn })} /></label>
    </div>}
    <fieldset>
      <legend className={label}>Margins, inches</legend>
      <div className="grid grid-cols-4 gap-2">
        {sides.map(([side, name]) => <label key={side} className="text-[10px] text-slate-500">{name}
          <Inches value={margins[side]} min={0} max={(side === 'top' || side === 'bottom' ? paper.heightIn : paper.widthIn) * 0.35} onChange={value => setMargin(side, value)} />
        </label>)}
      </div>
      {settings.marginsIn && <button type="button" className="mt-1 text-[11px] text-slate-500 underline hover:text-slate-800" onClick={() => set({ marginsIn: undefined })}>Use this paper&rsquo;s own margins</button>}
    </fieldset>
    <label className={label}>Typeface
      <select className={field} value={fontOf(settings)} onChange={e => set({ fontFamily: e.target.value as BookFont })}>
        {BOOK_FONTS.map(font => <option key={font}>{font}</option>)}
      </select>
    </label>
    {!['EB Garamond', 'Inter'].includes(fontOf(settings)) && <p className="text-[11px] leading-relaxed text-slate-500">The typeset PDF is in {fontOf(settings)}. The page on the screen shows EB Garamond where this device does not have it.</p>}
    <div className="grid grid-cols-2 gap-3">
      <label className={label}>Text size<select className={field} value={settings.baseFontSize} onChange={e => set({ baseFontSize: Number(e.target.value) })}>{[8, 9, 10, 10.5, 11, 12, 14, 17, 20].map(n => <option key={n} value={n}>{n} pt</option>)}</select></label>
      <label className={label}>Line spacing<select className={field} value={settings.lineSpacing} onChange={e => set({ lineSpacing: e.target.value as OfficeSettings['lineSpacing'] })}><option value="tight">Tight</option><option value="normal">Normal</option><option value="relaxed">Relaxed</option></select></label>
      <label className={label}>Chant size in the PDF<Inches value={settings.staffSize ?? 15} min={10} max={30} step={1} onChange={staffSize => set({ staffSize })} /></label>
      <label className={label}>Verse indent, em<Inches value={settings.verseIndentEm ?? 1.4} min={0} max={5} step={0.1} onChange={verseIndentEm => set({ verseIndentEm })} /></label>
      <label className={label}>Color of rubrics<input type="color" className={`${field} h-8 p-1`} value={settings.rubricColor} onChange={e => set({ rubricColor: e.target.value })} /></label>
    </div>
    <fieldset className="space-y-2">
      <legend className={`${label} mb-1`}>In the typeset PDF</legend>
      <label className={check}><input type="checkbox" checked={settings.showPageNumbers !== false} onChange={e => set({ showPageNumbers: e.target.checked })} />Page numbers</label>
      <label className={check}><input type="checkbox" checked={settings.runningHeader !== false} onChange={e => set({ runningHeader: e.target.checked })} />The day and the Hour at the head of each page</label>
      <label className={check}><input type="checkbox" checked={settings.showModes !== false} onChange={e => set({ showModes: e.target.checked })} />Mode over each chant&rsquo;s initial</label>
      <label className={check}><input type="checkbox" checked={settings.twoSide !== false} onChange={e => set({ twoSide: e.target.checked })} />Two-sided: mirror inner and outer margins</label>
      {settings.twoSide !== false && <label className={`${check} pl-5`}>Page 1 is on the
        <select className="rounded border border-slate-300 bg-white px-1.5 py-1" value={settings.firstPage ?? 'left'} onChange={e => set({ firstPage: e.target.value as OfficeSettings['firstPage'] })}><option value="left">left</option><option value="right">right, as in a book</option></select>
      </label>}
      <label className={check}><input type="checkbox" checked={settings.repeatWithNotes === true} onChange={e => set({ repeatWithNotes: e.target.checked })} />Notes again for the antiphon after a psalm</label>
    </fieldset>
    <button type="button" className="text-[11px] text-slate-500 hover:text-slate-800" onClick={() => setSettings(DEFAULT_OFFICE_SETTINGS)}>Reset the page</button>
  </div>;
}
