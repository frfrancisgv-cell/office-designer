/**
 * Misprints of the antiphons' scores, whose words the antiphon's text is taken
 * from. The word is right in the Ordo Cantus Officii's index and in the Liturgia
 * Horarum («Sitívit in te ánima mea», where the score has «in me»).
 * Applied to the finished book: the English is keyed by the text as printed.
 */
const FIXES: [text: string, right: string, score: RegExp, scoreRight: string][] = [
  ['Ecclésiæ, fruménto ádipe', 'Ecclésiæ, fruménti ádipe', /mén\(h>\)to\(gxge\) á/, 'mén(h>)ti(gxge) á'],
  ['Sitívit in me ánima', 'Sitívit in te ánima', /in\(i\) me\(j\) á/, 'in(i) te(j) á'],
  ['laudis honorificávit me', 'laudis honorificábit me', /cá\(e\)vit\(f\) me/, 'cá(e)bit(f) me'],
  ['ut quis te intérrogat', 'ut quis te intérroget', /ro\(fg\)gat,/, 'ro(fg)get,'],
  ['unde véniet et quo vadat', 'unde véniat et quo vadat', /vé\(h\)ni\(g\)et\(h\) et\(h\) quo/, 'vé(h)ni(g)at(h) et(h) quo'],
  ['Si ergo vos, cum estis mali', 'Si ergo vos, cum sitis mali', /cum\(gf~\) e\(g\)stis\(hi>\)/, 'cum(gf~) si(g)tis(hi>)'],
  ['mittam vobis a Patre, Spíritus veritátis', 'mittam vobis a Patre, Spíritum veritátis', /ri\(dc\)tus\(dewf\) ve\(f\)ri/, 'ri(dc)tum(dewf) ve(f)ri'],
  ['numquid iráscitur per síngulos dies.', 'numquid iráscitur per síngulos dies?', /los\(h\) di\(g\)es\./, 'los(h) di(g)es?'],
  ['Salvos nos fac Dómine cóngrega', 'Salvos nos fac, Dómine, cóngrega', /fac\(ef\) Dó\(g\)mi\(fe\)ne\(d\)/, 'fac,(ef) Dó(g)mi(fe)ne,(d)'],
  ['nomen eus vinum', 'nomen eius: vinum', /e\(ji~\)us\(h\) \(;\) vi/, 'e(ji~)ius:(h) (;) vi'],
];

export function fixAntiphonText(text: string): string {
  return FIXES.reduce((t, [wrong, right]) => t.replace(wrong, right), text);
}

/** A score is mended only where its text has the fault. */
export function fixAntiphonScore(gabc: string, textLa: string): string {
  return FIXES.reduce((g, [wrong, , score, right]) => (textLa.includes(wrong) ? g.replace(score, right) : g), gabc);
}
