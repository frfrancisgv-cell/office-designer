/**
 * Words the book prints now and then without the accent it gives them everywhere else («supplices»,
 * «gaudia», «superbiam»): the source's lapses, and hymns and antiphons taken from scores that write no
 * accents («Iam lucis orto sidere»). Each has one accentuation only, by the book's own count of its
 * liturgical texts, read through on 22 December 2026. Not here: words that are two («occidit», «maria»),
 * capitals that have lost their accent (`accentCapitals`, below).
 */
const ACCENTED = `
  veníte adorémus iubilémus mirábilem putári occúrrens visitatiónem sociávit
  ábiit ábluat abscésserit absístat abstinéntiam ábstulit abýssus áccidit áccipe áctibus áctio áddidit ádeo ádiuva
  advéniat advérsus ádvocans áerem afféctu áfferant ágite ália álibi álii álios áliqua áliquem áliquid áliter áliud
  álius allelúia altáre altári áltera álterum ámbulans amíci ámplius ancíllam ángeli ángelis ángelo angelórum ángelos
  ángelum ángelus ánima ánimam ánimas ánimi ánimo ánimæ ánnua ántea ántequam ánulo apostolórum ártifex ártubus áruit
  ascendámus áspice áspicis ássidet assúmptus ástitit átria áttrahe áudiam áudiat áudiens áudies áudiet áudio audítam
  audívi audívimus áuferam áuferens áuferes áurea áureas áureum áuribus avérte baptísta beáta beáti beátis beátum
  benedícite benedíctus beneplácito béthlehem canámus cantáte cántica cánticum cápite caritátis castígo celebrántes
  celebráre célebrat celebrémus cibíque clarífica commentário concéde cóncinit concupiscéntia cónditor consoláre
  constítue cóntegat convertísti coronávit creásti creáta creávit custódes custódia cæléstis cæléstium cǽlica cǽlitum
  débito derelínquit descéndit déserunt dícere diéi dígito dignátus dilátat diléxit díliges díligo disciplína díssipa
  diúrnis divína divínis divitiárum díxerat díxerit dixítque doctrína doctrínæ documénta dominátor dómine dómini dómino
  dóminum dóminus dómui donásti dúcitur ecclésia ecclésiam ecclésiæ édidit effícitur egrégie éice eísque eiúsque elécto
  élige émicat enarrávit eórum epíscopi epíscopo érige erípiam éritis étiam evangélio exársit excélsior éxcipis éxhibens
  éxigunt éxiit exívit éxpedit éxsules exsultémus fáciat faciéntem fácies fácile famíliæ fecísti férimus fídei fidénter
  fíeri fília fílii fílio fílium fílius fínibus fórtia fovéndo fúerit gaudeámus gáudia gáudiis gáudio gáudium génitrix
  glória glóriam glóriæ grátia grátiam grátias hábeas hábeat hábitant hábitat hábitu háuriat herédes hódie hominémque
  hóminis honórem honóribus hóstibus humáno humánum húmilis hæréntes hǽreses iactántia íbimus ierúsalem ígitur ígnium
  illíus illǽsa immúndis impertiéntes ímpetret ímpetum ímpetus ímpii imprésserat ínclita ínclito ínclitos ínclitus
  ínclyto íncrepa índice índuit ínerat infúnde inhǽres iníqui ínnocens ínnova ínsere ínsonet ínsuper ínterim íntima
  íntimo íntonat inveníre ínvicem invídia ínvocat ioánnes iónathas ipsíus irátus irenǽi írruit ítaque íterum itínere
  iúbilet iudícia iúdicis iudǽus iustítiam iustítiæ lábia labóres labórum lápidem latrónes laudántur laudémus légifer
  levítes líbera libertátem líceat longanimitátem loquéntem lætáre lætíssima magíster magístro maría maríæ mártyres
  mártyris martýrium máximum medélam méntibus mília minístri mirabília misericórdia moménto mortále muliéribus mutátur
  mystérium mýsticum náscitur nátio natúra necessária necessário néglegunt níhilo nóbilem nóbiles nobíscum nocéntibus
  noctémque nolíte nominábit núntium núntius núptias obnóxius obtínens óculi óculis óculos óculus ódio ódium offício
  óleo ómega ómnia ómnibus ómnium ópera óperam ópere óperit ópifex óptimam óptimum óptimus oráre orátio órdinem óriens
  originális óritur óstia ovíle ovílium pábulum paráclito paradísi párcitas páries páriet pártibus paschále páscuæ
  passióne passióni pastoráli patérna pátria patríque patróna peccáto péctore perfícitur perpétuum pinguédine
  póntifex pópulus possímus póterit potéstas potíti precémur presbýteri presbýterum princípio procédit profúdit
  propósitum prǽbuit præcépit præcéssit prǽcoqui prǽdocet prǽferens prǽmia prǽmium prǽnites prǽpara prǽparat præparávit
  prǽsulem prǽsules prǽterit prǽvius psallámus psállite psalmórum pudícæ pupílli pupíllo puríficat púrpura pusílli
  pǽnitens quáttuor quicúmque quiétæ quíppiam quíspiam quóniam quǽrere quǽsumus radíce rédditur redémptor redúxerit
  redúxit refrénans regína regnávit relíquiæ réquiem résidens resonémus reverténtur revocáre rogámus rogáte sacerdótum
  sacraméntum sacráta salutáre salutári salvatórem sanctíssimi sanctórum sánius sápere sápiens sátanæ scriptúra
  sempitérna sentíre sídere simplíciter sínite sollemnitáte spíritu spirítui spíritum spíritus stéphanum stultítiam
  suáve suávis sublíme supérbiam súpplices súrgimus súscipe sǽcula sǽculi sǽculis sæculórum sǽculum témperet tentátum
  terrárum térrea testimónium tibíque timére timétis torménta tránseat tránseunt tribúnal tropǽum tuórum tutántur ubíque
  último únctio úndique únicus únitas universále univérsi útile útique útpote utriúsque vanitátes vecórdia venérunt
  véniat véniens veritátis vestígiis vestrásque victóriæ víduas vindíctam víneam vírgine vírginis vírginum víribus
  auxísti commendáre consístat contrário creatúra cǽlicæ desideráta dicénti génera íllico íncipit inítio iúdica látere
  portátur rátio redémptor árguet ídeo samaritánum
  álias assídue amœ́na amœ́no amœ́nus acclamatiónem apértus árduo área átrio combústum compléxus cóniux conspícuam copulándæ
  currículum cǽlicas cæremóniis dimíttes distractióne ecclesiástes ecclesiástico ecclesiásticus erúntque éxeunt frangátur
  fœ́dera fœ́dere fœ́deris græcórum hierosólymam honéstum iámiam ínstrui inténdunt ínterest itáne legátur légerit legísti
  leǽna mágdalæ magístra mardochǽum obláti obláto obœ́diens obœ́diunt offértis operándo paralipómenon poléntam promísi
  província provocáre prœ́lia prœ́lii prœ́lio prœ́lium quémpiam résonent sectátur sériem sigíllis splendénti subvertísset
  suscípiet vácuæ vária abíu házael ozías ǽstuans æstuánti immundítiæ
  virórum víscera vítia vivénte vívere vívido vocábitur vocánte volénte voluntátem ætérna ætérne ætérno ætérnum
`;

const BARE: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y', ǽ: 'æ' };
const LAPSES = new Map(ACCENTED.trim().split(/\s+/).map((word) => word.normalize('NFC'))
  .map((word) => [word.replace(/[áéíóúýǽ]/g, (c) => BARE[c]).replace(/\u0301/g, ''), word]));

/** The word with its accent, if it is one of these and has none; a capital vowel is left bare, as the source leaves it. */
export function accentedLapse(word: string): string | undefined {
  const right = LAPSES.get(word.toLowerCase());
  if (!right || (word.length > 1 && word === word.toUpperCase())) return undefined;
  const lower = word.toLowerCase();
  if (word[0] === lower[0]) return word === lower ? right : undefined;
  return word.slice(1) === lower.slice(1) && right[0] === lower[0] ? word[0] + right.slice(1) : undefined;
}

/**
 * Words the source accents once or twice on another syllable than everywhere else («seréno lumíne»,
 * «glóriosa», «díligitis»), and which are no other word so: read through on 22 December 2026. Left
 * alone, being good Latin both ways: «óccidit», «ádvenit», «incídit», «convénit», «vidéris», «sequéris»,
 * «revérteris», «condítus».
 */
const MISPLACED: Record<string, string> = Object.fromEntries(`
  solíta:sólita glóriosa:gloriósa décora:decóra tempóre:témpore fídelis:fidélis néscitis:nescítis hóminibus:homínibus éremo:erémo alácri:álacri
  díligitis:dilígitis béati:beáti béatus:beátus virgínem:vírginem bethlehém:béthlehem esúrit:ésurit díebus:diébus lumíne:lúmine
  pectóre:péctore gratíarum:gratiárum tenébræ:ténebræ testámentum:testaméntum altéri:álteri abnéget:ábneget eténim:étenim
  fámiliam:famíliam perséquentibus:persequéntibus sacrámentis:sacraméntis revelatá:reveláta sacríficio:sacrifício
  immáculatum:immaculátum crucífixus:crucifíxus imagínem:imáginem lætitíæ:lætítiæ resídens:résidens colláudate:collaudáte
  pláteis:platéis creátura:creatúra edúxisti:eduxísti dicítis:dícitis cherubím:chérubim adiúva:ádiuva triádi:tríadi edócet:édocet
  ámicus:amícus intíme:íntime quamóbrem:quámobrem tántaque:tantáque discíplina:disciplína mísitque:misítque filióli:filíoli
  fílioli:filíoli homília:homilía eucharistía:eucharístia nécessitas:necéssitas facúltate:facultáte díscrimen:discrímen
`.trim().normalize('NFC').split(/\s+/).map((pair) => pair.split(':')));

/** The word with its accent on its own syllable, if it is one of these. */
export function restressed(word: string): string | undefined {
  const lower = word.toLowerCase(), right = MISPLACED[lower];
  if (!right || word.slice(1) !== lower.slice(1)) return undefined;
  return word[0] === lower[0] ? right : right[0].toUpperCase() + right.slice(1);
}

/**
 * A liturgical text with those words accented. Only in a line that has accents («Pro virgine et martyre:»
 * and other rubrics have none), unless `always`, for the invitatories the source prints with none.
 */
export function accentLapses(text: string, always = false): string {
  return text.normalize('NFC').split('\n').map((line) => {
    if (!always && !/[áéíóúýǽ]/.test(line)) return line;
    // A rubric inside the line («Pro virgine et martyre:», «6. Pro uno defuncto:») stays as printed.
    return line.split(/((?:Pro|In|Ad) [^:.«]{3,60}:)/).map((part, k) => (k % 2 ? part : part
      .replace(/(?<![\p{L}\p{M}>&]|⟦[^⟧]*|<[^>]*)\p{L}+(?![\p{L}\p{M}<])/gu, (word) => restressed(word) ?? accentedLapse(word) ?? word))).join('');
  }).join('\n');
}

/**
 * Volumes III and IV of the Liturgia Horarum leave a capital vowel bare («Israel», «Omnia», «Unice»);
 * volumes I and II accent it («Ísrael», «Ómnia», «Únice»), and this one book drew on all four. It accents
 * them all. The list is every such word in the book whose small-letter form is always accented on its
 * first letter (22 December 2026); not here: «Eadem» (éadem, eádem), «Excidit» and «Edit», which are two words.
 */
const CAPITALS = new Map(`
  áaron ábiit ábraham ábrahæ ábstuli ábstulit áccidit áccipe áccipis áctibus áctio áddidit áddimus ádeo áderat
  ádiuva ádiuvet ádsumus ádvocans áerem áfferant ágite ália álias álibi álii áliis álios áliter áliud álius áliæ
  álleva állevat álliga áltera álterum ámalec ámbula ámbulans ámodo ámove ámplius ángeli ángelis ángelo ángelos
  ángelum ángelus ánima ánimam ánimas ánimo ánimæ ántea ántequam ánulo áperi áperis áquilæ árabum árguam ártifex
  ártubus áruit ásia áspera áspice áspicis ássidet ástitit átria áttamen áttrahe áudiam áudiat áudiens áudies áudiet
  áudio áuferam áuferens áuferes áuferet áurea áureum áuribus édidit éfficax éice élige émicat éphesi éphraim
  équidem érige éripe éritis érue ésurit étenim étiam éxcipis éxcita éxiit éxodi éxpedit éxprimi éxsules íbimus ídeo
  ígitur ígneo íllico ímpera ímpetret ímpetum ímpetus ímpii íncipit ínclita ínclitos ínclitus ínclyto íncola íncrepa
  íncrepat íncrepet índica índice índolem índoles índuit ínerat ínnocens ínnova ínopum ínsere ínsitam ínspice
  ínsulas ínsuper ínterim íntonat ínvicem ínvocat írruit írruunt ísaac ísrael ítaque íterum ítidem óbsecro óculi
  óculis óculos óculus ódio ódium óleo ómega ómnia ómnibus ómnium ópera óperam ópere óperis óperit óperum ópifex
  óptima óptimam óptime óptimi óptimum óptimus órdine órdinem órdini órdinis óriens óritur órphanis óstia úbinam
  última último últimum únctio úndecim úndique únice únicus únio únitas úsquequo útere útile útinam útique útpote
  áfrica ágatha ágatham ámputa áudient émmaus éxitus ímpleat órdines últio ǽquitas ássides édomas émicas
  ǽdibus édite ǽmulor ǽthiops
`.trim().split(/\s+/).map((word) => word.normalize('NFC')).map((word) => [word.replace(/[áéíóúýǽ]/g, (c) => BARE[c]), word]));

function accentCapital(run: string, skip: RegExp): string {
  const word = run.replace(skip, '');
  if (!/^[AEIOUYÆ]\p{Ll}/u.test(word)) return run;
  const right = CAPITALS.get(word.toLowerCase());
  if (!right) return run;
  // The word's first letter, past any mark or note before it.
  let at = 0;
  for (let m; (m = run.slice(at).match(/^(?:<[^>]*>|\([^()]*\))/)); ) at += m[0].length;
  return run.slice(0, at) + right[0].toUpperCase() + run.slice(at + 1);
}

/** A text's capitals with their accents; it may be pointed (`<strong>Is</strong>rael`). */
export function accentCapitals(text: string): string {
  return text.normalize('NFC').replace(/(?:<\/?(?:em|strong)>|\p{L})+/gu, (run) => accentCapital(run, /<[^>]*>/g));
}

/** The same in a score's words, but for its first, whose capital is the great initial. */
export function accentScoreCapitals(gabc: string): string {
  const head = gabc.indexOf('%%');
  const at = head < 0 ? 0 : head + 2; // The tones' appendix has some without a heading.
  let first = true;
  return gabc.slice(0, at) + gabc.slice(at).normalize('NFC').replace(/(?:\([^()]*\)|\p{L})+/gu, (run) => {
    if (!/\p{L}/u.test(run.replace(/\([^()]*\)/g, ''))) return run;
    if (first) { first = false; return run; }
    return accentCapital(run, /\([^()]*\)/g);
  });
}

/** An English score's straight quotation marks curled: the chant font sets «"» as a closing one everywhere. */
export function curlScoreQuotes(gabc: string): string {
  const at = gabc.indexOf('%%') + 2;
  if (at < 2) return gabc;
  return gabc.slice(0, at) + gabc.slice(at).replace(/\([^()]*\)|<[^>]*>|"/g, (m) => (m[0] !== '"' ? m : '\u0000'))
    .replace(/\u0000(?=\p{L})/gu, '“').replace(/\u0000/g, '”');
}
