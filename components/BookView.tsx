'use client';

/**
 * One of the book's blocks on the screen, as the PDF prints it: englishPsalter's
 * own web page (LiturgicalBlockView in its app/page.tsx), without its editing.
 * scripts/sync-from-psalter.sh says when that has changed since this was taken:
 * carried from englishPsalter: LiturgicalBlockView e7379e347f
 */
import React from 'react';
import type { AreaLanguageMode, PsalterBlock, PsalterBlockType, PsalterBookSettings } from '@/lib/psalter-book/types';
import { antiphonHeading } from '@/lib/psalter-book/antiphon-label';
import { blockStyleKey } from '@/lib/psalter-book/block-style';
import { blockLanguageMode, markedScore, sectionsBeside, textDisplayLanguage, translationBeside } from '@/lib/psalter-book/language-display';
import { hymnInColumns, isolateDoxology, strophesLikeLatin, strophesMatch } from '@/lib/psalter-book/psalm-rows';
import { textIsSung } from '@/lib/psalter-book/sung-text';
import { hymnTextAfterScore } from '@/lib/liturgy/hymn-text';
import { scoreLabelsInEnglish } from '@/lib/liturgy/score-labels';
import { fillsTwoColumns, isReadingTitle, translationUnder } from '@/lib/office-page';
import { officeSection } from '@/lib/office-to-book';
import { headingHtml, hungHtml, labelledText, precesParts, proseHtml, verseHtml } from '@/lib/printed-text';
import { GabcRenderer } from './GabcRenderer';

const SECTION = officeSection('');

/** Where a chant's translation goes: beside its notes, given the share of the width they have, or under a long hymn. */
export const translationPlace = (block: PsalterBlock, share: number): { className: string; style?: React.CSSProperties } =>
  translationUnder(block) ? { className: 'book-under' }
    : { className: 'book-beside', style: { gridTemplateColumns: `minmax(0, ${share}fr) minmax(0, ${(1 - share).toFixed(2)}fr)` } };

/** The share of a block's width its notes have beside a translation; none where it has none beside it. */
export const notesShare = (block: PsalterBlock, settings: PsalterBookSettings) =>
  translationBeside(block, textDisplayLanguage(block, blockLanguageMode(block, SECTION, settings)), settings);

/** The label an antiphon's words have: its number is over its notes, where it has them. */
export const antiphonLabel = (block: PsalterBlock) => (block.antiphonNum && !block.gabcScore ? `Ant. ${block.antiphonNum}` : 'Ant.');

/** Space over and under each kind, in em of the page's type. */
const SPACE: Partial<Record<PsalterBlockType, string>> = {
  'day-heading': '0 0 0.1em', 'hour-heading': '0.1em 0 0', 'section-heading': '0.2em 0 0.1em',
  'psalm-heading': '0.2em 0 0.1em', 'psalm-subtitle': '0.1em auto', 'psalm-quote': '0 auto 0.4em', rubric: '0.35em 0',
};

/** How the book sets a block: also what its editing box is set in. */
export function bookStyle(block: PsalterBlock, settings: PsalterBookSettings): React.CSSProperties {
  const style = settings.elementStyles[blockStyleKey(block)];
  // Two narrow columns are set ragged, as in the PDF: justified, they had gaps between the words.
  // So had a reading's title on a phone.
  const inColumns = textDisplayLanguage(block, blockLanguageMode(block, SECTION, settings)) === 'bilingual-side-by-side';
  return {
    fontSize: `${style.fontSizeScale}em`,
    fontStyle: style.shape === 'italic' ? 'italic' : 'normal',
    fontVariantCaps: style.shape === 'scshape' ? 'small-caps' : 'normal',
    textTransform: style.shape === 'uppercase' ? 'uppercase' : 'none',
    fontWeight: style.weight === 'bold' ? 700 : 400,
    color: style.color === 'rubric' ? settings.rubricColorHex : undefined,
    textAlign: style.align === 'center' ? 'center' : style.align === 'justify' && !inColumns && !isReadingTitle(block) ? 'justify' : 'left',
  };
}

/** The box round a block, on the page and while it is edited. */
export const blockFrame = (type: PsalterBlockType, settings: PsalterBookSettings) => ({
  className: `book-block book-${type}`,
  style: { margin: SPACE[type] ?? '0.2em 0', '--rubric-color': settings.rubricColorHex, '--verse-indent': `${settings.verseIndentEm}em` } as React.CSSProperties,
});

const parts = (text: string) => text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
const Html = ({ html, className, lang }: { html: string; className?: string; lang?: string }) =>
  <div className={className} lang={lang} dangerouslySetInnerHTML={{ __html: html }} />;

function Strophes({ text }: { text: string }) {
  return <>{parts(text).map((strophe, s) => <div key={s} className="psalm-strophe">
    {strophe.split('\n').map(l => l.trim()).filter(Boolean).map((line, l) => <Html key={l} className="psalm-line" html={verseHtml(line)} />)}
  </div>)}</>;
}

export function BookView({ block, settings, baseFontSize, printBaseFontSize, fontFamily }: {
  block: PsalterBlock; settings: PsalterBookSettings;
  /** The size the chant's words are set in; the rest follows the page's own. */
  baseFontSize: number; printBaseFontSize?: number; fontFamily?: string;
}) {
  const mode: AreaLanguageMode = textDisplayLanguage(block, blockLanguageMode(block, SECTION, settings));
  const { type, gabcScore } = block;
  const antiphon = type === 'psalm-antiphon' || type === 'invitatory-antiphon';
  const share = translationBeside(block, mode, settings);
  // The translation in the sections its notes have, each to stand level with the staff that begins it.
  const sections = share && !translationUnder(block) ? sectionsBeside(block, block.textEn) : null;
  const [tops, setTops] = React.useState<number[]>([]);
  const languages = settings.bilingualColumnOrder === 'la-en' ? ['la', 'en'] as const : ['en', 'la'] as const;
  const textOf = (lang: 'en' | 'la') => (lang === 'en' ? block.textEn || block.textLa : block.textLa || block.textEn);

  // Our Lady's antiphons and the Te Deum number no parts: each is marked at the Latin words that begin it.
  const notes = gabcScore && sections ? markedScore(block, block.textEn) : gabcScore;
  const score = notes && <GabcRenderer
    gabc={settings.areaLanguages.rubrics === 'la' ? notes : scoreLabelsInEnglish(notes)} baseFontSize={baseFontSize} printBaseFontSize={printBaseFontSize}
    book={{
      rubricColor: settings.rubricColorHex, fontFamily, staffSize: settings.gabcStaffSize,
      label: type === 'psalm-antiphon' && block.antiphonNum ? `Ant. ${block.antiphonNum}` : undefined, showMode: settings.gabcAnnotateMode,
    }}
    onSections={sections ? next => setTops(was => (was.join() === next.join() ? was : next)) : undefined} />;

  const text = (lang: 'en' | 'la', alone: boolean) => {
    let raw = textOf(lang);
    if (!raw.trim() || (gabcScore && textIsSung(raw, gabcScore))) return null;
    if (antiphon) {
      return <p><span className="book-label">{antiphonLabel(block)}</span><span dangerouslySetInnerHTML={{ __html: proseHtml(raw) }} /></p>;
    }
    if (type === 'psalm') {
      return <div className={alone && fillsTwoColumns(raw) ? 'psalm-columns' : undefined}><Strophes text={isolateDoxology(raw).html} /></div>;
    }
    if (type === 'hymn') {
      if (gabcScore) raw = hymnTextAfterScore(raw, gabcScore);
      // Without its notes and in one language, a hymn of short lines has two columns, as a psalm has.
      return <div className={alone && !gabcScore && hymnInColumns(raw) ? 'book-stanzas psalm-columns' : 'book-stanzas'}>{parts(raw).map((stanza, s) => <Html key={s} html={proseHtml(stanza)} />)}</div>;
    }
    if (type === 'preces') {
      // The shortest go in two columns under their response; beside another language they stay in one, as in the book's PDF.
      const { lead, petitions } = precesParts(raw);
      const set = (p: string, i: number) => <Html key={i} html={proseHtml(p)} />;
      return <div className="book-prose">
        {lead.map(set)}
        {petitions.length > 0 && (alone ? <div className="psalm-columns book-petitions">{petitions.map(set)}</div> : petitions.map(set))}
      </div>;
    }
    raw = labelledText(block, lang, mode === 'la' && settings.areaLanguages.rubrics !== 'la') ?? raw;
    return <div className="book-prose">{parts(raw).map((p, i) => <Html key={i} html={proseHtml(p)} />)}</div>;
  };

  // A psalm's strophes side by side where the translations divide alike, the Gloria Patri level.
  const rows = (() => {
    if (type !== 'psalm' || mode !== 'bilingual-side-by-side' || gabcScore) return null;
    const la = isolateDoxology(block.textLa), en = isolateDoxology(block.textEn);
    const divided = strophesLikeLatin(en.html, la.html);
    const a = parts(divided), b = parts(la.html);
    if (strophesMatch(divided, la.html, block.verseLinesEn, block.verseLinesLa) && a.length === b.length) return a.map((strophe, k) => ({ en: strophe, la: b[k] }));
    if (!la.hasDoxology || !en.hasDoxology) return null;
    return [{ en: a.slice(0, -1).join('\n\n'), la: b.slice(0, -1).join('\n\n') }, { en: a[a.length - 1], la: b[b.length - 1] }];
  })();

  const heading = ['day-heading', 'hour-heading', 'section-heading', 'psalm-heading'].includes(type);
  let body: React.ReactNode;
  if (rows) {
    body = <div className="both-languages book-rows">{rows.flatMap((row, r) => languages.map(l => <div key={`${r}${l}`} lang={l}><Strophes text={row[l]} /></div>))}</div>;
  } else if (share) {
    // A hymn's or a responsory's translation in a narrow column beside its notes, or under a long hymn.
    const rest = type === 'hymn' ? hymnTextAfterScore(block.textLa, gabcScore!) : '';
    body = <div {...translationPlace(block, share)}>
      <div lang="la">{score}{rest && <div className="book-stanzas">{parts(rest).map((s, i) => <Html key={i} html={proseHtml(s)} />)}</div>}</div>
      {sections
        // Each is as high as its staves, or as its own text where that is longer.
        ? <div lang="en" className="book-stanzas book-sections book-translation">{sections.map((s, i) => (
          <div key={i} style={tops.length === sections.length && i + 1 < tops.length ? { '--staves': `${tops[i + 1] - tops[i]}px` } as React.CSSProperties : undefined}><Html html={hungHtml(s)} /></div>
        ))}</div>
        : <div lang="en" className="book-stanzas book-translation">{parts(block.textEn).map((s, i) => <Html key={i} html={hungHtml(s)} />)}</div>}
    </div>;
  } else {
    const shown = mode === 'bilingual-side-by-side'
      ? <div className="both-languages">{languages.map(l => <div key={l} lang={l}>{text(l, false)}</div>)}</div>
      : text(mode === 'la' ? 'la' : 'en', true);
    body = <>{score}{heading ? <p className="book-heading" dangerouslySetInnerHTML={{ __html: headingHtml(textOf('en')) }} />
      : mode === 'la' ? <div lang="la">{shown}</div> : shown}</>;
  }
  // An antiphon's year and what it is for on one line («Year A — At the Magnificat»), over its score as the PDF sets it, where
  // its block tells them: those of lib/office-to-book.ts do not, an office has its own year's antiphon and a heading over it.
  const label = antiphonHeading(block);
  return <div {...blockFrame(type, settings)}>
    <div style={bookStyle(block, settings)}>
      {label && <div style={{ color: settings.rubricColorHex, fontStyle: 'italic', textAlign: 'left', marginBottom: '0.25em', fontSize: `${settings.elementStyles.rubric.fontSizeScale}em` }}>
        {settings.areaLanguages.rubrics === 'la' ? label.la : label.en}
      </div>}
      {body}
    </div>
  </div>;
}
