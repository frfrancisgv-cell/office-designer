'use client';

/**
 * GabcRenderer.tsx
 *
 * Renders a GABC notation string as an SVG score using the Exsurge library
 * (loaded via a global script tag in the page layout).
 * How the book's page dresses a score is englishPsalter's components/GabcScorePreview.tsx:
 * carried from englishPsalter: GabcScorePreview 487488f693
 */

import React from 'react';
import { partedAtDirections, positionGabcAnnotation, scoreForScreen, sectionTops } from '@/lib/gabc-layout';

/**
 * Exsurge's drop cap leaves a stray hyphen under one-letter words.
 *
 * When the drop cap takes the whole of a one-character syllable, exsurge puts
 * a hyphen in the lyric's place (exsurge.js:3312) so a divided word like
 * "A-men" still reads as one word. But it decides that from the length of the
 * syllable alone, so a psalm opening on a one-letter *word* — "O God, you are
 * my God" — got a hyphen joining the initial to the next word, which is not a
 * thing the chant books print. The syllable's own lyricType already says which
 * case this is, so the hyphen is kept for a word that really is continued and
 * dropped for one that is not.
 */
function patchExsurgeDropCap(exsurge: any) {
  if (exsurge.Lyric.prototype.dropCapKeepsWholeWords) return;
  const generateDropCap = exsurge.Lyric.prototype.generateDropCap;
  exsurge.Lyric.prototype.generateDropCap = function (ctxt: any) {
    if (this.originalText.length === 1 && this.lyricType === exsurge.LyricType.SingleSyllable) {
      const dropCap = new exsurge.DropCap(ctxt, this.originalText);
      this.generateSpansFromText(ctxt, '');
      this.centerStartIndex = -1;
      return dropCap;
    }
    return generateDropCap.call(this, ctxt);
  };
  exsurge.Lyric.prototype.dropCapKeepsWholeWords = true;
}

/** Exsurge's notes at the size GregorioTeX sets them for each point of `staffSize`, and the initial for that staff. */
const BOOK_STAFF = 0.95 / 15;
/** The initial's size in px on a staff of that size: 28 pt at 15. */
const BOOK_INITIAL = 28 * 4 / 3 / (15 * BOOK_STAFF);

const PREPARE_PRINT_EVENT = 'office:prepare-gabc-print';
interface PrintPreparation { tasks: Promise<void>[] }

/** Wait until every mounted score has a complete, synchronous layout before
 * opening the browser's print dialog. The beforeprint listener below repeats
 * that layout after print media has supplied the final printable width. */
export async function prepareGabcForPrint() {
  if (typeof window === 'undefined') return;
  const detail: PrintPreparation = { tasks: [] };
  window.dispatchEvent(new CustomEvent<PrintPreparation>(PREPARE_PRINT_EVENT, { detail }));
  await Promise.all(detail.tasks);
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

/**
 * `printBaseFontSize` is for a view whose screen type is not its paper type —
 * the prayer view at /share/<id> sizes itself to the device and lets the
 * reader enlarge it, but its printout is still the author's booklet. Left
 * unset, print is set in the same size as the screen.
 */
/** As the psalter book prints a score: red initial and mode, its own staff size, «Ant. 1» over the mode. */
export interface BookScore { rubricColor: string; fontFamily?: string; staffSize: number; label?: string; showMode: boolean }

export function GabcRenderer({ gabc, baseFontSize = 12, printBaseFontSize, book, onSections }: {
  gabc: string;
  baseFontSize?: number;
  printBaseFontSize?: number;
  book?: BookScore;
  /** Told, once the score is drawn, how far down each of its sections begins (a ℣, a hymn's stanza), the first at 0. */
  onSections?: (tops: number[]) => void;
}) {
  const onSectionsRef = React.useRef(onSections);
  React.useEffect(() => { onSectionsRef.current = onSections; });
  const { rubricColor, fontFamily, staffSize, label, showMode } = book ?? {} as Partial<BookScore>;
  const asSpelled = !book;
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!containerRef.current || typeof window === 'undefined' || !gabc) return;

    const container = containerRef.current;

    // Extract annotation(s) from GABC headers (before %%) for Exsurge.
    // GABC files may contain multiple annotation: lines for two-line annotations
    // (e.g. "annotation: Ant;" + "annotation: 8." → "Ant.\n8.")
    let annotation = '';
    const headerSep = gabc.indexOf('%%');
    if (headerSep !== -1) {
      const headers = gabc.slice(0, headerSep);
      const annLines: string[] = [];
      for (const m of headers.matchAll(/annotation:\s*([^;\n]+);/g)) {
        annLines.push(m[1].trim());
      }
      annotation = annLines.join('\n');
    }
    let below = '';
    if (rubricColor) {
      // One line, as the book has it; a star in it («2*a») is not the mark for bold.
      annotation = showMode ? annotation.split('\n').pop()!.replace(/^([VR])\/\.?$/, (_, l) => (l === 'V' ? '℣.' : '℟.')).replace(/\*/g, '∗') : '';
      if (label) { below = annotation; annotation = label; }
    }

    // Put right as for the PDF. The Psalm Tone Creator's lines, the only ones without a book, keep their letters.
    let safeGabc = scoreForScreen(gabc, asSpelled);
    // The initial is the first letter alone: «VErbum» is «V» and «erbum», as Gregorio sets it.
    if (rubricColor) safeGabc = safeGabc.replace(/^(\s*\([cf]b?[1-4]\)\s*\p{Lu})(\p{Lu}+)/u, (_, first: string, rest: string) => first + rest.toLowerCase())
      .replace(/([℣℟])\.?/g, '$1. ');

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    let renderVersion = 0;
    let active = true;
    // Which layout the container currently holds. Print media changes the
    // printable width, which the ResizeObserver below would otherwise answer
    // with a screen layout — landing on the very page the browser is about to
    // snapshot, in the reader's type rather than the author's.
    let mode: 'screen' | 'print' = 'screen';

    // Print lays out synchronously, in the author's point size: the browser
    // takes its snapshot without waiting, and the paper is the paper.
    const renderScore = (forMode: 'screen' | 'print' = 'screen'): Promise<void> => new Promise(resolve => {
      mode = forMode;
      const synchronous = forMode === 'print';
      const lyricPointSize = forMode === 'print' ? printBaseFontSize ?? baseFontSize : baseFontSize;
      const attempt = () => {
        if (!active) { resolve(); return; }
        const exsurge = (window as any).exsurge;
        if (!exsurge) {
          fallbackTimer = setTimeout(attempt, 200);
          return;
        }
        const version = ++renderVersion;
        try {
          patchExsurgeDropCap(exsurge);
          const ctxt = new exsurge.ChantContext();
          // The page's own face, by the name it is loaded under: words measured in another ran into each other.
          const face = getComputedStyle(container).fontFamily.replace(/"/g, "'");
          ctxt.lyricTextFont = ctxt.dropCapTextFont = ctxt.annotationTextFont = face;
          if (rubricColor) ctxt.rubricColor = ctxt.dropCapTextColor = ctxt.annotationTextColor = rubricColor;

          // Every size in a ChantContext is independent of every other: the
          // lyric size carries neither the staff, nor the neumes, nor the drop
          // cap, nor the annotation with it. Setting only lyricTextSize grew
          // the words and left the chant they belong to at Exsurge's default,
          // so the whole context is scaled by one ratio — the size asked for
          // over Exsurge's own 16-unit default, which corresponds visually to
          // the editor's default 12pt text.
          const sizeRatio = lyricPointSize / 12;
          ctxt.lyricTextSize *= sizeRatio;
          ctxt.dropCapTextSize *= sizeRatio;
          ctxt.annotationTextSize *= sizeRatio;
          // The hyphen and the word spacing derived from it were measured in
          // the constructor, at the size we have just left behind. Text width
          // is linear in font size, so the same ratio corrects them.
          ctxt.hyphenWidth *= sizeRatio;
          ctxt.minLyricWordSpacing *= sizeRatio;

          // Condense the notation itself without shrinking the lyrics. Scaling
          // the completed SVG made both too small; these are the geometry values
          // Exsurge uses for glyph width, staff height, and inter-neume spacing,
          // and the line weights that must stay in proportion to them.
          const chantScale = staffSize ? BOOK_STAFF * staffSize * (forMode === 'print' ? 1 : baseFontSize / (printBaseFontSize ?? baseFontSize)) : 0.88 * sizeRatio;
          if (staffSize) ctxt.dropCapTextSize = BOOK_INITIAL * chantScale;
          ctxt.glyphScaling *= chantScale;
          ctxt.staffInterval *= chantScale;
          ctxt.intraNeumeSpacing *= chantScale;
          ctxt.staffLineWeight *= chantScale;
          ctxt.neumeLineWeight *= chantScale;
          ctxt.dividerLineWeight *= chantScale;
          ctxt.episemaLineWeight *= chantScale;
          if (staffSize) {
            // The PDF's proportions: a note fills most of the space between two staff lines, and the lines are thin.
            // Exsurge's own staff is a quarter taller for the same notes.
            const noteWidth = ctxt.glyphPunctumWidth * ctxt.glyphScaling;
            ctxt.staffInterval = 0.8 * noteWidth;
            ctxt.intraNeumeSpacing = noteWidth / 2;
            ctxt.staffLineWeight = ctxt.neumeLineWeight = ctxt.dividerLineWeight = ctxt.episemaLineWeight = Math.max(0.7, noteWidth / 10);
          }

          let width = container.clientWidth || 600;
          if (width < 200) width = 600;
          const layoutWidth = width;

          const newScore = () => {
            const made = new exsurge.ChantScore(ctxt, exsurge.Gabc.createMappingsFromSource(ctxt, safeGabc), true);
            // Set annotation on the score object (not ctxt) — this is the correct exsurge API.
            // The annotation (e.g. "8." or "Ant. 1") renders above the first staff line.
            if (annotation) made.annotation = new exsurge.Annotation(ctxt, annotation);
            return made;
          };
          let score = newScore();

          const finish = () => {
            score.layoutChantLines(ctxt, layoutWidth, function () {
              if (!active || version !== renderVersion) { resolve(); return; }
              // The syllables stand closer where that saves a staff, as in the printed book.
              if (staffSize && score.lines.length > 1 && score.notations[score.notations.length - 1].bounds.right() < 0.4 * layoutWidth) {
                const roomy = score;
                ctxt.syllableSpacing = 2.4;
                score = newScore();
                score.performLayout(ctxt);
                score.layoutChantLines(ctxt, layoutWidth);
                if (score.lines.length >= roomy.lines.length) score = roomy;
              }
              positionGabcAnnotation(score, ctxt);
              const defs = Object.keys(ctxt.defs).map(key => ctxt.defs[key]).join('');
              const gap = ctxt.staffInterval * 1.5;
              let top = 0;
              // An SVG is atomic to the browser paginator. One SVG per staff
              // line gives it real break opportunities without ever cutting
              // through notes, lyrics, a custos, or a clef.
              container.innerHTML = score.lines.map((line: any, index: number) => {
                const height = line.bounds.height + gap;
                const svg = `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" xmlns:xlink="http://www.w3.org/1999/xlink" class="ChantScore gabc-line"${index === 0 ? ' style="overflow:visible"' : ''} width="${layoutWidth}" height="${height}" viewBox="0 ${top} ${layoutWidth} ${height}"><defs>${defs}</defs>${line.createSvgFragment(ctxt)}</svg>`;
                top += height;
                return svg;
              }).join('');
              // Exsurge's own rules for these are black.
              if (rubricColor) container.querySelectorAll<SVGTextElement>('text.dropCap, text.annotation').forEach(el => {
                el.style.fill = rubricColor;
                if (!el.childElementCount || el.classList.contains('annotation')) el.textContent = (el.textContent ?? '').replace(/∗/g, '*');
                el.style.fontFamily = face;
                el.style.fontSize = `${el.classList.contains('dropCap') ? ctxt.dropCapTextSize : ctxt.annotationTextSize}px`;
              });
              // The directions among the words are not sung («T.P. †»): in red, as the PDF prints them.
              if (rubricColor) container.querySelectorAll<SVGTSpanElement>('text.lyric > tspan').forEach(span => {
                const parts = partedAtDirections(span.textContent ?? '');
                if (parts.length < 2) return;
                parts.forEach((part, i) => {
                  if (!part) return;
                  const piece = span.cloneNode(false) as SVGTSpanElement;
                  piece.textContent = part;
                  if (i % 2) piece.setAttribute('fill', rubricColor);
                  span.before(piece);
                });
                span.remove();
              });
              const mode = below && container.querySelector<SVGTextElement>('text.annotation');
              if (mode) {
                // «Ant. 1» moves up a line and the mode takes its place.
                const y = Number(mode.getAttribute('y')) || 0;
                const under = mode.cloneNode(false) as SVGTextElement;
                under.textContent = below.replace(/∗/g, '*');
                mode.setAttribute('y', String(y - ctxt.annotationTextSize));
                mode.after(under);
              }
              // The picture reaches to the top of what is drawn in it: a label above its edge was printed on the page before.
              const first = container.querySelector<SVGSVGElement>('svg.gabc-line');
              const over = first && annotation ? Math.min(0, first.getBBox().y) : 0;
              if (first && over) {
                const height = Number(first.getAttribute('height')) - over;
                first.setAttribute('height', String(height));
                first.setAttribute('viewBox', `0 ${over} ${layoutWidth} ${height}`);
              }
              if (onSectionsRef.current) {
                const staves = [...container.querySelectorAll<SVGSVGElement>('svg.gabc-line')];
                const words = staves.flatMap((svg, staff) => {
                  const { left, width: wide } = svg.getBoundingClientRect();
                  return [...svg.querySelectorAll('text.lyric')].map(el => (
                    { text: el.textContent ?? '', staff, along: wide ? (el.getBoundingClientRect().left - left) / wide : 0 }));
                });
                onSectionsRef.current(sectionTops(words, staves.map(svg => Number(svg.getAttribute('height')))));
              }
              container.dataset.gabcReady = 'true';
              resolve();
            });
          };

          container.dataset.gabcReady = 'false';
          if (synchronous) {
            score.performLayout(ctxt);
            finish();
          } else {
            score.performLayoutAsync(ctxt, finish);
          }
        } catch (e) {
          console.warn('Could not render GABC:', e);
          container.innerHTML =
            '<div class="text-xs text-red-500 bg-red-50 p-2 rounded border border-red-200">Could not render GABC score. Check syntax.</div>';
          container.dataset.gabcReady = 'error';
          resolve();
        }
      };
      attempt();
    });

    void (document.fonts?.ready ?? Promise.resolve()).then(() => { if (active) void renderScore(); });

    let lastWidth = 0;
    const resizeObserver = new ResizeObserver(entries => {
      if (entries.length === 0) return;
      if (mode === 'print') return;
      const currentWidth = entries[0].contentRect.width;
      if (currentWidth && Math.abs(currentWidth - lastWidth) > 2) {
        lastWidth = currentWidth;
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => void renderScore(), 100);
      }
    });
    resizeObserver.observe(container);

    const preparePrint = (event: Event) => {
      clearTimeout(timeoutId);
      (event as CustomEvent<PrintPreparation>).detail.tasks.push(renderScore('print'));
    };
    // beforeprint runs after print styles establish the printable width in the
    // browsers we support. Synchronous Exsurge layout finishes before the
    // browser takes its print snapshot.
    const beforePrint = () => { clearTimeout(timeoutId); void renderScore('print'); };
    const afterPrint = () => { lastWidth = 0; void renderScore(); };
    window.addEventListener(PREPARE_PRINT_EVENT, preparePrint);
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);

    return () => {
      active = false;
      clearTimeout(timeoutId);
      clearTimeout(fallbackTimer);
      resizeObserver.disconnect();
      window.removeEventListener(PREPARE_PRINT_EVENT, preparePrint);
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
    };
  }, [gabc, baseFontSize, printBaseFontSize, rubricColor, fontFamily, staffSize, label, showMode, asSpelled]);

  return <div ref={containerRef} className="gabc-container w-full" />;
}
