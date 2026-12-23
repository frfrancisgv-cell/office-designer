/**
 * Has englishPsalter gained a setting, or a choice within one, that nobody has
 * looked at for office-designer?
 *
 *   npm run psalter:settings             list them (exit 1 if there are any)
 *   npm run psalter:settings -- --accept write each into lib/psalter-settings-map.json,
 *                                        to be given its «here» by hand
 *
 * The map names every setting of the psalter book (`PsalterBookSettings`), the
 * type it had when it was last looked at, and where it is found here, or why a
 * booklet of one office has no use for it. A setting that is not in it, whose
 * type has changed since, or whose «here» is empty, is still to be built.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';

const psalter = process.env.ENGLISH_PSALTER_DIR || path.join(os.homedir(), 'englishPsalter');
const FILE = 'lib/psalter-book/types.ts';
const mapFile = new URL('../lib/psalter-settings-map.json', import.meta.url);
const source = execFileSync('git', ['-C', psalter, 'show', `HEAD:${FILE}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
const tree = ts.createSourceFile(FILE, source, ts.ScriptTarget.Latest, true);

const named = new Map();
for (const s of tree.statements) if (ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s)) named.set(s.name.text, s);

/** A type written out, the named ones it is made of included, so a new choice in any of them shows. */
function written(node, inside = []) {
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText(tree);
    const known = named.get(name);
    if (known && !inside.includes(name)) return ts.isInterfaceDeclaration(known) ? members(known, [...inside, name]) : written(known.type, [...inside, name]);
    if (node.typeArguments) return `${name}<${node.typeArguments.map(a => written(a, inside)).join(', ')}>`;
  }
  if (ts.isUnionTypeNode(node)) return node.types.map(t => written(t, inside)).join(' | ');
  if (ts.isTypeLiteralNode(node)) return members(node, inside);
  return node.getText(tree).replace(/\s+/g, ' ');
}
const members = (node, inside) => `{ ${node.members.filter(ts.isPropertySignature).map(m => `${m.name.getText(tree)}: ${written(m.type, inside)}`).join('; ')} }`;

const settings = named.get('PsalterBookSettings');
if (!settings) { console.log(`${FILE} has no PsalterBookSettings any more: scripts/psalter-settings.mjs no longer knows where to look`); process.exit(1); }
const now = Object.fromEntries(settings.members.filter(ts.isPropertySignature).map(m => [m.name.getText(tree), written(m.type)]));

const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
const found = [];
for (const [key, type] of Object.entries(now)) {
  const known = map[key];
  if (!known) found.push(`new setting in englishPsalter: ${key}: ${type}`);
  else if (known.type !== type) found.push(`changed in englishPsalter: ${key}\n    was ${known.type}\n    now ${type}`);
  else if (!known.here) found.push(`not yet placed here: ${key}: ${type}`);
}
for (const key of Object.keys(map)) if (!(key in now)) found.push(`gone from englishPsalter: ${key} (here: ${map[key].here})`);

if (process.argv.includes('--accept')) {
  const next = Object.fromEntries(Object.entries(now).map(([key, type]) => [key, { type, here: map[key]?.here ?? '' }]));
  fs.writeFileSync(mapFile, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`${Object.keys(next).length} settings written; ${Object.values(next).filter(v => !v.here).length} still without a «here»`);
} else {
  console.log(found.length ? found.join('\n') : `every setting of englishPsalter's ${Object.keys(now).length} has its place`);
  process.exit(found.length ? 1 : 0);
}
