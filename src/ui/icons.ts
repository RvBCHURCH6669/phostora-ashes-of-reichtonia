/** Small pixel icons, drawn as rows of letters. Each letter is a colour. */
const COLOURS: Record<string, string> = {
  k: '#08040e', w: '#efe6ff', g: '#a99bcb', d: '#5b4d86', r: '#e0304e', p: '#ff8fa0', y: '#f4c667', o: '#e8742c',
  b: '#6fc3ff', n: '#7a4a2a', c: '#4fe0c8', m: '#8a5a24', e: '#7fe86a', f: '#2f8a3e', v: '#b07aff', u: '#5a2ea0', l: '#c8f0ff', s: '#e8b48c', t: '#7a0e22',
};

const ART: Record<string, string[]> = {
  menu: ['..........', 'wwwwwwwwww', 'gggggggggg', '..........', 'wwwwwwwwww', 'gggggggggg', '..........', 'wwwwwwwwww', 'gggggggggg', '..........'],
  bag: ['....mmmm....', '...m....m...', '...m....m...', '..kkkkkkkk..', '.knnnnnnnnk.', 'knmnnnnnnmnk', 'knnnnnnnnnnk', 'kkkkkyykkkkk', 'knnnkyyknnnk', 'knnnnkknnnnk', 'knmnnnnnnmnk', '.kkkkkkkkkk.'],
  tick: ['..........', '.........y', '........yy', '.......yy.', 'y.....yy..', 'yy...yy...', '.yy.yy....', '..yyy.....', '...y......', '..........'],
  coin: ['...yyyy...', '.yywwyyyo.', '.ywyyyyyo.', 'yywyyoyyoo', 'yyyyyoyyoo', 'yyyyyoyyoo', 'yyyyyoyyoo', '.yyyyyyoo.', '.yyyyyooo.', '...oooo...'],
  dodge: ['....ww......', '...wwww.....', '....ww..g...', '..cwww...g..', '.ccwwwww.g..', 'ccc.ww..gg..', 'cc..www.g...', 'c..ww.ww....', '..ww...ww...', '.ww.....w...', 'g..g..g.....', '.g..g..g..g.'],
  potion: ['....kkkk....', '....knnk....', '....kwwk....', '....kwwk....', '...kwrrwk...', '..kwrrrrwk..', '.kwrprrrrwk.', '.kwprrrrrwk.', '.kwrrrrrrwk.', '.kwrrrrrrwk.', '..kwrrrrwk..', '...kkkkkk...'],
  attack: ['..........ww', '.........wwg', '........wwg.', '.......wwg..', '......wwg...', '.....wwg....', 'y...wwg.....', '.y.wwg......', '..ywg.......', '..yy........', '.m..y.......', 'm....y......'],
  bow: ['.nn.........', '.wmn........', '.w.mn.......', '.w..mn......', '.w...mn.....', 'gwggggmgggy.', 'gwggggmgggyy', '.w...mn.....', '.w..mn......', '.w.mn.......', '.wmn........', '.nn.........'],
  staff: ['.......bbb..', '......bwwcb.', '.....nbwccb.', '.....nbcccb.', '.....nnbbb..', '.....mnn....', '....mn......', '...mn.......', '..mn........', '.mn.........', 'mn..........', 'n...........'],
  block: ['.kkkkkkkkkk.', 'kwggggggggdk', 'kgyyyyyyyydk', 'kgyddyydd.dk', 'kgyddyydd.dk', 'kgyyyyyyyydk', 'kgyddyydd.dk', 'kgyddyydd.dk', '.kgyyyyyydk.', '..kgyyyydk..', '...kgyydk...', '....kkkk....'],
  interact: ['....ww......', '...wkkw.....', '...wkkw.....', '...wkkwww...', '...wkkwkkww.', '.wwwkkwkkwkw', 'wkkwkkkkkkkw', 'wkkkkkkkkkkw', '.wkkkkkkkkkw', '..wkkkkkkkw.', '...wkkkkkw..', '...wwwwwww..'],
  command: ['.nk.........', '.nkrrrrrr...', '.nkrrrrrrrr.', '.nkrryyrrr..', '.nkrryyrr...', '.nkrrrrrrr..', '.nkrrrrrrrr.', '.nk.........', '.nk.........', '.nk.........', '.nk.........', '.nk.........'],
  ability1: ['.....yy.....', '....yyyy....', '....yooy....', '...yyooyy...', 'yyyyoooyyyyy', '.yyooooooyy.', '..yyooooyy..', '..yoooooy...', '.yyoyyyoyy..', '.yyyy.yyyy..', 'yyy.....yyy.', '............'],
  ability2: ['....bbbb....', '..bbwwwwbb..', '.bww....wwb.', '.bw..bb..wb.', 'bw..bwwb..wb', 'bw.bwccwb.wb', 'bw.bwccwb.wb', 'bw..bwwb..wb', '.bw..bb..wb.', '.bww....wwb.', '..bbwwwwbb..', '....bbbb....'],
};

Object.assign(ART, {
  male: ['......bbbbbb', '........bbbb', '.......bbbbb', '......bbb.bb', '..bbbbbb..bb', '.bbbbbb.....', 'bb....bb....', 'bb....bb....', 'bb....bb....', 'bb....bb....', '.bb..bb.....', '..bbbb......'],
  female: ['...pppp...', '..pp..pp..', '.pp....pp.', '.pp....pp.', '.pp....pp.', '..pp..pp..', '...pppp...', '....pp....', '..pppppp..', '..pppppp..', '....pp....', '....pp....'],
  dice: ['.kkkkkkkkkk.', 'kwwwwwwwwwgk', 'kwrrwwwrrwgk', 'kwrrwwwrrwgk', 'kwwwwwwwwwgk', 'kwwwwrrwwwgk', 'kwwwwrrwwwgk', 'kwwwwwwwwwgk', 'kwrrwwwrrwgk', 'kwrrwwwrrwgk', 'kgggggggggdk', '.kkkkkkkkkk.'],
});

/** What companions can be told, the next command, and the character sheet. */
Object.assign(ART, {
  command_attack: ['.....rr.....', '.....rr.....', '...rrrrrr...', '..rr....rr..', '..r..rr..r..', 'rrr.rwwr.rrr', 'rrr.rwwr.rrr', '..r..rr..r..', '..rr....rr..', '...rrrrrr...', '.....rr.....', '.....rr.....'],
  command_hold: ['.kkkkkkkkkk.', '.kbbbbbbbbk.', '.kbwwwwwwbk.', '.kbwbbbbwbk.', '.kbwbwwbwbk.', '.kbwbwwbwbk.', '.kbwbbbbwbk.', '.kbbwwwwbbk.', '..kbbwwbbk..', '...kbbbbk...', '....kbbk....', '.....kk.....'],
  command_follow: ['............', '.ww.........', '.ww...yy....', 'wwww..yyy...', '.ww...yyyy..', '.wwyyyyyyyy.', 'w..wyyyyyyy.', 'w..w..yyyy..', '.ww...yyy...', '.ww...yy....', 'w..w........', 'w..w........'],
  command_next: ['....yyyy....', '..yyyyyyyy..', '.yyy....yyy.', '.yy......yy.', 'yy........yy', 'yy....yyyyyy', '.......yyyy.', '........yy..', '.yy.....yy..', '.yyy..yyyy..', '..yyyyyyy...', '....yyy.....'],
  person: ['....wwww....', '...wwwwww...', '...wwwwww...', '...wwwwww...', '....wwww....', '..bbbwwbbb..', '.bbbbbbbbbb.', '.bbbbyybbbb.', '.bb.byyb.bb.', '.bb.bbbb.bb.', '....b..b....', '...bb..bb...'],
});
Object.assign(ART, {
  keys: ['..yyy.......', '.yy.yy......', '.y...y..yyy.', '.yy.yy.yy.yy', '..yyy..y...y', '...y...yy.yy', '...y....yyy.', '...yy....y..', '...y.....y..', '...yy....yy.', '.........y..', '.........yy.'],
});
Object.assign(ART, {
  fire: ['.....r......', '....rr..r...', '....ror.rr..', '...roor.or..', '..rooorroor.', '..royoooyor.', '..royyoyyor.', '..royywyyor.', '...rrooorr..', '.mm..nn..mm.', '..nnnnnnnn..', '.mm..nn..mm.'],
});
/** The class abilities, the spells, and the ways to bend them. */
Object.assign(ART, {
  second_wind: ['............', '..rr...rr...', '.rpprrrrrr..', '.rprrrrrrr..', '.rrrrrrrrr..', '..rrrrrrr...', '...rrrrr..l.', '....rrr..ll.', '.lll.r..ll..', 'l...l..ll...', '...lllll....', '............'],
  action_surge: ['..........ww', '.........wwg', '..o.....wwg.', '.oo....wwg..', '......wwg.oo', '.o...wwg..o.', '.oo.wwg.....', 'y..wwg..oo..', '.yywg..o....', '..yy........', '.m.yy.......', 'm...y.......'],
  rage: ['...tttttt...', '..trrrrrrt..', '.trrrrrrrrt.', 'trkrrrrrrkrt', 'trkkrrrrkkrt', 'trrwkrrkwrrt', 'trrrrrrrrrrt', 'trrkkkkkkrrt', 'trrkwkwkkrrt', '.trkkwkwkrt.', '..trrrrrrt..', '...tttttt...'],
  reckless_attack: ['.yy......yy.', 'yoow....wooy', 'yowwg..gwwoy', '.wwggnngww..', '..gg.nn.g...', '.....nn.....', '....nnnn....', 'o..nn..nn..o', 'oonn.oo.nnoo', '.nno.yy.onn.', 'nnooyyyyoonn', 'n..oyywyyo.n'],
  lay_on_hands: ['.....y......', '..y.....y...', '....www.....', 'y..wssww..y.', '...wssswww..', '.w.wsssssw..', 'wswwsssssw..', 'wsswssssw...', '.wsssssssw..', '..wsssssw...', '...wsssw..y.', '.y..www.....'],
  holy_smite: ['.....yy.....', '.y...yy...y.', '..y.wwww.y..', '...ywggwy...', 'yy.wwggww.yy', '...ywggwy...', '..y.wggw.y..', '.y..wggw..y.', '...yyyyyy...', '.....nn.....', '.....nn.....', '.....yy.....'],
  cutthroat: ['.........ww.', '........wwg.', '.......wwg..', '......wwg...', '.....wwg....', '.y..wwg.....', '.yywwg......', '..yyg...r...', '.nnyy...r...', 'nn..y..rrr..', 'n......rpr..', '........r...'],
  vanish: ['....uuuu....', '...uvvvvu...', '..uvkkkkvu..', '..uvkwkwku..', '..uvkkkkvu..', '...uvkkvu...', '..uvvuuvvu..', '.uvvuvvuvvu.', '.uvuvvvvuvu.', '..u.uvvu.u..', '.u...uu...u.', '...u....u...'],
  wolf: ['.g........g.', 'gdg......gdg', 'gddggggggddg', 'gdgggggggggg', '.gggggggggg.', '.gykgggggky.', '.ggkggggkgg.', '..gggwwggg..', '...gwwwwg...', '...gwkkwg...', '....wrrw....', '.....ww.....'],
  hawk: ['............', 'n..........n', 'nn........nn', '.nnn....nnn.', '.nmnn..nnmn.', '..nmnnnnmn..', '...nnwwnn...', '....nkkn....', '.....yy.....', '....nnnn....', '....n..n....', '............'],
  wildsight: ['............', '....ffff....', '..ffeeeeff..', '.feewwwweef.', 'feewwyywweef', 'fewwykkywwef', 'fewwykkywwef', 'feewwyywweef', '.feewwwweef.', '..ffeeeeff..', '....ffff....', '............'],
  spell_fire: ['.....r......', '....rr..r...', '....ror.rr..', '...roor.or..', '..rooorroor.', '..royoooyor.', '.rooyyoyyor.', '.royywyyyor.', '.royywwyyor.', '.rroywwyorr.', '..rrooooor..', '....rrrr....'],
  spell_bolt: ['.........vv.', '.......vvwv.', '......vwwwv.', '.....vwwwv..', '....vvwwvv..', '.u.vvwwvv...', '..uvvwvv.u..', '.u.uvvv.u...', 'u.u.vu......', '.u.u..u.....', 'u.u.........', '.u..........'],
  spell_frost: ['.....l......', '.l...b...l..', '..b.lbl.b...', '...bbbbb....', '.l.bb.bb.l..', 'lbbb...bbbl.', '.l.bb.bb.l..', '...bbbbb....', '..b.lbl.b...', '.l...b...l..', '.....l......', '............'],
  spell_ward: ['....llll....', '..llbbbbll..', '.lb......bl.', '.lb..yy..bl.', 'lb..yyyy..bl', 'lb...yy...bl', 'lb...yy...bl', 'lb..yyyy..bl', '.lb......bl.', '.lb......bl.', '..llbbbbll..', '....llll....'],
  spell_lightning: ['.......bwb..', '......bwb...', '.....bwb....', '....bwwb....', '...bwwwwwb..', '....bbwwb...', '......wb....', '.....bwb....', '....bwb.....', '....wb......', '...bw.......', '...b........'],
  spell_roots: ['.....nn.....', '..e..nn..e..', '..ee.nn.ee..', '...nnnnnn...', '.nnn.nn.nnn.', 'nn..nnnn..nn', 'n..nn..nn..n', '..nn.nn.nn..', '.nn..nn..nn.', 'nn..n..n..nn', 'n..n....n..n', '..n......n..'],
  spell_venom: ['....eeee....', '..eeffffee..', '.effwwwwffe.', 'effwwwwwwffe', 'efwkkwwkkwfe', 'efwkkwwkkwfe', 'effwwkkwwffe', '.effwwwwffe.', '..ewkwkwwe..', '.e.eeeeee.e.', '...e..e...e.', '.e......e...'],
  arcane_recovery: ['....bbbb....', '..bbllllbb..', '.bll....llb.', '.bl......lb.', 'bl...ll...lb', 'bl..lwwl..lb', 'bl..lwwl...b', 'bl...ll.....', '.bl......b..', '.bll....bbb.', '..bbllllbbbb', '....bbbb.b..'],
  metamagic: ['.....vv.....', '.....vv.....', '....vwwv....', '....vwwv....', 'vvvvwwwwvvvv', '.vvwwyywwvv.', '..vvwyywvv..', '...vwwwwv...', '..vvwvvwvv..', '..vwvvvvwv..', '.vvv....vvv.', '.v........v.'],
  bend_bigger: ['.y...yy...y.', '..y..yy..y..', '....oooo....', '...oorroo...', '..oorrrroo..', 'yyorrwwrroyy', 'yyorrwwrroyy', '..oorrrroo..', '...oorroo...', '....oooo....', '..y..yy..y..', '.y...yy...y.'],
  bend_faster: ['............', 'y....y...w..', 'yy...yy..ww.', '.yy...yy..ww', '..yy...yy..w', '...yy...yy.w', '..yy...yy..w', '.yy...yy..ww', 'yy...yy..ww.', 'y....y...w..', '............', '............'],
  bend_twinned: ['..bbb.......', '.bllwb......', 'bllwwb......', 'blwwwb..o...', '.bwwb..o....', '..bb..o.o...', '...o.o..bb..', '....o..bwwb.', '...o..blwwwb', '......bllwwb', '......bllwb.', '.......bbb..'],
  innate_sorcery: ['.....vv.....', '....vwwv....', '...vwyywv...', '..vwyooywv..', '..vyorroyv..', '.vwyorroywv.', '.vwyoorroyv.', '.vwwyoooywv.', '..vwwyyywv..', '...vvwwvv...', '....uvvu....', '.....uu.....'],
  channel_divinity: ['.....yy.....', '.y...yy...y.', '..yy....yy..', '..y.wwww.y..', '...wwyyww...', 'yy.wyyyyw.yy', 'yy.wyyyyw.yy', '...wwyyww...', '..y.wwww.y..', '..yy....yy..', '.y...yy...y.', '.....yy.....'],
  healing_word: ['..wwwwwwww..', '.wwwwwwwwww.', 'wwwwweewwwww', 'wwwwweewwwww', 'wwweeeeeewww', 'wwweeeeeewww', 'wwwwweewwwww', 'wwwwweewwwww', '.wwwwwwwwww.', '..wwwwwwww..', '...wwg......', '..ww........'],
  inspiring_song: ['......yyyyyy', '......yyyyyy', '......yo..yo', '......yo..yo', '......yo..yo', '......yo..yo', '...yyyyo..yo', '..yyyyyoyyyo', '..yyyyoyyyyo', '...yyo.yyyyo', '........yyo.', '............'],
  vicious_mockery: ['.wwwwwwwwww.', 'wwwwwwwwwwww', 'wwkkwwwwkkww', 'wwwkkwwkkwww', 'wwwwwwwwwwww', 'wwkkkkkkkkww', 'wwkwkwkwkkww', 'wwwkrrrrkwww', 'wwwwrppwwwww', '.wwwrppwwww.', '...ww.......', '..ww........'],
});

/** The lasting gifts of the six peoples. */
Object.assign(ART, {
  gift_same_land: ['.....yy.....', '....yffy....', '...yffffy...', '..yffffffy..', '.yffeeeeffy.', 'yffeeeeeeffy', '............', '.w..w..w..w.', 'wwwwwwwwwwww', '.w..w..w..w.', '.b..b..b..b.', '.b..b..b..b.'],
  gift_aeriadors_hope: ['....llll....', '..llllb.....', '.lllb....y..', '.llb....yyy.', 'lllb.....y..', 'lllb........', 'lllb....rr.r', '.llb...rrrrr', '.lllb..rrrrr', '..llllb.rrr.', '....llll.r..', '............'],
  gift_oathbound: ['v....yy....v', 'vv..yyyy..vv', 'vvv..yy..vvv', '.vvv.yy.vvv.', '..vvyyyyvv..', '...yyyyyy...', '....yyyy....', '...y.yy.y...', '..y..yy..y..', '..o..yy..o..', '...oooooo...', '............'],
  gift_unshaken: ['..gggggggg..', '.ggwwggggdd.', '.gwwggggddd.', '.ggggggoddd.', '.gggooooddd.', '.ggo....odd.', '..ggooooddd.', '..gggggdddd.', '.dddddddddd.', 'dddddddddddd', 'kkkkkkkkkkkk', '............'],
  gift_laugh_it_off: ['.....yy.....', '.y..yyyy..y.', '..yyyyyyyy..', '..ykkyykky..', '.yyyyyyyyyy.', 'yyykkkkkkyyy', 'yyykwwwwkyyy', '.yyykrrkyyy.', '..yyykkyyy..', '..yyyyyyyy..', '.y..yyyy..y.', '.....yy.....'],
  gift_spirit_of_mysterium: ['........ff..', '......ffef..', '....ffeef...', '...feewef...', '..feewef..c.', '.ffeeeef.c..', '.feeewef....', '.feeeff...c.', '.fefff..cc..', '..ff........', '.f...c......', 'f...cc......'],
});
/** The bag, the map and the journal. */
Object.assign(ART, {
  lock: ['...kkkkk....', '..kwggdk....', '.kwk..kgk...', '.kgk..kgk...', 'kkkkkkkkkk..', 'kyyyyyyymk..', 'kyyykkyymk..', 'kyyykkyymk..', 'kyyyykyymk..', 'kyyyyyyymk..', 'kmmmmmmmmk..', 'kkkkkkkkkk..'],
  filter: ['kkkkkkkkkkkk', 'kyyyyyyyyyok', '.kyyyyyyyok.', '..kyyyyyok..', '...kyyyok...', '....kyok....', '....kyok....', '....kyok....', '....kyok....', '....kyk.....', '....kk......', '............'],
  herb: ['......ee....', '..ee.eefe...', '.eefe.ffe...', '.effe.fe.ee.', '..fe..feeffe', '...f.ffeffe.', '...fff.ff...', '....ff......', '....ff......', '....ff......', '...nnn......', '....f.......'],
  key: ['.kkkk.......', 'kyyyok......', 'kykkyok.....', 'kyk.kok.....', 'kykkyok.....', 'kyyyoykk....', '.kkkkyyokk..', '....kkyyyok.', '......kkyyok', '.......kyoyk', '.......kokk.', '........k...'],
  goal: ['....kkkk....', '...kyyyok...', '...kyyyok...', '...kyyyok...', '...kyyyok...', '....kyok....', '....kyok....', '....kyok....', '.....kk.....', '....kyok....', '....kyok....', '.....kk.....'],
  map: ['kk......kk..', 'kwwkkkkwwskk', 'kwwssswwwssk', 'kwfwsswrwssk', 'kffwsswrwssk', 'kwfwswwwrssk', 'kwwbswrrwssk', 'kwbbswwwwssk', 'kwwbbswwwssk', 'kwwssswwwssk', 'kwwkkkkwwskk', 'kk......kk..'],
  pin: ['...kkkkk....', '..krrrrrk...', '.krrppprrk..', '.krrpwprrk..', '.krrppprrk..', '.krrrrrrrk..', '..krrrrrk...', '...krrrk....', '....krk.....', '....krk.....', '.....k......', '............'],
  journal: ['.kkkkkkkkkk.', 'krrkwwwwwwwk', 'krrkwdddddwk', 'krrkwwwwwwwk', 'krrkwdddwwwk', 'krrkwwwwwwwk', 'krrkwdddddwk', 'krrkwwwwwwwk', 'krrkwddddwwk', 'krrkwwwwwwwk', 'krrkkkkkkkkk', '.kkkkkkkkkk.'],
});
/** What the story hands over. */
Object.assign(ART, {
  save: ['kkkkkkkkkk..', 'kbkwwwwkbk..', 'kbkwwwwkbbk.', 'kbkwwwwkbbk.', 'kbbkkkkbbbk.', 'kbbbbbbbbbk.', 'kbyyyyyyybk.', 'kbywwwwwybk.', 'kbyggggyybk.', 'kbywwwwwybk.', 'kkkkkkkkkkk.'],
  flask: ['....kkk.....', '....knk.....', '...kkkkk....', '...kgwgk....', '..kgggggk...', '.kggwgggdk..', '.kgwggyydk..', '.kgggyyydk..', '.kgggyygdk..', '.kggggggdk..', '..kdddddk...', '...kkkkk....'],
  survivors: ['...ss.......', '..ssss..ss..', '..ssss.ssss.', '...ss..ssss.', '..nnnn..ss..', '.nnnnnnbbbb.', '.nnnnnbbbbbb', '.nnnn.bbbbbb', '..nn..bbbbb.', '..nn...bbb..', '..nn...bbb..', '..kk...kkk..'],
});

/** The heavy blow, the specials, and the pages of the menu. */
Object.assign(ART, {
  heavy: ['..kkkkkkkk..', '.kwwwwwwgdk.', 'kwwwggggggdk', 'kwwggggggddk', 'kwggggggdddk', '.kgggggdddk.', '..kkknnkkk..', '....knmk....', '....knmk....', '....knmk....', '....knnk....', '....kkkk....'],
  heavy_arrow: ['........yyyy', '.......yywwy', '......y.wwwy', '.....y.wwwyy', '....y.www.y.', '...y.www.y..', '..y.www.y...', '.y.nnw.y....', '.g.nn.y.....', 'gg.n........', 'ggg.........', 'gg.g........'],
  heavy_fire: ['...r....r...', '..rr.r..rr..', '.ror.rr.ror.', '.roorrorrooo', 'rroyooooyorr', 'royyyooyyyor', 'royywyyywyor', 'royywwwwwyor', 'rroywwwwyorr', '.rroywwyorr.', '..rrooooor..', '....rrrr....'],
  special: ['.....yy.....', '....ywwy....', '....ywwy....', 'yyyyywwyyyyy', '.ywwwwwwwwy.', '..ywwwwwwy..', '...ywwwwy...', '..ywwwwwwy..', '..ywwyywwy..', '.ywwy..ywwy.', '.yyy....yyy.', '............'],
  lock: ['.rr......rr.', 'rr........rr', 'r..kkkkkk..r', '..kwwwwwwk..', '.kwwrkkrwwk.', '.kwrkwwkrwk.', '.kwrkwwkrwk.', '.kwwrkkrwwk.', '..kwwwwwwk..', 'r..kkkkkk..r', 'rr........rr', '.rr......rr.'],
  blade_storm: ['...ggww.....', '.gg...www...', 'g.......ww..', '......k..ww.', '..k..kyk..w.', 'w.kykkykk.w.', 'w..kykyk...g', 'ww..kyk...gg', '.ww..k...gg.', '..www..ggg..', '....www.....', '............'],
  earthshaker: ['....nn......', '...nnnn.....', '...nssn.....', '....ss......', '..rrrrrr....', '.r.rrrr.r...', '...r..r.....', '..rr..rr....', 'y..y..y..y..', '.nn.nnn.nnn.', 'nn.kk.nn.nnn', 'n.k..kk.nn.n'],
  hallowed_ground: ['....yyyy....', '.....ww.....', '.....ww.....', '...wwwwww...', '.....ww.....', '.....ww.....', '..yyyyyyyy..', '.yy.y..y.yy.', 'yy.y.yy.y.yy', 'y.y.yyyy.y.y', 'yy.y.yy.y.yy', '..yyyyyyyy..'],
  knife_fan: ['w....w....w.', '.w...w...w..', '.gw..w..wg..', '..g..g..g...', '..gw.g.wg...', 'w..y.y.y..w.', '.ww.yyy.ww..', '..ggyyygg...', '....nnn.....', '...nn.nn....', '............', '............'],
  arrow_rain: ['w...w....w..', '.w...w....w.', '.g..wg...wg.', '..w..g..w.g.', '..g.w..wg...', '.wg..g..g.w.', '..g.w.g..wg.', 'w...g..w..g.', '.w.....g....', 'ffffffffffff', 'f.f.ff.f.ff.', '............'],
  falling_star: ['.........oo.', '........ooy.', '.......oyy..', '......oyyo..', '.....oywo...', '..rroywwo...', '.roowwwwo...', 'royywwwyo...', 'roywwwyo....', 'royywyyr....', '.rooyor.....', '..rrr.......'],
  wellspring: ['....v..v....', 'v..v.vv.v..v', '.v..vwwv..v.', '..vvwwwwvv..', 'v..wwllww..v', '.vvwlllwlvv.', '.vvwllllwvv.', 'v..wwllww..v', '..vvwwwwvv..', '.v..vwwv..v.', 'v..v.vv.v..v', '....v..v....'],
  lantern_choir: ['....yy......', '...ywwy...y.', '....yy...ywy', 'yy........y.', 'wwy...kk....', 'yy...kwwk...', '.....kwwk..y', '..y...kk..yw', '.ywy.......y', '..y...yy....', '.....ywwy...', '......yy....'],
  crescendo: ['.........kk.', '......kkkyk.', '......kyyyk.', '......kykkk.', '......kyk...', '...kkkkyk..y', '..kyyyyyk.y.', '..kyyyyyk...', '...kkkkk..y.', 'v.v....v.y..', '.v.vv.v..v.v', 'v.v..v.vv.v.'],
  talents: ['.....yy.....', '....yooy....', '....yooy....', '.....yy.....', '....g..g....', '...g....g...', '..bb....rr..', '.bllb..rppr.', '.bllb..rppr.', '..bb....rr..', '..g......g..', '.e........v.'],
  quest: ['..kkkkkkkk..', '.kwwwwwwwwk.', '.kwwkkkkwwk.', '.kwwwwwwwwk.', '.kwwkkkwwwk.', '.kwwwwwwwwk.', '.kwwkkkkwwk.', '.kwwwwwwwwk.', '..kkkkkkkkk.', '....krrk....', '....kr.rk...', '....k...k...'],
  exit: ['kkkkkkkk....', 'kmmmmmmk....', 'kmnnnnmk....', 'kmnnnnmk.r..', 'kmnnnnmk.rr.', 'kmnnynrrrrrr', 'kmnnynrrrrrr', 'kmnnnnmk.rr.', 'kmnnnnmk.r..', 'kmnnnnmk....', 'kmmmmmmk....', 'kkkkkkkk....'],
  options: ['.....gg.....', '.g..gggg..g.', 'gggggggggggg', '.gggddddggg.', '..gdd..ddg..', 'gggd....dggg', 'gggd....dggg', '..gdd..ddg..', '.gggddddggg.', 'gggggggggggg', '.g..gggg..g.', '.....gg.....'],
});

export function icon(name: string): SVGSVGElement {
  const rows = ART[name] ?? ART.menu!;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${rows[0]!.length} ${rows.length}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  const paths = new Map<string, string>();
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (COLOURS[c]) paths.set(c, `${paths.get(c) ?? ''}M${x} ${y}h1v1h-1z`);
    }),
  );
  for (const [c, d] of paths) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('fill', COLOURS[c]!);
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
