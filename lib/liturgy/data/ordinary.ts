/** Stable bilingual texts from the Roman Ordinary. */

export const TE_DEUM = {
  en: `You are God: we praise you;
You are the Lord: we acclaim you;
You are the eternal Father:
All creation worships you.

To you all angels, all the powers of heaven,
Cherubim and Seraphim, sing in endless praise:
Holy, holy, holy Lord, God of power and might,
heaven and earth are full of your glory.

The glorious company of apostles praise you.
The noble fellowship of prophets praise you.
The white-robed army of martyrs praise you.

Throughout the world the holy Church acclaims you:
Father, of majesty unbounded,
your true and only Son, worthy of all worship,
and the Holy Spirit, advocate and guide.

You, Christ, are the king of glory,
the eternal Son of the Father.

When you became man to set us free
you did not spurn the Virgin’s womb.

You overcame the sting of death,
and opened the kingdom of heaven to all believers.

You are seated at God’s right hand in glory.
We believe that you will come, and be our judge.

Come then, Lord, and help your people,
bought with the price of your own blood,
and bring us with your saints
to glory everlasting.

℣. Save your people, Lord, and bless your inheritance.
℟. Govern and uphold them now and always.
℣. Day by day we bless you.
℟. We praise your name for ever.
℣. Keep us today, Lord, from all sin.
℟. Have mercy on us, Lord, have mercy.
℣. Lord, show us your love and mercy;
℟. for we put our trust in you.
℣. In you, Lord, is our hope:
℟. and we shall never hope in vain.`,
  la: `Te Deum laudámus: * te Dóminum confitémur.
Te ætérnum Patrem * omnis terra venerátur.
Tibi omnes ángeli, *
tibi cæli et univérsæ potestátes:
tibi chérubim et séraphim *
incessábili voce proclámant:
Sanctus, * Sanctus, * Sanctus *
Dóminus, Deus Sábaoth.
Pleni sunt cæli et terra * maiestátis glóriæ tuæ.

Te gloriósus * Apostolórum chorus,
te prophetárum * laudábilis númerus,
te mártyrum candidátus * laudat exércitus.
Te per orbem terrárum *
sancta confitétur Ecclésia,
Patrem * imménsæ maiestátis;
venerándum tuum verum * et únicum Fílium;
Sanctum quoque * Paráclitum Spíritum.

Tu rex glóriæ, * Christe.
Tu Patris * sempitérnus es Fílius.
Tu, ad liberándum susceptúrus hóminem, *
non horruísti Vírginis úterum.
Tu, devícto mortis acúleo, *
aperuísti credéntibus regna cælórum.
Tu ad déxteram Dei sedes * in glória Patris.
Iudex créderis * esse ventúrus.
Te ergo quǽsumus, tuis fámulis súbveni, *
quos pretióso sánguine redemísti.
Ætérna fac cum sanctis tuis * in glória numerári.

Salvum fac pópulum tuum, Dómine, *
et bénedic hereditáti tuæ.
Et rege eos * et extólle illos usque in ætérnum.
Per síngulos dies * benedícimus te;
et laudámus nomen tuum in sǽculum *
et in sǽculum sǽculi.
Dignáre, Dómine, die isto *
sine peccáto nos custodíre.
Miserére nostri, Dómine, * miserére nostri.
Fiat misericórdia tua, Dómine, super nos, *
quemádmodum sperávimus in te.
In te, Dómine, sperávi: *
non confúndar in ætérnum.`,
} as const;

export type ComplineDay =
  | 'saturday'
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday';

type BilingualText = Readonly<{ en: string; la: string }>;

export interface ComplineOrdinary {
  psalmAntiphons: readonly BilingualText[];
  reading: BilingualText;
  prayer: BilingualText;
}

/**
 * The fixed seven-day Compline ordinary, transcribed from Liturgia Horarum I,
 * pp. 563-580 (local extraction PDFs 932-949).  `saturday` and `sunday` are
 * the book's forms after First and Second Vespers respectively, not merely
 * civil-day labels.
 *
 * The English is a fresh, unofficial machine-produced translation of the
 * Latin typical edition.  The office engine displays the notice below when
 * these English texts are used.
 */
export const COMPLINE_TRANSLATION_NOTICE =
  'Unofficial machine-produced English translation of the fixed Compline texts from the Latin typical edition; not an approved liturgical translation.';

export const COMPLINE_ORDINARY: Record<ComplineDay, ComplineOrdinary> = {
  saturday: {
    psalmAntiphons: [
      {
        en: 'Have mercy on me, O Lord, and hear my prayer.',
        la: 'Miserére mei, Dómine, et exáudi oratiónem meam.',
      },
      {
        en: 'In the night, bless the Lord.',
        la: 'In nóctibus benedícite Dóminum.',
      },
    ],
    reading: {
      en: 'Hear, O Israel: the Lord our God is the one Lord. You shall love the Lord your God with all your heart, with all your soul, and with all your strength. Let these words which I command you today be in your heart. Teach them diligently to your children, and speak of them when you sit in your house and when you walk on the way, when you lie down and when you rise. (Dt 6:4-7)',
      la: 'Audi, Israël: Dóminus Deus noster Dóminus unus est. Díliges Dóminum Deum tuum ex toto corde tuo et ex tota ánima tua et ex tota fortitúdine tua. Erúntque verba hæc, quæ ego præcípio tibi hódie, in corde tuo, et inculcábis ea fíliis tuis et loquéris ea sedens in domo tua et ámbulans in itínere, decúmbens atque consúrgens. (Dt 6,4-7)',
    },
    prayer: {
      en: 'Let us pray.\nVisit us, we pray, O Lord, throughout this night, so that, rising at dawn by your power, we may rejoice in the resurrection of your Christ. Who lives and reigns for ever and ever. Amen.',
      la: 'Orémus.\nVísita nos, quǽsumus, Dómine, hac nocte præsénti, ut, dilúculo tua virtúte surgéntes, de resurrectióne Christi tui gaudére valeámus. Qui vivit. Amen.',
    },
  },
  sunday: {
    psalmAntiphons: [{
      en: 'He will shelter you with his wings; you will not fear the terror of the night.',
      la: 'Alis suis obumbrábit tibi; non timébis a timóre noctúrno.',
    }],
    reading: {
      en: 'They shall see the face of the Lord, and his name shall be upon their foreheads. Night shall be no more, and they shall need neither the light of a lamp nor the light of the sun, for the Lord God shall shine upon them, and they shall reign for ever and ever. (Rv 22:4-5)',
      la: 'Vidébunt fáciem Dómini, et nomen eius in fróntibus eórum. Et nox ultra non erit, et non egent lúmine lucérnæ neque lúmine solis, quóniam Dóminus Deus illuminábit super illos, et regnábunt in sǽcula sæculórum. (Apc 22,4-5)',
    },
    prayer: {
      en: 'Let us pray.\nHear our humble prayer, O Lord: having celebrated on this day the mystery of the Lord’s resurrection, may we rest in your peace, secure from every evil, and rise joyfully to praise you. Through Christ our Lord. Amen.',
      la: 'Orémus.\nVox nostra te, Dómine, humíliter deprecétur, ut, domínicæ resurrectiónis hac die mystério celebráto, in pace tua secúri a malis ómnibus quiescámus, et in tua resurgámus laude gaudéntes. Per Christum. Amen.',
    },
  },
  monday: {
    psalmAntiphons: [{
      en: 'You, O Lord God, are patient and rich in mercy.',
      la: 'Tu, Dómine Deus, pátiens et multæ misericórdiæ.',
    }],
    reading: {
      en: 'God has destined us to gain salvation through our Lord Jesus Christ, who died for us, so that whether we are awake or asleep, we may live together with him. (1 Thes 5:9-10)',
      la: 'Pósuit nos Deus in acquisitiónem salútis per Dóminum nostrum Iesum Christum, qui mórtuus est pro nobis, ut sive vigilémus sive dormiámus, simul cum illo vivámus. (1 Thess 5,9-10)',
    },
    prayer: {
      en: 'Let us pray.\nGrant our bodies healthful rest, O Lord, and make the seeds we have sown today by our labor spring up into an everlasting harvest. Through Christ our Lord. Amen.',
      la: 'Orémus.\nQuiétem, Dómine, corpóribus nostris tríbue salutárem et, quæ fúdimus hódie sémina per labórem, fac ut messem gérminent sempitérnam. Per Christum. Amen.',
    },
  },
  tuesday: {
    psalmAntiphons: [{
      en: 'Do not hide your face from me, for in you I have hoped.',
      la: 'Non abscóndas fáciem tuam a me, quia in te sperávi.',
    }],
    reading: {
      en: 'Be sober and watchful. Your adversary the devil prowls around like a roaring lion, seeking someone to devour. Resist him, firm in faith. (1 Pt 5:8-9a)',
      la: 'Sóbrii estóte, vigiláte. Adversárius vester Diábolus tamquam leo rúgiens círcuit quærens quem dévoret. Cui resístite fortes fide. (1 Pe 5,8-9a)',
    },
    prayer: {
      en: 'Let us pray.\nIn your goodness, O Lord, enlighten this night, we pray, and grant that we, your servants, may sleep in peace and rise with joy in your name to the brightness of a new day. Through Christ our Lord. Amen.',
      la: 'Orémus.\nNoctem istam, quǽsumus, Dómine, benígnus illúmina et ita fac in pace nos tuos fámulos obdormíre, ut læti ad novi diéi claritátem in tuo nómine suscitémur. Per Christum. Amen.',
    },
  },
  wednesday: {
    psalmAntiphons: [
      {
        en: 'Be for me a God of protection and a house of refuge.',
        la: 'Esto mihi in Deum protectórem et in domum refúgii.',
      },
      {
        en: 'Out of the depths I cry to you, O Lord.',
        la: 'De profúndis clamávi ad te, Dómine.',
      },
    ],
    reading: {
      en: 'Do not sin; do not let the sun go down upon your anger, and give no place to the devil. (Eph 4:26-27)',
      la: 'Nolíte peccáre; sol non óccidat super iracúndiam vestram, et nolíte locum dare Diábolo. (Eph 4,26-27)',
    },
    prayer: {
      en: 'Let us pray.\nLord Jesus Christ, gentle and humble, who declare your yoke sweet and your burden light to those who follow you, accept the prayers and works of this day and grant us rest, that it may make us readier for your service. Who live and reign for ever and ever. Amen.',
      la: 'Orémus.\nDómine Iesu Christe, qui iugum suáve te sequéntibus onúsque leve pérhibes mitis et húmilis, dignáre huius diéi vota et ópera nostra suscípere et quiétem tribúere, qua tuo nos fácias servítio promptióres. Qui vivis. Amen.',
    },
  },
  thursday: {
    psalmAntiphons: [{
      en: 'My body will rest in hope.',
      la: 'Caro mea requiéscet in spe.',
    }],
    reading: {
      en: 'May the God of peace himself sanctify you completely, and may your whole spirit and soul and body be kept blameless at the coming of our Lord Jesus Christ. (1 Thes 5:23)',
      la: 'Ipse Deus pacis sanctíficet vos per ómnia, et ínteger spíritus vester et ánima et corpus sine queréla in advéntu Dómini nostri Iesu Christi servétur. (1 Thess 5,23)',
    },
    prayer: {
      en: 'Let us pray.\nLord our God, renew us, wearied by the day’s labor, with peaceful sleep, so that, always restored by your help, we may be devoted to you in body and mind. Through Christ our Lord. Amen.',
      la: 'Orémus.\nDómine Deus noster, diúrno labóre fatigátos quiéto sopóre nos réfove, ut, tuo semper auxílio recreáti, tibi córpore simus et mente devóti. Per Christum. Amen.',
    },
  },
  friday: {
    psalmAntiphons: [{
      en: 'By day and by night I cry before you, O Lord.',
      la: 'In die clamávi et nocte coram te, Dómine.',
    }],
    reading: {
      en: 'You are in our midst, O Lord, and your name is invoked over us; do not forsake us, O Lord our God. (cf. Jer 14:9b)',
      la: 'Tu autem in médio nostri es, Dómine, et nomen tuum invocátum est super nos; ne derelínquas nos, Dómine Deus noster. (Cf. Ier 14,9b)',
    },
    prayer: {
      en: 'Let us pray.\nGrant, almighty God, that we may cling faithfully to your Only Begotten Son in his burial and so merit to rise with him to newness of life. Who lives and reigns for ever and ever. Amen.',
      la: 'Orémus.\nConcéde nos, omnípotens Deus, ita sepúlto Unigénito tuo fidéliter inhærére, ut cum ipso in novitáte vitæ resúrgere mereámur. Qui vivit. Amen.',
    },
  },
};

/** The alternative appointed after either Vespers of a solemnity outside Sunday. */
export const COMPLINE_WEEKDAY_SOLEMNITY_PRAYER: BilingualText = {
  en: 'Let us pray.\nVisit this dwelling, we pray, O Lord, and drive far from it all snares of the enemy. May your holy angels dwell here to keep us in peace, and may your blessing remain always upon us. Through Christ our Lord. Amen.',
  la: 'Orémus.\nVísita, quǽsumus, Dómine, habitatiónem istam et omnes insídias inimíci ab ea longe repélle; ángeli tui sancti hábitent in ea, qui nos in pace custódiant; et benedíctio tua sit super nos semper. Per Christum. Amen.',
};

export const COMPLINE_RESPONSORY = {
  ordinary: {
    en: '℟. br. Into your hands, O Lord, * I commend my spirit. Into your hands.\n℣. You have redeemed us, O Lord, God of truth. * I commend my spirit. Glory be to the Father. Into your hands.',
    la: '℟. br. In manus tuas, Dómine, * Comméndo spíritum meum. In manus.\n℣. Redemísti nos, Dómine, Deus veritátis. * Comméndo spíritum meum. Glória Patri. In manus.',
  },
  easter: {
    en: '℟. br. Into your hands, O Lord, I commend my spirit. * Alleluia, alleluia. Into your hands.\n℣. You have redeemed us, O Lord, God of truth. * Alleluia, alleluia. Glory be to the Father. Into your hands.',
    la: '℟. br. In manus tuas, Dómine, comméndo spíritum meum. * Allelúia, allelúia. In manus.\n℣. Redemísti nos, Dómine, Deus veritátis. * Allelúia, allelúia. Glória Patri. In manus.',
  },
} as const;

export const COMPLINE_GOSPEL_ANTIPHON: BilingualText = {
  en: 'Save us, O Lord, while we are awake; guard us while we sleep, that we may keep watch with Christ and rest in peace.',
  la: 'Salva nos, Dómine, vigilántes, custódi nos dormiéntes, ut vigilémus cum Christo et requiescámus in pace.',
};

export const COMPLINE_MARIAN_ANTIPHONS = {
  alma: {
    en: 'Loving Mother of the Redeemer, who remain the open gate of heaven and star of the sea, come to the aid of your falling people who strive to rise. You who, to nature’s wonder, bore your holy Creator, Virgin before and after, who received that Ave from Gabriel’s lips, have mercy on sinners.',
    la: 'Alma Redemptóris Mater, quæ pérvia cæli\nporta manes, et stella maris, succúrre cadénti,\nsúrgere qui curat, pópulo; tu, quæ genuísti,\nnatúra miránte, tuum sanctum Genitórem,\nVirgo prius ac postérius, Gabriélis ab ore\nsumens illud Ave, peccatórum miserére.',
  },
  ave: {
    en: 'Hail, Queen of heaven; hail, Lady of the angels. Hail, root; hail, gate, from whom the Light arose for the world. Rejoice, glorious Virgin, beautiful above all; farewell, O most gracious one, and plead with Christ for us.',
    la: 'Ave, Regína cælórum,\nave, Dómina angelórum,\nsalve, radix, salve, porta,\nex qua mundo lux est orta.\nGaude, Virgo gloriósa,\nsuper omnes speciósa;\nvale, o valde decóra,\net pro nobis Christum exóra.',
  },
  reginaCaeli: {
    en: 'Queen of heaven, rejoice, alleluia, for he whom you were worthy to bear, alleluia, has risen as he said, alleluia. Pray for us to God, alleluia.',
    la: 'Regína cæli, lætáre, allelúia,\nquia quem meruísti portáre, allelúia,\nresurréxit sicut dixit, allelúia;\nora pro nobis Deum, allelúia.',
  },
  salve: {
    en: 'Hail, holy Queen, Mother of mercy, our life, our sweetness, and our hope, hail. To you we cry, exiled children of Eve; to you we sigh, mourning and weeping in this valley of tears. Turn then, our advocate, your merciful eyes toward us, and after this exile show us Jesus, the blessed fruit of your womb. O merciful, O loving, O sweet Virgin Mary.',
    la: 'Salve, Regína, mater misericórdiæ;\nvita, dulcédo et spes nostra, salve.\nAd te clamámus, éxsules fílii Evæ.\nAd te suspirámus, geméntes et flentes\nin hac lacrimárum valle.\nEia ergo, advocáta nostra,\nillos tuos misericórdes óculos ad nos convérte.\nEt Iesum, benedíctum fructum ventris tui,\nnobis post hoc exsílium osténde.\nO clemens, o pia, o dulcis Virgo María.',
  },
} as const;

export function complineMarianAntiphon(
  season: 'ordinary' | 'advent' | 'christmas' | 'lent' | 'easter',
): BilingualText {
  // GILH 92 requires Regina caeli throughout Easter. Outside Easter it
  // permits one of the approved antiphons; this deterministic seasonal
  // policy selects one without pretending that the alternatives are banned.
  if (season === 'easter') return COMPLINE_MARIAN_ANTIPHONS.reginaCaeli;
  if (season === 'advent' || season === 'christmas') return COMPLINE_MARIAN_ANTIPHONS.alma;
  if (season === 'lent') return COMPLINE_MARIAN_ANTIPHONS.ave;
  return COMPLINE_MARIAN_ANTIPHONS.salve;
}
