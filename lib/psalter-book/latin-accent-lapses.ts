/**
 * Words the book prints now and then without the accent it gives them everywhere else («supplices»,
 * «gaudia», «superbiam»): the source's lapses, and hymns and antiphons taken from scores that write no
 * accents («Iam lucis orto sidere»). Each has one accentuation only, by the book's own count of its
 * liturgical texts, read through on 22 December 2026. Not here: words that are two («occidit», «maria»),
 * the names printed both ways (Abraham, Israel, Isaac), and doxologies' «Unice».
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
  virórum víscera vítia vivénte vívere vívido vocábitur vocánte volénte voluntátem ætérna ætérne ætérno ætérnum
`;

const BARE: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y', ǽ: 'æ' };
const LAPSES = new Map(ACCENTED.trim().split(/\s+/).map((word) => word.normalize('NFC'))
  .map((word) => [word.replace(/[áéíóúýǽ]/g, (c) => BARE[c]), word]));

/** The word with its accent, if it is one of these and has none; a capital vowel is left bare, as the source leaves it. */
export function accentedLapse(word: string): string | undefined {
  const right = LAPSES.get(word.toLowerCase());
  if (!right || (word.length > 1 && word === word.toUpperCase())) return undefined;
  const lower = word.toLowerCase();
  if (word[0] === lower[0]) return word === lower ? right : undefined;
  return word.slice(1) === lower.slice(1) && right[0] === lower[0] ? word[0] + right.slice(1) : undefined;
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
      .replace(/(?<![\p{L}\p{M}>&]|⟦[^⟧]*|<[^>]*)\p{L}+(?![\p{L}\p{M}<])/gu, (word) => accentedLapse(word) ?? word))).join('');
  }).join('\n');
}
