# Offline Liturgy Audit

## Method

`npm run audit:liturgy` draws eight deterministic dates from a requested year
and compares all seven offices generated offline with live English iBreviary
structural signatures. `AUDIT_YEAR` and `AUDIT_SEED` select the sample;
explicit ISO dates may also be passed. `AUDIT_HOURS` restricts the offices and
`AUDIT_SUMMARY=1` prints the classified matrix.

The comparison is deliberately structural. It checks the three psalmody units,
office order, and visible corpus placeholders separately. It does not call two
different calendar choices a psalmody failure, and it does not count an empty
iBreviary page as a pass. The classifier distinguishes exact psalmody,
calendar variants, permitted Compline alternatives under GILH 88, reference
variants, unavailable pages, and actionable mismatches.

The current random audit spans 48 dates, six deterministic samples, and 336
office comparisons:

| Year | Seed | Dates | Result |
|---:|---:|---|---|
| 2022 | 141421 | Jan 12, Jan 17, Jul 24, Aug 22, Sep 11, Sep 16, Nov 28, Dec 13 | 56 exact |
| 2023 | 57721 | Mar 26, Mar 29, Apr 16, Jun 26, Aug 10, Oct 16, Nov 12, Nov 27 | 56 exact |
| 2024 | 161803 | Jan 10, Jun 2, Jun 5, Jun 25, Aug 16, Sep 2, Dec 9, Dec 11 | 49 exact; 7 calendar variants |
| 2025 | 271828 | Feb 7, Apr 12, May 16, Jul 29, Aug 2, Sep 1, Sep 13, Oct 2 | 56 exact |
| 2026 | 20260922 | Jan 13, Mar 7, Mar 11, Apr 1, May 4, May 16, May 29, Sep 20 | 56 exact |
| 2026 | 1969 | Jan 4, Jan 21, Jul 19, Jul 21, Aug 28, Nov 12, Nov 16, Dec 31 | 53 exact; 2 calendar variants; 1 unavailable page |

Focused checks additionally cover rank and season boundaries, First/Second
Vespers collisions, the Assumption, Ascension, Epiphany, Corpus Christi,
Divine Mercy Sunday, the transferred Immaculate Conception, Guardian Angels,
the Christmas octave, a complete ordinary 28-day Lauds/Vespers cycle, and
proper/Common examples from every major Common category.

## Audit matrix

Across the 336 seeded comparisons there are **326 exact psalmody matches, nine
calendar-variant rows, one unavailable reference row, and no actionable
psalmody mismatch**.

| Office | Compared | Exact | Calendar variant | Unavailable | Mismatch |
|---|---:|---:|---:|---:|---:|
| Office of Readings | 48 | 47 | 1 | 0 | 0 |
| Lauds | 48 | 46 | 2 | 0 | 0 |
| Terce | 48 | 47 | 1 | 0 | 0 |
| Sext | 48 | 47 | 1 | 0 | 0 |
| None | 48 | 47 | 1 | 0 | 0 |
| Vespers | 48 | 45 | 2 | 1 | 0 |
| Compline | 48 | 47 | 1 | 0 | 0 |
| **Total** | **336** | **326** | **9** | **1** | **0** |

The structural matrix and corpus completeness are deliberately separate. In
the post-correction 2026/seed-1969 sample, psalmody still has no actionable
mismatch, while explicit offline corpus gaps occur on these rows:

| Office | Sample rows | Exact psalmody | Explicit corpus-gap rows |
|---|---:|---:|---:|
| Office of Readings | 8 | 8 | 2 |
| Lauds | 8 | 7 (+1 calendar variant) | 8 |
| Terce | 8 | 8 | 8 |
| Sext | 8 | 8 | 4 |
| None | 8 | 8 | 8 |
| Vespers | 8 | 6 (+1 calendar variant, +1 unavailable) | 8 |
| Compline | 8 | 8 | 0 |

This visible gap count increased where false generic readings and collects
were removed. That is a correctness improvement, not lost source coverage:
the matrix now distinguishes “right structure, missing corpus” from a
plausible but wrong text. Compline is the first office with both zero
structural mismatches and zero corpus-gap rows in this sample.

The seven rows on 2024-12-09 are one reference-calendar divergence, not seven
offline defects. The U.S. calendar observes the transferred Immaculate
Conception; iBreviary serves Monday of Advent, including the same ferial
psalmody at Terce, Sext, and None. The offline offices retain the transferred
solemnity propers and complementary daytime series. The two Saint Agnes rows
are iBreviary's explicitly conditional local feast/solemnity office, while the
General Calendar observance is a memorial. The unavailable row is future First
Vespers of Mary, Mother of God on 2026-12-31; the same boundary was verified in
a supported prior year.

## Structural corrections completed

- Evening precedence compares the exact Romcal precedence of today's Second
  Vespers with tomorrow's First Vespers. It is not a Saturday/date shortcut.
  Compline follows the winning Vespers.
- Sunday First and Second Vespers have distinct schemas. Lent uses its proper
  canticle, and a feast of the Lord receives First Vespers on Sunday under
  GILH 231.
- The complete four-week Lauds and Vespers psalter was re-derived. Antiphons
  whose text quotes a different psalm are no longer mistaken for assignment
  data, and Abbey canticle identifiers are used consistently.
- Daytime Prayer has one three-part running psalmody plus three complementary
  series for additional hours. Weekday solemnities use the complementary
  series. Week IV Monday is correctly Psalm 119 XVII, the whole of Psalm 82,
  and Psalm 120; Psalm 82 is not incorrectly split into two units.
- The complete 4 × 7 Office of Readings psalter preserves every division,
  omission, and discontiguous selection. Volumes I–II apply the historical
  Psalm 105, 106, and 78 rows in Advent, Christmas, Lent, and Easter under
  GILH 130, while Ordinary Time retains the volumes III–IV rows.
- The Office of Readings renders its transition versicle, two lessons, two
  responsories, Te Deum rule, and concluding prayer. Easter Sunday is the
  printed four-lesson vigil with three chants and two intervening prayers,
  not an ordinary two-lesson office.
- The temporal, sanctoral, and Common reading resolver follows the printed
  cross-references: memorials retain temporal lesson I and replace lesson II;
  feasts can take lesson I from a Common and lesson II from the Proper.
- A single rank-aware psalmody resolver arbitrates celebration propers,
  Commons, seasonal rows, and the running psalter. Verified coherent propers
  now include Epiphany, Ascension, Corpus Christi, the Immaculate Conception,
  Divine Mercy Sunday, Guardian Angels, Mary Mother of God, Transfiguration,
  Holy Cross, and the Archangels.
- Divine Mercy Sunday structurally repeats Easter Sunday's psalmody at both
  Vespers, Lauds, and daytime prayer, and uses Psalms 1–3 at Readings. This is
  keyed to the celebration, not 2023-04-16.
- December 29–31 use fixed Christmas-octave Readings, Lauds, daytime, and
  Vespers schemas independently of civil weekday. The verified English versus
  Latin December 31 Readings difference is stored as edition data.
- Compline distinguishes after First and Second Vespers, otherwise retains the
  weekday cycle, and now resolves the complete fixed seven-night ordinary:
  exact psalm divisions and antiphons, day-specific short readings and
  collects, the alternative collect after a weekday solemnity, the seasonal
  responsory, Nunc dimittis antiphon, blessing, and Marian conclusion. Easter
  uses the triple-Alleluia psalm antiphon, the Paschal responsory and Regina
  caeli. Outside Easter a documented deterministic policy chooses one of the
  permitted Marian antiphons. Fresh English renderings carry an explicit
  machine-produced/unapproved notice.
- A missing collect at another hour is now an explicit corpus gap. The engine
  no longer fills every absent collect with the Lauds morning prayer, which
  previously made incomplete Terce, Sext, None, Vespers, and Readings offices
  look complete with a structurally wrong text.
- Missing short readings likewise remain explicit gaps; a single Isaiah,
  psalm, or Joel passage is no longer reused at the same hour on every day of
  the year. The English Sext texts that are actually present in the local
  psalter continue to resolve. Terce and None also no longer borrow the
  Sunday collect: the Latin psalter appoints a distinct reading, versicle, and
  collect to each of the three daytime hours.
- The complete 4 × 7 Ordinary Time Latin daytime cycle is now indexed directly
  from the local Liturgia Horarum by psalter week, weekday, and hour. All 84
  reading/versicle pairs resolve, and all 72 weekday collects remain distinct
  across Terce, Sext, and None. Sunday correctly points to the proper temporal
  collect instead of fabricating three psalter collects; those Latin temporal
  collects remain a named corpus boundary.
- Te Deum, short responsories, Readings/daytime versicles, and intercessions
  retain their canonical positions even where a local text corpus is absent.
  Missing content is marked explicitly rather than moving or omitting a
  structural section.
- The iBreviary importer correctly splits its combined Terce/Sext/None page,
  including self-contained solemnity layouts and optional middle psalms. It
  carries psalm numbers through Roman-numeral divisions, recognizes canticle
  titles preceded by singing instructions, and no longer treats psalm prayers,
  title fragments, or concluding versicles as extra psalms.

## Office of Readings source and translation audit

`npm run audit:readings` traverses the complete 28-year Gregorian cycle
2000–2027: 10,227 dates and 51,303 expected variable components. This catches
leap days, every weekday/season alignment, movable observances, sanctoral
celebrations suppressed by Sundays in some years, and Ascension-transfer
branches.

The local Latin resolver exposes **1,896 unique source texts**. All 1,896 have
checked-in English translations, so the audit reports **zero translation-gap
dates**. These are fresh machine-produced translations generated with Gemini
3.1 Pro through Antigravity, keyed by the SHA-256 hash of the normalized Latin
source. Rendering is local and deterministic; it never calls an online model.
Every rendered machine translation carries this notice:

> Unofficial machine-produced English translation from the Latin typical
> edition; not an approved liturgical translation.

This solves language availability for every Latin source currently present;
it does not manufacture source material missing from the Latin corpus.

### Remaining Latin source boundaries

There are 153 affected dates in the 28-year traversal, grouped into eight
structural source gaps:

| Celebration/branch | Missing fields | Dates | Cause |
|---|---|---:|---|
| Saint Elizabeth Ann Seton | Lesson II, responsory II | 24 | U.S. proper absent from typical-edition corpus |
| Saint John Neumann | Lesson II, responsory II | 24 | U.S. proper absent from typical-edition corpus |
| Saint Justin on Ascension-transfer collision | Versicle, lesson I, responsory I | 1 | Missing transferred temporal branch |
| Mary, Mother of the Church | Lesson II, responsory II | 27 | Modern memorial absent from this edition |
| Immaculate Heart of Mary | Lesson II, responsory II | 28 | Movable memorial proper absent from extraction |
| Saint Frances Xavier Cabrini | Lesson II, responsory II | 24 | U.S. proper absent from typical-edition corpus |
| Thursday of Easter Week VI in transfer jurisdictions | All five ordinary components | 24 | Temporal day displaced in the source volume by Ascension |
| Saint Philip Neri on Ascension-transfer collision | Versicle, lesson I, responsory I | 1 | Missing transferred temporal branch |

The 2026 slice remains 361 of 365 dates complete; its four incomplete dates
are John Neumann, Mary Mother of the Church, Immaculate Heart, and Cabrini.
The broader traversal is the governing coverage measure.

## Remaining work, in implementation order

1. **Add verified source supplements for the eight reading groups.** Preserve
   language, edition, and jurisdiction metadata. The machine translator can
   then translate newly added Latin sources, but it must not invent the
   missing source office.
2. **Complete the remaining short-text corpora by section.** Compline's fixed
   readings, responsory forms, collects, Nunc antiphon, and Marian antiphons
   are complete. Fill the remaining Lauds/Vespers short responsories and
   intercessions, English and seasonal daytime reading/versicle/collect
   cycles (the Ordinary Time Latin cycle is complete), invitatory and proper
   gospel antiphons, and other non-Compline collects. Resolve these by season,
   rank, Common, and celebration key—not civil-date switches.
3. **Extend coherent proper-office corpora.** Add remaining solemnities and
   exceptional feasts as whole office schemas, including both Vespers where
   applicable, rather than patching whichever hour first appears in a sample.
4. **Make jurisdiction comparison explicit.** Let the audit select matching
   Romcal and iBreviary locales. Keep calendar divergence, permitted
   alternatives, and unavailable reference data separate from liturgical
   mismatches.
5. **Promote the stratified matrix to CI fixtures.** Cover every season,
   psalter week, rank, Common category, First/Second Vespers collision,
   weekday solemnity, and transferred celebration. Compare section order and
   psalm/canticle identity independently from text-corpus completeness.
6. **Add sub-verse psalm boundaries.** Friday of Week I appoints Psalm 35:3c,
   but both local psalm corpora currently expose verse 3 only as a whole. This
   is a reusable source-granularity fix, not a date exception.

## Comparison cautions

- iBreviary can publish both Sunday Compline schemas on an ordinary weekday.
  GILH 88 permits this substitution, so the comparator matches either branch
  and otherwise reports a permitted alternative.
- The Latin book explicitly appoints Sunday I/II Compline after First/Second
  Vespers of solemnities. iBreviary sometimes serves the civil weekday after a
  weekday solemnity; the offline engine retains the normative solemnity rule.
- Live iBreviary has served the wrong visible evening branch at some
  precedence boundaries (including an ordinary Sunday against the Assumption,
  the Exaltation replacing a Sunday, and Holy Family against Saint Stephen).
  These are reasons to improve reference branch selection, not to weaken the
  offline precedence table.
- iBreviary may print optional Commons and alternate hymns/readings in one
  page. Block counts alone are therefore not a correctness signal.
- Psalmody is normally language-independent, but verified edition differences
  such as the third psalm on December 31 Readings must remain explicit edition
  data rather than being normalized away.
