import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getHyms } from '@/app/api/ibreviary/gabc-loaders';
import { hymnByCodes } from '@/app/api/ibreviary/gabc-lookup';
import { firstHymnStanza } from '@/lib/chant-tools/hymn-edition';
import { buildLatexDocument } from '@/lib/latex/renderer';
import { applyChantOptions, withoutGloria } from './chant-options';
import { partedAtDirections, scoreForScreen, sectionTops, starsWithNotes } from './gabc-layout';
import { firstStanzaScore, setHymnEnglish } from './hymn-options';
import { notDrawnOnWeb } from './liturgy/score-cleanup';
import { scoreLabelsInEnglish } from './liturgy/score-labels';
import { isReadingTitle, officePage, translationUnder } from './office-page';
import { normalizeOfficeSettings, paperOf } from './office-settings';
import { headCase, officeSection, toBookBlocks } from './office-to-book';
import { antiphonHeading, antiphonPlace, antiphonYear } from './psalter-book/antiphon-label';
import { blockLanguageMode, markedScore, sectionsBeside, translationBeside } from './psalter-book/language-display';
import { precesParts } from './printed-text';
import { pairSecondLanguage, secondUnderChant } from './second-language';
import type { Block, OfficeSettings } from './types';
import { DEFAULT_USER_PREFERENCES, latinPsalterQuery, normalizeUserPreferences } from './user-preferences';

const chant = DEFAULT_USER_PREFERENCES.chant;
const hymn: Block = {
  id: 'h', type: 'hymn', content: 'Plain', gabcScore: '%%\n(c4) La(g)tin(g) (::) Se(g)cond(g) (::)', fullHymnText: 'Latin\n\nSecond',
  hymnEnglish: { text: 'Rhymed\n\nAgain', score: 'language: en;\n%%\n(c4) Rhy(g)med(g) (::) A(g)gain(g) (::)' },
};

test('the first stanza is cut here as the shared module cuts it', () => {
  let seen = 0;
  for (const code of new Set(getHyms().map(h => h.seasonCode))) for (const c of hymnByCodes([code], 'lauds')) {
    assert.equal(firstStanzaScore(c.gabc), firstHymnStanza(c.gabc)); seen += 1;
  }
  assert.ok(seen > 20, `${seen} hymns`);
});

test('a hymn goes to its rhymed English and back unchanged', () => {
  const sung = { ...hymn, ...setHymnEnglish(hymn, 'sung') };
  assert.match(sung.gabcScore!, /Rhy/);
  assert.equal(sung.printTranslation, false);
  const rhymed = { ...sung, ...setHymnEnglish(sung, 'rhymed') };
  assert.equal(rhymed.gabcScore, hymn.gabcScore);
  assert.equal(rhymed.content, 'Rhymed\n\nAgain');
  const back = { ...rhymed, ...setHymnEnglish(rhymed, 'read') };
  assert.deepEqual(JSON.parse(JSON.stringify(back)), hymn);
});

test('notes for the antiphons only leave the hymn and the responsory as words', () => {
  const blocks: Block[] = [
    { id: '1', type: 'heading', content: 'HYMN' }, hymn,
    { id: '2', type: 'heading', content: 'PSALMODY' }, { id: 'a', type: 'antiphon', content: 'Ant.', gabcScore: '(c4) A(g)' },
    { id: '3', type: 'heading', content: 'RESPONSORY' }, { id: 'r', type: 'antiphon', content: 'R', gabcScore: '(c4) R(g)' },
  ];
  const scored = (scores: typeof chant.scores) => applyChantOptions(blocks, { ...chant, scores }, 'en').filter(b => b.gabcScore).map(b => b.id);
  assert.deepEqual(scored('all'), ['h', 'a', 'r']);
  assert.deepEqual(scored('antiphons-only'), ['a']);
  assert.deepEqual(scored('text-only'), []);
});

test('psalms take the one tone, or the one ending of their mode', () => {
  const psalm: Block = { id: 'p', type: 'psalm', content: 'A * b', psalmTone: '8.', psalmVariant: 'c' };
  const tone = (options: object) => { const [b] = applyChantOptions([psalm], { ...chant, ...options }, 'en'); return [b.psalmTone, b.psalmVariant]; };
  assert.deepEqual(tone({}), ['8.', 'c']);
  assert.deepEqual(tone({ oneEndingPerMode: true }), ['8.', 'G']);
  assert.deepEqual(tone({ toneSource: 'fixed', fixedTone: '6.', fixedVariant: 'F' })[0], '6.');
});

test('the Glory Be goes, accented or not, and nothing else', () => {
  assert.equal(withoutGloria('Praise him.\n\nGlóry be to the Fáther, and to the Són,\nAmén.'), 'Praise him.');
  assert.equal(withoutGloria('Laudáte.\n\nGlória Patri, et Fílio.\nAmen.'), 'Laudáte.');
  assert.equal(withoutGloria('Glory in his holy name.'), 'Glory in his holy name.');
});

test('the two languages are paired by section, and never with the wrong psalm', () => {
  const office = (a: string, number: number): Block[] => [
    { id: `${a}1`, type: 'heading', content: 'PSALMODY' }, { id: `${a}2`, type: 'psalm', content: `${a} psalm`, psalmNumber: number },
    { id: `${a}3`, type: 'heading', content: 'READING' }, { id: `${a}4`, type: 'text', content: `${a} reading` },
  ];
  const both = { ...DEFAULT_USER_PREFERENCES.secondLanguage, layout: 'side-by-side' as const };
  const good = pairSecondLanguage(office('en', 5), office('la', 5), 'la', both);
  assert.equal(good.unpaired, 0);
  assert.deepEqual(good.blocks[1].second, { content: 'la psalm', lang: 'la', layout: 'side-by-side', first: false });
  const wrong = pairSecondLanguage(office('en', 5), office('la', 6), 'la', both);
  assert.equal(wrong.unpaired, 1);
  assert.equal(wrong.blocks[1].second, undefined);
  assert.equal(wrong.blocks[3].second?.content, 'la reading');
});

test('under a Latin chant stands the English', () => {
  const second = { content: 'From Zion', lang: 'en' as const, layout: 'side-by-side' as const };
  const [a] = secondUnderChant([{ id: 'a', type: 'antiphon', content: 'De Sion', gabcScore: '(c4) De(g)', second }], 'la');
  assert.equal(a.content, 'From Zion');
  assert.equal(a.second, undefined);
});

test('an office shared before the newer page settings still prints', () => {
  const old = { paperSize: 'HalfLetter', baseFontSize: 11, fontFamily: 'sans', rubricColor: '#C00000', lineSpacing: 'tight' } as OfficeSettings;
  const { texContent } = buildLatexDocument([{ id: 't', type: 'text', content: 'Words' }], old);
  assert.match(texContent, /\\setmainfont\{Inter\}/);
  assert.match(texContent, /paperwidth=5\.5in, paperheight=8\.5in, top=0\.4in, bottom=0\.4in, inner=0\.55in, outer=0\.75in/); // page 1 on the left
});

test('whom a stanza is for is told in English among the notes, and the words stay in Latin', () => {
  const { book } = officePage([hymn], normalizeOfficeSettings({}));
  assert.equal(book.areaLanguages.rubrics, 'en'); // what components/BookView.tsx asks before it changes them
  assert.equal(scoreLabelsInEnglish('[alt:Pro papa:] 4.Tu(f) Pe(fe)tri(d)'), '[alt:For a pope:] 4.Tu(f) Pe(fe)tri(d)');
  assert.equal(scoreLabelsInEnglish('<c><i>Pro una defuncta:</i></c> S<i>e</i>d(e)'), '<c><i>For a woman:</i></c> S<i>e</i>d(e)');
  assert.equal(scoreLabelsInEnglish(hymn.gabcScore!), hymn.gabcScore);
});

test('the shorter intercessions are parted from their response, for two columns, and others are not', () => {
  const brief = Array.from({ length: 9 }, (_, i) => `Guard the Church ${i}.`);
  const said = (petitions: string[]) => precesParts(['Let us pray to God:', 'Hear us, Lord.', ...petitions].join('\n\n'));
  assert.equal(said(brief).lead.length, 2);
  assert.deepEqual(said(brief).petitions, brief);
  for (const others of [brief.slice(0, 7), [...brief, 'You who made us,\n— save us.']]) {
    assert.equal(said(others).lead.length, others.length + 2);
    assert.deepEqual(said(others).petitions, []);
  }
});

test('a star among the notes is kept on the screen, whether it has notes or none', () => {
  assert.equal(starsWithNotes('mé(g)us(h) * fí(ji)li(h)'), 'mé(g)us(h) *() fí(ji)li(h)');
  assert.equal(starsWithNotes('mé(g*)us(h) *(,) fí(ji)'), 'mé(g*)us(h) *(,) fí(ji)');
});

test('a score is put right for the screen as for the PDF, and keeps its red', () => {
  assert.equal(scoreForScreen("name: x;\n%%\n(c4)IE(g|vi)su(h[oh:h]) s'ae(g)cu(z)la(h) <v>\\greheightstar</v>() ju(g)bi(h)"), '(c4)Ie(g)su(h) sǽ(g)cu la(h) *() iu(g)bi(h)');
  assert.equal(scoreForScreen('%%\n(c4) A(f) (::) [alt:For a pope:] <c>2.</c> B(f) (::)'), '(c4) A(f) (::) ^For a pope:^ ^2.^ B(f) (::)');
  assert.equal(scoreForScreen('%%\n(c4) <c>1.</c> A(f) (::)'), '(c4) A(f) (::)');
});

test('what is not sung under the notes is told from the words, for its red on the screen', () => {
  const words = (gabc: string) => scoreForScreen(gabc).replace(/^\([^()]*\)\s*/, '').split(/\([^()]*\)\s*/).filter(Boolean);
  const parted = words('%%\n(c4) Ma(f)rí(g)a.(f) (::) <i>T.P.</i><v>\\ \\GreDagger</v>(::) Al(f)le(g)').map(partedAtDirections);
  assert.deepEqual(parted.slice(0, 3), [['Ma'], ['rí'], ['a.']]);
  assert.deepEqual(parted[3], ['', 'T.P.', '\u00a0', '†', '']);
  assert.deepEqual(parted.slice(4), [['Al'], ['le']]);
  assert.deepEqual(partedAtDirections('In Lent'), ['', 'In Lent', '']);
});

test('a psalm tone being tried keeps the letters of its psalm', () => {
  assert.equal(scoreForScreen('(c4) Jóy(g) does(h) *(:) good(g)', true), '(c4) Jóy(g) does(h) *(:) good(g)');
  assert.equal(scoreForScreen('language: en;\n%%\n(c4) Jóy(g) does(h)'), '(c4) Jóy(g) does(h)');
});

test('every hymn of the index is one the screen can draw', () => {
  const odd = [...new Set(getHyms().map(h => h.seasonCode))].flatMap(code => hymnByCodes([code], 'lauds')).map(c => notDrawnOnWeb(c.gabc)).filter(Boolean);
  assert.deepEqual(odd, []);
});

test('a reading\'s title is told from the reading, in either language', () => {
  const reading = (textLa: string, textEn: string) => isReadingTitle({ type: 'reading', textLa, textEn });
  assert.ok(reading('', 'From the writings of Saint John of Avila, priest'));
  assert.ok(reading('Ex Epístolis sancti Ioánnis de Avila presbýteri', ''));
  assert.ok(!reading('', '<i>Bear one another’s burdens.</i>'));
  assert.ok(!reading('', 'He said: “Follow me.”'));
  assert.ok(!reading('', 'and '.repeat(100)));
  assert.ok(!isReadingTitle({ type: 'collect', textLa: '', textEn: 'Let us pray' }));
});

test('an antiphon is headed by its canticle or Hour only where its block tells it, which no office here does', () => {
  assert.equal(antiphonPlace({ type: 'gospel-canticle-antiphon', hourKey: 'vespers' })?.en, 'At the Magnificat');
  assert.equal(antiphonPlace({ type: 'psalm-antiphon', hourKey: 'daytime', littleHour: 'sext' })?.la, 'Ad Sextam');
  const { blocks } = toBookBlocks([
    { id: '1', type: 'heading', content: 'VESPERS' }, { id: '2', type: 'heading', content: 'CANTICLE OF MARY' },
    { id: 'a', type: 'antiphon', content: 'Ant. My soul', gabcScore: '(c4) A(g)' },
  ], normalizeOfficeSettings({}), {});
  assert.equal(blocks.filter(b => b.type.endsWith('antiphon')).length, 1);
  assert.ok(blocks.every(b => !antiphonPlace(b)));
});

test('an antiphon is headed by its year only where its block tells it, which no office here does', () => {
  assert.equal(antiphonYear({ type: 'gospel-canticle-antiphon', ocoYear: 'a' })?.en, 'Year A');
  assert.equal(antiphonYear({ type: 'gospel-canticle-antiphon', ocoYear: 'a', ocoYears: ['a', 'b'] })?.la, 'Anno A et B');
  const { blocks } = toBookBlocks([{ id: 'a', type: 'antiphon', content: 'Ant. My soul', gabcScore: '(c4) A(g)' }], normalizeOfficeSettings({}), {});
  assert.equal(blocks.length, 1);
  assert.equal(antiphonYear(blocks[0]), undefined);
});

test('an antiphon’s year and what it is for share one line, which no office here has', () => {
  assert.equal(antiphonHeading({ type: 'gospel-canticle-antiphon', hourKey: 'vespers', ocoYear: 'a' })?.en, 'Year A — At the Magnificat');
  const { blocks } = toBookBlocks([{ id: 'a', type: 'antiphon', content: 'Ant. My soul', gabcScore: '(c4) A(g)' }], normalizeOfficeSettings({}), {});
  assert.equal(blocks.length, 1);
  assert.equal(antiphonHeading(blocks[0]), undefined);
});

test('a responsory has its translation beside its notes, on the page and in the PDF; an antiphon has it under them', () => {
  const office: Block[] = [
    { id: 'r', type: 'responsory', content: 'Heal my soul', gabcScore: '%%\n(c4) Sa(g)na(g) (::)' },
    { id: 'a', type: 'antiphon', content: 'Ant. Peace', gabcScore: '%%\n(c4) Pax(g) (::)' },
  ];
  const settings = normalizeOfficeSettings({});
  const { groups, book } = officePage(office, settings);
  const shares = groups.flatMap(g => g.prints).map(b => translationBeside(b, blockLanguageMode(b, officeSection(''), book), book));
  assert.deepEqual(shares, [0.7, 0]);
  const { texContent } = buildLatexDocument(office, settings);
  assert.match(texContent, /\\columnratio\{0\.7\}\\begin\{paracol\}\{2\}[^]*?\\switchcolumn[^]*?Heal my soul[^]*?\\end\{paracol\}/);
});

test('each section of a responsory\'s translation or a hymn\'s is told apart, to stand level with its staff', () => {
  const office: Block[] = [
    { id: 'r', type: 'responsory', content: 'Heal my soul.\n℣. I have sinned. Glory be to the Father.', gabcScore: '%%\n(c4) Sa(g)na(g) (::) <sp>V/</sp> E(g)go(g) (::) <sp>V/</sp> Gló(g)ri(g)a(g) (::)' },
    { ...hymn, content: 'First\n\nSecond', gabcScore: '%%\n(c4) La(g)tin(g) (::) <c>2.</c> Se(g)cond(g) (::)' },
    { id: 's', type: 'responsory', content: 'Heal my soul.', gabcScore: '%%\n(c4) Sa(g)na(g) (::) <sp>V/</sp> E(g)go(g) (::)' },
  ];
  const prints = officePage(office, normalizeOfficeSettings({})).groups.flatMap(g => g.prints);
  assert.deepEqual(prints.map(b => sectionsBeside(b, b.textEn)?.length), [3, 2, undefined]);
});

test('a section begins with its staff, or with the next where it is begun near a staff\'s end', () => {
  const word = (text: string, staff: number, along: number) => ({ text, staff, along });
  const heights = [60, 50, 40];
  assert.deepEqual(sectionTops([word('℣. Sa', 0, 0), word('na', 0, 0.3)], heights), [0]);
  assert.deepEqual(sectionTops([word('Sa', 0, 0), word('℣. E', 1, 0.2), word('℣. Gló', 1, 0.9)], heights), [0, 60, 110]);
  assert.deepEqual(sectionTops([word('La', 0, 0), word('2. Se', 2, 0.9)], heights), [0, 110]);
});

test('an antiphon of Our Lady, whose notes number no parts, has its English part by part on the screen', () => {
  const salve: Block = {
    id: 's', type: 'hymn', content: 'Regina caeli, rejoice,\nfor he whom you bore\nhas risen as he said;\npray for us to God.',
    gabcScore: '%%\n(c4) Re(g)gí(g)na(g) cae(g)li(g) lae(g)tá(g)re(g) (:) Qui(g)a(g) quem(g) (:) Re(g)sur(g)ré(g)xit(g) (:) O(g)ra(g) pro(g) no(g)bis(g) (::)',
  };
  const [block] = officePage([salve], normalizeOfficeSettings({})).groups.flatMap(g => g.prints);
  assert.equal(sectionsBeside(block, block.textEn)?.length, 4);
  // The marks outlast the clean-up for the screen, and each is one the renderer counts as a section's beginning.
  const words = scoreForScreen(markedScore(block, block.textEn)).replace(/^\([^()]*\)\s*/, '').split(/\([^()]*\)\s*/).filter(Boolean);
  assert.deepEqual(words.filter(w => w.startsWith('\u2060')), ['\u2060Qui', '\u2060Re', '\u2060O']);
  assert.equal(sectionTops(words.map((text, i) => ({ text, staff: i, along: 0 })), words.map(() => 10)).length, 4);
  // English that is not divided so leaves the score as it is.
  assert.equal(markedScore(block, 'Queen of heaven, be glad.'), block.gabcScore);
});

test('only a long hymn has its translation under its notes in two columns', () => {
  const gabcScore = `(c4) ${'la(g)'.repeat(141)}`;
  assert.ok(translationUnder({ type: 'hymn', gabcScore }));
  assert.ok(!translationUnder({ type: 'responsory', gabcScore }));
  assert.ok(!translationUnder({ type: 'hymn', gabcScore: hymn.gabcScore }));
});

test('a title in capitals keeps its small words small, in Latin too, and Blessed Miguel Agustín Pro his capital', () => {
  assert.equal(headCase('BLESSED MIGUEL AGUSTÍN PRO, PRIEST AND MARTYR'), 'Blessed Miguel Agustín Pro, Priest and Martyr');
  assert.equal(headCase('BLESSED MIGUEL AGUSTÍN PRO'), 'Blessed Miguel Agustín Pro');
  assert.equal(headCase('MISSA PRO DEFUNCTIS'), 'Missa pro Defunctis');
  assert.equal(headCase('S. FABIANI, PAPÆ ET MARTYRIS'), 'S. Fabiani, Papæ et Martyris');
  assert.equal(headCase('THURSDAY OF WEEK III'), 'Thursday of Week III');
});

test('settings that cannot be are put right', () => {
  const s = normalizeOfficeSettings({ paperSize: 'Papyrus', staffSize: 900, marginsIn: { top: 99 }, rubricColor: '}\\input' });
  assert.equal(s.paperSize, 'HalfLetter');
  assert.equal(s.staffSize, 30);
  assert.ok(s.marginsIn!.top < paperOf(s).heightIn / 2);
  assert.equal(s.rubricColor, '#B91C1C');
  assert.equal(normalizeUserPreferences({ chant: { scores: 'x', fixedTone: 'nope' } }).chant.scores, 'all');
});

test('the Latin of the psalms is the Nova Vulgata until the traditional is chosen, for settings saved before it too', () => {
  assert.equal(normalizeUserPreferences({ defaultLanguage: 'la' }).latinPsalter, 'nova-vulgata');
  assert.equal(normalizeUserPreferences({ latinPsalter: 'septuagint' }).latinPsalter, 'nova-vulgata');
  assert.equal(normalizeUserPreferences({ latinPsalter: 'vulgate' }).latinPsalter, 'vulgate');
  assert.deepEqual(latinPsalterQuery('nova-vulgata'), {}); // the server is asked what it was always asked
  assert.deepEqual(latinPsalterQuery('vulgate'), { latinPsalter: 'vulgate' });
});

test('both languages are set in columns, strophe level with strophe', () => {
  const { texContent } = buildLatexDocument([{
    id: 'p', type: 'psalm', content: 'One\n\nTwo', second: { content: 'Unus\n\nDuo', lang: 'la', layout: 'side-by-side', first: true },
  }], { paperSize: 'A5' } as OfficeSettings);
  assert.equal(texContent.match(/\\switchcolumn\*/g)?.length, 1);
  assert.ok(texContent.indexOf('Unus') < texContent.lastIndexOf('One'));
});
