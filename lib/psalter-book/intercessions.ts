/**
 * The people's response in the intercessions: what follows the colon of the
 * introduction («…clamántes: Veni et salva nos.»), or the paragraph after an
 * introduction that ends with its colon. The Liturgia Horarum prints it in
 * italics, there and wherever a petition ends with it. Two may be offered,
 * with «Vel:» between them, which is a direction and no part of either.
 */
const RESPONSE = /^([\s\S]*?:)(\s+)((?:[^:]|(?<=(?<!\p{L})(?:Vel|Or)):)+)$/u;
const ALTERNATIVE = /\s*(?<!\p{L})(?:Vel|Or):\s*/u;

export interface PrecesRun { text: string; response?: boolean }

/** The text in runs, the people's response marked; joined, they are the text. */
export function precesRuns(text: string): PrecesRun[] {
  const breaks = text.split(/(\n\s*\n)/);
  const intro = breaks[0].trimEnd();
  const runs: PrecesRun[] = [];
  const responses: string[] = [];
  const push = (t: string, response = false) => { if (t) runs.push(response ? { text: t, response } : { text: t }); };
  const pushResponses = (t: string) => {
    for (const part of t.split(new RegExp(`(${ALTERNATIVE.source})`, 'u'))) {
      const said = Boolean(part) && !ALTERNATIVE.test(part);
      push(part, said);
      if (said) responses.push(part.trim());
    }
  };
  const m = intro.match(RESPONSE);
  if (m) {
    push(m[1] + m[2]);
    pushResponses(m[3]);
    push(breaks[0].slice(intro.length));
  } else push(breaks[0]);
  let from = 1;
  if (!m && intro.endsWith(':') && breaks[2] && !/[\n—]/.test(breaks[2].trim())) {
    push(breaks[1]);
    pushResponses(breaks[2]);
    from = 3;
  }
  for (const part of breaks.slice(from)) {
    const end = part.trimEnd();
    const said = responses.find((r) => r.length > 5 && end.endsWith(r) && /[\s:]$/.test(end.slice(0, -r.length)));
    if (!said) { push(part); continue; }
    push(end.slice(0, -said.length));
    push(said, true);
    push(part.slice(end.length));
  }
  return runs;
}

/**
 * The appendix's shorter intercessions, a few words each («Guard the Church.»), a dozen to a day: they go in two
 * columns under their introduction and response, which one long column spread over four pages mostly blank.
 */
export function areBriefPetitions(text: string): boolean {
  const petitions = text.trim().split(/\n\s*\n/).slice(2);
  return petitions.length >= 8 && petitions.every((p) => p.length <= 60 && !/\n|—/.test(p));
}
