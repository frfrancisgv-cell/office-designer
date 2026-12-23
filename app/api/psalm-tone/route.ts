import { NextRequest, NextResponse } from 'next/server';
import { PSALM_TONES } from '@/lib/psalm-tones/tone-data';
import { pointPsalm, NO_FORMULA_PREFIX } from '@/lib/psalm-tones/psalm-tone-engine';
import { applyPsalmTone, gabcWithoutIntonation } from '@/lib/psalm-tones/psalmtone-wrapper';
import { philipThomasToneFromMode, pointEnglishPhilipThomas } from '@/lib/psalm-tones/philip-thomas/point-text';
import { firstVerseTexts } from '@/lib/psalm-tones/first-verse';
import { stripPointing } from '@/lib/psalm-tones/strip';

/**
 * POST /api/psalm-tone
 *
 * The tone catalogue itself is not served here: the client imports
 * getToneNames/getVariants/getPresetGabc straight from lib/psalm-tones/tone-data.
 *
 * Body (JSON):
 *   { action: 'point', text: string, tone: string, variant: string, lang?: 'en'|'la', solemn?: boolean, verses?: 2, intoneEach?: boolean }
 *     → point psalm text using the tone engine; returns { result: string } (HTML)
 *   { action: 'philip-thomas', text: string, tone: string }
 *     → an English psalm in Br. Philip-Thomas's tone for that mode; { result: string } (HTML)
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: Record<string, string | boolean>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { action } = body;

  if (action === 'philip-thomas') {
    const tone = philipThomasToneFromMode(String(body.tone ?? ''));
    if (!body.text || !tone) return NextResponse.json({ error: 'text and a mode Br. Philip-Thomas has a tone for are required' }, { status: 400 });
    return NextResponse.json({ result: pointEnglishPhilipThomas(String(body.text), tone) });
  }

  if (action === 'point') {
    const { text, tone, variant = '', customMediant, customTermination, lang = 'en', solemn } = body as Record<string, string | boolean>;
    if (!text || (!tone && !customMediant && !customTermination)) {
      return NextResponse.json({ error: 'text and either tone or custom GABC formulas are required' }, { status: 400 });
    }
    try {
      const pointed = pointPsalm({
        text: String(text),
        tone: tone ? String(tone) : undefined,
        variant: String(variant),
        customMediant: customMediant ? String(customMediant) : undefined,
        customTermination: customTermination ? String(customTermination) : undefined,
        lang: (lang === 'la' ? 'la' : 'en'),
        solemn: Boolean(solemn),
      });

      // Generate GABC for the first verse, or first two, each perhaps printed over
      // more than one line: iBreviary breaks every verse after its `*`.
      let gabcScore = '';
      // English comes without marks: where its halves divide is what was pointed.
      const verses = firstVerseTexts(/[*†]/.test(String(text)) ? String(text) : stripPointing(pointed), Number(body.verses) === 2 ? 2 : 1);

      if (verses.length) {
        try {
          const spec = tone ? PSALM_TONES[String(tone)] : undefined;
          let med = customMediant ? String(customMediant) : '';
          let term = customTermination ? String(customTermination) : '';
          
          if (!med && !term && spec) {
            med = (Boolean(solemn) && spec.solemn) ? spec.solemn : spec.mediant;
            term = spec.terminations ? (spec.terminations[String(variant)] || Object.values(spec.terminations)[0] || spec.mediant) : (spec.termination || spec.mediant);
          }
          
          const clef = spec?.clef || 'c4';
          const textLanguage = lang === 'la' ? 'la' : 'en';

          // The first verse always carries the intonation. When the first half is too short to hold
          // the whole formula, psalmtone.js drops the intonation unless it is
          // told to keep it (`favor.intonation`, psalmtone.js:1006) — so
          // "Magníficat", four syllables, came out as Ma(h)gní(g)fi(h)cat(h.)
          // starting flat on the tenor instead of Ma(f)gní(gh)fi(h)cat(h.).
          const favor = 'intonation';

          const engraved = verses.map((verse, index) => {
            // After the first verse a psalm begins on the tenor; a Gospel canticle has its intonation at every verse.
            const intoned = index === 0 || body.intoneEach === true;
            const opening = intoned ? med : gabcWithoutIntonation(med, clef);
            // Split the text into mediant and termination halves based on `*`
            const [half, ending] = verse.split('*').map(part => part.trim());
            const gabc1 = applyPsalmTone({ text: half, gabc: opening, clef, useBoldItalic: false, lang: textLanguage, ...(intoned ? { favor } : {}) });
            if (!ending) return gabc1 || '';
            const gabc2 = applyPsalmTone({ text: ending, gabc: term, clef, useBoldItalic: false, lang: textLanguage });
            return gabc1 && gabc2 ? `${gabc1} *(:) ${gabc2}` : '';
          });
          if (engraved.every(Boolean)) gabcScore = `(${clef}) ${engraved.join(' (::) ')}`;
        } catch (err) {
          console.warn('[psalm-tone] Failed to generate first verse GABC:', err);
        }
      }

      return NextResponse.json({ result: pointed, gabcScore });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // A tone with no formula is a bad request, not a server fault.
      if (message.startsWith(NO_FORMULA_PREFIX)) {
        console.warn('[psalm-tone]', message);
        return NextResponse.json({ error: message }, { status: 400 });
      }
      console.error('[psalm-tone] pointPsalm error:', e);
      return NextResponse.json({ error: 'Pointing failed: ' + message }, { status: 500 });
    }
  }

  return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
}
