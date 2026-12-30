/** Small pixel icons, drawn as rows of letters. Each letter is a colour. */
const COLOURS: Record<string, string> = {
  k: '#08040e', w: '#efe6ff', g: '#a99bcb', d: '#5b4d86', r: '#e0304e', p: '#ff8fa0', y: '#f4c667', o: '#e8742c',
  b: '#6fc3ff', n: '#7a4a2a', c: '#4fe0c8', m: '#8a5a24',
};

const ART: Record<string, string[]> = {
  menu: ['..........', 'wwwwwwwwww', 'gggggggggg', '..........', 'wwwwwwwwww', 'gggggggggg', '..........', 'wwwwwwwwww', 'gggggggggg', '..........'],
  bag: ['....mmmm....', '...m....m...', '...m....m...', '..kkkkkkkk..', '.knnnnnnnnk.', 'knmnnnnnnmnk', 'knnnnnnnnnnk', 'kkkkkyykkkkk', 'knnnkyyknnnk', 'knnnnkknnnnk', 'knmnnnnnnmnk', '.kkkkkkkkkk.'],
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
