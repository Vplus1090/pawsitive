import React, { useMemo } from 'react';

/**
 * Custom 12x12 pixel-art glyphs in the exact Pawsitive Game Boy palette.
 * '#' = outline / ink
 * 'D' = deep shade
 * 'M' = mid tone
 * 'L' = light accent
 * 'W' = highlight / cream
 * 'A' = tier accent (warm gold/amber when unlocked)
 */
const GLYPHS = {
  target: [
    '...######...',
    '..#WWWWWW#..',
    '.#W######W#.',
    '#W#WWWWWW#W#',
    '#W#W####W#W#',
    '#W#W#AA#W#W#',
    '#W#W#AA#W#W#',
    '#W#W####W#W#',
    '#W#WWWWWW#W#',
    '.#W######W#.',
    '..#WWWWWW#..',
    '...######...',
  ],
  paw: [
    '.##......##.',
    '#MM#.##.#MM#',
    '#ML##MM##LM#',
    '.##.#LM#.##.',
    '....#LL#....',
    '..########..',
    '.#MMWWWWMM#.',
    '.#MMMMMMMM#.',
    '#MMMLWWLMMM#',
    '#DMMMMMMMMD#',
    '.#DDDDDDDD#.',
    '..########..',
  ],
  compass: [
    '...######...',
    '..#WWWWWW#..',
    '.#WMMMMMMW#.',
    '#WMM###WMMW#',
    '#WMM#AA#MMW#',
    '#WM#AWW#MMW#',
    '#WM#WWA#MMW#',
    '#WMM#DD#MMW#',
    '#WMMW###MMW#',
    '.#WMMMMMMW#.',
    '..#WWWWWW#..',
    '...######...',
  ],
  crown: [
    '............',
    '#...####...#',
    '##..#AA#..##',
    '#A#.#AA#.#A#',
    '#AA##AA##AA#',
    '#AAMAAAAMAA#',
    '#AAWAAAAWAA#',
    '#DDDDDDDDDD#',
    '#AAMAAAAMAA#',
    '#AAAAAAAAAA#',
    '.##########.',
    '............',
  ],
  prism: [
    '.....##.....',
    '....#WW#....',
    '...#WAAW#...',
    '...#WLLW#...',
    '..#WMMMMW#..',
    '..#WMAAWW#..',
    '.#WLLMMWWW#.',
    '.#WDDMMAAW#.',
    '#WDDDDMMMMW#',
    '#WLLLLLLLLW#',
    '.##########.',
    '............',
  ],
  gem: [
    '..########..',
    '.#WWAAAAWW#.',
    '#WAAAAAAAAW#',
    '#WLLAAAAMMW#',
    '#WDDAAAADDW#',
    '.#WAAWWAAW#.',
    '..#WAWWAD#..',
    '...#WAAD#...',
    '....#AD#....',
    '.....##.....',
    '............',
    '............',
  ],
  handshake: [
    '............',
    '.###....###.',
    '#MMM####MMM#',
    '#MWWWLLWWWM#',
    '#MMWWWWWWMM#',
    '.#MWMMMMWM#.',
    '..#MLLLLM#..',
    '..#DMMMMD#..',
    '...#DDDD#...',
    '....####....',
    '............',
    '............',
  ],
  megaphone: [
    '.......##...',
    '.....##WW#..',
    '...##WWMMW#.',
    '.##WWMMMMW#.',
    '#MWWMMMMMW#.',
    '#MWWMMMMMW#.',
    '.##WWMMMMW#.',
    '...##DMMDW#.',
    '..#D#.##WW#.',
    '..#D#...##..',
    '...##.......',
    '............',
  ],
  shield: [
    '..########..',
    '.#MWWWWWWM#.',
    '.#MWMMMMWM#.',
    '.#MWMAAMWM#.',
    '.#MWAAAAWM#.',
    '.#MWMAAMWM#.',
    '.#MWMMMMWM#.',
    '..#MMMMMM#..',
    '..#DMMMMD#..',
    '...#DDDD#...',
    '....####....',
    '............',
  ],
  hero: [
    '..########..',
    '.#AAWWWWAA#.',
    '.#AAMMMAAA#.',
    '.#AAMWAMAA#.',
    '.#AWWWWWWA#.',
    '.#AAMWWAMA#.',
    '.#AAMDDMAA#.',
    '..#AAAAAA#..',
    '..#DDDDDD#..',
    '...#DDDD#...',
    '....####....',
    '............',
  ],
  trophy: [
    '.##########.',
    '#WAAAAAAAAW#',
    '#WAAWWWWAAW#',
    '#WAAWWWWAAW#',
    '.#WAAAAAAW#.',
    '..#DAAAAD#..',
    '...#DDDD#...',
    '....#AA#....',
    '....#DD#....',
    '..########..',
    '..#WWWWWW#..',
    '..########..',
  ],
  medic: [
    '....####....',
    '...#WWWW#...',
    '..########..',
    '.#WWWWWWWW#.',
    '.#WWWAAWWW#.',
    '.#WWAAAAWW#.',
    '.#WWWAAWWW#.',
    '.#WWWWWWWW#.',
    '.#MMMMMMMM#.',
    '..########..',
    '............',
    '............',
  ],
  chat: [
    '.##########.',
    '#WWWWWWWWWW#',
    '#WWMMMMMMWW#',
    '#WWWWWWWWWW#',
    '#WWMMMMWWWW#',
    '#WWWWWWWWWW#',
    '#WWWWWWWWWW#',
    '.###WWWW###.',
    '...#WWW#....',
    '...#WW#.....',
    '...###......',
    '............',
  ],
  flame: [
    '.....##.....',
    '....#AA#....',
    '...#AAWW#...',
    '...#AAWW#...',
    '..#MAAWWA#..',
    '.#MMAAAAAM#.',
    '.#MAWWWWAM#.',
    '.#MAWWWWAM#.',
    '.#DMAAAAAD#.',
    '..#DDDDDD#..',
    '...######...',
    '............',
  ],
  bolt: [
    '......####..',
    '.....#AAW#..',
    '....#AAW#...',
    '...#AAW#....',
    '..#AAWW####.',
    '.#AAAAAAAA#.',
    '..####AAW#..',
    '.....#AA#...',
    '....#AD#....',
    '...#AD#.....',
    '...##.......',
    '............',
  ],
  star: [
    '.....##.....',
    '....#AA#....',
    '....#WW#....',
    '.####AA####.',
    '#WAAAAAAAAW#',
    '.#MAAAAAAW#.',
    '..#AAWWAA#..',
    '..#AA##AA#..',
    '.#AD#..#DA#.',
    '.#D#....#D#.',
    '.##......##.',
    '............',
  ],
  camera: [
    '...######...',
    '..#MMMMMM#..',
    '.##########.',
    '#MMWWWWWWMM#',
    '#MMW####WMM#',
    '#MM#WAAW#MM#',
    '#MM#AMMA#MM#',
    '#MMW####WMM#',
    '#DMMMMMMMMD#',
    '.##########.',
    '............',
    '............',
  ],
  bird: [
    '......####..',
    '.....#WWWW#.',
    '....#WMM#W##',
    '....#WMMMM##',
    '..###WMMMW#.',
    '.#LLWWWWMW#.',
    '#LMMMMMMMW#.',
    '.#DDMMMMD#..',
    '..#DDDD##...',
    '...#..#.....',
    '..##..##....',
    '............',
  ],
  bug: [
    '..#..##..#..',
    '...######...',
    '..#DDMMMD#..',
    '.###WWWW###.',
    '#LL#WWWW#LL#',
    '#MM#M##M#MM#',
    '#LL#M##M#LL#',
    '.##.#MM#.##.',
    '#..#MMMM#..#',
    '...#DDDD#...',
    '....####....',
    '............',
  ],
  reptile: [
    '....####....',
    '...#LLLM#...',
    '..#L#MM#M#..',
    '..#MMMMMM#..',
    '...#DMMMM#..',
    '..#DMMLLMM#.',
    '.#DMMMMMLM#.',
    '.#DMMMMDD#..',
    '..##DDDD#...',
    '....###M#...',
    '.....#LL#...',
    '......##....',
  ],
  frog: [
    '.###....###.',
    '#W#M####M#W#',
    '#M#LLLLLL#M#',
    '.#LLLLLLLL#.',
    '#LLL#LL#LLL#',
    '#LLWWWWWWLL#',
    '#MMMMMMMMMM#',
    '#MMWWWWWWMM#',
    '.#DMMMMMMD#.',
    '#DD#.##.#DD#',
    '###......###',
    '............',
  ],
  sprout: [
    '.....##.....',
    '..###LL###..',
    '.#LL#LL#LL#.',
    '.#LLMMMMLL#.',
    '..##MMMM##..',
    '.....##.....',
    '.....##.....',
    '....#DD#....',
    '..########..',
    '.#DDDDDDDD#.',
    '..########..',
    '............',
  ],
  bowl: [
    '....#..#....',
    '...#W..W#...',
    '....#..#....',
    '.##########.',
    '#WWWWWWWWWW#',
    '#MMAAWWWWMM#',
    '#MMMMMMMMMM#',
    '.#DMMMMMMD#.',
    '..#DDDDDD#..',
    '...######...',
    '............',
    '............',
  ],
  home: [
    '.....##.....',
    '....#AA#....',
    '...#AAAA#...',
    '..#AAWWAA#..',
    '.#AAAAAAAA#.',
    '#AAWWWWWWAA#',
    '.#WWWWWWWW#.',
    '.#WW####WW#.',
    '.#WW#MM#WW#.',
    '.#WW#MM#WW#.',
    '.##########.',
    '............',
  ],
  scarf: [
    '..########..',
    '.#AAWWWWAA#.',
    '.#AAAAAAAA#.',
    '.#WWAAAAWW#.',
    '..########..',
    '..#AA#.#A#..',
    '..#WW#.#W#..',
    '..#AA#.#A#..',
    '..#DD#.#D#..',
    '..###..###..',
    '............',
    '............',
  ],
  vaccine: [
    '........###.',
    '.......#WW#.',
    '......#WMM#.',
    '.....#WMAA#.',
    '....#WMAAW#.',
    '...#WMAAW#..',
    '..#WMMMW#...',
    '..#DMMMD#...',
    '.#D######...',
    '#D#.........',
    '##..........',
    '............',
  ],
  trail: [
    '.....##.....',
    '..########..',
    '.#WWWWWWWW#.',
    '.#WMMMMMMW#.',
    '.#WMWWWWM#..',
    '..########..',
    '.....##.....',
    '.....##.....',
    '....#DD#....',
    '...#DDDD#...',
    '..########..',
    '............',
  ],
};

const TIER_ACCENT = {
  bronze: '#c47435',
  silver: '#648f81',
  gold: '#d4a017',
  legend: '#e5a920',
  easy: '#7ea632',
  medium: '#2f7a44',
  hard: '#d98a1c',
};

const UNLOCKED_PALETTE = {
  '#': '#142211',
  D: '#38541c',
  M: '#688c2d',
  L: '#99bf45',
  W: '#fffbe6',
};

const LOCKED_PALETTE = {
  '#': '#2f4518',
  D: '#4a6624',
  M: '#6c8a34',
  L: '#8ba84b',
  W: '#cde092',
  A: '#6c8a34',
};

const SLUG_TO_GLYPH = {
  first_scout: 'target',
  wild_tracker: 'paw',
  dex_explorer: 'compass',
  biodiversity_master: 'crown',
  class_collector: 'prism',
  rare_finder: 'gem',
  kind_samaritan: 'handshake',
  community_beacon: 'megaphone',
  guardian_angel: 'shield',
  street_hero: 'hero',
  sanctuary_champion: 'trophy',
  emergency_responder: 'medic',
  helpful_voice: 'chat',
  three_day_spark: 'flame',
  weekly_guardian: 'bolt',
  paw_legend: 'star',
};

const METRIC_TO_GLYPH = {
  distinct_species: 'compass',
  total_captures: 'camera',
  distinct_categories: 'prism',
  mammal_species: 'paw',
  bird_species: 'bird',
  insect_species: 'bug',
  reptile_species: 'reptile',
  amphibian_species: 'frog',
  critter_species: 'sprout',
  common_species: 'sprout',
  uncommon_species: 'trail',
  rare_species: 'gem',
  exotic_species: 'star',
  rare_or_exotic_species: 'crown',
  listings_created: 'megaphone',
  deeds_resolved: 'shield',
  rescues_resolved: 'medic',
  feeds_resolved: 'bowl',
  shelters_resolved: 'home',
  clothes_resolved: 'scarf',
  vaccines_resolved: 'vaccine',
  adoptions_resolved: 'home',
  distinct_help_types_resolved: 'hero',
  comments_posted: 'chat',
  longest_streak: 'flame',
  paw_points: 'trophy',
};

const PAW_COIN_GRID = [
  '..######..',
  '.#WAAAA#..',
  '#WAA##AA#.',
  '#A#A##A#A#',
  '#AA####AA#',
  '#AA####AA#',
  '#DAAAAAA#.',
  '.#DDDDDD#.',
  '..######..',
  '..........',
];

const PAW_COIN_PALETTE = {
  '#': '#142211',
  W: '#fff4b8',
  A: '#f2c14e',
  D: '#b57f14',
};

export function PixelArrowDown({ size = 10, color = 'currentColor', className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 7 5"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      style={{ imageRendering: 'pixelated' }}
    >
      <rect x="0" y="0" width="7" height="1" fill={color} />
      <rect x="1" y="1" width="5" height="1" fill={color} />
      <rect x="2" y="2" width="3" height="1" fill={color} />
      <rect x="3" y="3" width="1" height="1" fill={color} />
    </svg>
  );
}

export function PawCoinGlyph({ size = 14, className = '' }) {
  const rects = useMemo(() => {
    const nodes = [];
    for (let y = 0; y < PAW_COIN_GRID.length; y++) {
      const row = PAW_COIN_GRID[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || !PAW_COIN_PALETTE[ch]) continue;
        nodes.push(
          <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={PAW_COIN_PALETTE[ch]} />
        );
      }
    }
    return nodes;
  }, []);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 9"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      style={{ imageRendering: 'pixelated' }}
    >
      {rects}
    </svg>
  );
}

export function resolveBadgeGlyphKey(badge) {
  if (!badge) return 'star';
  const slug = badge.slug || badge.badge_id;
  if (slug && SLUG_TO_GLYPH[slug]) return SLUG_TO_GLYPH[slug];
  if (badge.metric && METRIC_TO_GLYPH[badge.metric]) return METRIC_TO_GLYPH[badge.metric];
  return 'star';
}

export default function BadgeGlyph({ badge, unlocked = false, size = 24, className = '' }) {
  const key = resolveBadgeGlyphKey(badge);
  const grid = GLYPHS[key] || GLYPHS.star;
  const accent = TIER_ACCENT[badge?.tier] || TIER_ACCENT.bronze;

  const rects = useMemo(() => {
    const palette = unlocked
      ? { ...UNLOCKED_PALETTE, A: accent }
      : LOCKED_PALETTE;

    const nodes = [];
    for (let y = 0; y < grid.length; y++) {
      const row = grid[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || !palette[ch]) continue;
        nodes.push(
          <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={palette[ch]} />
        );
      }
    }
    return nodes;
  }, [grid, unlocked, accent]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      style={{ imageRendering: 'pixelated' }}
    >
      {rects}
    </svg>
  );
}
