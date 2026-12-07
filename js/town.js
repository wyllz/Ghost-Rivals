// Paper Town: Cozy Town's little buildings (house, shop, café, bakery, corner block), cut from paper for the Paper
// Diorama. Each kind is drawn once as a <g> in <defs> (two hand-cut variants) and placed with <use>, so a whole
// town costs one node per building. Every piece is a flat sheet with a flat offset paper shadow, standing on a folded
// base tab; windows and doors are holes cut through the front sheet (an inner shadow on their top and left edges).
//
// Colors come in through CSS variables on each <use> (--bw wall, --bws side wall, --br roof, --brs roof in shade,
// --brt flat roof top, --ba awning, --bd door); --btr trim, --bg glass, --bpv base and --sh shadow come from
// #path-layer. Night needs no filter: every fill is color-mix(in oklab, <day color>, <moonlit violet> var(--nt)), and
// walk.css moves the one registered --nt from 0% to 74% at dusk, so the whole town fades to violet paper with the trees.
// --aw folds the awnings up at night. The lit windows (#l-<kind>) are generated from the same window list (WIN) as the
// glass, so a lit pane always sits exactly on its hole. Palette: sage, plum, mustard, dusty rose, cream, warm greys;
// blue and orange belong to the data.
const Town = (() => {
  const DX = 11, DY = -7;              // the town's 3/4 view: side walls and roofs recede up and to the right
  const CDX = 17, CDY = -11;           // the corner block shows a deeper second facade
  const K = 1.2;                       // the width of a cut-out's inner shadow
  const f2 = (v) => +v.toFixed(2);
  // a polygon, always wound clockwise on screen, so pieces merged into one path never cancel each other out
  const P = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; }
    const q = a < 0 ? pts.slice().reverse() : pts;
    return "M" + q.map(([x, y]) => `${f2(x)},${f2(y)}`).join("L") + "Z";
  };
  const R = (x, y, w, h) => P([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  // a quad on a side wall whose front edge is at x: heights y0 (bottom) to y1 (top), u0..u1 of the way back
  const sideQ = (x, y0, y1, u0, u1, dx = DX, dy = DY) =>
    [[x + dx * u0, y0 + dy * u0], [x + dx * u1, y0 + dy * u1], [x + dx * u1, y1 + dy * u1], [x + dx * u0, y1 + dy * u0]];
  const side = (...a) => P(sideQ(...a));
  const circ = (cx, cy, r) => `M${f2(cx - r)},${f2(cy)}a${f2(r)},${f2(r)} 0 1 1 ${f2(2 * r)},0a${f2(r)},${f2(r)} 0 1 1 ${f2(-2 * r)},0Z`;   // clockwise too
  const arch = (x, y, w, h) => `M${f2(x)},${f2(y + h)}V${f2(y + w / 2)}A${f2(w / 2)},${f2(w / 2)} 0 0 1 ${f2(x + w)},${f2(y + w / 2)}V${f2(y + h)}Z`;
  // the cut-out's inner shadow: a thin L along the top and left edges of the hole
  const hole = (x, y, w, h) => `M${f2(x)},${f2(y)}h${f2(w)}v${K}h${f2(-(w - K))}v${f2(h - K)}h${-K}Z`;
  const archHole = (x, y, w, h) => { const r = w / 2, ri = r - K;
    return `M${f2(x)},${f2(y + h)}V${f2(y + r)}A${f2(r)},${f2(r)} 0 0 1 ${f2(x + w)},${f2(y + r)}H${f2(x + w - K)}`
      + `A${f2(ri)},${f2(ri)} 0 0 0 ${f2(x + K)},${f2(y + r)}V${f2(y + h)}Z`; };

  // fills: a day color mixed toward its moonlit violet as --nt rises at dusk. A browser without color-mix() (Chrome
  // < 111, Safari < 16.2, Firefox < 113) would drop every such fill and draw the town black, so there the town keeps
  // its day colors (no night fade) instead.
  const MIXES = typeof CSS !== "undefined" && !!CSS.supports && CSS.supports("color", "color-mix(in oklab, red, blue)");
  const cm = (day, n) => (MIXES ? `color-mix(in oklab,${day},var(--${n}) var(--nt))` : day);
  const F = (v, n) => `fill:${cm(`var(--${v})`, n)}`;
  const FX = (hex, n) => `fill:${cm(hex, n)}`;
  const SX = (hex, n) => `stroke:${cm(hex, n)}`;
  const path = (style, d, extra = "") => `<path style="${style}" d="${d}"${extra}/>`;
  const SH = "fill:var(--sh)";
  const EDGE = ";stroke:rgba(58,44,30,.18);stroke-width:.7;stroke-linejoin:round";       // the hairline of a cut edge
  const shadow = (d, dx = 2.6, dy = 3.2) => path(SH, d, ` transform="translate(${dx},${dy})"`);
  const base = (w2) => path("fill:var(--bpv)", `M${-w2 - 5},0H${w2 + 5}L${w2 + 2},3.6H${-w2 - 2}Z`);   // the folded base tab
  const MULL = (d) => path(`fill:none;${SX("var(--btr)", "ntr")};stroke-width:.8`, d);

  // seeded(): core.js
  // cut-edge jitter on roofs and chimney tops (walls stay straight, like the chef's shop and the storefronts)
  const J = (pts, rnd, a = 0.35) => pts.map(([x, y]) => [x + (rnd() - 0.5) * 2 * a, y + (rnd() - 0.5) * 2 * a]);

  // a striped, scalloped awning popped out over its own shadow; it folds up toward the wall at night (scaleY(--aw))
  function awning(x0, x1, y0, spread, drop, n) {
    const tw = (x1 - x0) / n, bw = (x1 - x0 + 2 * spread) / n, yb = y0 + drop;
    let a = P([[x0, y0], [x1, y0], [x1 + spread, yb], [x0 - spread, yb]]), b = "", sil = a;
    for (let k = 0; k < n; k++) {
      const bx = x0 - spread + k * bw;
      const scallop = `M${f2(bx)},${f2(yb)}a${f2(bw / 2)},${f2(bw * 0.42)} 0 0 0 ${f2(bw)},0Z`;
      sil += scallop;
      if (k % 2) b += P([[x0 + k * tw, y0], [x0 + (k + 1) * tw, y0], [bx + bw, yb], [bx, yb]]) + scallop;
      else a += scallop;
    }
    return `<g style="transform-box:fill-box;transform-origin:50% 0;transform:scaleY(var(--aw,1))">`
      + shadow(sil, 0, 2.2) + path(F("ba", "na"), a) + path(F("btr", "ntr"), b) + `</g>`;
  }

  // ---------- windows: one list per kind is the single source for the glass, its cut shadows and the lit panes ----------
  // r: rect, a: arched, c: round, q: a quad on the side wall (no inner shadow: it is already in shade)
  const houseSide = sideQ(18, -8, -17, 0.3, 0.72);
  const cornerSide = [sideQ(17, -28, -38, 0.18, 0.42, CDX, CDY), sideQ(17, -28, -38, 0.6, 0.84, CDX, CDY), sideQ(17, -4, -15, 0.2, 0.78, CDX, CDY)];
  const WIN = {
    house: [{ t: "c", x: 0, y: -30, r: 2.6 }, { t: "r", x: -15, y: -18, w: 8, h: 8 }, { t: "r", x: 7, y: -18, w: 8, h: 8 }, { t: "q", q: houseSide }],
    shop: [{ t: "r", x: -18, y: -12, w: 21, h: 11 }, { t: "r", x: 8.6, y: -12.4, w: 4.8, h: 5 }],
    cafe: [{ t: "r", x: -19, y: -12, w: 23, h: 11 }, { t: "r", x: 9.6, y: -13.4, w: 4.8, h: 5.4 }],
    bakery: [{ t: "a", x: -16, y: -17.5, w: 13, h: 14.5 }],
    corner: [{ t: "r", x: -13, y: -39, w: 8, h: 10 }, { t: "r", x: 5, y: -39, w: 8, h: 10 }, { t: "r", x: -15, y: -15, w: 17, h: 13 },
      { t: "r", x: 6.6, y: -14.4, w: 4.8, h: 5.4 }, ...cornerSide.map((q) => ({ t: "q", q }))],
  };
  const MULLS = {
    house: "M-11,-18v8M-15,-14h8M11,-18v8M7,-14h8", shop: "M-7.5,-12v11", cafe: "M-11.3,-12v11M-3.6,-12v11",
    bakery: "M-9.5,-17.5V-3M-16,-9H-3", corner: "M-9,-39v10M9,-39v10M-6.5,-15v13",
  };
  const glassD = (ws) => ws.map((w) => (w.t === "r" ? R(w.x, w.y, w.w, w.h) : w.t === "a" ? arch(w.x, w.y, w.w, w.h)
    : w.t === "c" ? circ(w.x, w.y, w.r) : P(w.q))).join("");
  const holesD = (ws) => ws.map((w) => (w.t === "r" ? hole(w.x, w.y, w.w, w.h) : w.t === "a" ? archHole(w.x, w.y, w.w, w.h) : "")).join("");
  const litD = (ws) => ws.map((w) => (w.t === "r" ? R(w.x + K, w.y + K, w.w - K, w.h - K) : w.t === "a" ? arch(w.x + K, w.y + K, w.w - K, w.h - K)
    : w.t === "c" ? circ(w.x, w.y, w.r - 0.6) : P(w.q))).join("");
  const bbox = (ws) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    ws.forEach((w) => { if (w.t === "q") w.q.forEach(([x, y]) => add(x, y)); else if (w.t === "c") { add(w.x - w.r, w.y - w.r); add(w.x + w.r, w.y + w.r); } else { add(w.x, w.y); add(w.x + w.w, w.y + w.h); } });
    return { x0, y0, x1, y1 };
  };
  const glass = (kind) => path(F("bg", "ng"), glassD(WIN[kind])) + path("fill:rgba(40,28,20,.26)", holesD(WIN[kind])) + MULL(MULLS[kind]);

  // ---------- the five kinds, as paper cut-outs (each a function of a jitter stream, for two hand-cut variants) ----------
  const flatTop = (w2, h, rnd) => P(J([[-w2 - 1, -h - 4], [w2 + 1, -h - 4], [w2 + 1 + DX, -h - 4 + DY], [-w2 - 1 + DX, -h - 4 + DY]], rnd));
  const KIND_SVG = {
    // a gabled house with a chimney, two windows, a round attic window and a flower box
    house: (rnd) => {
      const front = P([[-18, 0], [-18, -24], [0, -39.5], [18, -24], [18, 0]]), sideW = side(18, 0, -24, 0, 1);
      const roofL = P(J([[-21, -22], [0, -41], [DX, -41 + DY], [-21 + DX, -22 + DY]], rnd));
      const roofR = P(J([[0, -41], [21, -22], [21 + DX, -22 + DY], [DX, -41 + DY]], rnd));
      const chim = P(J([[14, -36], [14, -45], [18.5, -45.3], [18.5, -36]], rnd));
      return shadow(front + sideW + roofL + roofR + chim) + base(18)
        + path(F("bws", "nws"), sideW) + path(F("brs", "nrs"), roofL)
        + path(F("bw", "nw") + EDGE, front) + path(F("br", "nr"), roofR)
        + path(SH, "M-18,-24L0,-39.5L18,-24v2.6L0,-36.9L-18,-21.4Z")                      // the eaves' shadow on the gable
        + path(`fill:none;${SX("#fbf7ee", "ntr")};stroke-width:1.4;stroke-linejoin:round`, "M-21,-22L0,-41L21,-22")
        + path(F("brs", "nrs"), chim) + path(F("btr", "ntr"), R(13.4, -46.6, 5.7, 1.8))
        + glass("house")
        + path(F("bd", "nd"), "M-3.5,0V-9A3.5,3.5 0 0 1 3.5,-9V0Z" + R(-15.5, -9.6, 9, 2.2))
        + path(FX("#c98aa0", "nf"), circ(-13.3, -10.4, 1.2) + circ(-8.7, -10.4, 1.2)) + path(FX("#d9bf62", "nf"), circ(-11, -10.8, 1.2));
    },
    // a shop with a raised sign band, a display window and a striped awning
    shop: (rnd) => {
      const frontR = R(-21, -28, 42, 28), sideW = side(21, 0, -28, 0, 1), top = flatTop(21, 28, rnd), corn = R(-22, -32, 44, 5);
      return shadow(frontR + sideW + top + corn) + base(21)
        + path(F("bws", "nws"), sideW) + path(F("bw", "nw") + EDGE, frontR)
        + path(F("brt", "nrt"), top) + path(F("brs", "nrs"), side(22, -27, -32, 0, 1)) + path(F("br", "nr"), corn)
        + path(SH, R(-21, -27, 42, 1.3) + R(-14.2, -25, 30, 6))                          // the cornice's and the sign card's shadows
        + path(F("bd", "nd"), R(-15, -26, 30, 6) + R(7, -14, 8, 14))
        + path(`fill:none;${SX("#fbf7ee", "ntr")};stroke-width:1.3;stroke-dasharray:2.6 1.6`, "M-10,-23h20")
        + glass("shop") + awning(-19, 19, -19, 3, 6.5, 7);
    },
    // a café: deeper awning, a little pediment, two bistro sets and a chalkboard out front. The bistro sets are
    // filled paper cut-outs (a round top on a pedestal, two chairs) on their own flat shadow; at night the tops fade to
    // the dark door tone with the chairs, so they stay silhouettes and only the window's pool lights the ground.
    cafe: (rnd) => {
      const frontR = R(-22, -27, 44, 27), sideW = side(22, 0, -27, 0, 1), top = flatTop(22, 27, rnd);
      const corn = R(-23, -31, 46, 5) + "M-7,-30.5A7,5.6 0 0 1 7,-30.5Z";
      const chair = (x, y, o) => P([[x, y], [x, y - 7.2], [x + o * 1.3, y - 7.2], [x + o * 1.3, y - 3.4], [x + o * 4, y - 3.4], [x + o * 4, y],
        [x + o * 2.9, y], [x + o * 2.9, y - 2.1], [x + o * 1.3, y - 2.1], [x + o * 1.3, y]]);
      const bistro = (x, y) => chair(x - 8.4, y, 1) + chair(x + 8.4, y, -1) + R(x - 0.6, y - 4.6, 1.2, 4.6) + R(x - 2.2, y - 0.9, 4.4, 0.9);
      const tops = (x, y) => `M${x - 4.4},${y - 4.9}a4.4,1.5 0 1 1 8.8,0a4.4,1.5 0 1 1 -8.8,0Z`;
      return shadow(frontR + sideW + top + corn) + base(22)
        + path(F("bws", "nws"), sideW) + path(F("bw", "nw") + EDGE, frontR)
        + path(F("brt", "nrt"), top) + path(F("brs", "nrs"), side(23, -26, -31, 0, 1)) + path(F("br", "nr"), corn)
        + path(SH, R(-22, -26, 44, 1.3) + R(-11.2, -23.5, 24, 5))
        + path(F("bd", "nd"), R(-12, -24.5, 24, 5) + R(8, -15, 8, 15))
        + path(F("btr", "ntr"), circ(0, -32.4, 1.5))
        + glass("cafe") + awning(-20, 20, -19, 5, 8, 8)
        + shadow(bistro(-12, 6.5) + bistro(9, 6.5) + tops(-12, 6.5) + tops(9, 6.5), 1.3, 1.7)
        + path(FX("#5b5463", "nd"), bistro(-12, 6.5) + bistro(9, 6.5))
        + path(`fill:${cm("var(--btr)", "nd")};${SX("#b7aa94", "nd")};stroke-width:.6`, tops(-12, 6.5) + tops(9, 6.5))
        + path(FX("#4a4553", "nd"), "M24.5,6.5L26.8,-3.5L29.1,6.5Z")
        + path(`fill:none;${SX("#fbf7ee", "ntr")};stroke-width:.6`, "M25.6,1.5h2.4M25.9,3.5h1.8");
    },
    // a bakery: a tiled roof that slopes back, an arched window and a round sign hung from a bracket
    bakery: (rnd) => {
      const frontR = R(-19, -24, 38, 24), sideW = side(19, 0, -24, 0, 1) + P([[19, -24], [19 + DX, -24 + DY], [19 + DX / 2, -40.5]]);
      const roof = P(J([[-21.5, -23], [21.5, -23], [27, -40.5], [-16, -40.5]], rnd));
      const chim = P(J([[8, -35], [8, -45], [12.6, -45.3], [12.6, -35]], rnd));
      const lines = [0.33, 0.66].map((t) => `M${f2(-21.5 + 5.5 * t)},${f2(-23 - 17.5 * t)}H${f2(21.5 + 5.5 * t)}`).join("") + "M-16,-40.5H27";
      return shadow(frontR + sideW + roof + chim + circ(15.8, -17.2, 2.8)) + base(19)
        + path(F("bws", "nws"), sideW) + path(F("bw", "nw") + EDGE, frontR)
        + path(F("br", "nr"), roof) + path(`fill:none;${SX("var(--brs)", "nrs")};stroke-width:1.1;stroke-linecap:round`, lines)
        + path(SH, R(-19, -23, 38, 1.6) + circ(16.6, -16.2, 2.8))                       // the eaves' and the sign's shadows
        + path(F("brs", "nrs"), chim) + path(F("btr", "ntr"), R(7.4, -46.6, 5.8, 1.8) + R(-17, -3.4, 15, 2))
        + glass("bakery")
        + path(F("bd", "nd"), "M5,0V-12A4,4 0 0 1 13,-12V0Z") + path("fill:rgba(40,28,20,.26)", archHole(5, -16, 8, 16))
        + path(`fill:none;${SX("#5b5463", "nd")};stroke-width:.9;stroke-linecap:round`, "M13.4,-22H18.2M15.8,-22V-20")   // the bracket
        + path(F("ba", "na") + `;${SX("var(--btr)", "ntr")};stroke-width:.9`, circ(15.8, -17.2, 2.8))
        + path(F("btr", "ntr"), "M14.2,-16.8q1.6,-2.2 3.2,0Z");
    },
    // a two-storey corner block with a shop below and a second facade down the side street
    corner: (rnd) => {
      const frontR = R(-17, -44, 34, 44), sideW = side(17, 0, -44, 0, 1, CDX, CDY);
      const top = P(J([[-18, -48], [18, -48], [18 + CDX, -48 + CDY], [-18 + CDX, -48 + CDY]], rnd)), corn = R(-18, -48, 36, 5);
      return shadow(frontR + sideW + top + corn) + base(17)
        + path(F("bws", "nws"), sideW) + path(F("bw", "nw") + EDGE, frontR)
        + path(F("brt", "nrt"), top) + path(F("brs", "nrs"), side(18, -43, -48, 0, 1, CDX, CDY)) + path(F("br", "nr"), corn)
        + path(F("btr", "ntr"), R(-17, -24.5, 34, 2) + side(17, -22.5, -24.5, 0, 1, CDX, CDY))
        + path(SH, R(-17, -43, 34, 1.3) + R(-17, -22.5, 34, 1))
        + path(F("bd", "nd"), R(5, -16, 8, 16))
        + glass("corner") + awning(-16, 16, -21, 2.5, 6, 6);
    },
  };
  // footprints [left, top, right, bottom] around the anchor (the middle of the front wall's foot), shadows included
  const KINDS = { house: [-24, -48, 36, 5], shop: [-27, -40, 37, 5], cafe: [-28, -40, 38, 9], bakery: [-25, -48, 34, 5], corner: [-23, -60, 39, 5] };

  // the same windows, lit, drawn in the lights layer above the town: a pool of light on the ground under the
  // ground-floor openings, a soft wash centred on the lit panes (so it is always symmetric, never cut by a wall),
  // the panes themselves (inset by the cut shadow, so they still read as holes in card) and their mullions
  function lit(kind) {
    const ws = WIN[kind], b = bbox(ws), g = bbox(ws.filter((w) => w.t !== "q" && (w.t === "c" ? w.y : w.y + w.h) > -18));
    return `<ellipse cx="${f2((g.x0 + g.x1) / 2)}" cy="1.5" rx="${f2((g.x1 - g.x0) / 2 + 10)}" ry="4" fill="url(#pt-pool)"/>`
      + `<ellipse cx="${f2((b.x0 + b.x1) / 2)}" cy="${f2((b.y0 + b.y1) / 2)}" rx="${f2((b.x1 - b.x0) / 2 + 12)}" ry="${f2((b.y1 - b.y0) / 2 + 9)}" fill="url(#pt-wash)"/>`
      + path("fill:var(--lit)", litD(ws)) + path("fill:none;stroke:rgba(110,90,70,.4);stroke-width:.8", MULLS[kind]);
  }

  // street furniture: paper cut-outs on a flat shadow
  const FURNITURE = {
    planter: { box: [-8, -15, 11, 3], svg: () => {
      const pot = "M-6.5,-6H6.5L5.5,0H-5.5Z", leaves = circ(-3.8, -9.4, 3.1) + circ(1, -10.8, 3.5) + circ(4.6, -9, 2.9);
      return shadow(pot + leaves, 1.5, 2) + path(FX("#b9a99a", "nf"), pot) + path(FX("#d8ccb8", "nf"), R(-7.3, -7.2, 14.6, 1.9))
        + path(FX("#6f8d5f", "nf"), leaves) + path(FX("#c98aa0", "nf"), circ(-3.6, -11.4, 1.3) + circ(-0.6, -8.4, 1.2))
        + path(FX("#f6efdf", "nf"), circ(2.2, -13, 1.3)) + path(FX("#d9bf62", "nf"), circ(5.4, -10.6, 1.3));
    } },
    bike: { box: [-13, -16, 13, 2], svg: () => {
      const frame = "M-7.5,-4.7L-1.5,-4.7L3.6,-11M-1.5,-4.7L-4.6,-11.2L3.6,-11L7.5,-4.7M-4.6,-11.2L-5.2,-12.8M3.6,-11L2.9,-13.6H5.4";
      const wheels = circ(-7.5, -4.7, 4.6) + circ(7.5, -4.7, 4.6);
      return `<path style="fill:none;stroke:var(--sh);stroke-width:1.5" transform="translate(1.5,2)" d="${wheels + frame}"/>`
        + path(`fill:none;${SX("#4a4553", "nd")};stroke-width:1.3`, wheels)
        + path(`fill:none;${SX("var(--ba,#8e6b8a)", "na")};stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round`, frame)
        + path(`fill:none;${SX("#4a4553", "nd")};stroke-width:1.7;stroke-linecap:round`, "M-7,-13H-3.4")
        + path(FX("#c9b58f", "nf"), R(5.6, -14.6, 5, 3.4));
    } },
  };

  function defs() {
    const g = (id, body) => `<g id="${id}">${body}</g>`;
    const kinds = Object.keys(KIND_SVG);
    return `
      <radialGradient id="pt-wash"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".5"/><stop offset=".55" stop-color="#ffe9a8" stop-opacity=".22"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
      <radialGradient id="pt-pool"><stop offset="0" stop-color="#fff1c4" stop-opacity=".60"/><stop offset=".55" stop-color="#ffe9a8" stop-opacity=".22"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
      <radialGradient id="pt-halo"><stop offset=".25" stop-color="#fff1c4" stop-opacity=".70"/><stop offset=".6" stop-color="#ffe9a8" stop-opacity=".26"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
      <radialGradient id="pt-shop"><stop offset=".2" stop-color="#fff1c4" stop-opacity=".9"/><stop offset=".55" stop-color="#ffe7a0" stop-opacity=".52"/><stop offset=".8" stop-color="#ffe7a0" stop-opacity=".18"/><stop offset="1" stop-color="#ffe7a0" stop-opacity="0"/></radialGradient>
      ${kinds.map((k, i) => [0, 1].map((v) => g(`b-${k}-${v}`, KIND_SVG[k](seeded(900 + i * 31 + v)))).join("")).join("")}
      ${kinds.map((k) => g(`l-${k}`, lit(k))).join("")}
      ${Object.entries(FURNITURE).map(([k, f]) => g(`f-${k}`, f.svg())).join("")}`;
  }

  // palettes (each checked against the data hues: no blue, no orange). Walls are card-light so they read as cut-outs
  // on the paper backdrop.
  const WALLS = ["#fbf6ea", "#f6efe0", "#e6ebd8", "#f3e0da", "#f4e7c4", "#ebe1e9"];
  const ROOFS = ["#7d5d78", "#7f9675", "#c9a548", "#b98f9b", "#8c837b", "#5f7a63", "#a08c80", "#6c6274", "#8a9a8c"];
  const AWNINGS = ["#8fa886", "#8e6b8a", "#d2b057", "#c49aa6", "#7f9675", "#b7a68e", "#d7c27a"];
  const DOORS = ["#6f5f63", "#5f6b57", "#7a6a58", "#7d5d78", "#4f6b55"];
  const PLUM = new Set(["#7d5d78", "#6c6274", "#8e6b8a"]);
  const mix = (a, b, t) => d3.interpolateRgb(a, b)(t);
  // fade > 0 mixes every color toward the page paper, for buildings further back; main street draws plum half as often
  // (the first Cozy main street came out plum-heavy)
  function paint(rand, fade = 0, main = false) {
    const pick = (a) => {
      const w = a.map((c) => (main && PLUM.has(c) ? 0.5 : 1));
      let t = rand() * d3.sum(w);
      for (let i = 0; i < a.length; i++) if ((t -= w[i]) <= 0) return a[i];
      return a[a.length - 1];
    };
    const w = pick(WALLS), r = pick(ROOFS), a = pick(AWNINGS.filter((c) => c !== r)), d = pick(DOORS);
    const f = (c) => (fade ? mix(c, "#efe6d2", fade) : d3.color(c).formatHex());
    return { style: `--bw:${f(w)};--bws:${f(mix(w, "#5b5170", 0.2))};--br:${f(r)};--brs:${f(mix(r, "#3e3850", 0.3))};`
      + `--brt:${f(mix(r, "#e9e2d6", 0.62))};--ba:${f(a)};--bd:${f(d)}` };
  }

  return { defs, paint, KINDS, FURNITURE, AWNINGS };
})();
