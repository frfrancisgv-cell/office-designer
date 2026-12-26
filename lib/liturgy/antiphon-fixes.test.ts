import assert from 'node:assert/strict';
import test from 'node:test';
import { fixAntiphonScore, fixAntiphonText, fixCollectPoints, fixResponsoryPoints, fixPsalmLines, fixVerseStops, fixTeDeumScore, closeUpStops } from './antiphon-fixes';

test('an antiphon misprinted in its score is mended in the score and in the text', () => {
  const text = 'Sitívit in me ánima mea, Deus meus.';
  const score = 'Si(g)tí(j)vit(ig) in(i) me(j) á(h)ni(h)ma(g)';
  assert.equal(fixAntiphonText(text), 'Sitívit in te ánima mea, Deus meus.');
  assert.equal(fixAntiphonScore(score, text), 'Si(g)tí(j)vit(ig) in(i) te(j) á(h)ni(h)ma(g)');
  assert.equal(fixAntiphonScore(score, 'another antiphon'), score);
});

test('«Salvos nos fac, Dómine» has the commas of its vocative', () => {
  const text = 'Salvos nos fac Dómine cóngrega nos de natiónibus.';
  assert.equal(fixAntiphonText(text), 'Salvos nos fac, Dómine, cóngrega nos de natiónibus.');
  assert.equal(fixAntiphonScore('fac(ef) Dó(g)mi(fe)ne(d) (,) cón(fe)', text), 'fac,(ef) Dó(g)mi(fe)ne,(d) (,) cón(fe)');
});

test('a psalm verse printed once without its stop has it, plain or pointed', () => {
  assert.equal(fixVerseStops('et multæ misericórdiæ ómnibus invocántibus te\n\n6 Áuribus'), 'et multæ misericórdiæ ómnibus invocántibus te.\n\n6 Áuribus');
  assert.equal(fixVerseStops('ómnibus invo<i>cánti</i><b>bus</b> te'), 'ómnibus invo<i>cánti</i><b>bus</b> te.');
  assert.equal(fixVerseStops('sedes domus David.'), 'sedes domus David.');
});

test('a vocative has its comma in the antiphon and over its notes', () => {
  assert.equal(fixAntiphonText('Cor mundum crea in me Deus; spíritum'), 'Cor mundum crea in me, Deus; spíritum');
  assert.equal(fixAntiphonScore('in(gh>) me(f) De(f)us;(d)', 'Cor mundum crea in me Deus; spíritum'), 'in(gh>) me,(f) De(f)us;(d)');
  assert.equal(fixAntiphonScore('Tu(e) Dó(f)mi(h)ne(hg)', 'Tu Dómine universórum, qui'), 'Tu,(e) Dó(f)mi(h)ne(hg)');
});

test('«Amen, amen» has its comma, and no full stop stands before a small letter', () => {
  assert.equal(fixAntiphonText('Amen amen dico tibi: Nisi'), 'Amen, amen dico tibi: Nisi');
  assert.equal(fixAntiphonScore('A(f)men(f) a(f)men(i>) di(h)co(g)', 'Amen amen dico tibi: Nisi'), 'A(f)men,(f) a(f)men(i>) di(h)co(g)');
  const montem = 'Veníte, ascendámus ad montem Dómini, quia de Sion';
  assert.equal(fixAntiphonScore('mi(de)ni.(e) (;) qui(e)a(e)', montem), 'mi(de)ni,(e) (;) qui(e)a(e)');
});

test("a score's other word is in brackets, and several martyrs are given «illis»", () => {
  const martyrs = 'Coronávit eos /eas Dóminus coróna iustítiæ et dedit illi nomen sanctum glóriæ.';
  assert.equal(fixAntiphonText(martyrs), 'Coronávit eos (eas) Dóminus coróna iustítiæ et dedit illis nomen sanctum glóriæ.');
  assert.equal(fixAntiphonScore('il(fh)li(gf) no(e)men(f)', martyrs), 'il(fh)lis(gf) no(e)men(f)');
  assert.equal(fixAntiphonScore('il(fh)li(gf) no(e)men(f)', martyrs.replace('eos /eas', 'eum /eam')), 'il(fh)li(gf) no(e)men(f)');
  assert.equal(fixAntiphonText('super eum /eos, et nómine'), 'super eum (eos), et nómine');
});

test("the Te Deum's score has no English among its words, and its vocatives their commas", () => {
  assert.equal(fixTeDeumScore('rus.(e.) (::)\nAll kneel while this verse is sung. \nTe(gj) er(j)go(j)'), 'rus.(e.) (::)\nTe(gj) er(j)go(j)');
  assert.equal(fixTeDeumScore('Tu(gj) ad(j) li(j)be(j)rán(j)dum(j)'), 'Tu,(gj) ad(j) li(j)be(j)rán(j)dum(j)');
  assert.equal(fixTeDeumScore('In(c) te(df) Dó(fe)mi(d)ne(f) spe(gh)'), 'In(c) te,(df) Dó(fe)mi(d)ne,(f) spe(gh)');
  assert.equal(closeUpStops('mus :(ih..) (;) te(h) (:)'), 'mus:(ih..) (;) te(h) (:)');
});

test('a short responsory has the same points on every day', () => {
  const advent = '℟. Veni ad liberándum nos, * Dómine, Deus virtútum. Veni.\n℣. Osténde fáciem tuam, et salvi érimus. * Dómine, Deus virtútum. Glória Patri. Veni.';
  assert.equal(fixResponsoryPoints(advent.replaceAll('Dómine, Deus', 'Dómine Deus')), advent);
  assert.equal(fixResponsoryPoints(advent.replace('tuam, et salvi érimus. * Dómine, Deus', 'tuam et salvi érimus, * Dómine Deus,')), advent);
  assert.equal(fixResponsoryPoints(advent), advent);
  assert.equal(fixResponsoryPoints('℣. In ómnibus pópulis mirabília eius. * Glóriam. Dómini.'), '℣. In ómnibus pópulis mirabília eius. * Glóriam Dómini.');
  assert.equal(fixResponsoryPoints('* In sánguine tuo. Redemísti\n℣. Ex'), '* In sánguine tuo. Redemísti.\n℣. Ex');
});

test('a collect has the same points at every Hour that prints it', () => {
  assert.equal(fixCollectPoints('hábitent in ea, qui nos in pace custódiant, et benedíctio tua'), 'hábitent in ea, qui nos in pace custódiant; et benedíctio tua');
  assert.equal(fixCollectPoints('ut, sicut Unigénitus'), 'ut, sicut Unigénitus');
});

test('a psalm line has the same points in every copy', () => {
  assert.equal(fixPsalmLines('6 Hæc, est generátio quæréntium eum, *'), '6 Hæc est generátio quæréntium eum, *');
  assert.equal(fixPsalmLines('seras portárum, <i>tu</i><b>á</b>rum *'), 'seras portárum, <i>tu</i><b>á</b>rum *');
  assert.equal(fixPsalmLines('Quóniam confortávit seras port<i>árum,</i> tu<b>á</b>rum, *'), 'Quóniam confortávit seras port<i>árum</i> tu<b>á</b>rum, *');
  assert.equal(fixPsalmLines('Dómine exáudi vocem meam.\nFiant'), 'Dómine, exáudi vocem meam.\nFiant');
  assert.equal(fixPsalmLines('Dómine, exáudi vocem meam.'), 'Dómine, exáudi vocem meam.');
  assert.equal(fixPsalmLines('orbis terrárum et qui hábitant in eo'), 'orbis terrárum et qui hábitant in eo');
});

test('a sung misprint is mended under its notes: «quidem méndicus», «accépit», «sicut grano»', () => {
  const lazarus = 'et erat quidem méndicus, nómine Lázarus';
  assert.equal(fixAntiphonText(lazarus), 'et erat quidam mendícus, nómine Lázarus');
  assert.equal(fixAntiphonScore('qui(g)dem(h) mén(ixih~)di(gh)cus,(hd)', lazarus), 'qui(g)dam(h) men(ixih~)dí(gh)cus,(hd)');
  assert.equal(fixAntiphonScore('ne(dc)mo(g) ac(hi)cé(i)pit;(i)', 'nemo accépit; qui autem'), 'ne(dc)mo(g) ác(hi)ci(i)pit;(i)');
  assert.equal(fixAntiphonScore('gra(gh)no(hvGF) si(ixghg)', 'sicut grano sinápis'), 'gra(gh)num(hvGF) si(ixghg)');
});

test('«Omnes natiónes» sings its alleluia, and the ending of its tone', () => {
  const mended = fixAntiphonScore('su(h)a,(f) (,) allelúia(d)\r\nE(fhfg) u(e) o(e) (::) u() a() e.()', 'Omnes natiónes vénient a longe, portántes múnera sua, allelúia.');
  assert.equal(mended, 'su(h)a,(f) (,) al(d)le(fhfg)lú(e)ia.(e) (::) E(i) u(i) o(j) u(i) a(h) e.(gf) (::)');
});
