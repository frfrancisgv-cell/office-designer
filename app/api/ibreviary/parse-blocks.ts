import * as cheerio from 'cheerio';
import type { Block } from '@/lib/types';
import { stripVerseNumbers } from '@/lib/psalm-tones/verse-numbers';
import { isPsalmPrayerLabel } from '@/lib/user-preferences';

const generateId = () => Math.random().toString(36).substring(2, 11);

/**
 * Rubrics that offer an alternative to the office we always say.
 *
 * Psalm 94/95 is the only invitatory psalm this app prints, and the
 * Invitatory is always said, so iBreviary's "or you could…" scaffolding is
 * noise. The same regex already classified these as rubric further down; here
 * it drops them instead.
 */
const OPTION_RUBRIC = /^The Invitatory is said when/i;

/**
 * The rubric that introduces the opening used *instead* of the Invitatory.
 * Everything after it, to the end of its paragraph, is that alternative:
 * "God, come to my assistance" and the Glory Be that follows it.
 */
const INVITATORY_ALTERNATIVE = /^If the Invitatory is not said/i;

/**
 * The alternative opening itself, matched on its own words.
 *
 * The Latin page needs this: it prints the same alternative but puts its
 * rubric *after* it — "Omnia supra dicta omituntur, quando Invitatorium
 * immediate præcedit" — so there is no introducing rubric to key on. Matching
 * the versicle starts the same drop, and the trailing rubric falls inside it.
 */
const ALTERNATIVE_OPENING = /come to my assistance|adiut[oó]rium meum/i;

/**
 * Headings that iBreviary sometimes runs together with the citation that
 * follows them — "READINGJames 1:19-22", "LECTIO BREVISCant 8, 7".
 *
 * Sorted longest first, and that ordering is load-bearing: a Latin heading
 * must match its own word rather than the shorter English or Italian one it
 * happens to begin with. 'HYMNUS' has to be tried before 'HYMN', or the Latin
 * hymn is headed "HYMN" with a stray rubric "US" beside it.
 */
const SECTION_KEYWORDS = [
  'READING', 'RESPONSORY', 'PSALMODY', 'HYMN',
  'GOSPEL CANTICLE', 'BENEDICTUS', 'MAGNIFICAT',
  'INTERCESSIONS', 'INTRODUCTION', 'INVITATORY', 'BLESSING',
  // Italian
  'LETTURA', 'RESPONSORIO', 'SALMODIA', 'INNO',
  'CANTICO DEL VANGELO', 'CANTICO EVANGELICO',
  'INTERCESSIONI', 'INVITATORIO', 'ORAZIONE',
  // Latin
  'AD INVITATORIUM', 'HYMNUS', 'PSALMODIA', 'LECTIO BREVIS', 'LECTIO',
  'RESPONSORIUM BREVE', 'RESPONSORIUM', 'CANTICUM EVANGELICUM', 'CANTICUM',
  'PRECES', 'PATER NOSTER', 'ORATIO', 'CONCLUSIO',
].sort((a, b) => b.length - a.length);

/**
 * The line that names a psalm or canticle, in either language: "Psalm 92",
 * "Psalmus 91 (92)", "Canticle: Deuteronomy 32:1-12", "Canticum Deut 32,
 * 1-12". It titles the text that follows and is a rubric, not part of it.
 */
const PSALM_TITLE = /^(?:Psalm |Psalmus |Canticle[: ]|Canticum |I{1,3}V?\s*$|IV\s*$|\d+:\d)/i;

/**
 * A scripture citation standing alone, as the reading's reference or the
 * antiphon-source line under a psalm title.
 *
 * The book abbreviation must be followed by a number, and that is the whole
 * point of this being separate: matching a bare "Ex " turned the second
 * strophe of Psalm 8 — "Ex ore infántium et lactántium…" — into a rubric on
 * every Latin Lauds that prays it.
 */
const SCRIPTURE_CITATION =
  /^(?:Luke|Lc|Col|Eph|Phil|Rev|Ap|Dan|Is|Jer|Hab|Ez|Ex|Deut|Sam|Chr|Tob|Jud|Wis|Sir|Hebr?|Cant)\s+\d/i;

/**
 * A major section heading — HYMN, PSALMODY, READING — which both opens its
 * section and ends whatever the previous rubric was governing.
 *
 * iBreviary marks them with `capolettera_piccolo`, or occasionally
 * `titoletto`, and this used to be a substring test against the raw HTML:
 * `class="capolettera_piccolo"`, closing quote and all. A heading carrying a
 * second class therefore matched nothing — and iBreviary writes one now and
 * then, the PSALMODY of Lauds on 9 September 2026 being
 * `class="capolettera_piccolo rubrica"`. The section then never changed, and
 * the whole psalmody stayed inside the HYMN the heading before it had opened:
 * the PSALMODY label, the three psalm titles and the three psalms themselves
 * all came through typed `hymn`, so none of them could be pointed and every
 * one of them was given the hymn's chant.
 *
 * Read as a class rather than as an attribute, the order and the company it
 * keeps stop mattering.
 */
function isSectionHeading(part$: cheerio.CheerioAPI): boolean {
  return part$('.capolettera_piccolo, .titoletto').length > 0;
}

/**
 * A versicle: a line, then its response, introduced by an em dash in English
 * and by the response sign in Latin.
 *
 * "Lord, + open my lips. / — And my mouth will proclaim your praise." reaches
 * the parser inside the INVITATORY section, where everything else is psalm
 * text, so it was typed `psalm` — offered for psalm-tone pointing, and merged
 * into Psalm 95. No verse of Psalm 94/95 opens on either mark.
 */
const VERSICLE = /^\s*(?:[—–]\s|℟)/m;

/**
 * Is this part a rubric wearing a word of the office inside it?
 *
 * Requiring the rubrica spans to be the *whole* of the part missed the one
 * that introduces the New Testament canticle of Vespers — "The following
 * canticle is said with the Alleluia when Evening Prayer is sung…", the Latin
 * "Sequens canticum dicitur cum Allelúia…" — because the Alleluia it speaks
 * of is set outside the span, in the type of the text it is quoting. So the
 * instruction came through as a verse and, being a verse next to a verse, the
 * whole canticle was merged into it: every English Vespers whose canticle
 * takes the Alleluia opened on a sentence of rubric.
 *
 * Measured across Lauds and Vespers in both languages, the instruction
 * rubrics are 88% and 90% rubrica, and nothing that is genuinely psalmody
 * reaches 71% — a verse carries a rubrica span only for its `*` and `†`.
 */
function isMostlyRubrica(part$: cheerio.CheerioAPI): boolean {
  const all = part$.text().replace(/\s+/g, '').length;
  if (!all) return false;
  const rubrica = part$('.rubrica').text().replace(/\s+/g, '').length;
  return rubrica / all >= 0.75;
}

/**
 * The sentence of commentary that stands between a psalm's title and its
 * first verse, set whole in italic: "Sing in praise of Christ's redeeming
 * work (Saint Athanasius)", "How often I have longed to gather your children
 * (Matthew 23:37)".
 *
 * Most of them name the Father or the book they come from, and those were
 * already caught by the italic-and-a-parenthesis rule further down. A few
 * carry no attribution at all — Psalm 63's "Whoever has left the darkness of
 * sin yearns for God", the Latin "Ad Deum vigilat, qui opera noctis reicit" —
 * and those came through as verses, so the psalm they introduce opened on a
 * line of commentary and sang it to the tone. Measured over 84 offices, no
 * verse of any psalm or canticle is set in italic at all.
 */
function isMostlyItalic(part$: cheerio.CheerioAPI): boolean {
  const all = part$.text().replace(/\s+/g, '').length;
  if (!all) return false;
  return part$('em, i').text().replace(/\s+/g, '').length / all >= 0.9;
}

/**
 * An instruction that opens in red: "*At the end of the canticle the* Glory to
 * the Father *is not said.*"
 *
 * `isMostlyRubrica` cannot see this one. The words it quotes are set outside
 * the rubrica spans, in the type of the text it is speaking about, and they
 * are a third of the sentence — so the rubric measures 68% red and the
 * threshold is 75%. Lowering it would be guessing; what tells this apart from
 * a verse is that it *opens* on red words, where a verse's only red is the
 * `*` and `+` inside it. The canticle of Daniel ends with this rubric, and
 * without it the sentence was sung as the canticle's last line.
 */
function opensOnSpokenRubric(part: string): boolean {
  const opening = part.trim().match(/^<span[^>]*class="rubrica"[^>]*>([\s\S]*?)<\/span>/i);
  return !!opening && /\p{L}{2,}/u.test(cheerio.load(opening[1]).text());
}

/**
 * Keep paragraph breaks inside a red rubric from cutting its span in half.
 *
 * iBreviary normally places a psalm's title and commentary in one `rubrica`
 * span. Psalm 119 titles are an exception: they can contain a double `<br>`
 * between the strophe name and "A meditation on God's law". Splitting the
 * outer paragraph there leaves an unmatched closing `</span>`, so the
 * commentary is parsed as a short, unnumbered psalm before the real verses.
 * A line break still preserves the title's readable layout while allowing
 * the complete span to be classified as the one rubric it is.
 */
function preserveRubricSpans(html: string): string {
  return html.replace(
    /<span\b[^>]*class=["'][^"']*rubrica[^"']*["'][^>]*>[\s\S]*?<\/span>/gi,
    span => span.replace(/(?:<br\b[^>]*>\s*){2,}/gi, '<br>'),
  );
}

type DaytimeHour = 'terce' | 'sext' | 'none';

const DAYTIME_LABELS: Record<DaytimeHour, RegExp> = {
  terce: /^(?:AT\s+)?MIDMORNING(?:\s*\[TERCE\])?|^AD TERTIAM$|^TERCE$|^ORA TERZA$/i,
  sext: /^(?:AT\s+)?MIDDAY(?:\s*\[SEXT\])?|^AD SEXTAM$|^SEXT$|^ORA SESTA$/i,
  none: /^(?:AT\s+)?MIDAFTERNOON(?:\s*\[NONE\])?|^AD NONAM$|^NONE$|^ORA NONA$/i,
};

function daytimeHourForLabel(text: string): DaytimeHour | null {
  const label = text.replace(/\s+/g, ' ').trim();
  for (const hour of ['terce', 'sext', 'none'] as const) {
    if (DAYTIME_LABELS[hour].test(label)) return hour;
  }
  return null;
}

/**
 * iBreviary serves Terce, Sext, and None as one page: a common introduction
 * and psalmody, three alternative hymns, then three separate reading/prayer
 * conclusions. The editor asks for one office, so prune the other two before
 * parsing. Keeping the combined page made every comparison report all three
 * readings and all six hymns in each individual hour.
 */
export function selectDaytimeOffice($: cheerio.CheerioAPI, hour: DaytimeHour): void {
  const inner = $('#contenuto .inner');

  // Keep only the selected conclusion paragraph. Its first small-cap span is
  // the hour label in every supported language.
  inner.children('p').each((_, element) => {
    const headings = $(element).find('.capolettera_piccolo, .titoletto').toArray();
    const labelledElement = headings.find(node => daytimeHourForLabel($(node).text()) !== null);
    if (!labelledElement) return;
    const labelled = daytimeHourForLabel($(labelledElement).text());
    if (labelled === hour) return;

    // On solemnities iBreviary prints three complete hour paragraphs. The
    // first also carries the common INTRODUCTION before its MIDMORNING label;
    // preserve that prefix when Sext or None was requested.
    const html = $(element).html() || '';
    const markerHtml = $.html(labelledElement);
    const markerAt = markerHtml ? html.indexOf(markerHtml) : -1;
    if (markerAt > 0 && /INTRODUCTION|INTRODUZIONE|adiut[oó]rium/i.test(html.slice(0, markerAt))) {
      $(element).html(html.slice(0, markerAt));
    } else {
      $(element).remove();
    }
  });

  // The three hymns share one paragraph. Retain its introduction/HYMN prefix
  // and exactly the segment beginning at the requested hour marker.
  inner.children('p').each((_, element) => {
    const html = $(element).html() || '';
    if (!/HYMN|HYMNUS|INNO/i.test(html)) return;

    const marker = /<span\b[^>]*class=["'][^"']*rubrica[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi;
    const matches = [...html.matchAll(marker)]
      .map(match => ({
        index: match.index ?? 0,
        hour: daytimeHourForLabel(cheerio.load(match[1]).text()),
      }))
      .filter((match): match is { index: number; hour: DaytimeHour } => match.hour !== null);
    if (matches.length < 3) return;

    const selected = matches.findIndex(match => match.hour === hour);
    if (selected < 0) return;
    const start = matches[selected].index;
    const end = matches[selected + 1]?.index ?? html.length;
    $(element).html(html.slice(0, matches[0].index) + html.slice(start, end));
  });
}

export function parseBlocks(
  $: cheerio.CheerioAPI,
  dateText: string,
  displayName: string,
  serviceTitle: string
): Block[] {
  const parsedBlocks: Block[] = [];
  let stopParsing = false;
  let currentSection = 'NONE';
  let currentAntNum = 0;
  let nextIsPsalmPrayer = false;
  // Track which gospel canticle we're currently in so psalm blocks get psalmNumber set
  let currentCanticleName: string | null = null;
  
  $('#contenuto .inner').children().each((_, el) => {
    if (stopParsing) return false;
    const tagName = el.tagName.toLowerCase();
    if (tagName === 'h1' || tagName === 'h2') {
       // handled globally usually
    } else {
       let elHtml = preserveRubricSpans($(el).html() || '');
       // Split only on double (or more) <br> — paragraph/stanza boundaries.
       // Single <br> within a stanza (verse half) is preserved and converted to \n inside the block.
       // Attributes on the break are legitimate HTML too: Sunday Lauds can
       // write `<br class="rubrica">` between an antiphon and Psalm 118.
       const parts = elHtml.split(/(?:<br\b[^>]*>\s*){2,}/gi);
       // Scoped to this element, so the alternative opening can only swallow
       // the rest of its own paragraph — never the hymn that follows it.
       let droppingInvitatoryAlternative = false;
       for (const part of parts) {
          const part$ = cheerio.load(part);
          const rawText = part$.text().trim();
          if (!rawText) continue;
          
          if (rawText.includes('*****') || rawText.includes('DONATE') || rawText.includes('SUBSCRIBE')) {
             stopParsing = true;
             break;
          }

          // Everything from "If the Invitatory is not said" to the end of the
          // paragraph is the opening we never use. A section heading ends it
          // early, in case iBreviary ever reorders the page.
          if (droppingInvitatoryAlternative) {
             if (!isSectionHeading(part$)) continue;
             droppingInvitatoryAlternative = false;
          }

          // A part that is nothing but a link is navigation: "Go to the
          // Hymn", and the "Psalm 24 / 67 / 100" that offer the other
          // invitatory psalms. Nothing legitimate on the page is a bare link.
          const linkText = part$('a').text().trim();
          if (linkText && linkText === rawText) continue;

          if (currentSection === 'INVITATORY' && OPTION_RUBRIC.test(rawText)) continue;
          if (currentSection === 'INVITATORY'
              && (INVITATORY_ALTERNATIVE.test(rawText) || ALTERNATIVE_OPENING.test(rawText))) {
             droppingInvitatoryAlternative = true;
             continue;
          }

          if (part.includes('class="sezione"')) {
            // sezione = date/service line — treat as a subheading (label row)
            parsedBlocks.push({ id: generateId(), type: 'subheading', content: rawText });
          } else if (part.includes('class="sottotitolo"') || part.includes('class="subtitle"')) {
            // Psalm/canticle subtitle (e.g. "God stands by us in dangers") — always rubric.
            // Also detect canticle name here (e.g. iBreviary subtitle says "Magnificat" after
            // a generic "GOSPEL CANTICLE" heading).
            if (currentSection === 'CANTICLE' && !currentCanticleName) {
              const upSub = rawText.toUpperCase();
              if (upSub.includes('MAGNIFICAT') || upSub.includes('MARY')) currentCanticleName = 'Magnificat';
              else if (upSub.includes('BENEDICTUS') || upSub.includes('ZECHARIAH')) currentCanticleName = 'Benedictus';
              else if (upSub.includes('NUNC DIMITTIS') || upSub.includes('NUNC DIMITIS') || upSub.includes('SIMEON')) currentCanticleName = 'Nunc dimittis';
            }
            parsedBlocks.push({ id: generateId(), type: 'rubric', content: rawText });
          } else if (isSectionHeading(part$)) {
            // Major liturgical section heading (HYMN, PSALMODY, READING, etc.)
            // Handles English, Latin, and Italian iBreviary headings.
            nextIsPsalmPrayer = false;
            const up = rawText.toUpperCase();
            if (up.includes('PSALMODY') || up.includes('SALMODIA')) currentSection = 'PSALMODY';
            // The Latin heading is "AD INVITATORIUM", which matches neither the
            // English nor the Italian word, so a Latin office never entered
            // this section at all: its invitatory antiphon was typed
            // `antiphon`, the keep-first-and-last rule never ran, and the
            // psalm came through in several blocks instead of one. Matched on
            // its own word rather than by shortening the Italian one, so the
            // heading block still prints whatever the page wrote.
            else if (up.includes('INVITATORY') || up.includes('INVITATORIO')
                     || up.includes('INVITATORIUM')) currentSection = 'INVITATORY';
            else if (up.includes('READING') || up.includes('LETTURA') || up.includes('LECTIO')) currentSection = 'READING';
            else if (up.includes('RESPONSORY') || up.includes('RESPONSORIO') || up.includes('RESPONSORIUM')) currentSection = 'RESPONSORY';
            else if (up.includes('CANTICLE') || up.includes('GOSPEL') || up.includes('MAGNIFICAT') || up.includes('BENEDICTUS') || up.includes('CANTICO') || up.includes('CANTICUM')) {
              currentSection = 'CANTICLE';
              // Detect which gospel canticle this is for psalmNumber stamping
              if (up.includes('MAGNIFICAT') || up.includes('MARY')) currentCanticleName = 'Magnificat';
              else if (up.includes('BENEDICTUS') || up.includes('ZECHARIAH')) currentCanticleName = 'Benedictus';
              else if (up.includes('NUNC') || up.includes('SIMEON')) currentCanticleName = 'Nunc dimittis';
              // else keep previous canticleName or null
            }
            else if (up.includes('HYMN') || up.includes('INNO') || up.includes('HYMNUS')) currentSection = 'HYMN';
            else if (up.includes('INTERCESSIONS') || up.includes('INTERCESSIONI') || up.includes('PRECES')) currentSection = 'INTERCESSIONS';
            else if (up.includes('CONCLUDING') || up.includes("LORD'S PRAYER") || up.includes('BLESSING') || up.includes('ORAZIONE') || up.includes('CONCLUSIO')) currentSection = 'CONCLUSION';
            else if (up.includes('INTRODUCTION') || up.includes('INTRODUZIONE')) currentSection = 'INTRODUCTION';
            else if (daytimeHourForLabel(rawText.split(/HYMN|HYMNUS|INNO|READING|LECTIO/i)[0])) {
              currentSection = /HYMN|HYMNUS|INNO/i.test(rawText) ? 'HYMN' : 'DAYTIME';
            }

            // Split "READINGJames 1:19-22" → heading + citation rubric (no
            // duplicate push). The longest keyword wins, which is what keeps a
            // heading in its own language: "HYMNUS" was matching 'HYMN' and
            // coming out as a heading "HYMN" followed by a rubric "US", and
            // "LECTIO BREVISCant 8, 7" had no Latin keyword to cut at.
            const matchedKw = SECTION_KEYWORDS.find(kw => rawText.toUpperCase().startsWith(kw));
            if (matchedKw && rawText.length > matchedKw.length + 1) {
              parsedBlocks.push({ id: generateId(), type: 'heading', content: rawText.slice(0, matchedKw.length).trim() });
              parsedBlocks.push({ id: generateId(), type: 'rubric', content: rawText.slice(matchedKw.length).trim() });
            } else {
              parsedBlocks.push({ id: generateId(), type: 'heading', content: rawText });
            }
          } else if (part.includes('class="ritornello"') || part.includes('class="versetto"') || part.includes('class="refrain"')) {
            // Responsory-specific elements — always text
            const cleanHtml2 = part.replace(/<br\b[^>]*>/gi, '\n');
            const rt = cheerio.load(cleanHtml2).text().trim();
            if (rt) parsedBlocks.push({ id: generateId(), type: 'text', content: rt });
          } else if (part.includes('class="antifona"') || rawText.toLowerCase().startsWith('ant.')) {
            nextIsPsalmPrayer = false;
            // Solemnities print each daytime hour as a self-contained block
            // without a PSALMODY small-cap heading. The first antiphon is the
            // unambiguous boundary between its hymn and its psalms.
            if (currentSection === 'HYMN' && /MIDMORNING|MIDDAY|MIDAFTERNOON|TERTIAM|SEXTAM|NONAM/i.test(
              $(el).text(),
            )) currentSection = 'PSALMODY';
            const digitMatch = rawText.match(/^Ant\.?\s*(\d+)/i);
            if (digitMatch) {
              currentAntNum = parseInt(digitMatch[1], 10);
            }
            const antText = rawText.replace(/^Ant\.?\s*\d*\.?\s*/i, '').trim();
            parsedBlocks.push({
              id: generateId(),
              type: currentSection === 'INVITATORY' ? 'invitatory-antiphon' : 'antiphon',
              content: antText || rawText,
              place: currentAntNum > 0 ? currentAntNum.toString() : null
            });
          } else {
            const cleanHtml = part.replace(/<br\b[^>]*>/gi, '\n');
            const clean$ = cheerio.load(cleanHtml);
            const finalText = clean$.text().trim();

            if (currentSection === 'DAYTIME' && /^(?:HYMN(?:US)?|INNO)\b/i.test(finalText)) {
              currentSection = 'HYMN';
              const hymn = finalText.replace(/^(?:HYMN(?:US)?|INNO)\s*/i, '').trim();
              if (hymn) parsedBlocks.push({ id: generateId(), type: 'hymn', content: hymn });
              continue;
            }

            // The same self-contained daytime layout runs READING into a red
            // rubric rather than a small-cap section heading. End psalmody at
            // that rubric so the reading, versicle, and prayer are not typed
            // as additional psalm verses.
            if (currentSection === 'PSALMODY' && /^(?:READING|LECTIO BREVIS|LETTURA)\b/i.test(finalText)) {
              currentSection = 'DAYTIME';
              parsedBlocks.push({ id: generateId(), type: 'rubric', content: finalText });
              continue;
            }

            if (part.includes('class="citazione"')) {
               nextIsPsalmPrayer = isPsalmPrayerLabel(finalText);
               parsedBlocks.push({ id: generateId(), type: 'rubric', content: finalText });
            } else if (/^<em>/i.test(part.trim()) && (finalText.includes('(') || /\d:\d/.test(finalText))) {
               // Scripture citation in italic (psalm intro line)
               parsedBlocks.push({ id: generateId(), type: 'rubric', content: finalText });
            } else if (nextIsPsalmPrayer) {
               nextIsPsalmPrayer = false;
               parsedBlocks.push({ id: generateId(), type: 'psalm-prayer', content: finalText });
            } else if (currentSection === 'HYMN') {
                // Attribution lines (Tune:, Text:, Music:) → rubric, not hymn content
                if (/^(Tune|Text|Music|Mode|Melody|Copyright):/i.test(finalText)) {
                  parsedBlocks.push({ id: generateId(), type: 'rubric', content: finalText });
                } else if (/^(Alternate\s+)?Hymn(us)?$/i.test(finalText) || part.includes('name="alternatehymn"')) {
                  // Skip redundant label blocks and the actual alternate hymn text block
                } else {
                  parsedBlocks.push({ id: generateId(), type: 'hymn', content: finalText });
                }
            } else if (currentSection === 'RESPONSORY') {
               // Responsory text: ritornello (refrain), versetto (versicle), or plain text
               if (finalText) parsedBlocks.push({ id: generateId(), type: 'text', content: finalText });
            } else if (currentSection === 'INVITATORY' && VERSICLE.test(finalText)) {
               // "Lord, open my lips" — a versicle, not a verse of Psalm 95.
               parsedBlocks.push({ id: generateId(), type: 'text', content: finalText });
            } else if (currentSection === 'PSALMODY'
                && parsedBlocks[parsedBlocks.length - 1]?.type === 'antiphon'
                && /\n\s*(?:—|℟|R\.)\s*/.test(finalText)) {
               // The Office of Readings ends its psalmody with a versicle and
               // response before the READINGS heading. iBreviary leaves that
               // pair inside the psalmody wrapper, where it otherwise looks
               // like a fourth, unnumbered psalm to the structural comparator.
               parsedBlocks.push({ id: generateId(), type: 'text', content: finalText });
            } else if (currentSection === 'PSALMODY' || currentSection === 'CANTICLE' || currentSection === 'INVITATORY') {
                // Detect canticle name from any text element if not yet determined
                if (currentSection === 'CANTICLE' && !currentCanticleName) {
                  const upFt = finalText.toUpperCase();
                  if (upFt.includes('MAGNIFICAT') || upFt.includes('MARY')) currentCanticleName = 'Magnificat';
                  else if (upFt.includes('BENEDICTUS') || upFt.includes('ZECHARIAH')) currentCanticleName = 'Benedictus';
                  else if (upFt.includes('NUNC DIMITTIS') || upFt.includes('NUNC DIMITIS') || upFt.includes('SIMEON')) currentCanticleName = 'Nunc dimittis';
                }
                // Psalm/canticle intro lines → rubric (not psalm text)
                 const isPsalmIntro = PSALM_TITLE.test(finalText)
                  || SCRIPTURE_CITATION.test(finalText)
                  // A part that is mostly rubrica span is a rubric, never a
                  // verse. The English rubrics of these sections happen to be
                  // caught by the names above — "Psalm 95", "Psalm Prayer",
                  // "Canticle of Zechariah" — so the class itself was never
                  // consulted; Latin has none of those names, so once the
                  // Latin headings started opening their sections its titles
                  // came through as psalm text and were merged into the psalm
                  // they title. Tested only here, where the alternative is to
                  // typeset a rubric as a verse.
                  || isMostlyRubrica(part$)
                  || isMostlyItalic(part$)
                  || opensOnSpokenRubric(part)
                  || (finalText.length < 80 && /^[A-Z][a-z]+ \d|^\d+[,.]\d/.test(finalText))
                  || /^(The Invitatory is said|The antiphon is repeated|If the Invitatory is not said)/i.test(finalText);
               if (isPsalmIntro) {
                 // "Psalm Prayer" is one of the rubrics this branch catches —
                 // PSALM_TITLE matches its first word — so the paragraph under
                 // it was coming through as another verse of the psalm above:
                 // pointed to that psalm's tone, and untouched by the switch
                 // that is meant to leave psalm prayers out.
                 nextIsPsalmPrayer = isPsalmPrayerLabel(finalText);
                 parsedBlocks.push({ id: generateId(), type: 'rubric', content: finalText });
               } else {
                 const textNoNums = stripVerseNumbers(finalText);
                 // Last-resort: detect canticle from opening verse content
                 if (currentSection === 'CANTICLE' && !currentCanticleName) {
                   const opening = textNoNums.slice(0, 80).toUpperCase();
                   if (opening.includes('MAGNIFICAT') || opening.includes('MY SOUL GLORIFIES') || opening.includes('MY SOUL PROCLAIMS') || opening.includes('MY SOUL MAGNIF')) {
                     currentCanticleName = 'Magnificat';
                   } else if (opening.includes('BENEDICTUS') || opening.includes('BLESSED BE THE LORD') || opening.includes('BLESSED BE GOD')) {
                     currentCanticleName = 'Benedictus';
                   } else if (opening.includes('NUNC') || opening.includes('LORD, NOW') || opening.includes('LORD NOW LET')) {
                     currentCanticleName = 'Nunc dimittis';
                   }
                 }
                 const extra: Partial<Block> = {};
                 if (currentSection === 'CANTICLE' && currentCanticleName) {
                   extra.psalmNumber = currentCanticleName;
                 }
                 parsedBlocks.push({ id: generateId(), type: 'psalm', content: textNoNums, ...extra });
               }
            } else {
               parsedBlocks.push({ id: generateId(), type: 'text', content: finalText });
            }
          }
        }
     }
  });

  const blocks: Block[] = [];
  if (dateText && !dateText.includes('- Menu -')) {
     // Date and liturgical name are metadata labels, not structural headings
     blocks.push({ id: generateId(), type: 'subheading', content: dateText });
     if (displayName) {
         blocks.push({ id: generateId(), type: 'subheading', content: displayName });
     }
     if (serviceTitle) {
         blocks.push({ id: generateId(), type: 'subheading', content: serviceTitle });
     }
  }

  const invAnts = parsedBlocks.filter(b => b.type === 'invitatory-antiphon');
  const firstInvId = invAnts.length > 0 ? invAnts[0].id : null;
  const lastInvId = invAnts.length > 1 ? invAnts[invAnts.length - 1].id : null;

  for (let i = 0; i < parsedBlocks.length; i++) {
     const b = parsedBlocks[i];
     
     if (b.type === 'invitatory-antiphon') {
        if (b.id !== firstInvId && b.id !== lastInvId) {
           continue; // Skip intermediate invitatory antiphons so the psalm verses merge!
        }
     }
     if (blocks.length > 0) {
        const last = blocks[blocks.length - 1];
        // A psalm prayer is printed while the page is still inside PSALMODY,
        // so depending on its HTML wrapper it can initially arrive as either
        // text or psalm. In both cases the immediately preceding label is the
        // authoritative boundary.
        if ((b.type === 'text' || b.type === 'psalm')
            && last.type === 'rubric' && isPsalmPrayerLabel(last.content)) {
           b.type = 'psalm-prayer';
        }
        // If both are psalms, hymns, or text, we can merge them
        if ((b.type === 'psalm' && last.type === 'psalm') ||
            (b.type === 'hymn' && last.type === 'hymn') ||
            (b.type === 'text' && last.type === 'text')) {
           last.content += '\n\n' + b.content;
           continue;
        }
     }
     blocks.push(b);
  }

  // Some solemnities offer an alternate middle complementary psalm. The page
  // prints both in sequence ("Or: Psalm 129"), but an individual rendered
  // office must contain one psalmody, not four psalms. Keep iBreviary's first
  // printed/default choice and remove the optional branch and its instruction.
  for (let i = blocks.length - 1; i >= 0; i--) {
    if (blocks[i].type === 'rubric' && /may be (?:said|used) in place of this psalm/i.test(blocks[i].content)) {
      // On some pages the instruction and the following default psalm title
      // share one rubric span. Remove only the instruction line; deleting the
      // whole block would orphan the default psalm and make the optional
      // Psalm 129 look like the appointed middle psalm.
      const withoutInstruction = blocks[i].content.replace(
        /^\[?Psalm(?:us)?\s+\d+,?\s+below,?\s+may be (?:said|used) in place of this [Pp]salm\]?\s*/i,
        '',
      ).trim();
      if (withoutInstruction) blocks[i].content = withoutInstruction;
      else blocks.splice(i, 1);
      continue;
    }
    if (blocks[i].type !== 'rubric' || !/^Or:\s*(?:\n\s*)?(?:Psalm(?:us)?\s+\d)?/i.test(blocks[i].content)) continue;
    const optionalTitleIsInline = /^Or:\s*\n\s*Psalm(?:us)?\s+\d/i.test(blocks[i].content);
    if (!optionalTitleIsInline
      && (blocks[i + 1]?.type !== 'rubric' || !/^Psalm(?:us)?\s+\d/i.test(blocks[i + 1].content))) continue;
    const nextDefault = blocks.findIndex((block, index) => index > i + 1
      && block.type === 'rubric' && /^Psalm(?:us)?\s+\d/i.test(block.content));
    if (nextDefault > i) blocks.splice(i, nextDefault - i);
  }

  return blocks.filter(b => 
     b.content 
     && !b.content.includes('- Menu -') 
     && !b.content.includes('DONATE')
     && !b.content.includes('SUBSCRIBE')
     && !b.content.includes('*****')
     && b.content !== 'Breviary'
     && b.content !== 'Breviarium'
  );
}
