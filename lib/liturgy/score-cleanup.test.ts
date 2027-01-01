import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanScoreBody, extractGabcBodyAndHeaders, notDrawnOnWeb, directionsInRed } from './score-cleanup';

const web = (gabc: string) => extractGabcBodyAndHeaders(gabc).body;

test('the web page draws the score the PDF prints: its signs, not their TeX', () => {
  assert.equal(web("name: x;\n%%\n(c4)Al(g)le(h) <v>\\greheightstar</v>() ae(g)tér(h)num.(g) (::) <i>T.P.</i><v>\\ \\GreDagger</v>() in(g)"),
    '(c4)Al(g)le(h) *() æ(g)tér(h)num.(g) (::) T.P.\u00a0†() in(g)');
  assert.equal(web("(c4)S'ae(g)cu(h)la(g) obŏ(g) <sp>V/</sp>() Gló(h)"), '(c4)Sǽ(g)cu(h)la(g) obŏ(g) ℣() Gló(h)');
  assert.equal(web('(c4)Et(g)<v>\\lower8pt\\rlap{Hæc}</v> hic(h)'), '(c4)Et(g)[Hæc]  hic(h)');
});

test('a responsory closes with a stop before its verse', () => {
  assert.equal(cleanScoreBody('(c4)al(d)le(fg)lú(g>)ia(f)  <nlba><sp>V/</sp>(::) Di</nlba>(d)e(f)'), '(c4)al(d)le(fg)lú(g>)ia.(f)  <nlba><sp>V/</sp>(::) Di</nlba>(d)e(f)');
  assert.equal(cleanScoreBody('(c4)des.(h)  <nlba><sp>V/</sp>(::) Di</nlba>(d)e(f)'), '(c4)des.(h)  <nlba><sp>V/</sp>(::) Di</nlba>(d)e(f)');
});

test('the St. Gall neumes, Gregorio\'s adjustments and a transcriber\'s remark are left out', () => {
  assert.equal(web('(c4) %\nCum(g|vi) es(h[oh:h])set(f/[-0.3]g)'), '(c4) \nCum(g) es(h)set(f/g)');
});

test('the brackets drawn in TeX round «eos (eas)» stand with the words', () => {
  assert.equal(web('(c4)e(d)um(d) /()e([gv:\\raise8pt\\hbox{\\vbox{\\hrule}\\kern4pt}]d)os,(d[gv:\\kern4pt\\raise8pt\\hbox{\\vbox{\\hrule}}]) (;)'),
    '(c4)e(d)um(d) [e(d)os,](d) (;)');
});

test('a score the web page cannot draw is told', () => {
  assert.equal(notDrawnOnWeb('(c4)Al(g)le(h)lú(g)ia.(g) (::)'), undefined);
  assert.equal(notDrawnOnWeb('(c4)Al(g)\\foo le(h)'), '\\foo le(h)');
  assert.equal(notDrawnOnWeb('(c4)Al(g)le(h{)'), 'le(h{)');
});

test('an English hymn keeps its own spelling', () => {
  assert.equal(cleanScoreBody('(c4)Je(g)sus(h) does(g)', true), '(c4)Je(g)sus(h) does(g)');
  assert.equal(cleanScoreBody('(c4)Je(g)sus(h)'), '(c4)Ie(g)sus(h)');
});

test('what is not sung among the words is red: «T.P.», «In Lent», the daggers; not an elided vowel', () => {
  assert.equal(directionsInRed('vo(g)bis.(g) <v>\\GreDagger</v>() (::) <nlba><i>T.P.</i><v>\\ \\GreDagger</v>() al</nlba>(f)le(g)'),
    'vo(g)bis.(g) <c><v>\\GreDagger</v></c>() (::) <nlba><c><i>T.P.</i></c><c><v>\\ \\GreDagger</v></c>() al</nlba>(f)le(g)');
  assert.equal(directionsInRed('(::) In Lent <c>†</c>() sæ(h) <i>e</i>(h) <c><i>T.Q.</i></c>()'), '(::) <c><i>In Lent</i></c> <c>†</c>() sæ(h) <i>e</i>(h) <c><i>T.Q.</i></c>()');
  assert.equal(directionsInRed(cleanScoreBody('cto.(d) Extra <i>T.P.</i>(::) <c>†</c>() In(f) quem(g)')),
    'cto.(d) <nlba><c><i>Extra T.P.</i></c>(::) <c>†</c>() In</nlba>(f) quem(g)');
  assert.equal(directionsInRed('<i>For a man:</i>() Tu(f)'), '<c><i>For a man:</i></c>() Tu(f)');
});

test('the ferial tone: no forced staff, no syllable cut from its notes, no stop after ℟, and «sǽcula» with its accent', () => {
  assert.equal(cleanScoreBody('(c3)ad(h)iu(h)tó\n(hi)ri(h)um.(h) (::)<sp>R/</sp>. Dó(h)mi(h)ne(h) in(h) sæ(h)cu(h)la(h) sæ(h)cu(h)ló(h)rum.(h) (::z-) A(h)'),
    '(c3)ad(h)iu(h)tó(hi)ri(h)um.(h) (::)<sp>R/</sp> Dó(h)mi(h)ne(h) in(h) sǽ(h)cu(h)la(h) sæ(h)cu(h)ló(h)rum.(h) (::) A(h)');
});

test('«Dómino» is one word where a space follows its first notes', () => {
  assert.equal(cleanScoreBody('(c4)cá(h)mus(d) (,) Dó(ixf!gh) mi(cd)no.(d) (::)'), '(c4)cá(h)mus(d) (,) Dó(ixf!gh)mi(cd)no.(d) (::)');
});

test('the dagger of a chant goes with the word it marks', () => {
  const d = '<v>\\GreDagger</v>()';
  assert.equal(cleanScoreBody(`pér(h)ma(g)nes(f) ${d} be(d)ne(e)dí(f)cta.(d) (::)`), `pér(h)ma(g)nes(f) <nlba>${d} be</nlba>(d)ne(e)dí(f)cta.(d) (::)`);
  assert.equal(cleanScoreBody(`pér(h)ma(g)nes(f) ${d} Vir(d)go.(d) <i>T.P.</i>(::) Vir(d)go,(e)`),
    `pér(h)ma(g)nes(f) <nlba>${d} Vir(d)go.(d) <i>T.P.</i>(::) Vir</nlba>(d)go,(e)`);
});

test('a space typed before a word’s last note goes after it, so that two words are not sung as one', () => {
  assert.match(cleanScoreBody('(c4) sol(f)vá(f)mus (g)om(h)nes(f) (::)'), /mus\(g\) om\(h\)nes/);
  assert.match(cleanScoreBody('(c4) Quæ (h)ca(g)ri(f)tá(g)tis(g) (::)'), /Quæ\(h\) ca\(g\)/);
  assert.match(cleanScoreBody('(c4) nos(g) (,) et(h) (;) in(g) (::)'), /nos\(g\) \(,\) et\(h\) \(;\) in/);
});

test('a stop left standing after its word goes back to it', () => {
  assert.equal(cleanScoreBody('(c4)lí(g)li(g)um(h)  , *(;) Al(h)le(f) (::)'), '(c4)lí(g)li(g)um,(h) <v>\\greheightstar</v>(;) Al(h)le(f) (::)');
  assert.match(cleanScoreBody('(c3)fo(e)ras(e). <i>T.P.</i>(::) fo(e)ras,(ef) al(g)le(e) (::)'), /ras\.\(e\) /);
  assert.equal(cleanScoreBody('(c4)ter(hg)ra(g)  ,(,) at(g)trá(g)xit(fe~) (::)'), '(c4)ter(hg)ra,(g) (,) at(g)trá(g)xit(fe~) (::)');
});

test('a breath among a word’s first notes, or an elided vowel before them, does not part the word', () => {
  assert.equal(cleanScoreBody('(c4)hó(d)di(dh)e(h) stel(`h>)la(g) ma(hg)gos(f) (::)'), '(c4)hó(d)di(dh)e(h) (`) stel(h>)la(g) ma(hg)gos(f) (::)');
  assert.equal(cleanScoreBody('(c4)Quem(ffe) d<i>i</i>()á(dc)bo(ed)lus(g) (::)'), '(c4)Quem(ffe) d<i>i</i>á(dc)bo(ed)lus(g) (::)');
});

test('a transcriber’s line break at a bar does not end the staff while more is to be sung', () => {
  assert.equal(cleanScoreBody('(c4)mí(i)se(h)ros.(g) (::Z-) <c>3.</c>  Il(g)le,(h) (::)'), '(c4)mí(i)se(h)ros.(g) (::) <c>3.</c>  Il(g)le,(h) (::)');
  assert.equal(cleanScoreBody('(c4)mí(i)se(h)ros.(g) (::Z)'), '(c4)mí(i)se(h)ros.(g) (::Z)');
  assert.match(cleanScoreBody('(c4)a(f)pé(h)ri(h)es.(h) (::Z) <sp>R/</sp> Et(h) os(h) (::)'), /\(::Z\) <sp>R\//);
});

test('the words taken up again in Easter Time have a comma before their alleluia', () => {
  const s = (comma: string) => `vo(h)cá(g)bi(g)tur.(g) <i>T.P.</i><v>\\ \\GreDagger</v>(::) vo(h)cá(g)bi(g)tur${comma}(gvFD) al(f)le(fg)lú(g)ia.(g) (::)`;
  assert.match(cleanScoreBody(s('')), /tur,\(gvFD\) al\(f\)/);
  assert.equal(cleanScoreBody(s('')), cleanScoreBody(s(',')));
});
