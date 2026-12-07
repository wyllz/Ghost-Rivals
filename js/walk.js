// The walk: a winding path built from where the stations actually sit on the page, a chef who walks it as
// you scroll, a speech bubble, and a mini-map. The walker stands at the point of the path level with
// ANCHOR (60%) of the viewport, so scrolling moves them forward and they stop when you stop.
const Walk = (() => {
  const ANCHOR = 0.6;
  const PAD = 300;      // the walkway meets each plaza at most this far below its top, so a plaza growing at the bottom never moves it
  const SWING = 330, SWING_N = 200;   // how far below the walkway the path is back in the middle of its lane (desktop, narrow)
  const world = document.getElementById("world");
  const content = world.querySelector(".content");
  const layer = d3.select("#path-layer");          // static paper scenery: the cobbled path, the town, trees, tags, the chef's shop
  const walkLayer = d3.select("#walk-layer");      // repaints every frame: the walked band and the chef (kept off the scenery's layer)
  const bubble = document.getElementById("bubble");
  const bubbleText = bubble.querySelector("span");
  const stations = [...document.querySelectorAll(".station")].map((el) => ({
    el, id: el.id, side: el.dataset.side, title: el.dataset.title, arrived: false,
  }));
  const triggers = [];
  // the chef is a paper doll: a white cut border and a flat cast shadow, made by a small filter on the walker only
  walkLayer.append("defs").html(`<filter id="paper-doll" x="-50%" y="-25%" width="200%" height="160%" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="dilate" radius="2.3" result="fat"/>
      <feFlood flood-color="#fffdf6"/><feComposite in2="fat" operator="in" result="cut"/>
      <feOffset in="fat" dx="2.4" dy="3.2" result="off"/>
      <feFlood flood-color="#2b2032" flood-opacity=".3"/><feComposite in2="off" operator="in" result="shadow"/>
      <feMerge><feMergeNode in="shadow"/><feMergeNode in="cut"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`);
  // the town's paper buildings, their lit windows and the warm glow gradients live once in <defs> (js/town.js)
  if (typeof Town !== "undefined") layer.append("defs").html(Town.defs());
  const gPath = layer.append("g").attr("class", "paving"), gDecor = layer.append("g").attr("class", "decor");
  const gLights = layer.append("g").attr("class", "lights"), gShop = layer.append("g").attr("class", "chef-shop");
  const gWear = walkLayer.append("g").attr("class", "wear-layer"), gWalker = walkLayer.append("g");
  const sky = document.getElementById("sky"), sunEl = sky.querySelector(".sun"), moonEl = sky.querySelector(".moon");
  let shopAt = null, shopOpen = false, skyPhase = "day", skyT = null, skyKey = "", skySlowUntil = 0;
  let X = null, Y = null, N = 0, startY = 0, endY = 0, trail = null, trailStep = 3;
  let cur = null, lastX = null, lastY = null, lastT = 0, phase = 0, amp = 0, facing = 1, lastMove = 0;
  let zone = null, bubbleKey = "", bubbleTimer = null, walker, marker, tailX = null, mmKey = "", bubbleSize = null;
  let mm = null;                                                 // mini-map: its trail paths and samples
  let lights = [], litN = 0;                                     // the town's windows (and the street's storefronts), in order down the page
  const LIGHT_AT = 0.15;                                         // a window lights up once it is this far (x screen height) below the chef
  // the clouds hang on far paper sheets that slide up at a fraction of the scroll speed (parallax)
  const DRIFT = 0.12, drifts = [...sky.querySelectorAll(".drift")];
  let skyH = 0, driftY = null;
  const narrow = () => window.innerWidth <= 860;

  const LINES = {
    start: () => (Story.cuisine ? `My own ${Story.cuisine.noun}! Now, where should I open it?` : `I'm opening a restaurant! Pick what I'm cooking.`),
    "p-guess": () => (Story.revealed ? `Ouch. Rivals really do look deadly…` : `Everyone says never open next to a rival. How bad can it be?`),
    street: () => `Wait… a lot of these places closed years ago.`,
    "p-ghost": () => `So restaurants that were never open at the same time still counted as rivals?`,
    "p-bust": () => (Story.busted ? `Real rivals: ${pct(Story.real.any)} still open vs. ${pct(Story.real.none)} with none. Ghosts padded the count!` : `Let's count only rivals that were actually open.`),
    "p-lease": () => (Story.shop ? (Story.shop.past ? `A storefront with a past… I hope I know what I'm doing.` : `A fresh storefront. Let's go open!`)
      : `Then what should I worry about? Let me look at some leases.`),
    "p-end": () => (Story.shop ? `My own ${Story.cuisine ? Story.cuisine.noun : "restaurant"}, at ${Story.shop.addr}. We're open!`
      : `Pick the address, not the neighbors.`),
  };

  function rel(el) {
    const wr = world.getBoundingClientRect(), r = el.getBoundingClientRect();
    return { t: r.top - wr.top, b: r.bottom - wr.top, l: r.left - wr.left, r: r.right - wr.left, h: r.height, w: r.width };
  }
  // the same box without the element's own CSS transform (the street captions sit 10 px low until their row lights
  // up), so the scenery planted around them doesn't depend on how far the reader has walked
  function layoutBox(el) {
    const p = el.offsetParent;
    if (!p) return rel(el);
    const pr = rel(p), t = pr.t + p.clientTop + el.offsetTop, l = pr.l + p.clientLeft + el.offsetLeft;
    return { t, l, b: t + el.offsetHeight, r: l + el.offsetWidth, h: el.offsetHeight, w: el.offsetWidth };
  }

  // ---------- build the path from the page layout ----------
  function build() {
    const W = world.clientWidth, H = content.offsetHeight;
    layer.attr("width", W).attr("height", H).style("height", `${H}px`);
    walkLayer.attr("width", W).attr("height", H).style("height", `${H}px`);
    const cr = rel(content), cs = getComputedStyle(content);
    const inner = { l: cr.l + parseFloat(cs.paddingLeft), r: cr.r - parseFloat(cs.paddingRight) };
    const cx = (inner.l + inner.r) / 2;
    const nar = narrow();
    const laneX0 = cr.l + parseFloat(cs.paddingLeft) / 2;      // small screens: a thin lane on the left
    const pts = [], pads = [];

    stations.forEach((st) => {
      const r = rel(st.el);
      st.r = r;
      if (nar) {
        st.lane = { l: 0, r: W };
        if (st.id === "start") { st.my = r.b - 40; pts.push([laneX0, st.my]); }
        else if (st.id === "p-end") { st.my = r.t - 44; pts.push([laneX0, st.my]); shopAt = { x: laneX0, y: st.my, dir: 1, s: 0.62 }; }
        else {
          st.my = r.t + Math.min(r.h * 0.45, PAD); pts.push([laneX0, r.t], [laneX0 + 4, st.my]);
          if (r.b - (st.my + SWING_N) > 40) pts.push([laneX0, st.my + SWING_N]);   // see SWING
          pts.push([laneX0, r.b]);
        }
        return;
      }
      if (st.id === "start") {
        st.my = r.b - 40; st.lane = { l: cx - 180, r: cx + 180 }; pts.push([cx, st.my]);
      } else if (st.id === "p-end") {
        st.my = r.t - 44; st.lane = { l: cx - 200, r: cx + 200 };
        const from = pts.length ? pts[pts.length - 1][0] : cx;
        shopAt = { x: cx, y: st.my, dir: from <= cx ? 1 : -1, s: 1 };
        pts.push([cx, st.my]);
      } else if (st.side === "center") {                        // ghost street: straight down the middle
        st.my = (r.t + r.b) / 2; st.lane = { l: cx - 150, r: cx + 150 }; pts.push([cx, r.t], [cx, r.b]);
      } else {
        const left = st.side === "left";
        const laneL = left ? r.r : inner.l, laneR = left ? inner.r : r.l;
        const laneX = (laneL + laneR) / 2;
        const edgeX = left ? r.r + 46 : r.l - 46;
        st.my = r.t + Math.min(r.h * 0.45, PAD);
        st.lane = { l: laneL + 8, r: laneR - 8 };
        pts.push([laneX, r.t - 30], [edgeX, st.my]);
        // the swing back to the lane has a fixed shape and the path then runs straight down beside the plaza, so a
        // plaza that grows at the bottom (Remove the ghosts, a taller lease pair) only lengthens that straight run:
        // the path and everything planted beside the plaza above its old bottom stay exactly where they were
        if (r.b + 30 - (st.my + SWING) > 40) pts.push([laneX, st.my + SWING]);
        pts.push([laneX, r.b + 30]);
        pads.push({ x: edgeX, y: st.my, edge: left ? r.r : r.l, o: left ? 1 : -1, st });
      }
    });
    for (let i = 1; i < pts.length; i++) pts[i][1] = Math.max(pts[i][1], pts[i - 1][1] + 1);   // y must keep increasing
    startY = pts[0][1]; endY = pts[pts.length - 1][1];

    // draw: Storybook's cobbled footpath, cut from paper; the walked stretch is a darker worn band down the middle
    [gPath, gDecor, gWear, gLights].forEach((g) => g.selectAll("*").remove());   // gWear too, or old bands pile up
    const d = d3.line().curve(d3.curveMonotoneY)(pts);
    const wide = nar ? 18 : 34;
    trail = gWear.append("path").attr("class", "wear").attr("d", d).attr("fill", "none")
      .attr("stroke-width", nar ? wide * 0.5 : wide * 0.46).attr("stroke-linecap", "round");
    // sample the path so we can find the point at any height quickly (the paving and the town are laid out from these)
    const L = samplePath(pts, 3);
    trail.attr("stroke-dasharray", `0 ${L + 10}`);
    drawPaving(d, pads, wide, nar);
    // start tag and the stop tags on sticks
    const [sx, sy] = pts[0], [ex, ey] = pts[pts.length - 1];
    if (shopAt) { shopAt.x = ex; shopAt.y = ey; }
    drawShop();
    const tags = [];
    if (!nar) {
      tags.push({ ax: sx - wide / 2 - 16, cy: sy - 16, foot: sy + 12, lines: ["Start"], tilt: -4, side: -1 });
      stations.forEach((st, k) => {
        const p = pads.find((q) => q.st === st);
        const [l1, l2] = st.title.split(" · ");
        if (p) {
          const out = st.side === "left" ? 1 : -1;               // inside the bend, away from the plaza
          tags.push({ ax: p.x + out * (wide / 2 + 92), cy: p.y + 62, foot: p.y + 102, lines: l2 ? [l1, l2] : [l1], tilt: k % 2 ? 3 : -3, side: out,
            lim: out > 0 ? inner.r - 6 : inner.l + 6, minAx: p.x + out * (wide / 2 + 62) });
        } else if (st.id === "street") {
          tags.push({ ax: cx - wide / 2 - 26, cy: st.r.t - 40, foot: st.r.t - 6, lines: [l1], tilt: -3, side: -1 });
        }
      });
    }
    const tagBoxes = drawTags(tags);
    const boxes = keepOut(pads, tagBoxes);
    const town = plantTown(W, H, wide, boxes, nar, nar ? [] : bubbleBoxes(pads));   // buildings first: trees fill in around them
    plantTrees(W, H, wide, boxes, town);
    lightUp();

    triggers.forEach((t) => { const r = rel(t.el); t.y = r.t + r.h * 0.35; });
    skyH = sky.clientHeight; driftY = null; bubbleSize = null;
    gWalker.raise();
    walker.g.attr("data-scale", nar ? 0.8 : 1.15);
    layoutMinimap();
  }

  // Sample the curve every `step` px of its length into X/Y (Cozy Town). The curve is drawn straight into a recording
  // context and its Bézier pieces are flattened here: the same points getPointAtLength() would give, ~50x faster. The
  // step is fixed (the last sample is the end itself), so the samples above any change in the layout stay exactly put.
  function samplePath(pts, step) {
    const xs = [], ys = [];
    let px = 0, py = 0;
    const add = (x, y) => { xs.push(x); ys.push(y); };
    d3.line().curve(d3.curveMonotoneY).context({
      moveTo(x, y) { px = x; py = y; add(x, y); },
      lineTo(x, y) {
        const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py)));
        for (let k = 1; k <= n; k++) add(px + ((x - px) * k) / n, py + ((y - py) * k) / n);
        px = x; py = y;
      },
      bezierCurveTo(x1, y1, x2, y2, x, y) {
        const n = Math.max(2, Math.ceil((Math.hypot(x1 - px, y1 - py) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x - x2, y - y2)) / 1.5));
        for (let k = 1; k <= n; k++) {
          const t = k / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
          add(a * px + b * x1 + c * x2 + e * x, a * py + b * y1 + c * y2 + e * y);
        }
        px = x; py = y;
      },
      closePath() {},
    })(pts);
    const cum = new Float64Array(xs.length);
    for (let i = 1; i < xs.length; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    const L = cum[xs.length - 1];
    N = Math.max(2, Math.ceil(L / step) + 1);
    trailStep = step;
    X = new Float32Array(N); Y = new Float32Array(N);
    for (let i = 0, j = 0; i < N; i++) {
      const at = Math.min(L, i * step);
      while (j < xs.length - 2 && cum[j + 1] < at) j++;
      const f = Math.max(0, Math.min(1, (at - cum[j]) / (cum[j + 1] - cum[j] || 1)));
      X[i] = xs[j] + (xs[j + 1] - xs[j]) * f; Y[i] = ys[j] + (ys[j + 1] - ys[j]) * f;
    }
    return L;
  }

  // ---------- the footpath: Storybook's cobbles, cut from paper ----------
  // A hand-cut paper band (its edge nudged outward a little, like scissors), a cream highlight along its lit edge,
  // mortar, and three lanes of pill-shaped cobbles. Every layer is one stroke of the same curve (or a copy shifted
  // sideways), so the paving costs ~70 nodes however long the walk is. Colors come from registered CSS variables on
  // #path-layer, so night recolors it to moonlit violet stone with the rest of the paper scenery.
  function offsetD(off, step = 2) {
    let s = "";
    for (let i = 0; i < N; i += step) {
      const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2);
      const tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.hypot(tx, ty) || 1;
      s += `${s ? "L" : "M"}${(X[i] - (ty / l) * off).toFixed(1)},${(Y[i] + (tx / l) * off).toFixed(1)}`;
    }
    return s;
  }
  // a hand-cut outline around the path: both edges offset by `half`, nudged OUTWARD by a seeded jitter (so the cream
  // highlight never peeks past the cut), closed into one sheet. A fixed 4-sample step keeps it tight on the bends.
  function cutBand(half, jit, seed, step = 4) {
    const rnd = seeded(seed), Lp = [], Rp = [];
    for (let i = 0; i < N; i += step) {
      const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2);
      const tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
      const h1 = half + rnd() * jit, h2 = half + rnd() * jit;
      Lp.push([X[i] + nx * h1, Y[i] + ny * h1]); Rp.push([X[i] - nx * h2, Y[i] - ny * h2]);
    }
    return cut(Lp.concat(Rp.reverse()));
  }
  function drawPaving(d, pads, wide, nar) {
    const PR = 30, g = gPath;                                   // PR: the junction disc (Paper Diorama's pad size)
    const walk = (cls, w, dx = 0, dy = 0) => pads.forEach((p) => g.append("line").attr("class", cls)
      .attr("x1", p.x).attr("x2", p.edge + p.o * -4).attr("y1", p.y).attr("y2", p.y).attr("stroke-width", w)
      .attr("transform", dx || dy ? `translate(${dx},${dy})` : null));
    const stroke = (cls, w, dx = 0, dy = 0) => g.append("path").attr("class", cls).attr("d", d).attr("stroke-width", w)
      .attr("transform", dx || dy ? `translate(${dx},${dy})` : null);
    // the paper band: a flat cast shadow under a hand-cut edge sheet (round ends as separate circles: merged into the
    // band's d they could punch holes, since their winding is opposite)
    const half = wide / 2 + 3, band = cutBand(half, nar ? 1.2 : 2, 106);
    walk("pv-sh", 30, 3, 5);
    g.append("path").attr("class", "pv-sh-f").attr("d", band).attr("transform", "translate(3,5)");
    [[X[0], Y[0]], [X[N - 1], Y[N - 1]]].forEach(([cx, cy]) =>
      g.append("circle").attr("class", "pv-sh-f").attr("cx", cx + 3).attr("cy", cy + 5).attr("r", half));
    walk("pv-edge", 30);
    g.append("path").attr("class", "pv-edge-f").attr("d", band);
    [[X[0], Y[0]], [X[N - 1], Y[N - 1]]].forEach(([cx, cy]) =>
      g.append("circle").attr("class", "pv-edge-f").attr("cx", cx).attr("cy", cy).attr("r", half));
    // a cream highlight (up-left: the sheet's lit edge), then the mortar bed
    stroke("pv-hi", wide + 1, -1.2, -1.4); walk("pv-hi", 25, 0, -1.4);
    stroke("pv-mortar", wide - 1.5, 0.5, 0.6); walk("pv-mortar", 23, 0, 0.6);
    // cobbles: pill-shaped dashes in staggered lanes, plus two sparse overlays in other stone tones
    const lanes = nar ? [-4.1, 4.1] : [-9.6, 0, 9.6];
    const cw = nar ? 6 : 8.2, dash = nar ? 3.5 : 5, gap = nar ? 9.6 : 12.6, per = dash + gap;
    const offs = [0, per * 0.5, per * 0.22];
    lanes.forEach((o, k) => {
      const ld = offsetD(o);
      const lane = (cls, da, off) => g.append("path").attr("class", cls).attr("d", ld).attr("stroke-width", cw)
        .attr("stroke-dasharray", da).attr("stroke-dashoffset", off);
      lane("pv-stone", `${dash} ${gap}`, offs[k]);
      lane("pv-stone2", `${dash} ${per * 3 - dash}`, offs[k] + per * k);
      lane("pv-stone3", `${dash} ${per * 5 - dash}`, offs[k] + per * (k + 2));
    });
    // the walkways to each plaza: two lanes of cobbles across
    pads.forEach((p) => [-5.2, 5.2].forEach((o, k) => g.append("line").attr("class", "pv-stone")
      .attr("x1", p.x).attr("x2", p.edge + p.o * -4).attr("y1", p.y + o).attr("y2", p.y + o).attr("stroke-width", 7.6)
      .attr("stroke-dasharray", "4 11.4").attr("stroke-dashoffset", k * 7)));
    // a small cobbled disc where each walkway branches off: a hand-cut paper circle, one ring of stones, a centre stone
    pads.forEach((p) => {
      const pg = g.append("g").attr("class", "junction").attr("transform", `translate(${p.x},${p.y})`);
      const circ = (cls, r, dx = 0, dy = 0) => pg.append("circle").attr("class", cls).attr("r", r).attr("cx", dx).attr("cy", dy);
      const disc = blob(0, 0, () => PR + 3, 22, 0.05, seeded(Math.round(p.y)));
      pg.append("path").attr("class", "pv-sh-f").attr("d", disc).attr("transform", "translate(3,5)");
      pg.append("path").attr("class", "pv-edge-f").attr("d", disc);
      circ("pv-hi-f", PR, -1.2, -1.4);
      circ("pv-mortar-f", PR - 1.5, 0.5, 0.6);
      const rr = PR - 7.5, w = 8.4, n = Math.max(6, Math.round((2 * Math.PI * rr) / 15)), seg = (2 * Math.PI * rr) / n;
      pg.append("circle").attr("class", "pv-stone-ring").attr("r", rr).attr("stroke-width", w)
        .attr("stroke-dasharray", `${(seg - 2.6 - w).toFixed(2)} ${(2.6 + w).toFixed(2)}`);
      circ("pv-centre", 8.5);
    });
  }

  // ---------- night lights: the town's windows and the ghost street's storefronts, in order down the page ----------
  // Each building has one lit <use> (its panes, a wash of light around them and a pool on the ground), created here in
  // order down the page with a seeded delay, so the windows on screen at dusk come on one after another. frame()
  // only moves a pointer and toggles the class "on" when it passes one; CSS shows lights only at dusk.
  function lightUp() {
    document.querySelectorAll("#street .street-row .shop svg").forEach((svg) => {
      const r = rel(svg);
      lights.push({ y: r.t + r.h * 0.5, el: svg, sf: true });
    });
    lights.sort((a, b) => a.y - b.y);
    const jitter = seeded(7);
    lights.forEach((l) => {
      if (!l.el) l.el = gLights.append("use").attr("href", l.href).attr("class", "lit").attr("transform", l.tf)
        .style("transition-delay", `${Math.round(jitter() * 700)}ms`).node();
    });
    // after a rebuild, put every light straight back in the state it had (no replayed fades)
    gLights.classed("instant", true);
    const edge = cur == null ? -Infinity : cur + window.innerHeight * LIGHT_AT;
    litN = 0;
    while (litN < lights.length && lights[litN].y < edge) lights[litN++].el.classList.add("on");
    for (let i = litN; i < lights.length; i++) lights[i].el.classList.remove("on");
    requestAnimationFrame(() => requestAnimationFrame(() => gLights.classed("instant", false)));
  }

  // ---------- paper tags on sticks that name each stop ----------
  // Each tag is cut from card, punched, and pinned to a stick planted beside the path; its pointed end faces the path.
  function drawTags(tags) {
    const boxes = [], g = gDecor.append("g").attr("class", "tags");
    tags.forEach((t) => {
      const one = t.lines.length === 1;
      const tg = g.append("g"), body = tg.append("g").attr("transform", `rotate(${t.tilt})`);
      const sh = body.append("path").attr("class", "tag-sh"), edge = body.append("path").attr("class", "tag-edge"), card = body.append("path").attr("class", "tag-card");
      const hole = body.append("circle").attr("class", "tag-hole").attr("r", 2.6);
      const l1 = body.append("text").attr("class", one ? "tag-name" : "tag-kicker").text(one ? t.lines[0] : t.lines[0].toUpperCase());
      const l2 = one ? null : body.append("text").attr("class", "tag-name").text(t.lines[1]);
      const tw = Math.max(l1.node().getComputedTextLength(), l2 ? l2.node().getComputedTextLength() : 0);
      const w = Math.ceil(tw) + 24, h = one ? 28 : 40, tip = 11, s = t.side;
      let ax = t.ax;
      if (t.lim != null && s * (ax + s * (tip + w) - t.lim) > 0) ax = t.lim - s * (tip + w);   // keep it inside the lane
      if (t.minAx != null && s * (ax - t.minAx) < 0) { tg.remove(); return; }                   // no room: no tag
      const cxT = ax + s * (tip + w / 2);
      // the outline, pointed toward the path (side -s), with softened corners
      const P = [[-s * (w / 2 + tip), 0], [-s * (w / 2), -h / 2], [s * (w / 2), -h / 2], [s * (w / 2), h / 2], [-s * (w / 2), h / 2]];
      const dd = cutL(P);
      sh.attr("d", dd).attr("transform", "translate(2.5,3.5)");
      edge.attr("d", dd).attr("transform", "translate(0,1.6)");
      card.attr("d", dd);
      hole.attr("cx", -s * (w / 2 + 1)).attr("cy", 0);
      const tx = s * 4;
      l1.attr("x", tx).attr("y", one ? 6 : -4);
      if (l2) l2.attr("x", tx).attr("y", 13);
      tg.attr("transform", `translate(${cxT},${t.cy})`);
      // the stick, planted below the tag (unrotated, so it stays upright)
      tg.insert("line", ":first-child").attr("class", "tag-stick").attr("y1", 0).attr("y2", t.foot - t.cy);
      tg.insert("line", ":first-child").attr("class", "tag-stick-sh").attr("x1", 3).attr("x2", 4).attr("y1", 4).attr("y2", t.foot - t.cy + 2);
      boxes.push({ l: cxT - w / 2 - tip - 10, r: cxT + w / 2 + tip + 10, t: t.cy - h / 2 - 10, b: t.foot + 8 });
    });
    return boxes;
  }

  // ---------- scenery: paper cut-out groves on the open ground beside the path ----------
  // Planted from a fixed seed, so they stay put between visits and only move when the layout does. They keep clear
  // of the path, the plazas, the ghost street's shops, the text, the chef's shop and the mini-map. Each piece is cut
  // by hand: its outline is a slightly jittered curve (precomputed here, on every layout), with a flat offset copy
  // underneath as the shadow the paper casts on the backdrop. Colors come from CSS classes (.g0-.g8 greens,
  // .m0-.m2 meadow, .tk trunks, .sh shadows), so night can swap the whole set to violet paper without filters.
  const cut = d3.line().curve(d3.curveCatmullRomClosed.alpha(0.5)).digits(1);
  const cutL = d3.line().curve(d3.curveLinearClosed).digits(1);
  const edgeLine = d3.line().curve(d3.curveBasis).digits(1);

  // seeded(): core.js (shared with town.js)
  // a closed outline cut by hand around (cx, cy): radiusAt(angle) is the ideal edge, each point is nudged a little
  function blob(cx, cy, radiusAt, n, jit, rand, sy = 1) {
    const a0 = rand() * Math.PI * 2;
    return cut(d3.range(n).map((i) => {
      const a = a0 + (i / n) * Math.PI * 2, r = radiusAt(a) * (1 + (rand() - 0.5) * jit);
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy];
    }));
  }
  // the outer edge of a few overlapping circles, seen from (cx, cy)
  const lobesAt = (cx, cy, lobes) => (a) => {
    const ux = Math.cos(a), uy = Math.sin(a);
    let best = 0;
    lobes.forEach(([ox, oy, R]) => {
      const wx = ox - cx, wy = oy - cy, b = ux * wx + uy * wy, disc = b * b - (wx * wx + wy * wy - R * R);
      if (disc >= 0) best = Math.max(best, b + Math.sqrt(disc));
    });
    return best;
  };

  // Everything the trees must stay off, as page-space boxes.
  function keepOut(pads, extra = []) {
    const out = [];
    const box = (el, m, b = rel(el)) => { if (b.w && b.h) out.push({ l: b.l - m, r: b.r + m, t: b.t - m, b: b.b + m }); };
    stations.forEach((st) => {
      if (st.id === "start") st.el.querySelectorAll(".kicker, .byline, h1, .lede, .picker, .scroll-cue").forEach((e) => box(e, 40));
      else if (st.id === "street") {
        st.el.querySelectorAll(".street-row .shop").forEach((e) => box(e, 14));
        st.el.querySelectorAll(".street-row .cap").forEach((e) => box(e, 14, layoutBox(e)));   // they slide in: measure unmoved
      }
      else box(st.el, 30);                                      // room for the whiteboard's marker tray
    });
    content.querySelectorAll("footer.notes").forEach((e) => box(e, 16));
    pads.forEach((p) => out.push({ l: Math.min(p.x - 40, p.edge), r: Math.max(p.x + 40, p.edge), t: p.y - 40, b: p.y + 40 }));   // the cobbled disc + its shadow
    out.push(...extra);
    if (shopAt) {
      const { x, y, dir, s } = shopAt, bx = x + dir * 22 * s, w = 252 * s;
      out.push({ l: (dir > 0 ? bx : bx - w) - 24, r: (dir > 0 ? bx + w : bx) + 24, t: y - 205 * s, b: y + 40 * s, shop: true });
      // the chef parks here for the whole last plaza; on desktop its bubble (≤ 230 px, see placeBubble) sits above it
      // on the side away from the shop, so keep that corner clear of houses too
      if (!narrow()) out.push({ l: dir > 0 ? x - 250 : x - 44, r: dir > 0 ? x + 44 : x + 250, t: y - 196, b: y + 12 });
    }
    return out;
  }

  // Where the speech bubble sits while the reader stops to read (desktop: on phones it is docked at the bottom).
  // Buildings stay out of these boxes, so no house is half hidden under the bubble at a plaza or a street row and
  // none pokes out beneath it; trees may stand there (a canopy behind the bubble reads fine). The bubble is at most
  // 230 px wide (168 on the street) and 4 lines tall, its foot ~100 px above the chef, clamped into the stop's lane
  // (placeBubble). The chef parks about 0-320 px below a plaza's walkway, or 140-300 px into a street row,
  // depending on the screen height; boxes are sampled every 30-40 px over that stretch.
  function bubbleBoxes(pads) {
    const out = [];
    const add = (cur, l, r) => out.push({ l, r, t: cur - 222, b: cur - 94 });
    pads.forEach((p) => {
      const st = p.st, lane = st.lane, bw = Math.min(230, lane.r - lane.l);
      const lo = p.y - 40, hi = Math.max(lo, Math.min(st.r.b - 150, p.y + 320));
      for (let c = lo; c <= hi; c += 30) {
        const x = pointAtY(c)[0], left = Math.max(lane.l, Math.min(lane.r - bw, x - bw / 2));
        add(c, left - 6, left + bw + 6);
      }
    });
    const street = stations.find((s) => s.id === "street");
    street.el.querySelectorAll(".street-row").forEach((row) => {
      const r = rel(row);
      for (let c = r.t + 140; c <= r.t + 300; c += 40) { const x = pointAtY(c)[0]; add(c, x - 90, x + 90); }
    });
    return out;
  }

  // The plazas, the ghost street's shops and the chef's shop: trees near these (or the path) are always kept.
  function nearBoxes() {
    const out = [];
    const box = (el) => { const b = rel(el); if (b.w && b.h) out.push(b); };
    stations.forEach((st) => {
      if (st.id === "street") st.el.querySelectorAll(".street-row .shop").forEach(box);
      else if (st.id !== "start") box(st.el);
    });
    if (shopAt) {
      const { x, y, dir, s } = shopAt, bx = x + dir * 22 * s, w = 252 * s;
      out.push({ l: dir > 0 ? bx : bx - w, r: dir > 0 ? bx + w : bx, t: y - 205 * s, b: y + 40 * s });
    }
    return out;
  }

  // ---------- the town: Cozy Town's buildings, cut from paper (js/town.js) ----------
  // Where along the walk we are: the park at the trailhead, then a village that thickens into town, the night street
  // (its four storefronts lead, so fewer buildings right beside the path), more town, and a busy main street that
  // ends at the chef's shop. Mostly shops, cafés, bakeries and corner blocks; houses thin out as the town grows.
  // gap: frontage spacing along the path (px, plus 0-40); p: chance per side; s: scale range.
  const MIX = {
    town: { p: 0.55, gap: 95, kinds: [["house", 4], ["shop", 2], ["bakery", 1.5], ["cafe", 1.5], ["corner", 1]], s: [1.25, 1.45] },
    street: { p: 0.5, gap: 85, kinds: [["shop", 2.5], ["corner", 2.5], ["cafe", 1.5], ["bakery", 1], ["house", 1.5]], s: [1.1, 1.3] },
    town2: { p: 0.62, gap: 80, kinds: [["corner", 2.5], ["shop", 2.5], ["bakery", 1.5], ["cafe", 1.5], ["house", 2]], s: [1.2, 1.4] },
    main: { p: 0.85, gap: 65, kinds: [["shop", 3], ["cafe", 3], ["bakery", 2], ["corner", 3], ["house", 1]], s: [1.3, 1.5] },
  };
  function zoneFn() {
    const r = (id) => stations.find((s) => s.id === id).r;
    const g = r("p-guess"), st = r("street"), le = r("p-lease");
    return (y) => (y < g.t + g.h * 0.2 ? null : y < st.t - 60 ? "town" : y < st.b + 60 ? "street" : y < le.t - 200 ? "town2" : "main");
  }
  // keep scenery clear of the trail card on the right edge (desktop 58 px at right:14, slim 34 px at right:5, none on phones)
  const rightClear = (W) => (W <= 560 ? 8 : W <= 860 ? 50 : 88);
  const f1 = (v) => +v.toFixed(1);

  // Every placement draws from its own seeded stream: per frontage spot and per back-row try within each 400 px band
  // of the page, per gap on small screens (trees: per grove try). So a change in one place (a plaza growing, a caption
  // moving) never reshuffles the town anywhere else, and with the path's fixed swing (build) a plaza that grows at the
  // bottom only re-plans what stands below its old bottom. (Cozy Town's per-pass fix, taken further.)
  const BAND = 400;
  function plantTown(W, H, wide, boxes, nar, bub = []) {
    const placed = [], items = [], strips = [], lots = [];
    lights = []; litN = 0;
    if (typeof Town === "undefined") return { placed, items, strips, lots };
    let rand = seeded(2116);
    const zoneAt = zoneFn(), phone = W <= 560, RIGHT = rightClear(W), townKeep = boxes.concat(bub);
    const pickW = (list) => { let t = rand() * list.reduce((a, k) => a + k[1], 0); for (const [k, w] of list) { if ((t -= w) <= 0) return k; } return list[0][0]; };
    const inPage = (b) => b.l > 6 && b.r < W - RIGHT && b.t > 8 && b.b < H - 8;
    const hits = (b, list, m) => list.some((k) => b.l - m < k.r && b.r + m > k.l && b.t - m < k.b && b.b + m > k.t);
    const clearOfPath = (b, m) => {
      const rr = wide / 2 + m;
      for (let i = indexAtY(b.t - rr), i1 = indexAtY(b.b + rr); i <= i1; i++) {
        const dx = Math.max(b.l - X[i], 0, X[i] - b.r), dy = Math.max(b.t - Y[i], 0, Y[i] - b.b);
        if (dx * dx + dy * dy < rr * rr) return false;
      }
      return true;
    };
    const free = (b, mKeep, mPath, mPlaced, keep = townKeep) => inPage(b) && !hits(b, keep, mKeep) && !hits(b, placed, mPlaced) && clearOfPath(b, mPath);
    const boxAt = (bx, x, y, s) => ({ l: x + bx[0] * s, t: y + bx[1] * s, r: x + bx[2] * s, b: y + bx[3] * s });
    const normalAt = (i) => {
      const a = Math.max(0, i - 4), b = Math.min(N - 1, i + 4), tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.hypot(tx, ty) || 1;
      return [-ty / l, tx / l];
    };
    const total = (N - 1) * trailStep, idx = (len) => Math.max(0, Math.min(N - 1, Math.round(len / trailStep)));
    const shrink = nar ? 0.66 : 1;
    // a small sheet of pale paper ground under a building or a row, so it stands on cut paper (and never seems to
    // perch on a sky cloud drifting behind it); shrunk, or left out, where it would reach the path
    const lot = (cx, cy, rx, ry) => {
      for (let k = 0; k < 4; k++, rx *= 0.86, ry *= 0.92) {
        const b = { l: cx - rx, r: cx + rx, t: cy - ry, b: cy + ry };
        if (b.l > 2 && b.r < W - RIGHT + 6 && b.b < H - 4 && clearOfPath(b, 9)) { lots.push({ cx, cy, rx, ry }); return; }
      }
    };
    // one <use> per building (one of two hand-cut variants, never mirrored: the light always comes from the upper left)
    // and one per lit window set, with the identical transform so the panes line up
    const putBuilding = (kind, x, y, s, b, fade = 0, tilt = 0, z = null, ground = true) => {
      const v = rand() < 0.5 ? 0 : 1, { style } = Town.paint(rand, fade, z === "main");
      placed.push(b);
      const tf = `translate(${f1(x)},${f1(y)}) scale(${s.toFixed(3)})${tilt ? ` rotate(${tilt.toFixed(2)})` : ""}`;
      items.push({ foot: y, draw: (g) => g.append("use").attr("href", `#b-${kind}-${v}`).attr("transform", tf).attr("style", style) });
      lights.push({ y, href: `#l-${kind}`, tf });
      if (ground) {
        const K = Town.KINDS[kind], cafe = kind === "cafe";
        lot(x + ((K[0] + K[2]) / 2) * s, y + (cafe ? 3.5 : 2) * s, ((K[2] - K[0]) / 2 + 6) * s, (cafe ? 6.5 : 5) * s);
      }
    };
    const putThing = (kind, x, y, s, style) => {
      const b = boxAt(Town.FURNITURE[kind].box, x, y, s);
      placed.push(b);
      const tf = `translate(${f1(x)},${f1(y)}) scale(${s.toFixed(3)})`;
      items.push({ foot: y, draw: (g) => g.append("use").attr("href", `#f-${kind}`).attr("transform", tf).attr("style", style || null) });
    };
    const rowLot = (row, y, pad = 8, ry = 7) => {
      const l = Math.min(...row.map((b) => b.l)), r = Math.max(...row.map((b) => b.r));
      lot((l + r) / 2, y + ry * 0.55, (r - l) / 2 + pad, ry);
    };
    // slide a building out from the path along its normal until it clears the path; null if there is no room
    const slide = (i, sd, box, s, from, to, test) => {
      const [nx, ny] = normalAt(i);
      const cxo = ((box[0] + box[2]) / 2) * s, cyo = ((box[1] + box[3]) / 2) * s;
      for (let dd = from; dd < to; dd += 5) {
        const x = X[i] + nx * sd * dd - cxo, y = Y[i] + ny * sd * dd - cyo, b = boxAt(box, x, y, s);
        if (test(b)) return { x, y, b };
      }
      return null;
    };

    // 0. main street: the chef's shop is the first of a row of shops on one folded paper strip, continuing on its far
    //    side; on desktop the street also carries on across the path, beyond the spot where the chef stops and speaks.
    //    The row stands nearly as tall as the shop's sign band (Cozy Town's main street, at the chef's shop's scale).
    if (shopAt) {
      rand = seeded(6607);
      const { dir, s: ss } = shopAt, s = nar ? 0.9 : W >= 1280 ? 1.9 : 1.6, y = shopAt.y + 4;
      const keep = townKeep.filter((k) => !k.shop);              // the row stands right beside the shop
      const kinds = [["shop", 3], ["cafe", 2], ["bakery", 2], ["corner", 2]];
      const row = (x0, sd, max) => {
        const got = [];
        for (let j = 0, x = x0; j < max; j++) {
          const kind = pickW(kinds), K = Town.KINDS[kind];
          const ax = sd > 0 ? x - K[0] * s : x - K[2] * s, b = boxAt(K, ax, y, s);
          // the row stands on the shop's own foot line, right above the end card: only its walls need to clear it
          if (!free({ ...b, b: Math.min(b.b, y + 2) }, 0, 10, 4, keep)) break;
          putBuilding(kind, ax, y, s, b, 0, 0, "main", false);
          got.push(b);
          x = sd > 0 ? b.r + 5 + rand() * 6 : b.l - 5 - rand() * 6;
        }
        return got;
      };
      const far = row(shopAt.x + dir * 280 * ss, dir, 4);       // just past the shop's folded base
      if (far.length) {
        const end = far[far.length - 1], near = shopAt.x + dir * 256 * ss;   // starts under the shop's own base
        strips.push(dir > 0 ? { l: near, r: end.r - 2, y, h: 9 * ss, cut: 10 * ss, lFlat: true }
          : { l: end.l + 2, r: near, y, h: 9 * ss, cut: 10 * ss, rFlat: true });
        rowLot(far, y, 12, 9);
        const ps = nar ? 0.8 : 1.15, FB = Town.FURNITURE.planter.box;   // a planter at the far end of the row
        const px = dir > 0 ? end.r + 2 - FB[0] * ps : end.l - 2 - FB[2] * ps, pb = boxAt(FB, px, y + 2, ps);
        if (free({ ...pb, b: Math.min(pb.b, y + 2) }, 0, 6, 2, keep)) putThing("planter", px, y + 2, ps);
      }
      if (!nar) {                                                // across the path: the street goes on (beyond the bubble)
        const across = row(shopAt.x - dir * 262, -dir, 3);
        if (across.length) {
          const l = Math.min(...across.map((b) => b.l)), r = Math.max(...across.map((b) => b.r));
          strips.push({ l: l + 2, r: r - 2, y, h: 9, cut: 10 });
          rowLot(across, y, 12, 9);
        }
      }
    }
    // 1. frontage: houses and shops facing the path, on alternating sides, walking down the path; re-seeded per band
    if (!phone) {
      for (let band = 0; band * BAND < H; band++) {
        const i0 = indexAtY(band * BAND), i1 = indexAtY((band + 1) * BAND);
        if (i1 <= i0) continue;                                  // the path doesn't cross this band
        rand = seeded(2116 + band * 7919);
        for (let len = Math.max(60, i0 * trailStep + rand() * 50), lenEnd = Math.min(total - 30, i1 * trailStep), j = 1; len < lenEnd; j++) {
          rand = seeded(2116 + band * 7919 + j * 104729);          // each spot its own stream: a change in one spot stays there
          const i = idx(len), z = zoneAt(Y[i]), m = MIX[z];
          len += (m ? m.gap : 100) + rand() * 40;
          if (!m) continue;
          for (const sd of rand() < 0.5 ? [1, -1] : [-1, 1]) {
            if (rand() > m.p * (nar ? 0.6 : 1)) continue;
            const kind = pickW(m.kinds), K = Town.KINDS[kind], s = (m.s[0] + rand() * (m.s[1] - m.s[0])) * shrink;
            const tilt = (rand() - 0.5) * 1.2;
            const spot = slide(i, sd, K, s, wide / 2 + 6, wide / 2 + 120, (b) => free(b, 16, 10, 6));
            if (!spot) continue;
            putBuilding(kind, spot.x, spot.y, s, spot.b, 0, tilt, z);
            if (kind !== "house" && rand() < 0.45) {                // a planter or a parked bike beside the door
              const f = rand() < 0.62 ? "planter" : "bike", FB = Town.FURNITURE[f].box, fs = nar ? 0.8 : 1.15;
              const fx = spot.b.l - FB[2] * fs - 3, fy = spot.y + 2, fb = boxAt(FB, fx, fy, fs);
              const awn = Town.AWNINGS[Math.floor(rand() * Town.AWNINGS.length)];
              if (free(fb, 10, 6, 2)) putThing(f, fx, fy, fs, f === "bike" ? `--ba:${awn}` : null);
            }
          }
        }
      }
    }
    // 2. back rows: short terraces out in the open ground, each standing on its own folded paper strip (desktop only)
    if (!nar) {
      for (let band = 0; band * BAND < H; band++) for (let k = 0, tries = Math.round((W * BAND) / 26000); k < tries; k++) {
        rand = seeded(3301 + band * 7919 + k * 104729);           // one stream per try (see above)
        const y = (band + rand()) * BAND, z = zoneAt(y), m = MIX[z];
        let x = 10 + rand() * (W - 90);
        if (y < 40 || y > H - 40 || !m || rand() > m.p * 0.8) continue;
        const row = [];
        for (let j = 0, n = 2 + Math.floor(rand() * 2); j < n; j++) {
          const kind = pickW(m.kinds), K = Town.KINDS[kind], s = (m.s[0] + rand() * (m.s[1] - m.s[0])) * 0.9;
          const ax = x - K[0] * s, b = boxAt(K, ax, y, s);
          if (!free(b, 26, 22, 6)) break;
          putBuilding(kind, ax, y, s, b, 0.25, 0, z, false);
          row.push(b);
          x = b.r + 3 + rand() * 8;
        }
        if (row.length) {
          strips.push({ l: row[0].l + 2, r: row[row.length - 1].r - 3, y, h: 4.5, cut: 3 });   // never a floating house
          rowLot(row, y);
        }
      }
    }
    // 2b. small screens: the path is a lane on the left, so a few houses stand in the gaps between the cards instead
    if (nar) {
      const x0 = X[0] + wide / 2 + 16, list = boxes.filter((k) => k.r > x0 && k.l < W - 8).sort((a, b) => a.t - b.t);
      let top = 0;
      list.forEach((k) => {
        if (k.t - top > 96) {
          rand = seeded(5501 + Math.round(k.t));                  // one stream per gap
          let x = x0 + rand() * 30;
          const y = k.t - 14 - rand() * 10, z = zoneAt(k.t - 10), m = MIX[z], row = [], n0 = lots.length;
          for (let j = 0; j < (phone ? 2 : 3); j++) {
            if (!m || (phone && z === "street")) break;
            const kind = pickW(m.kinds), K = Town.KINDS[kind], s = phone ? 0.8 + rand() * 0.1 : 0.95 + rand() * 0.15;
            const ax = x - K[0] * s, b = boxAt(K, ax, y, s);
            if (b.t < top + 8 || !free(b, 0, 10, 4)) break;
            putBuilding(kind, ax, y, s, b, 0, 0, z, row.length === 0);
            row.push(b);
            x = b.r + 6 + rand() * 18;
          }
          if (row.length > 1) {
            strips.push({ l: row[0].l + 2, r: row[row.length - 1].r - 3, y, h: 4, cut: 3 });
            lots.length = n0;                                     // the row's own ground replaces the first house's
            rowLot(row, y, 6, 5);
          }
        }
        top = Math.max(top, k.b);
      });
    }
    return { placed, items, strips, lots };
  }

  const TREE_NEAR = 70, TREE_FAR_KEEP = 0.25;                  // px from the path or a plaza; share kept beyond that
  const TREE_SKIP = { town: 0.3, street: 0.4, town2: 0.3, main: 0.5 };   // the park thins out as the town thickens
  function plantTrees(W, H, wide, boxes, town) {
    const zoneAt = zoneFn(), RIGHT = rightClear(W), all = boxes.concat(town.placed);
    let rand = null;
    const blocked = (l, t, r, b, list = all) => list.some((k) => l < k.r && r > k.l && t < k.b && b > k.t);
    const offPath = (x, y, rad) => {
      for (let i = indexAtY(y - rad - wide), i1 = indexAtY(y + rad + wide); i <= i1; i++) {
        if ((X[i] - x) ** 2 + (Y[i] - y) ** 2 < (wide / 2 + rad + 12) ** 2) return false;
      }
      return true;
    };
    const fits = (x, y, r) => x - r * 1.2 > 4 && x + r * 1.2 < W - RIGHT && y - r * 1.45 > 8 && y + r * 1.25 < H - 8
      && !blocked(x - r * 1.2, y - r * 1.45, x + r * 1.2 + 4, y + r * 1.25 + 5) && offPath(x, y, r * 1.25);
    const trees = [], groves = [];
    for (let band = 0; band * BAND < H; band++) for (let k = 0, tries = Math.round((W * BAND) / 5000); k < tries; k++) {
      rand = seeded(106 + band * 7919 + k * 104729);              // one stream per grove try, per 400 px band (see plantTown)
      const cx = rand() * W, cy = (band + rand()) * BAND, z = zoneAt(cy);
      if (groves.some(([gx, gy]) => (gx - cx) ** 2 + (gy - cy) ** 2 < 150 ** 2)) continue;
      if (z && rand() < TREE_SKIP[z]) continue;
      groves.push([cx, cy]);
      const want = 1 + Math.floor(rand() * 5);                  // a grove of 1 to 5
      for (let j = 0, got = 0; j < want * 4 && got < want; j++) {
        const u = rand();
        const kind = u < 0.2 ? "pine" : u < 0.34 ? "bush" : "round";
        const r = kind === "bush" ? 8 + rand() * 8 : 11 + rand() ** 1.5 * 25;
        const x = cx + (rand() - 0.5) * 140, y = cy + (rand() - 0.5) * 100;
        if (!fits(x, y, r)) continue;
        if (trees.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < ((t.r + r) * 0.78) ** 2)) continue;
        trees.push({ x, y, r, kind, grove: groves.length - 1, c: 2 + Math.floor(rand() * 4), trunk: Math.floor(rand() * 2),
          leaves: rand() < 0.45 ? 1 + Math.floor(rand() * 3) : 0, seed: Math.floor(rand() * 4294967296) });   // its own stream
        got++;
      }
    }
    // Thin to about half: keep every tree beside the path or a plaza, and only a few of those out in the open.
    const near = nearBoxes();
    const gap = (t) => {                                         // distance from the tree's edge to the path or a plaza
      let d = Infinity;
      for (let i = indexAtY(t.y - 400), i1 = indexAtY(t.y + 400); i <= i1; i += 2) d = Math.min(d, Math.hypot(X[i] - t.x, Y[i] - t.y));
      d -= wide / 2;
      near.forEach((k) => { d = Math.min(d, Math.hypot(Math.max(k.l - t.x, 0, t.x - k.r), Math.max(k.t - t.y, 0, t.y - k.b))); });
      return d - t.r;
    };
    const kept = trees.filter((t) => { t.rand = seeded(t.seed); return gap(t) < TREE_NEAR || t.rand() < TREE_FAR_KEEP; });
    trees.length = 0; trees.push(...kept);

    // one group, back to front: fallen leaves and the folded strips on the ground, then trees, buildings and
    // furniture sorted by where they stand, so nearer pieces overlap farther ones
    const g = gDecor.insert("g", ":first-child").attr("class", "town");
    // the buildings' paper ground: every lot, hand-cut, merged into one sheet and one shadow (all wound the same way,
    // so overlapping lots simply join)
    const lotD = town.lots.map((l) => blob(l.cx, l.cy, () => l.rx, 18, 0.07, seeded(Math.round(l.cx * 7 + l.cy * 13)), l.ry / l.rx)).join("");
    if (lotD) {
      g.append("path").attr("class", "sh").attr("d", lotD).attr("transform", "translate(2,3)");
      g.append("path").attr("class", "lot").attr("d", lotD);
    }
    const leafD = ["", "", ""];                               // all fallen leaves in three paths, one per paper green
    trees.forEach((t) => {
      const rr = t.rand;
      for (let k = 0; k < t.leaves; k++) {
        const a = Math.PI * (0.05 + rr() * 0.9), d = t.r * (1.2 + rr() * 0.8);
        const lx = t.x + Math.cos(a) * d * (rr() < 0.5 ? -1 : 1), ly = t.y + Math.sin(a) * d * 0.8;
        const ci = Math.floor(rr() * 3), rot = Math.round(rr() * 360), sc = 2.8 + rr() * 2.4;
        if (blocked(lx - 6, ly - 6, lx + 6, ly + 6) || !offPath(lx, ly, 6) || lx < 6 || lx > W - RIGHT) continue;
        leafD[ci] += leafPath(lx, ly, rot, sc);
      }
    });
    leafD.forEach((dd, ci) => { if (dd) g.append("path").attr("class", `leaf g${5 + ci}`).attr("d", dd); });
    // folded paper strips under the terraces and the main street row: one shadow path and one strip path for all
    const stripD = town.strips.map((p) => {
      const h = p.h, c = p.cut;
      return `M${f1(p.l - (p.lFlat ? 0 : 2))},${f1(p.y)}H${f1(p.r + (p.rFlat ? 0 : 2))}L${f1(p.r - (p.rFlat ? 0 : c))},${f1(p.y + h)}`
        + `H${f1(p.l + (p.lFlat ? 0 : c))}Z`;
    }).join("");
    if (stripD) {
      g.append("path").attr("class", "sh").attr("d", stripD).attr("transform", "translate(2,3)");
      g.append("path").attr("class", "bpv").attr("d", stripD);
    }
    const items = town.items.concat(trees.map((t) => ({ foot: t.kind === "bush" ? t.y + t.r * 0.7 : t.y + t.r * 1.05, draw: (gg) => drawTree(gg, t) })));
    items.sort((a, b) => a.foot - b.foot).forEach((it) => it.draw(g));

    // meadow patches: a flat sheet of pale green paper laid under each grove
    const gm = gDecor.insert("g", ":first-child").attr("class", "meadow");
    const clearOf = (mx, my, rx, ry) => !blocked(mx - rx, my - ry, mx + rx + 3, my + ry + 4)
      && [-0.8, -0.4, 0, 0.4, 0.8].every((f) => offPath(mx + f * rx, my, ry)) && mx - rx > 2 && mx + rx < W - 50;
    groves.forEach((gr, k) => {
      const ts = trees.filter((t) => t.grove === k && t.kind !== "bush");
      if (ts.length < 2) return;
      const l = d3.min(ts, (t) => t.x - t.r), r = d3.max(ts, (t) => t.x + t.r), foot = d3.max(ts, (t) => t.y + t.r * 1.05);
      let rx = (r - l) / 2 + 24, ry = 11 + rx * 0.14;
      const mx = (l + r) / 2, my = foot - ry * 0.35;
      let n = 0;
      while (n < 4 && !clearOf(mx, my, rx, ry)) { rx *= 0.8; ry *= 0.88; n++; }
      if (n === 4 || rx < 30) return;
      const rr = seeded(k * 7919 + 13), d = blob(mx, my, () => rx, 22, 0.12, rr, ry / rx);
      gm.append("path").attr("class", "sh").attr("d", d).attr("transform", "translate(2,3)");
      gm.append("path").attr("class", "m2").attr("d", d);
    });

    // layered paper meadow sheets along both page edges, wherever nothing else needs the room (buildings may stand
    // on them, so they ignore the town and stay put)
    const gs = gDecor.insert("g", ":first-child").attr("class", "sheets");
    const free = (side, y0, y1) => {                             // how far in from this edge the ground is free
      let d = 190;
      boxes.forEach((k) => { if (k.t < y1 && k.b > y0) d = Math.min(d, side < 0 ? k.l : W - k.r); });
      if (y1 > Y[0] && y0 < Y[N - 1]) {
        for (let i = indexAtY(y0), i1 = indexAtY(y1); i <= i1; i += 3) d = Math.min(d, side < 0 ? X[i] - wide / 2 - 24 : W - X[i] - wide / 2 - 24);
      }
      if (side > 0) d -= 6;
      return d;
    };
    const sheet = (side, y, h, D, cls, rr) => {                 // one rolling, hand-cut sheet coming in from the page edge
      const n = 10, ex = side < 0 ? -6 : W + 6, k = 1.2 + rr() * 1.3, ph = rr() * Math.PI * 2;
      const P = d3.range(n + 1).map((i) => {
        const t = i / n;
        const depth = i === 0 || i === n ? 0 : D * Math.sin(Math.PI * t) ** 0.5 * (0.74 + 0.26 * Math.cos(2 * Math.PI * k * t + ph)) * (0.93 + 0.07 * rr());
        return [side < 0 ? depth : W - depth, y + t * h + (i && i < n ? (rr() - 0.5) * 10 : 0)];
      });
      const dd = `${edgeLine(P)}L${ex},${y + h}L${ex},${y}Z`;
      gs.append("path").attr("class", "sh").attr("d", dd).attr("transform", "translate(4,5)");
      gs.append("path").attr("class", cls).attr("d", dd);
    };
    [-1, 1].forEach((side) => {
      const rr = seeded(side < 0 ? 2106 : 6012);
      for (let y = 40 + rr() * 200; y < H - 160;) {
        const h = 220 + rr() * 220;
        const D = Math.min(84 + rr() * 34, free(side, y - 20, y + h + 20) - 12);
        if (D >= 60) {
          sheet(side, y, h, D, "m0", rr);
          const D2 = D * (0.55 + rr() * 0.15), y2 = y + h * (0.3 + rr() * 0.2), h2 = h * 0.7;
          if (free(side, y2 - 20, y2 + h2 + 20) - 12 >= D2) sheet(side, y2, h2, D2, "m1", rr);
          y += h * (0.85 + rr() * 0.4);
        } else y += 90;
      }
    });
  }
  function leafPath(x, y, rot, s) {                              // a fallen leaf (a pointed oval), rotated and scaled, in page coordinates
    const c = Math.cos((rot * Math.PI) / 180) * s, sn = Math.sin((rot * Math.PI) / 180) * s;
    const P = (px, py) => `${(x + px * c - py * sn).toFixed(1)},${(y + px * sn + py * c).toFixed(1)}`;
    return `M${P(0, -1)}C${P(0.62, -0.55)} ${P(0.62, 0.55)} ${P(0, 1)}C${P(-0.62, 0.55)} ${P(-0.62, -0.55)} ${P(0, -1)}Z`;
  }

  function drawTree(g, t) {
    const { x, y, r, kind, c } = t;
    const rnd = seeded(Math.round(x * 7 + y * 13));
    const tg = g.append("g").attr("class", "tree");
    const j = (v) => v + (rnd() - 0.5) * r * 0.05;
    const foot = kind === "bush" ? y + r * 0.7 : y + r * 1.05;
    const trunk = kind === "bush" ? "" : cutL([[j(x - r * 0.1), y + r * 0.2], [j(x + r * 0.1), y + r * 0.2], [j(x + r * 0.14), foot], [j(x - r * 0.14), foot]]);
    if (kind === "pine") {                                       // three stacked paper tiers, lighter toward the top
      const tiers = [[1.05, -0.3, 0.95], [0.85, -0.8, 0.85], [0.6, -1.25, 0.72]].map(([w, top, h]) => {
        const ty = y + r * top, by = ty + r * h;
        return cutL([[j(x), ty], [j(x + r * w), by], [j(x + r * w * 0.35), by - r * 0.07], [j(x), by + r * 0.03], [j(x - r * w * 0.4), by - r * 0.06], [j(x - r * w), by]]);
      });
      tg.append("path").attr("class", "sh").attr("d", tiers.join("") + trunk).attr("transform", "translate(3.5,4.5)");
      tg.append("path").attr("class", `tk t${t.trunk}`).attr("d", trunk);
      tiers.forEach((dd, i) => {
        if (i) tg.append("path").attr("class", "sh").attr("d", dd).attr("transform", "translate(1.4,2.4)");
        tg.append("path").attr("class", `g${c - 1 + i}`).attr("d", dd);
      });
      return;
    }
    const lobes = (kind === "bush" ? [[-0.6, 0.2, 0.58], [0.6, 0.24, 0.54], [0, 0, 0.8]] : [[-0.52, 0.18, 0.62], [0.52, 0.12, 0.6], [0, 0, 0.88]])
      .map(([dx, dy, rr]) => [x + dx * r, y + dy * r, rr * r]);
    const canopy = blob(x, y + r * 0.08, lobesAt(x, y + r * 0.08, lobes), kind === "bush" ? 20 : 24, 0.11, rnd);
    const top = blob(x - r * 0.2, y - r * 0.2, () => r * (kind === "bush" ? 0.42 : 0.5), 12, 0.16, rnd);
    tg.append("path").attr("class", "sh").attr("d", canopy + trunk).attr("transform", "translate(3.5,4.5)");
    if (trunk) tg.append("path").attr("class", `tk t${t.trunk}`).attr("d", trunk);
    tg.append("path").attr("class", `g${c}`).attr("d", canopy);
    tg.append("path").attr("class", "sh").attr("d", top).attr("transform", "translate(1.5,2.2)");
    tg.append("path").attr("class", `g${c + 2}`).attr("d", top);
  }

  function indexAtY(y) {
    if (y <= Y[0]) return 0;
    if (y >= Y[N - 1]) return N - 1;
    let lo = 0, hi = N - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (Y[m] < y) lo = m + 1; else hi = m; }
    return lo;
  }
  function pointAtY(y) {
    const i = indexAtY(y);
    if (i === 0) return [X[0], Y[0], 0];
    const j = i - 1, t = (y - Y[j]) / (Y[i] - Y[j] || 1);
    return [X[j] + (X[i] - X[j]) * t, y, (j + t) * trailStep];
  }

  // ---------- the chef's own restaurant, at the end of the path ----------
  // Its sign shows the reader's cuisine and its plaque the address they picked in Plaza 4. Ghosts hang around
  // the window if that address had failed restaurants. It lights up when the chef arrives.
  function drawShop() {
    gShop.selectAll("*").remove();
    if (!shopAt) return;
    const { x, y, dir, s } = shopAt, W = 236, H = 156, AW = "#2f6b4f", AW2 = "#eef1e7";
    const g = gShop.append("g").attr("transform", `translate(${x + dir * 22 * s},${y + 4}) scale(${s})`);
    const x0 = dir > 0 ? 0 : -W;                                // the building sits on the far side of the chef
    // a paper pop-up like the ghost street's shops: folded base, cut parapet, raised sign and awning, recessed openings
    const SH = "rgba(43, 32, 50, .2)", mid = x0 + W / 2;
    const doorX = dir > 0 ? x0 + 16 : x0 + W - 66, winX = dir > 0 ? x0 + 84 : x0 + 16;
    // its glow once it opens (the same recipe as the street's storefronts): a halo centred behind the whole building,
    // a pool of light on the ground and a wash around the window. Light cream, never orange.
    const glow = (cls) => g.append("ellipse").attr("class", `shop-glow ${cls}`);
    glow("halo-back").attr("cx", mid).attr("cy", -H * 0.48).attr("rx", W * 0.7).attr("ry", H * 0.95).attr("fill", "url(#pt-shop)");
    g.append("polygon").attr("points", `${x0 - 16},0 ${x0 + W + 16},0 ${x0 + W + 4},9 ${x0 - 4},9`).attr("fill", "#d6ccb6");
    glow("spill").attr("cx", mid).attr("cy", 3).attr("rx", W * 0.56).attr("ry", 10).attr("fill", "url(#pt-pool)");
    // a stepped false front with an arched centre, cut from one card, with a green paper rosette in the arch
    const par = `M${x0 + 12},${-H}V${-H - 16}H${mid - 64}V${-H - 30}H${mid - 42}Q${mid},${-H - 60} ${mid + 42},${-H - 30}`
      + `H${mid + 64}V${-H - 16}H${x0 + W - 12}V${-H}Z`;
    g.append("path").attr("d", par).attr("fill", SH).attr("transform", "translate(5,6)");
    g.append("path").attr("d", par).attr("fill", "#ebe2d0").attr("stroke", "#d3c6ab").attr("stroke-width", 1);
    g.append("circle").attr("cx", mid + 2).attr("cy", -H - 27).attr("r", 8).attr("fill", SH);
    g.append("circle").attr("cx", mid).attr("cy", -H - 29).attr("r", 8).attr("fill", AW);
    g.append("circle").attr("cx", mid).attr("cy", -H - 29).attr("r", 3.4).attr("fill", AW2);
    g.append("rect").attr("x", x0 + 5).attr("y", -H + 5).attr("width", W).attr("height", H).attr("fill", SH);
    g.append("rect").attr("x", x0).attr("y", -H).attr("width", W).attr("height", H).attr("fill", "#f3ede1");
    glow("wash").attr("cx", winX + 68).attr("cy", -H + 106).attr("rx", 92).attr("ry", 40).attr("fill", "url(#pt-wash)");
    g.append("rect").attr("x", x0 - 6).attr("y", -H - 9).attr("width", W + 16).attr("height", 14).attr("rx", 2).attr("fill", SH);
    g.append("rect").attr("x", x0 - 8).attr("y", -H - 12).attr("width", W + 16).attr("height", 14).attr("rx", 2).attr("fill", "#d9cfbb");
    g.append("rect").attr("x", x0 + 21).attr("y", -H + 15).attr("width", W - 36).attr("height", 32).attr("rx", 3).attr("fill", SH);
    g.append("rect").attr("x", x0 + 18).attr("y", -H + 11).attr("width", W - 36).attr("height", 32).attr("rx", 3)
      .attr("fill", "#fffdf8").attr("stroke", AW).attr("stroke-width", 2);
    const name = Story.cuisine ? `CHEF'S ${Story.cuisine.label.toUpperCase()}` : "CHEF'S KITCHEN";
    g.append("text").attr("x", x0 + W / 2).attr("y", -H + 32).attr("text-anchor", "middle").attr("font-size", 14)
      .attr("font-weight", 800).attr("letter-spacing", "0.08em").attr("fill", AW).text(name);
    const n = 12, sw = (W + 8) / n;                             // striped, scalloped awning, popped out over its shadow
    const scal = d3.range(n).map((k) => `M${x0 - 4 + k * sw},${-H + 65} q${sw / 2},${sw * 0.45} ${sw},0`).join(" ");
    g.append("rect").attr("x", x0 - 4).attr("y", -H + 56).attr("width", W + 8).attr("height", 14).attr("fill", SH);
    g.append("path").attr("d", scal).attr("fill", SH).attr("transform", "translate(0,6)");
    d3.range(n).forEach((k) => g.append("rect").attr("x", x0 - 4 + k * sw).attr("y", -H + 50).attr("width", sw).attr("height", 15)
      .attr("fill", k % 2 ? AW2 : AW));
    g.append("path").attr("d", scal).attr("fill", AW);
    const hole = (hx, hy, w, h) => g.append("path").attr("d", `M${hx},${hy}h${w}v3.5h${-(w - 3.5)}v${h - 3.5}h-3.5Z`).attr("fill", "rgba(40, 28, 20, .26)");
    const win = g.append("rect").attr("class", "shop-window").attr("x", winX).attr("y", -H + 80).attr("width", 136).attr("height", 52)
      .attr("rx", 2);
    hole(winX, -H + 80, 136, 52);
    g.append("rect").attr("x", doorX).attr("y", -H + 80).attr("width", 50).attr("height", H - 80).attr("rx", 1).attr("fill", "#6d5b47");
    hole(doorX, -H + 80, 50, H - 80);
    g.append("circle").attr("cx", dir > 0 ? doorX + 40 : doorX + 10).attr("cy", -40).attr("r", 2.4).attr("fill", "#efe6d4");
    const sign = g.append("g").attr("class", "shop-open-sign").attr("transform", `translate(${winX + 68},${-H + 106})`);
    sign.append("rect").attr("x", -26).attr("y", -11).attr("width", 52).attr("height", 22).attr("rx", 11).attr("fill", AW);
    sign.append("text").attr("y", 5).attr("text-anchor", "middle").attr("font-size", 12).attr("font-weight", 800)
      .attr("letter-spacing", "0.1em").attr("fill", "#fff").text("OPEN");
    const past = Story.shop ? Math.min(Story.shop.past, 3) : 0;
    d3.range(past).forEach((k) => {                             // the address's history hangs around
      const gg = g.append("g").attr("class", "shop-ghost").attr("transform", `translate(${winX + 136 * (dir > 0 ? 1 : 0) + (dir > 0 ? 16 : -16) + (k % 2) * 8 * dir},${-H + 70 + k * 26}) scale(1.5)`);
      drawGhost(gg);
    });
    const plaque = Story.shop ? `${Story.shop.addr}, ${Story.shop.city}, ${Story.shop.state}` : "Pick an address in Plaza 4";
    g.append("text").attr("class", "halo shop-plaque").attr("x", x0 + W / 2).attr("y", 22).attr("text-anchor", "middle")
      .attr("font-size", 12.5).attr("font-weight", 650).style("fill", "var(--ink2)").text(plaque);
    gShop.classed("open", shopOpen);
    win.attr("fill", null);
  }

  // ---------- the sky: day, dusk on the ghost street, dawn once the ghosts are removed ----------
  // ---------- the sky ----------
  // One clock, skyT, moves the sun and moon along an arc (up from the left horizon, over, down to the right):
  //   0-1  the day's sun, already past noon at the top of the page, sets by the time the ghost street starts -> dusk
  //   1-2  the moon crosses the night; it sets when the ghosts are removed (or at Plaza 4 at the latest) -> dawn
  //   2-2.71 a new sun rises from the left horizon (dawn), and once it's well up it's day again by the chef's shop
  // The scene only changes when a body reaches the horizon.
  function skyTarget() {
    const at = (id) => stations.find((st) => st.id === id);
    const street = at("street"), bust = at("p-bust"), lease = at("p-lease"), end = at("p-end");
    const prog = (a, b) => Math.max(0, Math.min(1, (cur - a) / Math.max(1, b - a)));
    const duskAt = street.r.t - window.innerHeight * 0.25, dawnAt = bust.r.t - 60, lastNight = lease.r.t - 60;
    if (cur < duskAt) return 0.78 + 0.22 * prog(startY, duskAt);
    const morning = (Story.busted && cur >= dawnAt) || cur >= lastNight;
    // the moon peaks over the ghost street, then hangs low in the west while the reader is in Plaza 3
    if (!morning) return 1 + d3.scaleLinear([duskAt, dawnAt, bust.r.b, lastNight], [0, 0.7, 0.8, 1]).clamp(true)(cur);
    // rise from wherever the night ended, stay low in the east (beside the road) through Plaza 4, then climb over
    // the top and end up high in the west, above the end card and right of the shop, as the chef gets there
    const from = Story.busted ? dawnAt : lastNight;
    return 2 + d3.scaleLinear([from, lease.r.b, end.r.t - 60], [0, 0.18, 0.71]).clamp(true)(cur);
  }
  // low sun: dusty rose -> pale cream -> paper yellow (never through orange, which belongs to the data); the
  // innermost paper disc is a deeper shade of the same tint
  const SUN_TINT = d3.piecewise(d3.interpolateRgb, ["#e9b3c6", "#f5e8d8", "#fbdc84"]);
  const SUN_CORE = d3.piecewise(d3.interpolateRgb, ["#dc9ab3", "#efd6b8", "#f3c552"]);
  function setSky(dt) {
    const target = skyTarget();
    if (skyT == null || REDUCED) skyT = target;
    else {                // ease toward the target, never faster than ~1 arc per second (slower right after the ghost toggle)
      const cap = (performance.now() < skySlowUntil ? 0.22 : 1.1) * dt / 1000;
      skyT += Math.max(-cap, Math.min(cap, (target - skyT) * (1 - Math.exp(-dt / 600))));
    }
    if (Math.abs(target - skyT) < 0.0005) skyT = target;
    const T = skyT;
    const p = T < 1 ? "day" : T < 2 ? "dusk" : T < 2.35 ? "dawn" : "day";      // dawn until the new sun is well up
    if (p !== skyPhase) {
      skyPhase = p;
      sky.dataset.phase = p;
      document.body.dataset.phase = p;
    }
    const W = window.innerWidth, H = window.innerHeight, key = `${T.toFixed(4)}|${W}|${H}`;
    if (key === skyKey) return;
    skyKey = key;
    // u: 0 = left horizon, 0.5 = top of the arc, 1 = right horizon (just below the bottom edge, so it's out of sight)
    // On phones the text fills the screen, so the paper sun and moon are cut smaller and sit back a little.
    const k = W <= 560 ? 0.7 : 1;
    const place = (el, u, R, glow) => {                             // glow: how far its halo reaches past its edge
      const top = H * 0.11, x = W * (-0.02 + 1.04 * u), y = top + (H + R + glow + 6 - top) * (2 * u - 1) ** 2;
      el.style.transform = `translate(${x - R}px, ${y - R}px)${k < 1 ? ` scale(${k})` : ""}`;
    };
    const sunU = T < 1 ? T : T < 2 ? 1 : T - 2, moonU = T < 1 ? 0 : T < 2 ? T - 1 : 1;
    place(sunEl, sunU, 35, 92);
    place(moonEl, moonU, 29, 42);
    const high = Math.min(1, (1 - (2 * sunU - 1) ** 2) * 1.8);        // 0 on the horizon, 1 well up
    sunEl.style.setProperty("--c", SUN_TINT(high));                   // rose when low, paper-yellow when high
    sunEl.style.setProperty("--c2", SUN_CORE(high));
    sky.style.setProperty("--low", T < 1 ? Math.max(0, (T - 0.9) / 0.1).toFixed(3) : 0);   // warm glow as the sun sets
  }

  // ---------- the chef ----------
  function buildWalker() {
    const g = gWalker.append("g").attr("class", "walker");
    g.append("ellipse").attr("cx", 3).attr("cy", 2).attr("rx", 14).attr("ry", 3.8).attr("fill", "rgba(43, 32, 50, .2)");
    const doll = g.append("g").attr("filter", "url(#paper-doll)");
    const body = doll.append("g");
    const limb = (x, y, len, color, width) => body.append("g").attr("transform", `translate(${x},${y})`).append("line")
      .attr("x2", 0).attr("y2", len).attr("stroke", color).attr("stroke-width", width).attr("stroke-linecap", "round");
    const armBack = limb(-1, -33, 13, "#2b2926", 3.5);
    const legB = limb(-2.5, -17, 16, "#2b2926", 4.2);
    const legF = limb(2.5, -17, 16, C.ink, 4.2);
    body.append("rect").attr("x", -8).attr("y", -38).attr("width", 16).attr("height", 22).attr("rx", 7).attr("fill", C.shirt);
    body.append("rect").attr("x", -6).attr("y", -31).attr("width", 12).attr("height", 14).attr("rx", 3).attr("fill", "#fff").attr("stroke", "#d9d4c8");
    body.append("circle").attr("cy", -46).attr("r", 8).attr("fill", C.skin).attr("stroke", "#c79f80");
    body.append("circle").attr("cx", 3.6).attr("cy", -47).attr("r", 1.2).attr("fill", C.ink);
    [[-4, -59, 4.5], [4, -59, 4.5], [0, -61.5, 5.2]].forEach(([x, y, r]) =>
      body.append("circle").attr("cx", x).attr("cy", y).attr("r", r).attr("fill", "#fff").attr("stroke", "#d9d4c8"));
    body.append("rect").attr("x", -6.5).attr("y", -57).attr("width", 13).attr("height", 5).attr("rx", 1.5).attr("fill", "#fff").attr("stroke", "#d9d4c8");
    body.append("line").attr("x1", 1).attr("y1", -33).attr("x2", 9).attr("y2", -27).attr("stroke", C.shirt).attr("stroke-width", 3.5).attr("stroke-linecap", "round");
    body.append("circle").attr("cx", 9.5).attr("cy", -26.5).attr("r", 2.2).attr("fill", C.skin);
    // the sign stays readable whichever way the chef faces, so it sits outside the flipped body
    const sign = doll.append("g");
    sign.append("line").attr("y1", -22).attr("y2", -76).attr("stroke", "#8b8172").attr("stroke-width", 2);
    const board = sign.append("rect").attr("y", -92).attr("height", 18).attr("rx", 3).attr("fill", C.surface).attr("stroke", C.ink).attr("stroke-width", 1.4);
    const label = sign.append("text").attr("y", -79).attr("text-anchor", "middle").attr("font-size", 10.5)
      .attr("font-weight", 800).attr("letter-spacing", "0.06em").attr("fill", C.ink);
    const tag = g.append("text").attr("class", "halo").attr("y", 18).attr("text-anchor", "middle")
      .attr("font-size", 11).attr("font-weight", 650).attr("fill", C.ink2);
    return { g, body, armBack, legB, legF, sign, board, label, tag };
  }

  function updateSign() {
    walker.label.text(Story.cuisine ? Story.cuisine.label.toUpperCase() : "?");
    const tw = walker.label.node().getComputedTextLength();
    walker.board.attr("x", -(tw / 2 + 7)).attr("width", tw + 14);
    const bits = [];
    if (Story.guessAny != null) bits.push(`guess ${pct(Story.guessAny)}`);
    if (Story.lease) bits.push(`leases ${Story.lease.score}/${Story.lease.total}`);
    walker.tag.text(bits.join(" · "));
  }

  // ---------- speech bubble ----------
  function setBubble(force) {
    const key = zone ? zone.id : "start";
    const txt = (LINES[key] || LINES.start)();
    if (!force && key + txt === bubbleKey) return;
    bubbleKey = key + txt;
    bubble.classList.add("swap");
    setTimeout(() => { bubbleText.textContent = txt; bubble.classList.remove("swap"); bubbleSize = null; }, bubbleText.textContent ? 180 : 0);
    bubble.classList.add("show");
    clearTimeout(bubbleTimer);
    if (narrow()) bubbleTimer = setTimeout(() => bubble.classList.remove("show"), 5000);
  }
  function placeBubble(x, y, scale) {
    if (narrow()) return;
    const street = zone && zone.id === "street";
    if (street !== bubble.classList.contains("tight")) { bubble.classList.toggle("tight", street); bubbleSize = null; }
    // measured only when the text or the width changes, so frame() doesn't force a style and layout pass every frame
    if (!bubbleSize) bubbleSize = [bubble.offsetWidth, bubble.offsetHeight];
    const [bw, bh] = bubbleSize;
    const lane = street ? { l: x - 84, r: x + 84 } : zone ? zone.lane : { l: x - 150, r: x + 150 };
    let left = Math.max(lane.l, Math.min(lane.r - bw, x - bw / 2));
    if (shopOpen) left = shopAt.dir > 0 ? x - bw + 28 : x - 28;    // at the shop: speak from the side away from it
    bubble.style.transform = `translate(${left}px, ${y - 100 * scale - bh}px)`;
    // the paper tail points down at the chef, on the side away from the cuisine sign
    const tx = Math.round(Math.max(20, Math.min(bw - 20, x - left - facing * 16 * scale)));
    if (tx !== tailX) { tailX = tx; bubble.style.setProperty("--tx", `${tx}px`); bubble.classList.toggle("lean", tx > bw / 2); }
  }

  // ---------- mini-map: a tiny winding trail on a paper card, with an icon at every stop (Storybook) ----------
  const ICON = (inner) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const MM_ICONS = {
    start: ICON(`<path d="M4.5 14.5V2"/><path d="M4.5 2.6h7.2l-1.7 2.7 1.7 2.7H4.5" fill="currentColor"/>`),
    "p-guess": ICON(`<rect x="2" y="2.8" width="12" height="8.6" rx="1.2"/><path d="M4.4 9l2.1-2.3 1.9 1.3 3-3.1M6 14.2l2-2.6 2 2.6"/>`),
    street: ICON(`<path d="M3.6 14V7.2a4.4 4.4 0 0 1 8.8 0V14l-1.5-1.3-1.4 1.3L8 12.7l-1.5 1.3-1.4-1.3z"/><circle cx="6.5" cy="7.3" r=".5" fill="currentColor"/><circle cx="9.5" cy="7.3" r=".5" fill="currentColor"/>`),
    "p-ghost": ICON(`<path d="M2.4 6.6 3.6 3h8.8l1.2 3.6c0 1-.8 1.7-1.8 1.7s-1.8-.7-1.8-1.7c0 1-.9 1.7-2 1.7s-2-.7-2-1.7c0 1-.8 1.7-1.8 1.7s-1.8-.7-1.8-1.7z"/><path d="M3.8 8.6V14h8.4V8.6M7 14v-3h2v3"/>`),
    "p-bust": ICON(`<rect x="3.3" y="3" width="9.4" height="11.5" rx="1.3"/><path d="M6 2.2h4v2.2H6z" fill="currentColor"/><path d="M5.6 9l1.7 1.7 3.3-3.4"/>`),
    "p-lease": ICON(`<circle cx="5.3" cy="8" r="2.7"/><path d="M8 8h6.2M11.6 8v2.2M13.8 8v1.6"/>`),
    "p-end": ICON(`<path d="M5.2 11.2h5.6V14H5.2z"/><path d="M5.2 11.2C3.4 11 2.3 9.9 2.3 8.6c0-1.5 1.3-2.6 2.8-2.4C5.5 4.6 6.6 3.5 8 3.5s2.5 1.1 2.9 2.7c1.5-.2 2.8.9 2.8 2.4 0 1.3-1.1 2.4-2.9 2.6"/>`),
  };
  function buildMinimap() {
    const nav = d3.select("#minimap");
    const ol = nav.append("ol");
    const svg = ol.append("svg").attr("class", "mm-trail").attr("aria-hidden", "true");
    mm = { svg, track: svg.append("path").attr("class", "mm-track"), dots: svg.append("path").attr("class", "mm-dots"),
      done: svg.append("path").attr("class", "mm-done"), X: null, Y: null, L: null };
    marker = ol.append("div").attr("class", "marker");
    stations.forEach((st) => {
      st.li = ol.append("li").attr("data-side", st.side);
      st.li.append("button").attr("aria-label", `Go to ${st.title}`).html(MM_ICONS[st.id] || "").on("click", () => goTo(st));
      st.li.append("span").attr("class", "lbl").text(st.title);
    });
  }
  function layoutMinimap() {
    const ol = mm.svg.node().parentNode, w = ol.offsetWidth, h = ol.offsetHeight;
    if (!w || !h) { mm.X = null; return; }                       // hidden on small phones
    const shift = narrow() ? 4 : 6;                              // = the CSS li[data-side] translate
    stations.forEach((st) => {
      const li = st.li.node();
      st.dotY = li.offsetTop + li.offsetHeight / 2;
      st.dotX = w / 2 + (st.side === "left" ? -shift : st.side === "right" ? shift : 0);
    });
    const d = d3.line().curve(d3.curveMonotoneY)(stations.map((st) => [st.dotX, st.dotY]));
    mm.svg.attr("width", w).attr("height", h);
    [mm.track, mm.dots, mm.done].forEach((p) => p.attr("d", d));
    const node = mm.done.node(), L = node.getTotalLength(), n = Math.max(2, Math.ceil(L));
    mm.X = new Float32Array(n); mm.Y = new Float32Array(n); mm.L = new Float32Array(n);
    for (let i = 0; i < n; i++) { const l = (i / (n - 1)) * L, p = node.getPointAtLength(l); mm.X[i] = p.x; mm.Y[i] = p.y; mm.L[i] = l; }
    mmKey = "";
  }
  function goTo(st) {
    Fullscreen.close();
    const top = st.id === "start" ? 0 : st.my - window.innerHeight * ANCHOR + (world.getBoundingClientRect().top + window.scrollY);
    window.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? "auto" : "smooth" });
  }
  function updateMinimap(y) {
    let i = 0;
    while (i < stations.length - 1 && stations[i + 1].my <= y) i++;
    const a = stations[i], b = stations[Math.min(i + 1, stations.length - 1)];
    const f = b === a ? 0 : Math.max(0, Math.min(1, (y - a.my) / (b.my - a.my)));
    stations.forEach((st, k) => { st.li.classed("done", y >= st.my - 2).classed("here", k === i); });
    if (!mm.X) return;
    const ty = a.dotY + (b.dotY - a.dotY) * f;
    let lo = 0, hi = mm.Y.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (mm.Y[m] < ty) lo = m + 1; else hi = m; }
    const onStop = Math.abs(ty - a.dotY) < 9 || Math.abs(ty - b.dotY) < 9;
    const key = `${mm.X[lo].toFixed(1)}|${ty.toFixed(1)}|${onStop}`;
    if (key === mmKey) return;                                   // the marker moves (by transform) only when it changes
    mmKey = key;
    marker.style("transform", `translate(${mm.X[lo].toFixed(1)}px, ${ty.toFixed(1)}px)`).classed("on-stop", onStop);
    mm.done.attr("stroke-dasharray", `${mm.L[lo].toFixed(1)} 9999`);
  }

  // ---------- every frame ----------
  function frame(now) {
    requestAnimationFrame(frame);
    if (!X || Fullscreen.isOpen()) return;
    const wr = world.getBoundingClientRect();
    const target = Math.max(startY, Math.min(endY, -wr.top + window.innerHeight * ANCHOR));
    if (cur == null) cur = target;
    const dt = Math.min(1000, now - (lastT || now));               // time-based easing: same speed at any frame rate
    lastT = now;
    cur += (target - cur) * (REDUCED ? 1 : 1 - Math.exp(-dt / 110));
    if (Math.abs(target - cur) < 0.3) cur = target;
    const [x, y, len] = pointAtY(cur);
    if (lastX == null) { lastX = x; lastY = y; }
    const dx = x - lastX, dist = Math.hypot(dx, y - lastY);
    lastX = x; lastY = y;
    if (dist > 0.2) { lastMove = now; phase += dist * 0.13; if (Math.abs(dx) > 0.3) facing = dx > 0 ? 1 : -1; }
    const moving = now - lastMove < 140;
    amp += ((moving && !REDUCED ? 1 : 0) - amp) * 0.2;

    // zone = the last station whose top we've walked past
    let z = stations[0];
    stations.forEach((st) => { if (cur >= st.r.t - 60) z = st; });
    if (z !== zone) {
      zone = z;
      stations.forEach((st) => st.el.classList.toggle("here", st === zone && st.el.classList.contains("plaza")));
    }
    // standing still at a plaza: turn to face it
    if (!moving && zone && (zone.side === "left" || zone.side === "right") && cur > zone.r.t && cur < zone.r.b) facing = zone.side === "left" ? -1 : 1;
    const atShop = shopAt && cur >= endY - 3;
    if (!moving && atShop) facing = shopAt.dir;
    if (atShop !== shopOpen) {
      shopOpen = atShop; gShop.classed("open", atShop);
      walker.tag.transition().duration(300).attr("opacity", atShop ? 0 : 1);   // the shop's plaque takes over
    }
    setSky(dt);
    // windows light up in the lower part of the screen as the chef nears them (about 75% down: the chef stands at 60%),
    // so the reader sees them switch on one after another; only a class change when the pointer moves
    const edge = cur + window.innerHeight * LIGHT_AT;
    while (litN < lights.length && lights[litN].y < edge) lights[litN++].el.classList.add("on");
    while (litN > 0 && lights[litN - 1].y > edge + 120) lights[--litN].el.classList.remove("on");
    // the cloud sheets are two screens tall, the second a copy of the first, so wrapping at one screen is seamless
    const dy = REDUCED || !skyH ? 0 : Math.round(((window.scrollY * DRIFT) % skyH) * 2) / 2;
    if (dy !== driftY) { driftY = dy; drifts.forEach((el) => { el.style.transform = `translate3d(0, ${-dy}px, 0)`; }); }

    stations.forEach((st) => {
      if (!st.arrived && cur >= st.r.t + 40) { st.arrived = true; Story.emit(`arrive:${st.id}`); }
    });
    triggers.forEach((t) => { if (!t.fired && cur >= t.y) { t.fired = true; t.fn(); } });

    const scale = +walker.g.attr("data-scale") || 1;
    const bob = moving ? Math.abs(Math.sin(phase)) * -1.6 * amp : 0;
    walker.g.attr("transform", `translate(${x},${y + bob}) scale(${scale})`);
    walker.body.attr("transform", `scale(${facing},1)`);
    // keep the sign on screen when the path hugs the page edge (small screens)
    const half = (+walker.board.attr("width") || 0) / 2, W = world.clientWidth;
    const sx = Math.max((4 - x) / scale + half, Math.min((W - 4 - x) / scale - half, facing * 9.5));
    walker.sign.attr("transform", `translate(${sx},0)`);
    const a = Math.sin(phase) * 30 * amp;
    walker.legF.attr("transform", `rotate(${a})`);
    walker.legB.attr("transform", `rotate(${-a})`);
    walker.armBack.attr("transform", `rotate(${a * 0.8})`);
    trail.attr("stroke-dasharray", `${len} ${1e6}`);

    setBubble(false);
    placeBubble(x, y, scale);
    updateMinimap(cur);
  }

  let pending = null;
  function rebuildSoon() { clearTimeout(pending); pending = setTimeout(build, 120); }

  // ---------- plazas only grow ----------
  // Answering a question or stepping through a game changes how tall a plaza's content is. If the plaza followed
  // it up and down, every station below would shift and the path would be redrawn on every click. So each stage
  // keeps the tallest height it has had at this width; it starts over only when the width changes (text and
  // charts reflow) or a game restarts (refit).
  const refits = new Map();
  function holdHeights() {
    document.querySelectorAll(".plaza .stage").forEach((stage) => {
      let w = 0, max = 0;
      const height = () => Math.ceil(stage.getBoundingClientRect().height);   // round up: text can be fractions of a pixel tall
      const set = (h) => { max = h; stage.style.minHeight = `${h}px`; };
      const fit = () => { if (inFullscreen(stage)) return; stage.style.minHeight = ""; set(height()); };
      const refit = () => { fit(); requestAnimationFrame(() => requestAnimationFrame(fit)); };  // again once charts redraw
      refits.set(stage, refit);
      new ResizeObserver(() => {
        if (inFullscreen(stage)) { w = 0; return; }                // sized for the overlay: measure again on return
        if (stage.clientWidth !== w) { w = stage.clientWidth; refit(); }
        else if (height() > max) set(height());
      }).observe(stage);
    });
  }

  return {
    addTrigger(el, fn) { triggers.push({ el, fn, fired: false, y: Infinity }); },
    // let a plaza shrink back to fit its content (call when its content starts over, like "Play again")
    refit(el) { const stage = el.closest(".plaza")?.querySelector(".stage"); refits.get(stage)?.(); },
    start() {
      walker = buildWalker();
      buildMinimap();
      drifts.forEach((d) => [...d.children].forEach((c) => { const k = c.cloneNode(); k.classList.add("dup"); d.append(k); }));
      updateSign();
      holdHeights();
      build();
      ["cuisine", "guess", "lease", "bust", "shop"].forEach((ev) => Story.on(ev, () => { updateSign(); setBubble(true); }));
      ["cuisine", "shop"].forEach((ev) => Story.on(ev, drawShop));
      Story.on("bust", () => { skySlowUntil = performance.now() + 2500; });   // let the moon visibly finish its arc
      // redraw in the same frame the page changes, so the path never lags behind the plazas
      new ResizeObserver(() => { if (!Fullscreen.isOpen()) build(); }).observe(content);
      window.addEventListener("resize", rebuildSoon);
      if (document.fonts) document.fonts.ready.then(() => build());   // the stop tags measure their (web-font) labels
      requestAnimationFrame(frame);
    },
  };
})();
