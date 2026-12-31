// Hand-drawn pixel sprites. Everything is rendered once to tiny offscreen
// canvases, then blitted at 1x logical pixels so the art stays crisp.

export type SpriteName =
  | 'knight'
  | 'rogue'
  | 'guardian'
  | 'spellblade'
  | 'squire'
  | 'scout'
  | 'sentinel'
  | 'paladin'
  | 'dancer'
  | 'runemaster'
  | 'phoenix'
  | 'voidlord'
  | 'imp'
  | 'bone'
  | 'shaman'
  | 'brute'
  | 'boss'
  | 'heart';

interface SpriteDef {
  rows: string[];
  pal: Record<string, string>;
}

const BASE_DEFS: Record<string, SpriteDef> = {
  knight: {
    // The Ember Knight: teal hood, pale mask, orange scarf, blue-grey armor.
    rows: [
      '.....oooo.....',
      '...ooTTTTto...',
      '..oTTTTTTTTo..',
      '..oThhhhhhTo..',
      '..oTffffffTo..',
      '..oTfkkfkkTo..',
      '..oTmffffmTo..',
      '..ssSSSSSSss..',
      '.sSsAAAAAAas..',
      '.sSaAAaaAAas..',
      '..sAAAbbAAa...',
      '...agBBBBga...',
      '...aAAaaAAa...',
      '....AAaaAA....',
      '...AAA..AAA...',
      '...AaA..AaA...',
      '...AaA..AaA...',
      '...BBB..BBB...',
      '..BBBB..BBBB..',
    ],
    pal: {
      o: '#0c0b14',
      T: '#2f6a72',
      t: '#1d3c44',
      h: '#122229',
      f: '#f3ecd8',
      m: '#c9bea6',
      k: '#10121a',
      s: '#ff7a2c',
      S: '#ffc45a',
      A: '#5d6f95',
      a: '#384463',
      b: '#a9b8d9',
      g: '#7a5a3a',
      B: '#1d2135',
    },
  },

  rogue: {
    // Shadow Rogue: deep-violet hood, pale mask, crimson scarf and dark leather.
    rows: [
      '.....oooo.....',
      '....oPPPPo....',
      '...oPPvvPPo...',
      '..oPPvvvvPPo..',
      '..oPPffffPPo..',
      '..oPPfkfkPPo..',
      '..oPPfmmfPPo..',
      '.sSSSSSSSSSSs.',
      '..sSAAAAAAas..',
      '..sAAaAAaAas..',
      '...oAAaaAAo...',
      '...oaBBBBao...',
      '...oAAaaAAo...',
      '....AA..AA....',
      '...oAA..AAo...',
      '...oAa..aAo...',
      '...oAa..aAo...',
      '...oBB..BBo...',
      '..oBBB..BBBo..',
    ],
    pal: {
      o: '#0c0b14',
      P: '#2c2550',
      v: '#4e3f86',
      f: '#ecdfcc',
      k: '#11101c',
      m: '#b9a88f',
      s: '#b22c46',
      S: '#ff5d6c',
      A: '#2d2a44',
      a: '#5a5578',
      b: '#ff8a3a',
      B: '#15131f',
    },
  },

  guardian: {
    // Iron Guardian: heavy steel plate, golden crown band and a red tabard.
    rows: [
      '.....oooooo.....',
      '...ooHHHHHHoo...',
      '..oHHHHHHHHHHo..',
      '..oHHSSSSSSHHo..',
      '..oHhVVVVVVhHo..',
      '..oHhVeVeeVhHo..',
      '..oHhhhhhhhhHo..',
      '.ooAAAAHHAAAAoo.',
      'oAAAaAAAAAAaAAAo',
      'oAAaAAAddAAaAAAo',
      'oAAaAAAddAAaAAAo',
      '..oAoAAddAAoAo..',
      '...oAAAaaAAAo...',
      '...oAAAddAAAo...',
      '....oAA..AAo....',
      '....AAA..AAA....',
      '....AAA..AAA....',
      '...oBBB..BBBo...',
      '...oBBB..BBBo...',
      '..oBBBB..BBBBo..',
    ],
    pal: {
      o: '#0a0812',
      H: '#8a96b6',
      h: '#4b5675',
      S: '#ffcf6a',
      V: '#aeb9d6',
      e: '#ffd166',
      A: '#5a6a90',
      a: '#93a4c8',
      d: '#c9443c',
      B: '#1c2033',
    },
  },

  spellblade: {
    // Ember Spellblade: violet pointed hat and robe with gold trim.
    rows: [
      '......oo......',
      '.....oPPo.....',
      '....oPvvPo....',
      '...oPPvvPPo...',
      '..oPPPvvPPPo..',
      '..oPPffffPPo..',
      '..oPPfefePPo..',
      '..oPPffffPPo..',
      '..gSSSSSSSSg..',
      '.gGsAAAAAAsGg.',
      '.gGsAAaaAAsGg.',
      '..gsAAbbAAsg..',
      '...aAAaaAAa...',
      '...aAAAAAAa...',
      '...aAAAaAAa...',
      '...aAA..AAa...',
      '...aAA..AAa...',
      '...BBB..BBB...',
      '..BBBB..BBBB..',
    ],
    pal: {
      o: '#0c0a16',
      P: '#3a235e',
      v: '#7a4fc0',
      f: '#f0e0d0',
      e: '#9df3ff',
      g: '#9b6a2a',
      G: '#ffe08a',
      S: '#ffcf6a',
      s: '#a577e0',
      A: '#33224f',
      a: '#5a3c8a',
      b: '#ff8a3a',
      B: '#171226',
    },
  },

  imp: {
    // Cinder Imp: sprinting little horned gremlin.
    rows: [
      '.oo......oo.',
      '.oyo....oyo.',
      '..oooooooo..',
      '.oRRLRRRLRo.',
      '.oRReRReRRo.',
      '.oRRRRRRRRo.',
      '..oRkkkkRo..',
      '...oRRRRo...',
      '..oRRRRRRo..',
      '.oRrRRRRrro.',
      '.ooRRRRRRoo.',
      '..ooRRRRoo..',
      '...oo..oo...',
    ],
    pal: {
      o: '#1b0d14',
      R: '#d4482f',
      r: '#8f2a24',
      L: '#f06a3a',
      y: '#f0cf9e',
      e: '#fff1a8',
      k: '#2a0d12',
    },
  },

  bone: {
    // Bone Knight: horned helm, glowing cyan eyes, tattered crimson cloak.
    rows: [
      '..hh......hh..',
      '..hPh....hPh..',
      '...oPPPPPPo...',
      '..ohPbbbbPho..',
      '..oPbeebeePo..',
      '..oPPbbbbPPo..',
      '...oPkkkkPo...',
      '..roPPPPPPor..',
      '.rroPaaaaaPor.',
      '.rroPaPPPaPor.',
      '..roPaPPPaPor.',
      '..roPaPPPaPo..',
      '...oPaPPPPaPo.',
      '...oPaaPPaaPo.',
      '...oPPo.oPPo..',
      '...oPBo.oPBo..',
      '...oPBo.oPBo..',
      '..oBBBo.oBBBo.',
    ],
    pal: {
      o: '#0d0b15',
      h: '#d9d0b8',
      P: '#3d2c56',
      b: '#ddd5c0',
      e: '#7df3ff',
      k: '#15111d',
      r: '#a33a3a',
      a: '#5b457c',
      B: '#1d1a2e',
    },
  },

  shaman: {
    // Flame Shaman: pointed hood, void face, pale ember eyes, violet robe.
    rows: [
      '.....oo.....',
      '....oPPo....',
      '...oPvvPo...',
      '..oPvPPvPo..',
      '..oPPffPPo..',
      '.oPPfefefPo.',
      '..oPPffPPo..',
      '..oPPggPPo..',
      '.oPPPggPPPo.',
      '.oPPgPPgPPo.',
      '.oPPgPPgPPo.',
      'oPPPgPPgPPPo',
      'oPPPgPPgPPPo',
      'oPPPgPPgPPPo',
      '.oPPgPPgPPo.',
      '..oggggggo..',
      '..oo....oo..',
    ],
    pal: {
      o: '#0e0a18',
      P: '#4a3276',
      v: '#7a58b8',
      f: '#100c1c',
      e: '#ffcf5c',
      g: '#f0b04a',
    },
  },

  brute: {
    // Cinder Brute: basalt golem with glowing magma cracks.
    rows: [
      '.......oooo.......',
      '......oKKKKo......',
      '.....oKKkkKKo.....',
      '.....oKfkkfKo.....',
      '......oKkkKo......',
      '..oooKKKKKKKKooo..',
      '.oKKKKKKKKKKKKKKo.',
      'oKKKKKKKKKKKKKKKKo',
      'oKKKKKKKKKKKKKKKKo',
      'oKKKKoKKKKKKoKKKKo',
      'oKKKKoKKfKKKoKKKKo',
      'oKKKKoKKffKKoKKKKo',
      'oKKKKoKKKKKKoKKKKo',
      'oKKkKoKKfKKKoKKkKo',
      'oKKKKKoKKKKoKKKKKo',
      'oKKKKKoKKKKoKKKKKo',
      'oKKKKKoKKKKoKKKKKo',
      '.oKKKoKKKKKKoKKKo.',
      '..ooKoKKfKKKoKoo..',
      '...oKKKo..oKKKo...',
      '..oKKKKo..oKKKKo..',
      '..oooooo..oooooo..',
    ],
    pal: {
      o: '#0c0a12',
      K: '#4a3f5c',
      k: '#2a2338',
      f: '#ff7a2f',
    },
  },

  boss: {
    // The Ember Lord: crown of horns, crimson warplate and a molten core.
    rows: [
      '..oo..............oo..',
      '.oGGo............oGGo.',
      '.oGgGo..oGooGo..oGgGo.',
      '..oGgGo.ogGGgo.oGgGo..',
      '...oGgGoogGGgooGgGo...',
      '....oooaGGGGGGaooo....',
      '....oaaAAGGGGAAaao....',
      '....oaAeeaAAaeeAao....',
      '....oaAeaaaaaaeAao....',
      '.....oaaAkkkkAaaao....',
      '..oooAAAAaaaaAAaaaaooo',
      '.rrRAAAAAaaaaaaaAAAARrr',
      '.rRRAAAAAaaFFaaAAAAARr.',
      '.rRRAAAAAaaFFaaAAAAARr.',
      '..rrRAAAAaaffaaAAAARr..',
      '...oRAAAAaaffaaAAAARo..',
      '...oRAAAaaafffaaaARo...',
      '..ooRAAAaaffffaaARAoo..',
      '.oaRRAAAaafFFfaaAAARao.',
      '.oaRAAAaaafFFfaaaAAARao',
      '..oAAAAaaaaffaaaaAAAo..',
      '..oAAAAAaaaFFaaaAAAAo..',
      '..oRAAAAAaaFFaaAAAAAo..',
      '...oRAAAAAaaaaAAAAAo...',
      '...oooRRRRRRRRRRRooo...',
      '....oAAAo....oAAAo.....',
      '....oAAAo....oAAAo.....',
      '....oAAAo....oAAAo.....',
      '...oAAAAo....oAAAAo....',
      '...oRRRRo....oRRRRo....',
      '..oooooo......oooooo...',
    ],
    pal: {
      o: '#0b0811',
      G: '#ffe08a',
      g: '#ffb347',
      a: '#2a2038',
      A: '#4c3a63',
      R: '#c9443c',
      r: '#7c2534',
      e: '#ffd166',
      k: '#140d1c',
      f: '#ff7a2f',
      F: '#fff1b8',
    },
  },

  heart: {
    rows: [
      '.........',
      '.AA...AA.',
      'ABBA.ABBA',
      'ABBBABBBA',
      'ABBBBBBBA',
      '.ABBBBBA.',
      '..ABBBA..',
      '...ABA...',
      '....A....',
    ],
    pal: { A: '#d83b3b', B: '#ff8b6b' },
  },
};

// ---------------------------------------------------------------------------
// Cute chibi cast: one 22x22 square base body (big head, sparkly eyes, blush,
// tiny limbs) with a per-character headgear/accessory overlay and palette.
// getSprite() adds the dark outline, so every frame becomes a 24x24 square.
// ---------------------------------------------------------------------------

const CUTE_BASE_ROWS = [
  '......................',
  '......HHHHHHHHHH......',
  '....HHHHHHHHHHHHHH....',
  '...HHHHHHHHHHHHHHHH...',
  '..HHHHHHHHHHHHHHHHHH..',
  '..HHhhHHhhHHhhHHhhHH..',
  '..HHHffffffffffffHHH..',
  '..HHhffffffffffffhHH..',
  '..HHhkkkffffffkkkhHH..',
  '..HHhweeffffffeewhHH..',
  '..HHhekkffffffkkehHH..',
  '..HHhffffffffffffffhHH..',
  '..HHhfffffmmfffffhHH..',
  '...HHHffffffffffHHH...',
  '.....SSSSSSSSSSSS.....',
  '....sSAAAAAAAAAASs....',
  '....fSAAAAAAAAAASf....',
  '....fSAAAASSAAAASf....',
  '.....SAAAAAAAAAAS.....',
  '.....sAAAAAAAAAAs.....',
  '.......BBB..BBB.......',
  '......BBBB..BBBB......',
];

const CUTE_BASE_PAL: Record<string, string> = {
  H: '#5a4a8a',
  h: '#3a2f5f',
  f: '#ffe3c4',
  k: '#2a2038',
  e: '#8a5ad9',
  w: '#ffffff',
  r: '#ff9fb0',
  m: '#b5595a',
  A: '#6a5a9a',
  S: '#ffcf6a',
  s: '#c9963a',
  B: '#2f2648',
};

/** Overlay rows: '.' keeps the base pixel, '_' erases it, any other char draws. */
function cute(overlay: Record<number, string>, pal: Record<string, string>): SpriteDef {
  const rows = CUTE_BASE_ROWS.map((row, y) => {
    const ov = overlay[y];
    if (!ov) return row;
    let merged = '';
    for (let x = 0; x < row.length; x++) {
      const c = ov[x] ?? '.';
      merged += c === '.' ? row[x] : c === '_' ? '.' : c;
    }
    return merged;
  });
  return { rows, pal: { ...CUTE_BASE_PAL, ...pal } };
}

const CUTE_DEFS: Record<string, SpriteDef> = {
  // 하람: messy brown hair, blue hoodie, wooden bat (the classic starter).
  knight: cute(
    {
      0: '.....HH..HHH...HH.....',
      1: '....HH..........HH....',
      5: '...................WW.',
      6: '...................WD.',
      7: '...................WD.',
      8: '...................WD.',
      9: '...................WD.',
      10: '...................WD.',
      11: '...................WD.',
      12: '...................WD.',
      13: '...................WD.',
      14: '...................WD.',
      15: '...................WD.',
      16: '..................DD..',
      17: '..................DD..',
      18: '..................DD..',
    },
    {
      H: '#8a5a3a',
      h: '#5f3a24',
      e: '#3a6ad9',
      A: '#3f7fd9',
      S: '#f4f8ff',
      s: '#c9d6ee',
      B: '#f4f0e8',
      W: '#e0a45a',
      D: '#8a5a32',
    },
  ),

  // 미오: navy bob with red hairpin, black hoodie, short dagger.
  rogue: cute(
    {
      5: '..................RR..',
      7: 'HH..................HH',
      8: 'HH..................HH',
      9: 'HH..................HH',
      10: 'HH..................HH',
      11: '....................W.',
      12: '....................W.',
      13: '....................W.',
      14: '....................W.',
      15: '...................GG.',
      16: '...................DD.',
      17: '...................DD.',
      18: '...................DD.',
    },
    {
      H: '#2f3a6a',
      h: '#1f274a',
      R: '#ff5a6e',
      W: '#dfe9ff',
      G: '#ffd166',
      D: '#5a3a2a',
      e: '#ff5a6e',
      A: '#2a2f48',
      S: '#ff5a6e',
      s: '#b83a52',
      B: '#f4f0e8',
    },
  ),

  // 바오: spiky black hair, yellow varsity jacket, giant toy mallet.
  guardian: cute(
    {
      0: '.....HH....HH....HH...',
      5: '..................MMMM',
      6: '..................MMMM',
      7: '..................MMMM',
      8: '..................MMMM',
      9: '...................DD.',
      10: '...................DD.',
      11: '...................DD.',
      12: '...................DD.',
      13: '...................DD.',
      14: '...................DD.',
      15: '...................DD.',
      16: '...................DD.',
      17: '...................DD.',
      18: '...................DD.',
    },
    {
      H: '#3a3040',
      h: '#241c2c',
      e: '#f0a020',
      A: '#ffd23f',
      S: '#3a4a7a',
      s: '#24305a',
      B: '#f4f0e8',
      M: '#d9e2f2',
      D: '#8a5a3a',
    },
  ),

  // 루나: long lavender hair, star hairpin, goth jacket and a star staff.
  spellblade: cute(
    {
      4: '...................**.',
      5: '.................**gg.',
      6: '...................TT.',
      7: '...................TT.',
      8: '...................TT.',
      9: '...................TT.',
      10: '...................TT.',
      11: '...................TT.',
      12: '...................TT.',
      13: 'HH...................h',
      14: 'HH.................TTh',
      15: 'HH.................TTh',
      16: 'HH.................TTh',
      17: 'HH.................TTh',
      18: 'HH.................TTh',
    },
    {
      H: '#c9a6ff',
      h: '#8f6ad6',
      '*': '#ffe08a',
      g: '#c9a6ff',
      T: '#9a6a4a',
      e: '#ff9bd2',
      A: '#4a3470',
      S: '#ff8ac9',
      s: '#c9509a',
      B: '#2f2648',
    },
  ),

  // 토리: spiky blond hair, orange jacket and a wooden practice sword.
  squire: cute(
    {
      0: '....HH..HHH..HHH......',
      6: '...................WL.',
      7: '...................WL.',
      8: '...................WL.',
      9: '...................WL.',
      10: '...................WL.',
      11: '...................WL.',
      12: '...................WL.',
      13: '...................WL.',
      14: '...................WL.',
      15: '...................WW.',
      16: '..................GGGG',
      17: '...................DD.',
      18: '...................DD.',
    },
    {
      H: '#ffd166',
      h: '#d99a3a',
      e: '#3a9ad9',
      A: '#ff9b45',
      S: '#fff1d0',
      s: '#e0c9a0',
      B: '#3a5a9a',
      W: '#d9a05a',
      L: '#f0c987',
      G: '#ffe08a',
      D: '#8a5a32',
    },
  ),

  // 민트: mint bob, cyan headphones, teal hoodie and a hunter's bow.
  scout: cute(
    {
      2: '.....KKKKKKKKKKKK.....',
      8: 'KC..................CK',
      9: 'KC..................CK',
      10: 'KC..................CK',
      11: 'KC..................CK',
      12: '.W....................',
      13: 'W.w...................',
      14: 'W.w...................',
      15: 'W.w...................',
      16: 'W.w...................',
      17: 'W.w...................',
      18: '.Ww...................',
      19: '.W....................',
    },
    {
      H: '#7fe0c0',
      h: '#3f9a82',
      C: '#5be0ff',
      K: '#2a2f48',
      e: '#2f8f7a',
      A: '#3f9a82',
      S: '#fff1d0',
      s: '#d9e8dd',
      B: '#f4f0e8',
      W: '#d9a05a',
    },
  ),

  // 모모: red beret with a yellow pom, cream coat and a round pot-lid shield.
  sentinel: cute(
    {
      0: '........RRYYRR........',
      1: '.....RRRRRRRRRRRR.....',
      2: '...RRRRRRRRRRRRRRRR...',
      3: '..RRRRRRRRRRRRRRRRRR..',
      12: '.GG...................',
      13: 'GLLG..................',
      14: 'GLLG..................',
      15: 'GLLG..................',
      16: 'GLLG..................',
      17: 'GLLG..................',
      18: 'GLLG..................',
      19: '.GG...................',
    },
    {
      H: '#7a4a3a',
      h: '#54301f',
      R: '#ff5a5a',
      Y: '#ffe08a',
      e: '#8a5a2a',
      A: '#fff1d0',
      S: '#ff5a5a',
      s: '#c9343a',
      B: '#5a4030',
      G: '#ffd166',
      L: '#cfd8e8',
    },
  ),

  // 세라: long golden hair with a blue ribbon, white sailor uniform and a spear.
  paladin: cute(
    {
      2: '....................W.',
      3: '.....RRRRRRRRRRRR...W.',
      4: '...................WW.',
      5: '....................T.',
      6: '....................T.',
      7: '....................T.',
      8: '....................T.',
      9: '....................T.',
      10: '....................T.',
      11: '....................T.',
      12: '....................T.',
      13: 'HH..................Th',
      14: 'HH..................Th',
      15: 'HH..................Th',
      16: 'HH..................Th',
      17: 'HH..................Th',
      18: 'HH..................Th',
    },
    {
      H: '#ffd76a',
      h: '#d9a03a',
      R: '#4a7fd9',
      W: '#f4f8ff',
      T: '#dfe9ff',
      e: '#3a7ad9',
      A: '#f4f8ff',
      S: '#4a7fd9',
      s: '#2f5fa8',
      B: '#3a4a8a',
    },
  ),

  // 하니: pink twin-tails, white-pink outfit and a star guitar.
  dancer: cute(
    {
      0: '..........HH..........',
      4: 'HH..................HH',
      5: 'HH..................HH',
      6: 'HH..................HH',
      7: 'HH..................HH',
      8: 'HH..................HH',
      10: '....................DD',
      11: '....................DD',
      12: '....................DD',
      13: '....................DD',
      14: '.................PWWPP',
      15: '.................PWWPP',
      16: '.................PPPPP',
    },
    {
      H: '#ff9bd2',
      h: '#d96aa8',
      e: '#c95ad9',
      A: '#fff1f8',
      S: '#ff7ab8',
      s: '#c9509a',
      B: '#ffe08a',
      D: '#7a4a3a',
      P: '#ff6aa8',
      W: '#fff6fb',
    },
  ),

  // 시온: icy blue hair with a crystal clip, navy coat, spell book and floating shard.
  runemaster: cute(
    {
      2: '....................*.',
      3: '...................**.',
      4: '....................*.',
      5: '..**..................',
      13: 'DDDD..................',
      14: 'DWWP..................',
      15: 'DWWP..................',
      16: 'DWWP..................',
      17: 'DWWP..................',
      18: 'DDDD..................',
    },
    {
      H: '#a8dcff',
      h: '#6eaee0',
      '*': '#dff6ff',
      e: '#2f8fd9',
      A: '#3f5f96',
      S: '#a8dcff',
      s: '#7ab0e0',
      B: '#5a4a7a',
      D: '#4a5fa8',
      W: '#fff6e0',
      P: '#ff8ac9',
    },
  ),

  // 루비: wild flame-red hair, black biker jacket and a silver greatsword.
  phoenix: cute(
    {
      0: '...HH...HHH...HH......',
      1: '...HH............HH...',
      4: '....................W.',
      5: '...................WW.',
      6: '...................WD.',
      7: '...................WD.',
      8: '...................WD.',
      9: '...................WD.',
      10: '...................WD.',
      11: '...................WD.',
      12: '...................WD.',
      13: '...................WD.',
      14: '..................GGGG',
      15: '...................XX.',
      16: '...................XX.',
      17: '...................XX.',
      18: '...................XX.',
    },
    {
      H: '#ff7a45',
      h: '#c9443c',
      e: '#ffb020',
      A: '#2f2a3a',
      S: '#ff5a35',
      s: '#b83a2a',
      B: '#e8e0d8',
      W: '#fff6e8',
      D: '#9a9aad',
      G: '#ffd166',
      X: '#3a3040',
    },
  ),

  // 제로: dark plum hair, red eyes, dark hoodie and a purple scythe.
  voidlord: cute(
    {
      0: '.......HH....HH.......',
      2: '...............PPPPPP.',
      3: '..............PPPPPPP.',
      4: '..............PP....D.',
      5: '...................PD.',
      6: '...................PD.',
      7: '...................PD.',
      8: '...................PD.',
      9: '...................PD.',
      10: '...................PD.',
      11: '...................PD.',
      12: '...................PD.',
      13: '...................PD.',
      14: '...................PD.',
      15: '...................PD.',
      16: '...................PD.',
      17: '...................PD.',
      18: '...................PD.',
    },
    {
      H: '#3a2a5a',
      h: '#221636',
      P: '#b07aff',
      D: '#4a3a6a',
      e: '#ff4a6a',
      A: '#2a2238',
      S: '#b07aff',
      s: '#7a4fa8',
      B: '#e8e4f4',
    },
  ),
};

const DEFS: Record<SpriteName, SpriteDef> = {
  knight: CUTE_DEFS.knight,
  rogue: CUTE_DEFS.rogue,
  guardian: CUTE_DEFS.guardian,
  spellblade: CUTE_DEFS.spellblade,
  squire: CUTE_DEFS.squire,
  scout: CUTE_DEFS.scout,
  sentinel: CUTE_DEFS.sentinel,
  paladin: CUTE_DEFS.paladin,
  dancer: CUTE_DEFS.dancer,
  runemaster: CUTE_DEFS.runemaster,
  phoenix: CUTE_DEFS.phoenix,
  voidlord: CUTE_DEFS.voidlord,
  imp: BASE_DEFS.imp,
  bone: BASE_DEFS.bone,
  shaman: BASE_DEFS.shaman,
  brute: BASE_DEFS.brute,
  boss: BASE_DEFS.boss,
  heart: BASE_DEFS.heart,
};

export interface BuiltSprite {
  base: HTMLCanvasElement;
  flash: HTMLCanvasElement;
  ghost: HTMLCanvasElement;
  w: number;
  h: number;
  colors: string[];
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function renderMap(rows: string[], pal: Record<string, string>, override?: string): HTMLCanvasElement {
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  if (!g) return c;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    const xoff = Math.floor((w - row.length) / 2);
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = override ?? pal[ch];
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(xoff + x, y, 1, 1);
    }
  }
  return c;
}

const cache = new Map<SpriteName, BuiltSprite>();

export function getSprite(name: SpriteName): BuiltSprite {
  const hit = cache.get(name);
  if (hit) return hit;
  const def = DEFS[name];
  const rawW = Math.max(...def.rows.map((r) => r.length));
  const rawH = def.rows.length;
  // Every sprite is padded into a square frame with a clean dark outline.
  // Square frames keep the character 1:1 and the outline sharpens the art
  // when it is scaled up on a phone screen.
  const outline = 2;
  const size = Math.max(rawW, rawH) + outline * 2;
  const raw = renderMap(def.rows, def.pal);
  const silhouette = renderMap(def.rows, def.pal, '#231d33');
  const ox = Math.floor((size - rawW) / 2);
  const oy = Math.floor((size - rawH) / 2);
  const frame = (src: HTMLCanvasElement | null, override?: string): HTMLCanvasElement => {
    const c = makeCanvas(size, size);
    const g = c.getContext('2d');
    if (!g) return c;
    // Chunky 2px rounded outline, like a retro sticker.
    for (let dy = -outline; dy <= outline; dy++) {
      for (let dx = -outline; dx <= outline; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (Math.abs(dx) + Math.abs(dy) > 3) continue;
        g.drawImage(silhouette, ox + dx, oy + dy);
      }
    }
    g.drawImage(src ?? renderMap(def.rows, def.pal, override), ox, oy);
    return c;
  };
  const base = frame(raw);
  const flash = frame(null, '#fff8e6');
  const ghost = frame(null, '#ff8a3a');
  const colors = Array.from(new Set(Object.values(def.pal)));
  const built: BuiltSprite = { base, flash, ghost, w: size, h: size, colors };
  cache.set(name, built);
  return built;
}

/** Draws a sprite with its bottom-center anchored at (cx, groundY). */
export function blitSprite(
  ctx: CanvasRenderingContext2D,
  name: SpriteName,
  cx: number,
  groundY: number,
  variant: 'base' | 'flash' | 'ghost' = 'base',
): BuiltSprite {
  const s = getSprite(name);
  const img = variant === 'flash' ? s.flash : variant === 'ghost' ? s.ghost : s.base;
  ctx.drawImage(img, Math.round(cx - s.w / 2), Math.round(groundY - s.h));
  return s;
}

// ---------------------------------------------------------------------------
// 9x9 upgrade icons (rendered to data URLs for the upgrade cards)
// ---------------------------------------------------------------------------

interface IconDef {
  rows: string[];
  pal: Record<string, string>;
}

const ICONS: Record<string, IconDef> = {
  sword: {
    rows: [
      '.........',
      '.......AA',
      '......AAB',
      '.....AAB.',
      '....AAB..',
      '..gAAB...',
      '.ggAA....',
      'hgg......',
      '.........',
    ],
    pal: { A: '#ffd166', B: '#fff6dc', g: '#ff8a3a', h: '#8a4d2c' },
  },
  speed: {
    rows: [
      '.........',
      '.AA...AA.',
      '..AA...AA',
      '...AA...A',
      '....AA...',
      '...AA...A',
      '..AA...AA',
      '.AA...AA.',
      '.........',
    ],
    pal: { A: '#ffb347' },
  },
  crit: {
    rows: [
      '....A....',
      '....A....',
      '.c..A..c.',
      '..A.A.A..',
      '...AAA...',
      'AAABBBAAA',
      '...AAA...',
      '..A.A.A..',
      '.c..A..c.',
    ],
    pal: { A: '#ffd166', B: '#fff6dc', c: '#ff8a3a' },
  },
  reach: {
    rows: [
      '.........',
      '....B....',
      '...BB....',
      '..BBB....',
      'ABBBBBBBB',
      '..BBB....',
      '...BB....',
      '....B....',
      '.........',
    ],
    pal: { A: '#ffb347', B: '#9fe8ff' },
  },
  heart: {
    rows: DEFS.heart.rows,
    pal: DEFS.heart.pal,
  },
  cinder: {
    rows: [
      '....A....',
      '...AA....',
      '...ABA...',
      '..ABBBA..',
      '.ABCBBA..',
      '.ABCBBBA.',
      'ABCBABBBA',
      'ABBAAABBA',
      '.AAAAAAA.',
    ],
    pal: { A: '#ff7a2f', B: '#ffd166', C: '#fff6dc' },
  },
  wing: {
    rows: [
      '.........',
      '...AA....',
      '..ABBA...',
      '.ABBBBA..',
      'ABBBBBBA.',
      '.ABBBBA..',
      '..ABBA...',
      '.A.AA.A..',
      '.........',
    ],
    pal: { A: '#5be0d0', B: '#c9fff6' },
  },
  burst: {
    rows: [
      '....A....',
      '.A..A..A.',
      '..A.A.A..',
      '...ABA...',
      'AAABCBAAA',
      '...ABA...',
      '..A.A.A..',
      '.A..A..A.',
      '....A....',
    ],
    pal: { A: '#ff7a2f', B: '#ffd166', C: '#fff6dc' },
  },
  guard: {
    rows: [
      '.........',
      '.AAAAAAA.',
      'ABBBBBBBA',
      'ABBAAABBA',
      'ABBABABBA',
      'ABBAAABBA',
      '.ABBBBBA.',
      '..AABAA..',
      '...AAA...',
    ],
    pal: { A: '#9fb6e8', B: '#dfe9ff' },
  },
};

const iconUrls = new Map<string, string>();

export function iconUrl(name: string): string {
  const hit = iconUrls.get(name);
  if (hit) return hit;
  const def = ICONS[name] ?? ICONS.sword;
  const canvas = renderMap(def.rows, def.pal);
  const url = canvas.toDataURL('image/png');
  iconUrls.set(name, url);
  return url;
}

export function spriteColors(name: SpriteName): string[] {
  return getSprite(name).colors;
}

const portraitUrls = new Map<string, string>();

/** Scaled PNG data URL of a sprite, used for the character select cards. */
export function spritePortraitUrl(name: SpriteName, scale = 3): string {
  const key = `${name}@${scale}`;
  const hit = portraitUrls.get(key);
  if (hit) return hit;
  const s = getSprite(name);
  // White sticker rim behind the hero, like a sticker on a magazine page.
  const pad = 3;
  const tmp = makeCanvas(s.w, s.h);
  const tg = tmp.getContext('2d');
  if (tg) {
    tg.drawImage(s.base, 0, 0);
    tg.globalCompositeOperation = 'source-in';
    tg.fillStyle = '#fffdf8';
    tg.fillRect(0, 0, s.w, s.h);
  }
  const w = s.w + pad * 2;
  const h = s.h + pad * 2;
  const framed = makeCanvas(w, h);
  const fg = framed.getContext('2d');
  if (fg) {
    for (let oy = -pad; oy <= pad; oy += pad) {
      for (let ox = -pad; ox <= pad; ox += pad) {
        if (ox === 0 && oy === 0) continue;
        fg.drawImage(tmp, pad + ox, pad + oy);
      }
    }
    fg.drawImage(s.base, pad, pad);
  }
  const c = makeCanvas(w * scale, h * scale);
  const g = c.getContext('2d');
  if (g) {
    g.imageSmoothingEnabled = false;
    g.drawImage(framed, 0, 0, w * scale, h * scale);
  }
  const url = c.toDataURL('image/png');
  portraitUrls.set(key, url);
  return url;
}
