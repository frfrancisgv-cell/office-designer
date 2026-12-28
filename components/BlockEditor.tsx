'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SUNG_TYPES, TRANSLATED_TYPES } from '@/lib/blocks';
import { Block, GabcCandidate, HymnEnglishMode, type UserPreferences } from '@/lib/types';
import { setHymnEnglish, stanzasAfterScore } from '@/lib/hymn-options';
import { PsalmSyllableEditor } from './PsalmSyllableEditor';
import { GabcRenderer, type BookScore } from './GabcRenderer';
import { GabcSearchPanel } from './GabcSearchPanel';
import { EditableText } from './EditableText';
import { clickedPlace, placeCaret, type ClickedPlace } from '@/lib/caret';
import { antiphonLabel, blockFrame, bookStyle, notesShare, translationPlace } from './BookView';
import { fillsTwoColumns } from '@/lib/office-page';
import { hymnInColumns } from '@/lib/psalter-book/psalm-rows';
import { ANTIPHON_LABEL } from '@/lib/office-to-book';
import type { PsalterBlock, PsalterBookSettings } from '@/lib/psalter-book/types';
import { InsertPageBreak } from './InsertPageBreak';
import { useBlockPointing } from '@/hooks/useBlockPointing';
import { blockLanguages, type BlockLanguages } from '@/lib/second-language';
import type { AppliedPreferences } from '@/lib/apply-user-preferences';
import { stripLypsautierantHtml } from '@/lib/psalm-tones/lypsautierant-strip';
import { accentuateEnglish } from '@/lib/psalm-tones/english-phonetic';
import { findSavedAccents } from '@/lib/psalm-tones/accent-corrections';
import { useAccentCorrections } from '@/hooks/useAccentCorrections';
import { LypsautierantAccentEditor } from './LypsautierantAccentEditor';
import { hasPointingMarkup, stripPointing } from '@/lib/psalm-tones/strip';
import type { CreatedTone } from '@/lib/psalm-tones/creator';

// Re-export for convenience since other files import it from here
export { InsertPageBreak };

interface BlockEditorProps {
  block: Block;
  index: number;
  /** The block as the PDF prints it, shown until it is opened for editing; none for a page break. */
  view?: React.ReactNode;
  /** What the page prints for it: what is edited looks the same. */
  prints: PsalterBlock[];
  /** For an antiphon said again after its psalm: whether its notes are printed again. */
  repeatNotes?: boolean;
  page: PsalterBookSettings;
  book: BookScore;
  updateBlock: (id: string, updates: Partial<Block>) => void;
  insertBlock?: (index: number, newBlockData: Omit<Block, 'id'>) => void;
  reorderBlock: (sourceIndex: number, destIndex: number) => void;
  finalePreps: 1 | 2 | 3;
  setFinalePreps: (n: 1 | 2 | 3) => void;
  baseFontSize?: number;
  isActive: boolean;
  toolsTarget: HTMLDivElement | null;
  onClick: () => void;
  /** The date and hour the office was built for, for the chant search by day. */
  officeDate?: string;
  officeHour?: string;
  /** The language the office was made in; none for an office from iBreviary, whose other language is not to be had. */
  officeLang?: 'en' | 'la';
  chooseLanguage: (choice: BlockLanguages) => Promise<void>;
  /** Points a psalm as the settings have it. */
  pointText: (block: Block) => Promise<AppliedPreferences>;
  /** Which Latin a psalm's text is loaded in. */
  latinPsalter?: UserPreferences['latinPsalter'];
}

export function BlockEditor({
  block,
  index,
  view,
  prints,
  repeatNotes,
  page,
  book,
  updateBlock,
  insertBlock,
  reorderBlock,
  finalePreps,
  setFinalePreps,
  baseFontSize = 12,
  isActive,
  toolsTarget,
  onClick,
  officeDate,
  officeHour,
  officeLang,
  chooseLanguage,
  pointText,
  latinPsalter,
}: BlockEditorProps) {
  const printed = prints[prints.length - 1];
  const textStyle = printed && bookStyle(printed, page);
  /** An antiphon after its psalm: the page has its words and not its notes. */
  const wordsOnly = !!block.gabcScore && !!printed && !block.musicDataUri && !prints.some(print => print.gabcScore);
  const label = printed && /antiphon$/.test(printed.type) ? antiphonLabel(printed) : '';
  /** A text's box; an antiphon's label stands before it, as on the page, and is not part of what is typed. */
  const editable = (value: string, onChange: (value: string) => void, placeholder: string, className = '') => {
    const typed = label ? ANTIPHON_LABEL.exec(value)?.[0] ?? '' : '';
    return <div style={textStyle}>
      {label && <span className="book-label">{label}</span>}
      <EditableText
        value={value.slice(typed.length)} onChange={words => onChange(typed + words)} placeholder={placeholder}
        className={`${label ? 'inline' : 'w-full'} bg-transparent focus:outline-none rounded ${className}`}
        style={{ minHeight: value ? undefined : '1.25em' }}
      />
    </div>;
  };
  const [isDragOver, setIsDragOver] = useState(false);
  const hasTranslation = !!(block.gabcScore || block.musicDataUri) && TRANSLATED_TYPES.includes(block.type);
  /** Whether its Languages can be chosen: a chant with notes has its translation under it instead. */
  const hasLanguages = !block.gabcScore && !block.musicDataUri && (!!(block.second || block.setAside)
    || (!!officeLang && (block.type === 'text' || SUNG_TYPES.includes(block.type))));
  /** Which of the day's candidates the score in the editor is, if it is one. */
  const chosenCandidate = block.gabcCandidates?.findIndex(c => c.gabc === block.gabcScore) ?? -1;

  // ── Lypsautierant panel state ──
  const [pointingMethod, setPointingMethod] = useState<'gregorian' | 'stress' | 'philip-thomas' | 'simple' | 'created'>(block.createdTone ? 'created' : block.lypsautierantFamily ? 'stress' : 'gregorian');
  const [isChangingLanguage, setIsChangingLanguage] = useState(false);
  const [languageError, setLanguageError] = useState('');
  const setLanguages = async (choice: BlockLanguages) => {
    setLanguageError('');
    setIsChangingLanguage(true);
    try {
      await chooseLanguage(choice);
      // Latin is pointed as Gregorian chant is; the marks under the syllables are for English.
      if (choice === 'la') { setPointingMethod('gregorian'); setShowLypsPanel(false); }
    } catch (e) {
      setLanguageError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsChangingLanguage(false);
    }
  };
  const [showLypsPanel, setShowLypsPanel] = useState(!!block.lypsautierantFamily);
  const [lypsFamily, setLypsFamily] = useState<string>(block.lypsautierantFamily ?? 'english');
  const [lypsMode, setLypsMode] = useState<string>(block.lypsautierantMode ?? 'eight');
  const [lypsVariation, setLypsVariation] = useState<string>(block.lypsautierantVariation ?? 'a');
  const [lypsVariations, setLypsVariations] = useState<string[]>([]);
  const [isApplyingLyps, setIsApplyingLyps] = useState(false);
  const [lypsWarnings, setLypsWarnings] = useState<string[]>([]);
  const [lypsError, setLypsError] = useState<string | null>(null);
  /** Guards against an earlier re-point landing after a later one. */
  const lypsSeqRef = React.useRef(0);

  // ── Saved accent corrections ──
  // Shared across every block: one fetch, and a save made here is seen by the
  // other psalms in the office immediately.
  const {
    corrections,
    words: savedWords,
    save: saveAccentCorrections,
    forget: forgetAccentCorrections,
  } = useAccentCorrections();
  const [isSavingAccents, setIsSavingAccents] = useState(false);
  const [accentSaveNote, setAccentSaveNote] = useState<string | null>(null);
  const [accentSaveError, setAccentSaveError] = useState<string | null>(null);

  // ── Tones designed in the Psalm Tone Creator ──
  // The creator itself is a page of its own (the button beside Print); what
  // the block needs is only the library it saves and a way to apply one.
  const [createdTones, setCreatedTones] = useState<CreatedTone[]>([]);
  const [createdToneId, setCreatedToneId] = useState<string>(block.createdTone?.id ?? '');
  const [isApplyingCreated, setIsApplyingCreated] = useState(false);
  const [createdToneError, setCreatedToneError] = useState<string | null>(null);

  // Fetch the saved library the first time the method is chosen, and again on
  // every visit, so a tone just saved in the other tab shows up here.
  useEffect(() => {
    if (pointingMethod !== 'created') return;
    const controller = new AbortController();
    fetch('/api/tone-creator', { signal: controller.signal })
      .then(r => r.json())
      .then(data => {
        const tones: CreatedTone[] = data.tones ?? [];
        setCreatedTones(tones);
        // A shared document can carry a tone the library does not have;
        // leaving that id selected would show a select with no match.
        setCreatedToneId(id => tones.some(t => t.id === id) ? id : tones[0]?.id ?? '');
      })
      .catch(() => { if (!controller.signal.aborted) setCreatedToneError('Could not read the saved tone library.'); });
    return () => controller.abort();
  }, [pointingMethod]);

  const handleApplyCreatedTone = async () => {
    const tone = createdTones.find(t => t.id === createdToneId);
    if (!tone) return;
    setIsApplyingCreated(true);
    setCreatedToneError(null);
    // The accent-corrected text comes first: the lyps tones read those acutes
    // to find each cadence, exactly as the creator's own preview does.
    const text = stripPointing(block.lypsautierantAccents || block.originalContent || block.content);
    try {
      const res = await fetch('/api/tone-creator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preview', tone, text, lang: block.lang || 'en' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not apply this tone.');
      updateBlock(block.id, {
        createdTone: tone,
        originalContent: text,
        content: data.html || text,
        gabcScore: data.gabc || undefined,
      });
    } catch (e) {
      setCreatedToneError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsApplyingCreated(false);
    }
  };

  // Fetch available variations when family/mode changes
  useEffect(() => {
    if (!showLypsPanel) return;
    fetch('/api/lypsautierant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'variations', family: lypsFamily, mode: lypsMode }),
    })
      .then(r => r.json())
      .then(data => {
        const vars: string[] = data.variations ?? [];
        setLypsVariations(vars);
        if (!vars.includes(lypsVariation)) setLypsVariation(vars[0] ?? '');
      })
      .catch(console.error);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lypsFamily, lypsMode, showLypsPanel]);

  /** The english and gregorian tones read accents; the others count syllables. */
  const lypsReadsAccents = lypsFamily === 'english' || lypsFamily === 'gregorian';

  /**
   * The block's own text, unpointed.
   *
   * The mark glyphs are real text nodes, so stripLypsautierantHtml is what
   * takes them off — plain tag stripping would feed "of+" back in and
   * compound the damage on every re-point. `originalContent` is preferred
   * because it may only ever hold unpointed text.
   */
  const lypsPlainText = stripLypsautierantHtml(block.originalContent ?? block.content);

  /**
   * The accents the accent-aware tones will be pointed from, and whether they
   * were supplied rather than found in the text.
   *
   * A correction made in this session is the only copy of itself in the
   * document — `content` is pointed HTML and `originalContent` may only hold
   * unpointed text — so it is kept on the block and comes first here.
   *
   * Failing that, a correction saved to disk for this very text is used: that
   * is what brings the accents back when the same psalm comes round again on
   * the four-week cycle. Then text that carries its own acutes (psautier's
   * psalter, loaded with "Lypsautierant (EN)") as it stands, and text with
   * none (an iBreviary psalm) accented from the stress dictionary — with the
   * saved word corrections read ahead of it, so a psalm nobody has opened
   * gets the benefit of the ones that have been — so the editor can show what
   * the tones would do before anything is applied.
   */
  const savedAccents = React.useMemo(
    () => findSavedAccents(corrections, lypsPlainText),
    [corrections, lypsPlainText],
  );

  const lypsAccents = React.useMemo(() => {
    if (block.lypsautierantAccents) {
      return {
        text: block.lypsautierantAccents,
        derived: block.lypsautierantAccentsDerived ?? false,
      };
    }
    if (savedAccents) return { text: savedAccents.accents, derived: false };
    if (/[áéíóúýÁÉÍÓÚÝ]/.test(lypsPlainText)) return { text: lypsPlainText, derived: false };
    return { text: accentuateEnglish(lypsPlainText, savedWords), derived: true };
  }, [
    block.lypsautierantAccents,
    block.lypsautierantAccentsDerived,
    lypsPlainText,
    savedAccents,
    savedWords,
  ]);

  /** True while what the editor shows is exactly what is on disk for it. */
  const accentsAreSaved = savedAccents?.accents === lypsAccents.text;

  /**
   * Keep these accents: the text whole, so this psalm comes back corrected,
   * and the words whose accent was moved, so every other psalm containing them
   * is accented right the first time.
   */
  async function handleSaveAccents() {
    setIsSavingAccents(true);
    setAccentSaveError(null);
    setAccentSaveNote(null);
    try {
      const learned = await saveAccentCorrections(
        lypsAccents.text,
        block.psalmNumber ? `Psalm ${block.psalmNumber}` : undefined,
      );
      const shown = learned.slice(0, 6).join(', ') + (learned.length > 6 ? '…' : '');
      setAccentSaveNote(
        learned.length
          ? `Saved. This text will come back accented as it is now, and ${learned.length} word ${learned.length === 1 ? 'stress' : 'stresses'} will be used in every psalm: ${shown}`
          : 'Saved. This text will come back accented as it is now.',
      );
    } catch (err) {
      setAccentSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSavingAccents(false);
    }
  }

  /** Drop the saved copy of this text. The learned word stresses stay. */
  async function handleForgetAccents() {
    setIsSavingAccents(true);
    setAccentSaveError(null);
    setAccentSaveNote(null);
    try {
      await forgetAccentCorrections(lypsPlainText);
      setAccentSaveNote('Forgotten. This text will be accented from the dictionary again.');
    } catch (err) {
      setAccentSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSavingAccents(false);
    }
  }

  /** Re-point with the accents just edited, so the marks follow the click. */
  async function handleAccentsChange(accented: string) {
    // Edited by hand, so no longer the dictionary's guess.
    await applyLypsautierant(accented, false);
  }

  async function handleApplyLypsautierant() {
    // The positional families never look at accents, so they get the text as
    // it stands rather than one with acutes added for a tone that ignores them.
    if (!lypsReadsAccents) return applyLypsautierant(lypsPlainText, null);
    return applyLypsautierant(lypsAccents.text, lypsAccents.derived);
  }

  /**
   * Point `text` and take the result.
   *
   * `derived` says what to record about the accents in it: true while they are
   * the stress dictionary's guess, false once they have been read off the text
   * or corrected by hand, and null for the positional families, which do not
   * read accents and must not touch what is held for the others.
   *
   * The server reports whether it had to supply the accents itself, but that
   * is not the answer here: the accent editor needs them before anything is
   * pointed, so they are supplied on this side and the server only ever sees
   * text that already has them.
   */
  async function applyLypsautierant(text: string, derived: boolean | null) {
    // Every click in the accent editor points again, so a slow response must
    // not be allowed to land on top of a later one.
    const seq = ++lypsSeqRef.current;
    setIsApplyingLyps(true);
    setLypsError(null);
    setLypsWarnings([]);
    try {
      const res = await fetch('/api/lypsautierant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'point',
          text,
          family: lypsFamily,
          mode: lypsMode,
          variation: lypsVariation,
          // Without this a Latin psalm is cut up by the English syllabifier.
          lang: block.lang ?? 'en',
        }),
      });
      const data = await res.json();
      if (seq !== lypsSeqRef.current) return;

      if (!res.ok || !data.html) {
        setLypsError(data.error ?? 'Pointing failed');
        if (Array.isArray(data.variations)) setLypsVariations(data.variations);
        return;
      }

      setLypsWarnings(data.warnings ?? []);
      updateBlock(block.id, {
        content: data.html,
        gabcScore: undefined,
        // Keep the unpointed text so a later change of mode starts clean.
        originalContent: block.originalContent ?? block.content,
        // And keep the accents the marks were read off, so the next re-point
        // uses them instead of starting over from a guess.
        ...(derived === null ? {} : {
          lypsautierantAccents: text,
          lypsautierantAccentsDerived: derived,
        }),
        lypsautierantFamily: lypsFamily,
        lypsautierantMode: lypsMode,
        lypsautierantVariation: lypsVariation,
      });
    } catch (err) {
      console.error('Lypsautierant apply error:', err);
      if (seq === lypsSeqRef.current) setLypsError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === lypsSeqRef.current) setIsApplyingLyps(false);
    }
  }

  const {
    showPointEditor,
    setShowPointEditor,
    toneNames,
    selectedTone,
    selectedVariant,
    useSolemn,
    setUseSolemn,
    solemnAvailable,
    variantOptions,
    customMediant,
    setCustomMediant,
    customTermination,
    setCustomTermination,
    showCustomTonePanel,
    setShowCustomTonePanel,
    isApplyingTone,
    isLoadingText,
    pointingError,
    clearPointingError,
    handleToneChange,
    handleVariantChange,
    handleApplyTone,
    handleLoadText,
    handleRestoreIbreviaryText,
    handleAutoPoint,
    handlePhilipThomas,
  } = useBlockPointing(block, updateBlock, insertBlock, index, pointText, latinPsalter);

  // The click that opens a block also puts the cursor where it fell.
  const rootRef = React.useRef<HTMLDivElement>(null);
  const clicked = React.useRef<ClickedPlace | null>(null);
  useEffect(() => {
    const place = clicked.current;
    clicked.current = null;
    if (isActive && place && rootRef.current) placeCaret(rootRef.current, place);
  }, [isActive]);
  const shown = !isActive && view !== undefined;

  return (
    <div
      ref={rootRef}
      data-block-id={block.id}
      className={`group relative -mx-1.5 px-1 py-0 print:mx-0 print:p-0 rounded transition-colors border-2 print:border-0 hover:border-gray-200 ${
        block.gabcCandidates && block.gabcCandidates.length > 0 && !block.gabcScore
          ? 'border-indigo-400 bg-indigo-50/30'
          : 'border-transparent hover:bg-gray-50'
      } ${
        block.type === 'heading' || block.type === 'subheading' || block.type === 'rubric' || block.type === 'psalm-title' ||
        block.type === 'antiphon' || block.type === 'page-break'
          ? 'break-inside-avoid'
          : ''
      } ${
        block.type === 'heading' ? 'break-after-avoid' :
        block.type === 'subheading' ? 'break-after-avoid' :
        block.type === 'rubric' || block.type === 'psalm-title' ? 'break-after-avoid' : ''
      } ${isDragOver ? 'border-t-blue-500 border-t-4' : ''}`}
      onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={e => {
        e.preventDefault();
        setIsDragOver(false);
        const sourceIdx = parseInt(e.dataTransfer.getData('text/plain'));
        if (!isNaN(sourceIdx) && sourceIdx !== index && reorderBlock) {
          reorderBlock(sourceIdx, index);
        }
      }}
      onClick={event => { if (!isActive) clicked.current = clickedPlace(event.currentTarget, event.clientX, event.clientY); onClick(); }}
    >
      {block.type === 'page-break' ? (
        <div className="text-center w-full border-t border-dashed border-[#ccc] pt-2 relative print:block print:break-after-page print:border-none print:pt-0 print:h-0 print:overflow-hidden">
          <span className="no-print text-[10px] text-[#999] uppercase tracking-widest bg-[#dcdcdc] px-2 absolute -top-2.5 left-1/2 -translate-x-1/2">Page Break</span>
        </div>
      ) : shown ? view : (
        <div {...(printed ? blockFrame(printed.type, page) : {})}>
          {/* Editable Content */}
          {!hasTranslation && !(block.type === 'psalm' && block.gabcScore) && (() => {
            // originalContent is the clean baseline both pointing paths
            // re-point from, so it may only track the text while the text
            // is unpointed. Syncing it on every keystroke overwrote the
            // baseline with pointed HTML, and each later re-point then
            // compounded on marked-up text. (Stripping on every keystroke
            // is not the alternative: <div> boundaries strip without a
            // newline and would collapse the psalm's line structure.)
            const { second } = block;
            const words = printed?.textEn || printed?.textLa || block.content;
            const own = editable(
              block.content,
              val => updateBlock(block.id, hasPointingMarkup(val) ? { content: val } : { content: val, originalContent: val }),
              `Enter ${block.type} text...`,
              !second && (block.type === 'psalm' ? fillsTwoColumns(words) : block.type === 'hymn' && !block.gabcScore && hymnInColumns(words)) ? 'psalm-columns' : '',
            );
            if (!second) return own;
            const facing = editable(second.content, content => updateBlock(block.id, { second: { ...second, content } }), `${second.lang === 'la' ? 'Latin' : 'English'} ${block.type} text...`);
            return <div className={second.layout === 'side-by-side' ? 'both-languages' : ''}>
              <div key={second.first ? 'second' : 'own'}>{second.first ? facing : own}</div>
              <div key={second.first ? 'own' : 'second'}>{second.first ? own : facing}</div>
            </div>;
          })()}

          {isActive && toolsTarget && createPortal(<div className="block-tools" onClick={e => e.stopPropagation()} onDragOver={e => e.stopPropagation()} onDrop={e => e.stopPropagation()}>
          {hasTranslation && block.content && <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={block.printTranslation !== false} onChange={e => updateBlock(block.id, { printTranslation: e.target.checked })} />
            Print translation with the chant
          </label>}
          {repeatNotes !== undefined && <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={repeatNotes} onChange={e => updateBlock(block.id, { repeatNotes: e.target.checked })} />
            Print its notes again here, after the psalm
          </label>}
          {block.hymnEnglish && <label className="pointing-row">English:
            <select value={block.hymnEnglishMode ?? 'read'} onChange={e => updateBlock(block.id, setHymnEnglish(block, e.target.value as HymnEnglishMode))}>
              <option value="read">As the office came</option>
              <option value="rhymed">Rhymed, under the Latin chant</option>
              {block.hymnEnglish.score && <option value="sung">Rhymed, under the notes</option>}
            </select>
          </label>}
          {hasLanguages && <label className="pointing-row">Languages:
            <select value={blockLanguages(block, officeLang ?? 'en')} disabled={isChangingLanguage} onChange={e => void setLanguages(e.target.value as BlockLanguages)}>
              <option value="en">English</option>
              <option value="la">Latin</option>
              <option value="side-by-side">Both, side by side</option>
              <option value="stacked">Both, one under the other</option>
            </select>
          </label>}
          {languageError && <p role="alert" className="text-sm">{languageError}</p>}
          {block.type === 'psalm' && <div className="pointing-workflow">
            {!hasLanguages && <section>
              <label className="pointing-row">Text:
                <select value="" disabled={isLoadingText || !block.psalmNumber} onChange={e => {
                  setShowPointEditor(false);
                  if (e.target.value === 'imported') { handleRestoreIbreviaryText(); return; }
                  if (e.target.value === 'la') { setPointingMethod('gregorian'); setShowLypsPanel(false); }
                  void handleLoadText(e.target.value as 'en' | 'la');
                }}>
                  <option value="">{isLoadingText ? 'Loading…' : 'Change to…'}</option>
                  <option value="en">New English translation</option>
                  <option value="la">Latin</option>
                  {block.ibreviaryContent && <option value="imported">The text it came with</option>}
                </select>
              </label>
              {!block.psalmNumber && <p>Other texts require an identified psalm or canticle.</p>}
            </section>}

            <section>
              <label className="pointing-row">Method:
                <select value={pointingMethod} onChange={e => {
                  const method = e.target.value as typeof pointingMethod;
                  setPointingMethod(method);
                  setShowLypsPanel(method === 'stress');
                  setShowPointEditor(false);
                }}>
                  <option value="gregorian">Gregorian</option>
                  <option value="stress">+/− stress aware</option>
                  <option value="philip-thomas" disabled={block.lang === 'la'}>Br. Philip-Thomas</option>
                  <option value="simple">Simple — bold / italics</option>
                  <option value="created">Custom Tone</option>
                </select>
              </label>

              {pointingMethod === 'gregorian' && <>
                <div className="pointing-fields">
                  <label>Tone:<select value={selectedTone} onChange={e => handleToneChange(e.target.value)}>
                    {toneNames.map(t => <option key={t} value={t}>{t}</option>)}
                  </select></label>
                  <label>Ending:<select value={selectedVariant} onChange={e => handleVariantChange(e.target.value)}>
                    {variantOptions.map(v => <option key={v} value={v}>{v || 'Default'}</option>)}
                  </select></label>
                </div>
                {solemnAvailable && <label className="pointing-check"><input type="checkbox" checked={useSolemn} onChange={e => setUseSolemn(e.target.checked)} />Solemn form</label>}
                <button aria-expanded={showCustomTonePanel} onClick={() => setShowCustomTonePanel(v => !v)}>{showCustomTonePanel ? 'Hide tone formula' : 'Edit tone formula'}</button>
                {showCustomTonePanel && <div className="space-y-3">
                  <label>Mediant formula (GABC)<input value={customMediant} onChange={e => { setCustomMediant(e.target.value); updateBlock(block.id, { customMediant: e.target.value }); }} /></label>
                  <label>Ending formula (GABC)<input value={customTermination} onChange={e => { setCustomTermination(e.target.value); updateBlock(block.id, { customTermination: e.target.value }); }} /></label>
                </div>}
              </>}

              {pointingMethod === 'stress' && <>
                <label className="pointing-row">Family:<select value={lypsFamily} onChange={e => setLypsFamily(e.target.value)}>
                  <option value="english">English — stress aware</option>
                  <option value="gregorian">Gregorian — stress aware</option>
                  <option value="modes">Modal — syllable count</option>
                  <option value="french">French — syllable count</option>
                </select></label>
                <div className="pointing-fields">
                  <label>Mode:<select value={lypsMode} onChange={e => setLypsMode(e.target.value)}>
                    {['one','two','three','four','five','six','seven','eight','peregrinus'].map(m => <option key={m} value={m}>{m}</option>)}
                  </select></label>
                  <label>Ending:<select value={lypsVariation} onChange={e => setLypsVariation(e.target.value)} disabled={!lypsVariations.length}>
                    {lypsVariations.map(v => <option key={v} value={v}>{v}</option>)}
                  </select></label>
                </div>
                <p>{lypsReadsAccents ? 'Marks follow word stress. Review or correct the stresses below.' : 'This family places marks by syllable count.'}</p>
                {lypsReadsAccents && block.lang !== 'la' && <details>
                  <summary>Review word stresses</summary>
                  <LypsautierantAccentEditor
                    text={lypsAccents.text}
                    onChange={handleAccentsChange}
                    derived={lypsAccents.derived}
                    save={{
                      exists: !!savedAccents,
                      current: accentsAreSaved,
                      busy: isSavingAccents,
                      note: accentSaveNote,
                      error: accentSaveError,
                      onSave: () => void handleSaveAccents(),
                      onForget: () => void handleForgetAccents(),
                    }}
                  />
                </details>}
                {lypsError && <p role="alert">{lypsError}</p>}
                {lypsWarnings.map((warning, i) => <p key={i}>{warning}</p>)}
              </>}

              {pointingMethod === 'philip-thomas' && <p>His tone for this psalm&rsquo;s mode ({block.psalmTone || '8.'}): accents bold, the syllables before them italic.</p>}

              {pointingMethod === 'created' && <>
                <label className="pointing-row">Tone:<select value={createdToneId} onChange={e => setCreatedToneId(e.target.value)} disabled={!createdTones.length}>
                  {createdTones.length ? createdTones.map(t => <option key={t.id} value={t.id}>{t.name} ({t.backend === 'lyps' ? '+ − =' : t.backend === 'jgabc' ? 'GABC' : 'Conditional'})</option>) : <option value="">No tones saved yet</option>}
                </select></label>
                <p>Tones are designed in the Psalm Tone Creator — the button beside Print, which opens in its own tab. Reopen this menu after saving there to pick up a new tone.</p>
                {createdToneError && <p role="alert">{createdToneError}</p>}
              </>}

              {pointingMethod === 'simple' && <>
                <label className="pointing-row">Preparation:<select value={finalePreps} onChange={e => setFinalePreps(Number(e.target.value) as 1 | 2 | 3)}>
                  {[1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}
                </select></label>
                <p>Bold marks the accent; italics mark the preparatory syllables.</p>
              </>}

              <button className="pointing-apply" disabled={isApplyingTone || isApplyingLyps || isApplyingCreated || isLoadingText || isChangingLanguage || (pointingMethod === 'stress' && !lypsVariation) || (pointingMethod === 'created' && !createdToneId)} onClick={() => {
                if (pointingMethod === 'gregorian') void handleApplyTone();
                else if (pointingMethod === 'stress') void handleApplyLypsautierant();
                else if (pointingMethod === 'philip-thomas') void handlePhilipThomas();
                else if (pointingMethod === 'created') void handleApplyCreatedTone();
                else handleAutoPoint(finalePreps);
              }}>{isApplyingTone || isApplyingLyps || isApplyingCreated ? 'Applying…' : 'Apply pointing'}</button>
              <div className="flex flex-wrap gap-2">
                {pointingMethod === 'simple' && block.lang !== 'la' && <button onClick={() => setShowPointEditor(v => !v)}>{showPointEditor ? 'Close syllable editor' : 'Edit syllables'}</button>}
                <button onClick={() => {
                  updateBlock(block.id, { content: block.originalContent || block.content, gabcScore: undefined, createdTone: undefined });
                  setShowPointEditor(false);
                }}>Remove pointing</button>
              </div>
              {pointingMethod === 'simple' && showPointEditor && block.lang !== 'la' && <PsalmSyllableEditor
                content={block.content} finalePreps={finalePreps}
                onChange={content => updateBlock(block.id, { content })}
                onClose={() => setShowPointEditor(false)}
              />}
            </section>
            {pointingError && <div role="alert" className="flex items-start justify-between gap-2 text-sm">
              <p>{pointingError}</p><button onClick={clearPointingError}>Dismiss</button>
            </div>}
          </div>}

          {/* GABC Text Editor */}
          {SUNG_TYPES.includes(block.type) && (
            <details className="no-print rounded border border-slate-200 p-3" open={block.gabcScore || ['antiphon', 'invitatory-antiphon', 'hymn'].includes(block.type) ? true : undefined}>
              <summary className="cursor-pointer text-xs font-medium text-slate-700">Chant source and image</summary>

              {/* OCO candidate picker.
                  Shown whether or not a score is already set: the book's other
                  antiphons for the day are how you see what was chosen and
                  change it, and hiding the list behind an empty score meant
                  emptying the editor below to get the list back. */}
              {block.gabcCandidates && block.gabcCandidates.length > 0 && (
                <div className="mb-2">
                  <label className="text-[10px] text-indigo-700 font-semibold mb-1 block" htmlFor={`oco-${block.id}`}>
                    OCO candidates for this day:
                  </label>
                  <select
                    id={`oco-${block.id}`}
                    className="w-full text-xs border border-indigo-300 rounded p-1 bg-white"
                    value={chosenCandidate >= 0 ? String(chosenCandidate) : ''}
                    onChange={e => {
                      const idx = parseInt(e.target.value, 10);
                      if (!isNaN(idx)) {
                        const c = block.gabcCandidates![idx];
                        updateBlock(block.id, { gabcScore: c.gabc, ...(block.type === 'hymn' ? { fullHymnText: c.text, hymnEnglish: c.hymnEnglish, hymnPlain: undefined, hymnEnglishMode: undefined } : {}) });
                      }
                    }}
                  >
                    <option value="" disabled={!block.gabcScore}>
                      {block.gabcScore ? 'None of these — the score below is its own' : 'Choose…'}
                    </option>
                    {(block.gabcCandidates as GabcCandidate[]).map((c, i) => (
                      <option key={i} value={i}>
                        {c.incipit}{c.mode ? ` [${c.mode}]` : ''}{c.office ? ` · ${c.office}` : ''}{c.occasion ? ` · ${c.occasion}` : ''} ({c.source})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <textarea
                value={block.gabcScore || ''}
                onChange={e => updateBlock(block.id, { gabcScore: e.target.value || undefined })}
                className="w-full text-xs font-mono p-1 border rounded"
                rows={6}
                aria-label="GABC score source"
                placeholder="(c3)Can(h)tá(h)bi(h)mus(g)..."
              />

              <GabcSearchPanel
                block={block} officeDate={officeDate} officeHour={officeHour}
                onSelect={gabc => updateBlock(block.id, { gabcScore: gabc })}
              />

              {!block.gabcScore && block.gabcCandidates && block.gabcCandidates.length > 0 && (
                <button
                  className="mt-1 w-full text-[10px] py-1 bg-indigo-50 border border-indigo-300 text-indigo-700 rounded hover:bg-indigo-100"
                  onClick={() => updateBlock(block.id, { gabcScore: block.gabcCandidates![0].gabc })}
                >
                  ↩ Restore GABC ({block.gabcCandidates[0].incipit.slice(0, 30)}…)
                </button>
              )}

              <div className="flex items-center gap-2 mt-2">
                <span className="text-[10px] text-gray-400">or upload fallback image:</span>
                <input
                  type="file"
                  accept="image/*"
                  className="text-[10px]"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = ev => { updateBlock(block.id, { musicDataUri: ev.target?.result as string }); };
                      reader.readAsDataURL(file);
                    }
                  }}
                />
              </div>
            </details>
          )}
          </div>, toolsTarget)}


          {/* Uploaded image score */}
          {SUNG_TYPES.includes(block.type) &&
            block.musicDataUri && (
              <div className="relative group/img text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={block.musicDataUri}
                  alt="Gregorio Chant Score"
                  className="w-full max-w-full print:w-full object-contain mb-1 relative pt-2"
                  style={{ filter: 'grayscale(100%) brightness(0.9) contrast(1.2)' }}
                />
                <button
                  onClick={() => updateBlock(block.id, { musicDataUri: undefined })}
                  className="absolute top-2 right-2 bg-white/80 p-1 rounded shadow text-red-500 opacity-0 group-hover/img:opacity-100 transition-opacity no-print text-xs"
                >
                  Remove Image
                </button>
              </div>
            )}
          {wordsOnly ? editable(printed.textLa || printed.textEn, repeatText => updateBlock(block.id, { repeatText }), 'Enter antiphon text...') : (() => {
            const notes = <>
              {block.gabcScore && !block.musicDataUri && SUNG_TYPES.includes(block.type)
                && <GabcRenderer gabc={block.gabcScore} baseFontSize={baseFontSize} book={{ ...book, label: printed?.type === 'psalm-antiphon' && printed.antiphonNum ? `Ant. ${printed.antiphonNum}` : undefined }} />}
              {!block.musicDataUri && stanzasAfterScore(block) && <p className="whitespace-pre-wrap" style={textStyle}>{stanzasAfterScore(block)}</p>}
            </>;
            if (!hasTranslation || block.printTranslation === false) return notes;
            // A psalm's first verse, whose words the notes have.
            if (printed?.type === 'versicle' && !printed.textEn && !printed.textLa) return notes;
            const share = printed && block.gabcScore ? notesShare(printed, page) : undefined;
            const translation = editable(block.content, content => updateBlock(block.id, { content }), 'Enter translation…');
            return share ? <div {...translationPlace(block.gabcScore!, share)}><div>{notes}</div><div className="book-translation">{translation}</div></div>
              : <>{notes}{translation}</>;
          })()}
        </div>
      )}
    </div>
  );
}
