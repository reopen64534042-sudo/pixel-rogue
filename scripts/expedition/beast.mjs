// The entire silhouette must fit the existing 72 x 56 cells, body center at (36,28).
import { I, N, W, B, S, L, M, D, G, A, Y, F, R, C, K, keys, fill, stamp, vec, chain, oval, place } from "./ink.mjs";
const faceRamps = [
  { h: S, a: F, b: R, l: Y },
  { h: B, a: C, b: K, l: W },
  { h: B, a: G, b: A, l: Y },
];
const crest = [
  [
    "..............aa#..",
    ".....#....a..ahb#..",
    "...#ab#..#ab.hh#...",
    "...#ha#.#hbaahb#...",
    "...#bba#ahaahab##..",
    "....#baahaaaabb#...",
    "...#baahaaabbbaaa#.",
    "..#bahaaaabbbb##...",
  ],
  [
    ".........#.........",
    "...#....#h#....#...",
    "...#h#..#ha#..#h#..",
    "...#ha##hha###ah#..",
    "...#ahb#hhab#bha#..",
    "....#ahhaaaabha#...",
    "..#h##aaaaaabb##h#.",
    "...#haaaaabaabaa#..",
  ],
  [
    "................#h#",
    "..............##l##",
    "...##..##....#ll#..",
    "...#h##hl#..#ll#...",
    "....#l#al#.#lal###.",
    "....#aaab##halaa#..",
    "...#laaaahllaa##...",
    "..#laaaaalaaaa#....",
  ],
];
const mask = [
  "....##aaahaaa##....",
  "...#haaaahaaaab#...",
  "..#ahaaaahaabaab#..",
  ".#habbbaahaabbbaa#.",
  "#abmdxxbahabxxdmba#",
  ".#bxxllxbabxllxxb#.",
  "..#axxlxxbxxlxxa#..",
  ".#bbaabxaaaxbbaab#.",
  "#abbdxbaaabxdbbba#",
  ".#bdxbaahhaaaaxdb#.",
  "..#dxah#aaa#ahbx#..",
  "...#baa#####aab#...",
  "...#bw#bbabb#wb#...",
  "...##wbaaaaabw##...",
  ".....#bbbbbbb#.....",
  "......#######......",
  "...................",
];
function jaw(c, elem, open, cast) {
  const pal = { ...keys, ...faceRamps[elem] };
  place(c, 0, 0, elem === 0, () => {
    stamp(
      c,
      -12,
      -10,
      [
        "#.....................#.",
        "#l#..................#l#",
        ".#bl#...............#ll#",
        ".#mdbl#...........#lbm#.",
        "..#ddml#.........#bmm#..",
        "...#ddd##########llm#...",
        "....##xxx#xxxxx#xd##....",
      ],
      { ...pal, l: L, b: B },
    );
    stamp(c, -9, -13, crest[elem], pal);
    stamp(c, -9, -6, mask, pal);
    if (open) {
      stamp(
        c,
        -6,
        6,
        [
          ".###########.",
          "#bwwxtttxwwb#",
          "#bxwxtttxwxb#",
          ".#bxalllaxb#.",
          ".#bwalhlawb#.",
          "..#baaaabb#..",
          "...#######...",
        ],
        pal,
      );
      const h = cast ? 2 : 1;
      oval(c, pal.l, 0, 9, h);
      fill(c, W, -1, 8, 2);
      fill(c, W, -5, 0, 2);
      fill(c, W, 4, 0, 2);
    }
  });
}
const paw = [
  "..........###.......",
  ".....#####llm###....",
  "...##mlbbbmddlll##..",
  "..#lllldmmddmmmbbm#.",
  ".#mmmmddddddxxxxld#.",
  ".#xxxddddxxx#tttxx#.",
  "#dm#txxxx###trfat#..",
  "#dxtrrrttttffaatt#..",
  "#xxaaaffffaaaatt#...",
  ".#xtttraaattxxdd#...",
  ".#dxxxtttxxddmllm#..",
  ".#mdddxxxxdmmmlmd#..",
  "#bllmmddxdlldmmmdd#.",
  "#mmddlldxxmmdddgdx#.",
  "#ddxgmdx##xdddgddx#.",
  "#xdgdxxddddxxgdxx#..",
  ".#xgddxdmmmdxxxddx#.",
  ".#xxdmxdmdxxdddxxdx#",
  "#mblxxllbdxxlblxxdx#",
  "#llmx#llmxx#llmx###.",
  "#lm#.#lm##.#lm#.....",
  ".##..###...###......",
];
function shoulder(c) {
  stamp(c, -34, -16, [
    "....##..................",
    "....#l#...##............",
    "....#bm##.#m###.........",
    ".#..#lbmm##dmmm###......",
    ".#l##mlbmmdddmlllm##....",
    "..#llmmddllllmmddllm#...",
    "..#dmllddmdmmdddddmld#..",
    "...#dmmddddddxxxddxxxd#.",
    ".###xxddxxxxttttxxxxdd#.",
    ".#mmdxxxxtrrtffrttxxx#..",
    "..#mmmdxtraaaaffrffrx#..",
    "...#dddxxtaarttttffrx#..",
    ".##llmddxxttxxdddxttx#..",
    ".#lmxxdddxddmmllmdxx#...",
    "..#dxxxxddmmllmddxx#....",
    "...#####xxxxxdddxxx#....",
    "........#####xxxxx#.....",
  ]);
}

function headAt(p, element, active) {
  const crouch = p === 1 || p === 6 || p === 7,
    flinch = p === 7;
  const dy = flinch ? 6 : crouch ? 3 : p === 2 ? -1 : p === 5 ? 1 : 0;
  return [
    (element - 1) * 19 + (p === 5 ? -2 : 0) + (p === 2 && element === active ? element - 1 : 0),
    (element === 1 ? -12 : 0) + dy + ((p === 1 || p === 2) && active === element ? (element === 1 ? -1 : -4) : 0),
  ];
}
// Phase changes which jaw opens. Each column has an identical collision anchor.
export function beast(c, frame) {
  const p = frame % 8,
    active = Math.floor(frame / 8);
  place(c, 36, 28, false, () => {
    const dip = p === 7 ? 6 : p === 1 || p === 6 ? 3 : p === 2 ? -1 : 0;
    const lat = 28;
    // Thin tail behind the flank, recessed chest and dark gaps between the supporting paws.
    chain(c, I, [16, 12, 30, 13, 34, 10, 34, 5, 31, 3], 4);
    chain(c, D, [16, 12, 30, 13, 34, 10, 34, 5, 31, 3], 3);
    chain(c, M, [28, 12, 33, 10, 33, 6, 31, 3]);
    fill(c, A, 32, 4, 2, 2);
    const open = p === 1 || p === 2 || p === 5;
    oval(c, I, 0, 4, lat - 4, 15);
    oval(c, N, 0, 4, lat - 5, 14);
    oval(c, D, 0, 1, lat - 7, 12);
    for (let i = 0; i < 2; i++) place(c, 0, dip, i > 0, () => shoulder(c));
    place(c, 0, dip, false, () => {
      stamp(c, -15, -9, [
        ".......###xxxxxxx###..........",
        ".....##mmmdddxxdddmmm##.......",
        "....#xddddmmmmmmmdddddx#......",
        "...#lmdxxxxdddddddxxxxdm#.....",
        "..#mdllmdxxxtttttxxxddlmdd#...",
        "..#xdmllllmxxrrrxxmllllmdx#...",
        "...#dddmllmdxgggxdmlmdddx#....",
        "...#xxdddmllmdddmllmddxx#.....",
        "....#gxddmmlldxdllmmddxg#.....",
        "....#agxxdddmxxxmdddxxga#.....",
        "....#daagxxxxddxxxxxgaad#.....",
        ".....#dxaagxxddxxxaagxd#......",
        "......#xxraggxxggarxxx#.......",
        ".......#xdxraaarxdxdx#........",
      ]);
      stamp(c, -12, 3, [
        "#dddxxdxdddddddxddxxddd#",
        ".#mmddxxxddddxxxdddmmx#.",
        "..#llmddxxxxxxdddmllx#..",
        "...#ddlldxxxxxxdlldd#...",
        "...#xxdaadarraaaadxx#...",
        "....#xxdtafffaadxxx#....",
        "....#dxxxfaayfxxxxd#....",
        ".....#ddxtfgftxxdd#.....",
        "....#llmdxtrtxdmmll#....",
        "....#dmllmdxdmllmmd#....",
        ".....#xxdmmxmmddxx#.....",
        ".....#ddxxddxxdddx#.....",
        "......#dddxxddddx#......",
        ".......#dddddxxx#.......",
        "........#xxxxxx#........",
        ".........######.........",
      ]);
    });
    for (let side = 0; side < 2; side++) {
      const up = (p === 3 && side === 0) || (p === 4 && side === 1) || (p === 5 && side === 1);
      const footY = up ? -3 : p === 2 ? -1 : 0;
      place(c, 0, footY, side > 0, () => {
        stamp(c, -33, -5, [
          "...#...#...........",
          "..#m#.#m#..........",
          ".#ldm#dmm#.........",
          ".#mdxmmddx#####....",
          "#mmdxxddxmmmmlm#...",
          "#xdddmxxdddddmm#...",
          ".#xxxxxxddxxxx#....",
          "..##lddxxxdxxx#....",
        ]);
        stamp(c, -31 + (up ? 2 : p === 6 ? -2 : 0), 2, paw);
      });
    }
    for (const which of [0, 1, 2].filter((e) => e !== active).concat(active)) {
      const [hx, hy] = headAt(p, which, active);
      place(c, hx, hy, false, () => {
        jaw(c, which, open && which === active, p === 2);
        if (p === 7) {
          vec(c, N, -5, 0, -2, 1, 2);
          vec(c, N, 5, 0, 2, 1, 2);
        }
      });
    }
  });
}
