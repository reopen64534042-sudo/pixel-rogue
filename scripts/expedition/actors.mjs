// Hand-authored silhouettes at game resolution. Foot line y+5, firearm pivot y−3.
import {
  P,
  I,
  N,
  W,
  B,
  L,
  M,
  D,
  G,
  A,
  U,
  V,
  H,
  Y,
  F,
  R,
  T,
  C,
  Z,
  Q,
  fill,
  stamp,
  vec,
  chain,
  poly,
  place,
} from "./ink.mjs";
const { round, sin, PI } = Math;
const scoutHair = [
  ".......###.....#..",
  "..###.#lbw#####b#.",
  "...#l#bwwwbbwwwb#.",
  ".##blbwwwwwwblbl#.",
  "..#lbwwbbbwblmbbl#",
  ".#mlbblmlbblmdlb#.",
  "#dlmmlm#lmls#sm#..",
  ".#mm##dd#mhsssh#..",
  ".ld#ka#xlsh#scs#..",
  ".#d#cb#dss#kckc#..",
  "..#dkk#hss#ccsb#..",
  "...##dxhasshss#...",
  ".....#x#haass#....",
  "......#######.....",
];
const guns = [
  [
    "...###..#####......",
    ".##gga##lbbbl######",
    "#dlslllddmmdlslgag#",
    "#xmmdddxxgagxxharr#",
    ".##xxmaoohhh#######",
    "...#ohh###.........",
    "...####............",
  ],
  [
    "........###########",
    "..####.#cbbbbbbcc#.",
    ".#vbck#ldkuuuuvv#..",
    "#xkbccdkc######..##",
    "#xvkkudkcccccccccc#",
    ".##dvv#mdk######.##",
    "...#xx##bblbbbblc#.",
    "...###..###########",
  ],
  [
    ".####.##########..",
    "#malm#llbbbbbllm##",
    "#brrb#ddmaadmm#fr#",
    "#mrrm#xxdddddx#rr#",
    ".#xxd#############",
    "#mggm#llbllllmm###",
    "#mrrm#dmmggddd#fr#",
    "#drrd#dxxxxxxx#rr#",
    ".####.############",
  ],
];
function boots(c, pose, step, kind = 0) {
  const run = pose === 1,
    dash = pose === 3;
  const a = [-4, -3, -2, -1, 2, 1, 0, -2][step],
    b = [2, 1, 0, -2, -4, -3, -2, -1][step];
  const stride = run ? [a, b] : dash ? [-7, 4] : pose === 2 ? [-4, 2] : [-3, 1];
  for (let i = 0; i < 2; i++) {
    const dx = stride[i],
      dy = run ? [-1, -2, -2, -1, 0, 0, 0, 0][(step + i * 4) % 8] : dash && i === 0 ? -2 : 0;
    vec(c, I, i * 2 - 1, -2, dx, dy + 2, 5);
    vec(c, i ? D : N, i * 2 - 1, -2, dx, dy + 2, 3);
    fill(c, I, dx - 2, dy + 2, 6, 3);
    fill(c, kind === 5 ? N : H, dx - 1, dy + 2, 3, 2);
    fill(c, kind === 5 ? L : A, dx - 1, dy + 2, 2);
    fill(c, D, dx + 2, dy + 3);
  }
}
function scarf(c, pose, n, main, shade, hi) {
  const d = pose === 3 ? 3 : pose === 1 ? 1 : 0,
    k = round(sin((n * PI) / 4) * 1.4);
  poly(c, I, [
    -3,
    -10,
    -8,
    -10,
    -12 - d,
    -8 + k,
    -17 - d,
    -8 + k,
    -13 - d,
    -4 + k,
    -10 - d,
    -3 + k,
    -13 - d,
    0 + k,
    -6,
    -1 + k,
    -2,
    -3,
  ]);
  poly(c, shade, [
    -4,
    -9,
    -9,
    -9,
    -12 - d,
    -7 + k,
    -15 - d,
    -7 + k,
    -10 - d,
    -4 + k,
    -11 - d,
    -1 + k,
    -6,
    -2 + k,
    -3,
    -4,
  ]);
  chain(c, main, [-4, -9, -7, -9, -11 - d, -7 + k, -14 - d, -7 + k, -11 - d, -6 + k, -7, -7], 2);
  vec(c, hi, -8, -9, -11 - d, -7 + k);
  vec(c, main, -6, -6, -10 - d, -2 + k, 2);
  fill(c, hi, -10 - d, -2 + k, 2);
}
function scout(c, pose, n) {
  boots(c, pose, n);
  const run = pose === 1,
    rush = pose === 3,
    fire = pose === 2;
  const lift = run ? [0, -1, -1, 0, 0, -1, -1, 0][n] : fire ? [1, 1, 0, 0][n] : rush ? [1, 2, 2, 1][n] : +(n === 2);
  const lean = rush ? [2, 3, 3, 1][n] : run ? 1 : fire && n < 2 ? -1 : 0;
  place(c, lean, lift, false, () => {
    scarf(c, pose, run ? n : n * 2, A, R, G);
    stamp(c, -8, -10, [
      ".####.######..",
      "#lllm#vuuccv#.",
      "#dkcd#uuuvxms#",
      "#dckd#kvvlldm#",
      "#dckd#dmllll#.",
      "#xvxd#mdllmx#.",
      ".###xlldmvmx#.",
      "...#xxhuuvvx#.",
      "...#vhoogaoh#.",
      "...#uvvxdvvx#.",
      "...#vx#####x#.",
      "...##.......#.",
    ]);
    stamp(c, -5, -9, ["#agggas#", "#raaafg#", ".#hrt##."]);
    stamp(c, -6, -7, [".####.", "#lblm#", "#lddm#", "#mvux#", ".vxx##", "..#aah"]);
    stamp(c, -9, -22, scoutHair);
  });
}

// Four states per mechanism. Aim/flip, fire timing and every shot effect stay in game.
export function device(c, frame) {
  const k = Math.floor(frame / 4),
    state = frame % 4;
  place(c, 16 - +(state === 1), 12, false, () => {
    stamp(c, -3, [-3, -4, -4][k], guns[k]);
    if (k === 0) stamp(c, 1, -5, [".#####.", "#llbgm#", ".#####."]);
    if (k === 1) {
      fill(c, C, 7, -4, 4);
      fill(c, V, 9, 1, 3);
    }
    if (k === 2) stamp(c, 1, -6, [".####.", "#mllm#", "######"]);
    if (state === 1) fill(c, [W, W, Y][k], k === 0 ? 12 : 10, -1, 3, 2);
    if (state >= 2) {
      fill(c, N, 1, -2, 6, 2);
      fill(c, [G, C, F][k], 2, -2, state === 2 ? 1 : 4);
      if (k === 2) fill(c, M, 12, -4, 2, state === 2 ? 3 : 1);
    }
    stamp(c, -3, 1, ["#aass#", ".hoo#.", ".###.."]);
  });
}

export function seal(c) {
  stamp(c, 0, 0, [
    ".######.",
    "#gggggg#",
    "#gbvvbg#",
    "#gvzzvg#",
    "#gzcczg#",
    "#gvzzvg#",
    "#gbvvbg#",
    "#gaaaag#",
    ".######.",
  ]);
}

function caster(c, kind, action, i) {
  const dash = action === "dash";
  const moving = action === "run" || action.endsWith("Move");
  const beat = i % 4;
  const fly = moving
    ? [0, -1, 0, 1][beat]
    : dash
      ? [0, 1, 2, 1][beat]
      : action === "hurt"
        ? [2, 1, 1, 0][beat]
        : +(beat === 2);
  if (kind === 3) {
    stamp(c, -13, -12 + fly, [
      ".......#llml##....",
      "....##ubblbm#s#...",
      "...#vvmlmdl#ssh#..",
      "..#uvdldmhhsh#s#..",
      ".#uvlbldshbskss#..",
      "#vvmllldssasbs#...",
      ".#mlmvxvhassh#....",
      "#lmvuuux####v#....",
      "##vvuvvukccxux###.",
      ".#vuudvuglkvvslax#",
      "..#vuu#vvuvx##h##.",
      "..#uu#vuvxvvv#....",
      ".#uu#vvuuvvgv#....",
      "#vvuxakvuvvvuv#...",
      "##vvuvvuuuaauu#...",
      "..##aaguvvuvvx#...",
      "...###########....",
    ]);
    const hatY = -25 + fly + (dash ? 1 : 0);
    stamp(c, -15, hatY, [
      ".......######...........",
      "....###uukkvu#..........",
      "...#vuuuvvuuuu#.........",
      "..#vux###vvuuuu#........",
      "..#xx#..#vuuukuu#.......",
      ".#g#...#uvuuucuvu#......",
      ".#a#...#vvuuuuuuv#......",
      "..#...#xxxvvvuvvvx#.....",
      ".....#vgaaoooahhhax##...",
      "...##vvvugggggagguuuv##.",
      ".##uukuuuvvvvvvvuukkccu#",
      "#vuuuvvvxxvvvuvvuuvvvxx#",
      ".#vvxxxxxx###########x#.",
      "..#######...............",
    ]);
    fill(c, G, 1, hatY + 8, 3, 3);
    fill(c, C, 2, hatY + 9);
    const [x, y] =
      action === "chant"
        ? [
            [10, -15],
            [11, -16],
            [12, -17],
            [13, -18],
          ][beat]
        : action === "release"
          ? [
              [15, -10],
              [15, -9],
              [13, -11],
              [11, -13],
            ][beat]
          : dash
            ? [13, -5]
            : [10, -14 + fly];
    vec(c, I, 4, 3, x, y, 3);
    vec(c, A, 4, 3, x, y);
    stamp(c, x - 3, y - 3, ["...#...", "..#c#..", ".#cbk#.", "#ccwkx#", "#ckkvx#", ".#gag#.", "..###.."]);
  } else {
    stamp(c, -11, -20 + fly, [
      ".......######.....",
      ".....##qzuvvv##...",
      "...##zuvvvvvux#...",
      "...#vuvuxxvvuv#...",
      "..#vvxvxvxvaxx#...",
      "..#vxxvxshxshs#...",
      "...#xdxsbh#hss#...",
      "...#xvxsszbsss#...",
      "...#uvdvgaass#....",
      "..#uvvzx#####.....",
      "..#xxvqbuuvaq#....",
      ".#uvxzlvvvbgv#....",
      ".#zvxxvxzvkvv###..",
      "..#zmblxvgavbsash#",
      ".#vvzmlxvxaxv###..",
      ".#vzvxxzxxgxvv#...",
      "#vzvxlxxvabuxvx#..",
      "#v#vzxxxbakxvuv#..",
      ".##lxxzxhbbhxxz#..",
      ".#lxzxvxbllmxvxz#.",
      "#xxv#zxvllml#xvxx#",
      "##v#zvv#b#xl#vxx##",
      ".#x#vxx##v#x#x##..",
      "..#####..####.....",
    ]);
    if (action.startsWith("deploy") || action.startsWith("collapse")) {
      const y = action.startsWith("collapse") ? -12 - beat : -8 + beat;
      vec(c, I, 4, -7 + fly, 8, y, 4);
      vec(c, U, 4, -7 + fly, 8, y, 2);
      stamp(c, 7, y - 2, [".###.", "#ssb#", "#ahh#", ".###."]);
    }
    fill(c, Z, -12, -8 + fly, 1, 2);
    fill(c, Q, -10, -13 + fly);
  }
}
function warrior(c, kind, action, n, fragmented) {
  const i = n % 4,
    great = kind === 5;
  const hit = ["attack", "heavy", "land"].includes(action);
  const pose = hit ? 2 : action === "dash" ? 3 : action === "run" ? 1 : 0;
  const lean = pose === 3 ? [2, 3, 3, 1][i] : hit ? [1, 2, 2, 3][i] : action === "air" ? 2 : 0;
  const top =
    pose === 1
      ? -[0, 1, 0, 1][i]
      : pose === 3
        ? [1, 2, 2, 1][i]
        : action === "takeoff"
          ? [2, 1, 0, -1][i]
          : action === "air"
            ? -1
            : action === "land"
              ? [2, 2, 1, 0][i]
              : +(i === 2 && !hit);
  place(c, lean, top, false, () => {
    if (great) {
      if (!hit) {
        stamp(c, -22, -26, [
          "#####..............",
          "#bbbl##............",
          "#lwwbbl##..........",
          "#llbwwbbl##........",
          ".#mllbwwbbl##......",
          "..#dmllbwbbbl##....",
          "...##dmllbwwbbl##..",
          ".....##dmllbwwbbl#.",
          ".......##dmllbwwbb#",
          ".........##dmllblm#",
          "...........##dmd##.",
          ".............###...",
        ]);
        vec(c, I, -7, -16, 5, -6, 4);
        vec(c, A, -7, -16, 5, -6, 2);
        vec(c, I, -9, -10, -2, -18, 4);
        vec(c, G, -9, -10, -2, -18, 2);
      }
      scarf(c, pose, n * 2, P.danger, T, F);
      stamp(c, -10, -22, [
        ".........##..##....",
        ".....####hh##ah#...",
        "....#harraaaaah##..",
        "....#rhhraahoooh#..",
        "...#hhhrhhohahao#..",
        "....#oohhohshash#..",
        "....#ohhshasshs#...",
        ".....#hossswhss#...",
        ".....#xhaahassh#...",
        "....#drvhhhaah#....",
        "...#cmlrro###ml#...",
        "..#bllmdeerrrldm#..",
        ".#llmddxaaaaadmm#..",
        ".#lmdmxdlggllxdl#..",
        "..##xxdlmddmmdxx#..",
        "...#mlxdmllmldh#...",
        "...#ddmxhmmmhah#...",
        "..#dmlxaoogaoh##...",
        "..#mdmxvudmuvvd#...",
        "...##dulmxdmldm#...",
        "....#dvxx#xvvvx#...",
        "....####..#####....",
      ]);
      if (hit) {
        const [dx, dy] =
          action === "attack"
            ? [
                [18, 1],
                [17, -17],
                [25, -8],
                [23, -3],
              ][i]
            : action === "heavy"
              ? [
                  [22, -15],
                  [25, -8],
                  [24, -2],
                  [20, 1],
                ][i]
              : [
                  [13, 3],
                  [16, 3],
                  [20, 1],
                  [22, -2],
                ][i];
        vec(c, I, 1, -5, dx, dy, 9);
        vec(c, M, 2, -5, dx - 1, dy, 7);
        vec(c, B, 3, -6, dx - 1, dy - 1, 4);
        vec(c, W, 3, -7, dx - 1, dy - 2);
        vec(c, A, 5, -11, 6, 0, 3);
        vec(c, G, 5, -11, 6, -3);
      }
    } else {
      scarf(c, pose, n * 2, U, V, C);
      stamp(c, -12, -23, [
        "..#####...##........",
        ".#zuvvx###vx###.....",
        "#vvxxxxxuvvuuvx#....",
        "#vxx####xuvvvuv#....",
        "#xx#...#gxxxvvxx#...",
        "#v#...#vxvvxxuxx#...",
        "#x#...#xuxvxvxvx#...",
        ".#...#xvxvxhxhxh#...",
        ".....#xxvssshshs#...",
        ".....#xxhsswbkss#...",
        "......#xhaashss#....",
        ".....##ovuuaahh#....",
        "....#gavuuggggu#....",
        "...#aavvuxvusaav#...",
        "...#humvxvxugvvu#...",
        "...#uubxvxvuhalm#...",
        "...#ullmvvvuaald#...",
        "....#dmxohghooh#....",
        "....#xvuxgagxvx#....",
        "...#vlvuvxxvvuul#...",
        "...#vuvuvuvvxuvv#...",
        "..#xvuxvvuxuvvvx#...",
        "...###vv##vvvx##....",
        "......##..####......",
      ]);
      vec(c, I, -12, 4, 7, -6, 3);
      vec(c, H, -12, 4, 7, -6);
      vec(c, A, 3, -6, 7, -8, 2);
      if (!fragmented) {
        const [mx, my, tx, ty] = hit
          ? [
              [13, -4, 22, -6],
              [13, -13, 20, -23],
              [16, -11, 26, -20],
              [15, -7, 25, -11],
            ][i]
          : pose === 3
            ? [15, -5, 23, -8]
            : [12, 0, 21, 4];
        chain(c, I, [4, -6, mx, my, tx, ty], 3);
        chain(c, hit ? B : L, [4, -6, mx, my, tx, ty], 2);
        chain(c, hit ? C : B, [4, -7, mx, my - 1, tx, ty]);
      }
      vec(c, G, 4, -8, 2, -4, 2);
    }
  });
}

const rows = {
  shooter: ["idle", "run", "run", "brace", "dash"],
  mage: ["idle", "run", "run", "chant", "release", "dash"],
  domain: ["idle", "run", "deploy", "deployMove", "collapse", "collapseMove", "dash", "hurt"],
  greatsword: ["idle", "run", "attack", "dash", "heavy", "takeoff", "air", "land"],
  katana: ["idle", "run", "attack", "dash"],
};

export function actor(c, name, frame) {
  const actions = rows[name],
    perSide = actions.length * 4;
  const row = Math.floor(frame / 4) % actions.length,
    action = actions[row],
    i = frame % 4;
  const flip = Math.floor(frame / perSide) % 2 === 1,
    fragmented = frame >= perSide * 2;
  const kind = { shooter: 0, mage: 3, domain: 4, greatsword: 5, katana: 6 }[name];
  // Keep the 8-frame running strips and the four-step melee cadence independent.
  const n = action === "run" && kind < 4 ? (row - 1) * 4 + i : i;
  place(c, c.width / 2, kind === 5 ? 78 : 54, flip, () => {
    if (name === "shooter") return scout(c, [0, 1, 1, 2, 3][row], n);
    const moving = action === "run" || action.endsWith("Move");
    const pose = moving
      ? 1
      : action === "dash" || action === "air"
        ? 3
        : ["attack", "heavy", "land", "release"].includes(action)
          ? 2
          : 0;
    boots(c, pose, moving && kind > 3 ? n * 2 : n, kind);
    if (kind >= 5) warrior(c, kind, action, n, fragmented);
    else {
      const lean = action === "dash" ? [1, 2, 3, 1][i] : action === "hurt" ? [-2, -2, -1, 0][i] : moving ? 1 : 0;
      place(c, lean, 0, false, () => caster(c, kind, action, n));
    }
  });
}
