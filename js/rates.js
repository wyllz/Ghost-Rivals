// Plazas 1 and 3: survival by same-cuisine rivals nearby (0, 1, 2, 3+) for ONE group of restaurants, the
// independents open on Jan 1, 2016. "naive" counts every restaurant ever listed nearby (ghosts included);
// "matched" counts only rivals that were open that day. Shares come with 95% intervals.
const ci95 = (d) => 1.96 * Math.sqrt((d.rate * (1 - d.rate)) / d.n);
const MIN_N = 30;       // hide a point that rests on fewer restaurants than this
const MIN_ANY = 60;     // a gap needs at least this many restaurants with a rival before we show it
const shown = (b) => b && b.rate != null && b.n >= MIN_N;
const distLabel = (R) => (R >= 1000 ? `${R / 1000} km` : `${R} m`);
// A share's 95% interval as "75%–79%".
const pctRange = (d) => `${pct(Math.max(0, d.rate - ci95(d)))}–${pct(Math.min(1, d.rate + ci95(d)))}`;
const rivalWord = (l) => (l === "3+" ? "3 or more rivals" : `${l} rival${l === "1" ? "" : "s"}`);
const fmt1 = d3.format(".1f");
const pts1 = (v) => (v < 0 ? `+${fmt1(-v)}` : fmt1(v));

// counts (optional): how many restaurants are in each group, written under its x label.
function rateFrame(svg, { labels, w, h, domain, xTitle, mr, T, dist, counts = null }) {
  svg.selectAll("*").remove();
  svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
  const narrow = w < 560, tiny = w < 420;
  const m = { t: 34, r: mr, b: counts ? 72 : 54, l: tiny ? 38 : 46 };
  const x = d3.scalePoint(labels, [m.l, w - m.r]).padding(0.35);
  const y = d3.scaleLinear(domain, [h - m.b, m.t]);
  const xs = labels.map((l) => x(l));
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat(pct).tickSize(0).tickPadding(8))
    .call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(10))
    .call((g) => g.select(".domain").attr("stroke", T.axis));
  const xt = svg.append("text").attr("class", "axis-title").attr("x", (m.l + w - m.r) / 2).attr("y", h - 12)
    .attr("text-anchor", "middle").text(xTitle);
  const len = xt.node().getComputedTextLength();               // keep a long title inside the chart on small screens
  if (len) xt.attr("x", Math.max(len / 2 + 2, Math.min(w - len / 2 - 2, (m.l + w - m.r) / 2)));
  if (counts) svg.append("g").attr("class", "axis-n").selectAll("text").data(counts).join("text")
    .attr("x", (d, i) => xs[i]).attr("y", h - m.b + 34).attr("text-anchor", "middle")
    .text((d) => (narrow ? comma(d) : `n = ${comma(d)}`));
  const yt = svg.append("text").attr("class", "axis-title").attr("x", 4).attr("y", 16).text("Restaurants still open in 2022");
  const line = d3.line().defined((d) => d != null).x((d, i) => xs[i]).y((d) => y(d));
  return { m, x, y, xs, line, narrow, w, h, labels, domain, T, dist, xt: xt.node(), yt: yt.node() };
}

// One data series: 95% interval ticks, a 2.5px line, ringed dots, and big invisible hover targets.
function drawSeries(g, F, bins, color, { faded = false, what = "" } = {}) {
  const T = F.T;
  const pts = bins.map((d, i) => ({ ...d, i })).filter(shown);
  const vals = bins.map((d) => (shown(d) ? d.rate : null));
  const clip = (v) => Math.max(F.domain[0], Math.min(F.domain[1], v));
  const s = g.append("g");
  const ci = s.append("g").attr("opacity", faded ? 0 : 0.45).selectAll("line").data(pts).join("line")
    .attr("x1", (d) => F.xs[d.i]).attr("x2", (d) => F.xs[d.i])
    .attr("y1", (d) => F.y(clip(d.rate - ci95(d)))).attr("y2", (d) => F.y(clip(d.rate + ci95(d))))
    .attr("stroke", color).attr("stroke-width", 3).attr("stroke-linecap", "round");
  const path = s.append("path").attr("d", F.line(vals)).attr("fill", "none").attr("stroke", color)
    .attr("stroke-width", faded ? 2 : 2.5).attr("stroke-dasharray", faded ? "5 5" : null).attr("opacity", faded ? 0.45 : 1);
  const dots = s.append("g").selectAll("circle").data(pts).join("circle")
    .attr("cx", (d) => F.xs[d.i]).attr("cy", (d) => F.y(clip(d.rate))).attr("r", faded ? 0 : 5)
    .attr("fill", color).attr("stroke", T.surface).attr("stroke-width", 2);
  if (!faded) {
    s.append("g").selectAll("circle").data(pts).join("circle")
      .attr("cx", (d) => F.xs[d.i]).attr("cy", (d) => F.y(clip(d.rate))).attr("r", 16).attr("fill", "transparent")
      .on("pointermove", (e, d) => showTip(e, `<b>${rivalWord(F.labels[d.i])} within ${F.dist}</b>${what ? `<br><span class="t-sub">${what}</span>` : ""}
          <br>${pct(d.rate)} still open <span class="t-sub">(95% interval ${pctRange(d)})</span>
          <br><span class="t-sub">${comma(d.n)} restaurants</span>`))
      .on("pointerleave", hideTip);
  }
  return { s, path, dots, ci, vals, pts };
}

// Direct labels at the right end of each line, nudged apart so they never overlap.
function endLabels(g, F, items) {
  const x0 = F.xs[F.xs.length - 1] + 12;
  const placed = items.map((d) => ({ ...d, y: F.y(Math.max(F.domain[0], Math.min(F.domain[1], d.v))) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < placed.length; i++) placed[i].y = Math.max(placed[i].y, placed[i - 1].y + 17);
  const lg = g.append("g");
  placed.forEach((d) => {
    lg.append("line").attr("x1", x0).attr("x2", x0 + 14).attr("y1", d.y).attr("y2", d.y)
      .attr("stroke", d.color).attr("stroke-width", d.dotted ? 2.5 : 3)
      .attr("stroke-dasharray", d.dotted ? "1 4" : null).attr("stroke-linecap", "round");
    lg.append("text").attr("class", "halo").attr("x", x0 + 19).attr("y", d.y + 4)
      .attr("font-size", F.narrow ? 12 : 12.5).attr("font-weight", 650).attr("fill", F.T.ink)
      .text(F.w < 420 ? d.short || d.text : d.text);
  });
  return lg;
}

// Bracket: survival with no rival vs. with any rival (1, 2 and 3+ pooled), shown as the two shares.
function drawAnyBracket(g, F, s, color, bx) {
  const T = F.T, y0 = F.y(s.none.rate), y1 = F.y(s.any.rate), last = F.xs[F.xs.length - 1];
  const b = g.append("g");
  b.append("line").attr("x1", F.xs[0]).attr("x2", last).attr("y1", y0).attr("y2", y0)
    .attr("stroke", T.muted).attr("stroke-dasharray", "3 4");
  b.append("text").attr("class", "halo").attr("x", F.xs[0] + 10).attr("y", y0 - 8).attr("font-size", 12)
    .attr("fill", T.ink2).text(`${pct(s.none.rate)} with no rival`);
  b.append("path").attr("d", `M${bx - 8},${y0}H${bx}V${y1}H${bx - 8}`).attr("fill", "none")
    .attr("stroke", color).attr("stroke-width", 1.8);
  const mid = (y0 + y1) / 2;
  b.append("text").attr("class", "halo").attr("x", bx + 8).attr("y", mid - 4).attr("font-size", 15)
    .attr("font-weight", 800).attr("fill", T.ink).text(`${pct(s.none.rate)} → ${pct(s.any.rate)}`);
  b.append("text").attr("class", "halo").attr("x", bx + 8).attr("y", mid + 12).attr("font-size", 12)
    .attr("fill", T.ink2).text("no rival → any rival");
  return b;
}

function drawGuessLine(g, F, guess) {
  const gg = g.append("g");
  gg.append("path").attr("d", F.line(guess)).attr("fill", "none").attr("stroke", F.T.ink).attr("stroke-width", 2.5)
    .attr("stroke-dasharray", "1 6").attr("stroke-linecap", "round");
  gg.selectAll("circle").data(guess.map((v, i) => ({ v, i })).filter((d) => d.v != null)).join("circle")
    .attr("cx", (d) => F.xs[d.i]).attr("cy", (d) => F.y(d.v)).attr("r", 4.5)
    .attr("fill", F.T.ink).attr("stroke", F.T.surface).attr("stroke-width", 2);
  return gg;
}

// ------------------------------------------------------------------ Plaza 1
function GuessPlaza(rivals) {
  const root = document.getElementById("p-guess");
  const box = root.querySelector(".chart");
  const svg = d3.select(box).append("svg").attr("role", "img")
    .attr("aria-label", "Draw your guess of restaurant survival as the number of nearby rivals grows");
  const revealBtn = root.querySelector(".reveal"), resetBtn = root.querySelector(".reset");
  const howBtn = root.querySelector(".how"), howKey = root.querySelector(".how-key");
  const readout = d3.select(root.querySelector(".readout"));
  const S = rivals.all["200"].naive, labels = rivals.bins, n = labels.length;
  const naive = S.bins.map((d) => d.rate);
  const weights = S.bins.slice(1).map((d) => d.n);          // to turn a drawn line into "any rival vs. none"
  const DOMAIN = [0.4, 0.9];
  const guess = new Array(n).fill(null);
  guess[0] = naive[0];
  root.querySelector(".first-pt").textContent = pct(naive[0]);
  let revealed = false, touched = false, how = false, howHTML = "", F, layers;
  const guessAny = () => d3.sum(guess.slice(1), (v, i) => v * weights[i]) / d3.sum(weights);   // your "any rival" share
  const guessDrop = () => Math.round(100 * (guess[0] - guessAny()));

  function render(animate = false) {
    const T = themeOf(box);
    const { w, h: h0, fs } = chartSize(box, { aspect: 0.5, min: 300, max: 430 });
    const h = fs && how ? Math.max(300, h0 - 210) : h0;          // in full screen, leave room for the guide's key
    const wide = w >= 560;
    F = rateFrame(svg, { labels, w, h, domain: DOMAIN,
      xTitle: w < 420 ? "Same-cuisine rivals listed within 200 m" : "Same-cuisine restaurants listed within 200 m",
      mr: wide ? 220 : 92, T, dist: "200 m", counts: S.bins.map((d) => d.n) });
    if (revealed) markListed();
    const g = svg.append("g");
    layers = { hint: g.append("g"), truth: g.append("g"), guess: g.append("g"), labels: g.append("g"), how: g.append("g") };
    if (!revealed) layers.labels.append("text").attr("class", "halo").attr("x", F.xs[0] + 10).attr("y", F.y(naive[0]) + 22)
      .attr("font-size", 12.5).attr("fill", T.ink2).text(`${pct(naive[0])} with no rival`);
    if (!touched) drawHint();
    if (revealed) {
      const s = drawSeries(layers.truth, F, S.bins, C.orange, { what: "every listing counted" });
      const br = wide ? drawAnyBracket(layers.truth, F, S, C.orange, F.xs[n - 1] + 112) : null;
      if (animate && !REDUCED) {
        const len = s.path.node().getTotalLength();
        s.path.attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
          .transition().duration(1200).ease(d3.easeCubicInOut).attr("stroke-dashoffset", 0)
          .on("end", () => s.path.attr("stroke-dasharray", null));
        s.dots.attr("r", 0).transition().delay((d, i) => i * 220).duration(300).attr("r", 5);
        s.ci.attr("opacity", 0).transition().delay(1100).duration(500).attr("opacity", 0.45);
        if (br) br.attr("opacity", 0).transition().delay(1100).duration(500).attr("opacity", 1);
      }
    }
    updateGuess();
    if (!revealed) {
      g.append("rect").attr("x", F.m.l).attr("y", F.m.t).attr("width", F.w - F.m.l - F.m.r)
        .attr("height", F.h - F.m.t - F.m.b).attr("fill", "transparent")
        .style("cursor", "crosshair").style("touch-action", "none")
        .on("pointerdown", (e) => { drawing = true; e.target.setPointerCapture(e.pointerId); paint(e); })
        .on("pointermove", (e) => { if (drawing) paint(e); })
        .on("pointerup", (e) => { if (drawing) paint(e); drawing = false; last = null; })
        .on("pointercancel", () => { drawing = false; last = null; });
    }
  }

  function drawHint() {
    const T = F.T, cx = (F.xs[1] + F.xs[n - 1]) / 2;
    layers.hint.append("rect").attr("x", F.xs[0] + 18).attr("y", F.m.t).attr("width", F.xs[n - 1] + 26 - F.xs[0] - 18)
      .attr("height", F.h - F.m.t - F.m.b).attr("rx", 10).attr("fill", "none").attr("stroke", T.axis)
      .attr("stroke-dasharray", "4 4");
    layers.hint.append("text").attr("class", "board-hint").attr("x", cx).attr("y", F.y(0.82)).attr("text-anchor", "middle")
      .attr("fill", T.ink).attr("font-weight", 700).attr("font-size", F.narrow ? 15 : 19)
      .text(F.w < 420 ? "✎ Drag here to draw" : "✎  Drag across here to draw your guess");
    if (F.w >= 420) layers.hint.append("text").attr("x", cx).attr("y", F.y(0.82) + 22).attr("text-anchor", "middle")
      .attr("fill", T.ink2).attr("font-size", 13).text("How many survive as rivals pile up nearby?");
  }

  function updateGuess() {
    layers.guess.selectAll("*").remove();
    layers.labels.selectAll(".end").remove();
    drawGuessLine(layers.guess, F, guess);
    const items = [];
    if (revealed) items.push({ text: "Every listing", short: "Data", v: naive[n - 1], color: C.orange });
    if (guess[n - 1] != null) items.push({ text: "Your guess", short: "You", v: guess[n - 1], color: F.T.ink, dotted: true });
    endLabels(layers.labels, F, items).attr("class", "end");
    const done = guess.every((v) => v != null);
    revealBtn.disabled = !done || revealed;
    if (!revealed) readout.html(done ? "Happy with it? Hit <b>Show me the data</b>." : "");
    drawHow();
  }

  // After the reveal, a highlighter stroke on the word the story turns on: these rivals are only *listed* nearby.
  function markListed() {
    const t = F.xt, i = t.textContent.indexOf("listed"), len = t.getComputedTextLength();
    if (i < 0 || !len) return;
    const bb = t.getBBox(), x0 = bb.x + t.getSubStringLength(0, i);
    svg.insert("rect", () => t).attr("class", "listed-mark").attr("x", x0 - 2).attr("y", bb.y + bb.height * 0.42)
      .attr("width", t.getSubStringLength(i, 6) + 4).attr("height", bb.height * 0.6).attr("rx", 2);
  }

  // "How to read this": numbered green-marker badges on the chart, keyed underneath as marks and channels.
  function drawHow() {
    const L = layers.how;
    L.selectAll("*").remove();
    if (!how) { howKey.hidden = true; return; }
    const items = [];
    const add = (group, at, html) => {
      if (!at) return;
      const k = items.length + 1;
      items.push({ group, k, html });
      const x = Math.max(11, Math.min(F.w - 11, at[0])), y = Math.max(11, Math.min(F.h - 11, at[1]));
      const b = L.append("g").attr("class", "how-badge").attr("transform", `translate(${x},${y})`);
      b.append("circle").attr("r", 10).attr("stroke", F.T.surface).attr("stroke-width", 2);
      b.append("text").attr("text-anchor", "middle").attr("dy", "0.35em").text(k);
    };
    const yAt = (v) => F.y(Math.max(DOMAIN[0], Math.min(DOMAIN[1], v)));
    const box = (node) => { const b = node && node.getBBox(); return b && b.width ? b : null; };
    const mid = (vals) => {                                       // just under the first drawn segment of a line
      for (let i = 1; i < n; i++) if (vals[i] != null && vals[i - 1] != null) return [(F.xs[i] + F.xs[i - 1]) / 2, yAt((vals[i] + vals[i - 1]) / 2) + 17];
      return null;
    };

    // Marks: what is drawn
    if (revealed) {
      add("Marks", [F.xs[1] + 14, yAt(naive[1]) - 15], "<b>Dot</b>: one group of restaurants. Its size (<i>n</i>) is under its label.");
      add("Marks", mid(naive), "<b>Lines</b>: join the groups in order. Solid is the data, dotted is your guess.");
      const d = S.bins[2];
      add("Marks", [F.xs[2] + 13, yAt(d.rate - ci95(d))], "<b>Faint bars</b>: 95% intervals. Smaller groups get longer bars.");
      if (!F.narrow) add("Marks", [F.xs[n - 1] + 112, yAt(S.none.rate) - 16], "<b>Bracket</b>: the gap between no rival and any rival.");
    } else {
      add("Marks", [F.xs[0], yAt(naive[0]) - 18], "<b>Dot</b>: the no-rival group, given to you. Its size (<i>n</i>) is under its label.");
      add("Marks", mid(guess), "<b>Dotted line</b>: your guess for the other groups.");
    }
    // Channels: how each value is shown
    const xb = box(F.xt), yb = box(F.yt);
    if (xb) add("Channels", [xb.x > 32 ? xb.x - 15 : xb.x + xb.width + 15, xb.y + xb.height / 2],
      "<b>x position</b>: same-cuisine restaurants listed within 200 m, in order: 0, 1, 2, 3+.");
    if (yb) add("Channels", [yb.x + yb.width + 15, yb.y + yb.height / 2],
      "<b>y position</b>: share still open in 2022. The axis starts at 40%, not 0.");
    if (revealed) {
      const eb = box(layers.labels.select(".end").node());
      add("Channels", eb && [eb.x + 7, eb.y + eb.height + 12], `<b>Color</b>: <i class="sw" style="border-color:${C.orange}"></i> orange is
        every listing counted, <i class="sw dot"></i> black is your guess.`);
    }

    const title = { Marks: "Marks · what's drawn", Channels: "Channels · what each one shows" };
    const html = d3.groups(items, (d) => d.group).map(([gname, list]) => `<div><h4>${title[gname]}</h4><ol>${list
      .map((d) => `<li><span class="how-n">${d.k}</span><span>${d.html}</span></li>`).join("")}</ol></div>`).join("");
    if (html !== howHTML) { howKey.innerHTML = howHTML = html; }
    howKey.hidden = false;
  }

  let drawing = false, last = null;
  function paint(event) {
    const [px, py] = d3.pointer(event, svg.node());
    const i = Math.max(1, d3.minIndex(F.xs, (v) => Math.abs(v - px)));
    const v = Math.max(DOMAIN[0], Math.min(DOMAIN[1], F.y.invert(py)));
    if (last && last.i !== i) {                        // fill skipped columns when dragging fast
      const [a, b] = last.i < i ? [last, { i, v }] : [{ i, v }, last];
      for (let k = Math.max(1, a.i); k <= b.i; k++) guess[k] = a.v + ((b.v - a.v) * (k - a.i)) / (b.i - a.i);
    } else guess[i] = v;
    last = { i, v };
    if (!touched) { touched = true; layers.hint.transition().duration(dur(300)).attr("opacity", 0).remove(); }
    updateGuess();
  }

  revealBtn.addEventListener("click", () => {
    revealed = true;
    render(true);
    const yours = guessDrop(), real = Math.round(S.drop.d);
    const verdict = Math.abs(yours - real) < 4 ? "Sharp instinct." : yours < real ? "Worse than you feared." : "Not as bad as you feared.";
    readout.html(`You guessed about <b>${pct(guessAny())}</b> of restaurants with a rival nearby would still be open. In the
      raw count it was <b>${pct(S.any.rate)}</b>, vs. ${pct(S.none.rate)} with no rival within 200 m. ${verdict}
      <span class="soft">So far the common wisdom holds: rivals look deadly. But hold on to one word from the x-axis:
      <mark>listed</mark>. Keep walking.</span>`);
    Story.guess = guess.slice();
    Story.guessDrop = yours;
    Story.guessAny = guessAny();
    Story.revealed = true;
    Story.emit("guess");
  });
  resetBtn.addEventListener("click", () => {
    guess.fill(null); guess[0] = naive[0];
    revealed = touched = false;
    readout.html("");
    render();
    Story.guess = Story.guessDrop = Story.guessAny = null; Story.revealed = false;
    Story.emit("guess");
  });

  howBtn.addEventListener("click", () => {
    how = !how;
    howBtn.setAttribute("aria-pressed", String(how));
    render();
  });

  render();
  onWidthChange(box, () => render());
}

// ------------------------------------------------------------------ Plaza 3
function BustPlaza(rivals) {
  const root = document.getElementById("p-bust");
  const mainBox = root.querySelector(".chart.main"), sideBox = root.querySelector(".chart.side");
  const svgM = d3.select(mainBox).append("svg").attr("role", "img")
    .attr("aria-label", "Survival by number of nearby rivals, counting every listing or only rivals that were open");
  const svgS = d3.select(sideBox).append("svg").attr("role", "img")
    .attr("aria-label", "Share still open with no rival and with any rival nearby, at six distances");
  const toggle = root.querySelector(".toggle");
  const slider = root.querySelector(".dist input"), distOut = root.querySelector(".dist-val");
  const segAll = root.querySelector('[data-scope="all"]'), segMine = root.querySelector('[data-scope="mine"]');
  const readout = d3.select(root.querySelector(".readout")), how = root.querySelector(".how-body");
  const lgGuess = root.querySelector(".lg-guess");
  const RADII = rivals.radii, LABELS = RADII.map(distLabel);
  let ri = RADII.indexOf(200), scope = "all", busted = false;

  const R = () => RADII[ri];
  const data = () => (scope === "all" ? rivals.all : rivals.cuisines[scope]);
  const cur = () => data()[String(R())];
  const who = () => (scope !== "all" && Story.cuisine ? `${Story.cuisine.noun}s` : "restaurants");
  const lastShown = (s) => { const b = s.bins.filter(shown); return b.length ? b[b.length - 1].rate : null; };

  function sizes() {
    const main = chartSize(mainBox, { aspect: 0.62, min: 250, max: 320 });
    return { wm: main.w, ws: chartSize(sideBox).w, h: main.h };
  }

  function renderMain(animate = false) {
    const T = themeOf(mainBox), { wm: w, h } = sizes(), S = cur();
    const domain = scope === "all" ? [0.4, 0.9] : [0.25, 1];
    const F = rateFrame(svgM, { labels: rivals.bins, w, h, domain, xTitle: `Same-cuisine rivals within ${distLabel(R())}`,
      mr: w < 420 ? 64 : 112, T, dist: distLabel(R()) });
    const g = svgM.append("g"), ghosts = svgM.append("g");
    const items = [];
    if (busted) {
      drawSeries(g, F, S.naive.bins, C.orange, { faded: true });
      const s = drawSeries(g, F, S.matched.bins, C.blue, { what: "only rivals open on Jan 1, 2016" });
      items.push({ text: "Every listing", short: "All", v: lastShown(S.naive), color: C.orange });
      items.push({ text: "Open in 2016", short: "Open", v: lastShown(S.matched), color: C.blue });
      if (animate && !REDUCED) {
        const from = S.naive.bins.map((d, i) => (shown(d) ? d.rate : s.vals[i]));
        s.path.attr("d", F.line(from)).transition().duration(1300).ease(d3.easeCubicInOut).attr("d", F.line(s.vals));
        s.dots.attr("cy", (d) => F.y(from[d.i] ?? d.rate)).transition().duration(1300).ease(d3.easeCubicInOut)
          .attr("cy", (d) => F.y(d.rate));
        s.ci.attr("opacity", 0).transition().delay(1200).duration(400).attr("opacity", 0.45);
        releaseGhosts(ghosts, F, S.naive.bins);
      }
    } else {
      const s = drawSeries(g, F, S.naive.bins, C.orange, { what: "every listing counted" });
      items.push({ text: "Every listing", short: "All", v: lastShown(S.naive), color: C.orange });
      if (animate && !REDUCED) s.s.attr("opacity", 0).transition().duration(600).attr("opacity", 1);
    }
    const withGuess = Story.guess && scope === "all" && R() === 200;
    lgGuess.hidden = !withGuess;
    if (withGuess) {
      drawGuessLine(g, F, Story.guess);
      items.push({ text: "Your guess", short: "You", v: Story.guess[Story.guess.length - 1], color: T.ink, dotted: true });
    }
    endLabels(g, F, items.filter((d) => d.v != null));
    if ((busted ? S.matched : S.naive).any.n < MIN_ANY) {
      svgM.append("text").attr("class", "halo").attr("x", (F.m.l + F.w - F.m.r) / 2).attr("y", F.m.t + 16)
        .attr("text-anchor", "middle").attr("font-size", 13).attr("font-weight", 650).attr("fill", T.ink2)
        .text(`Too few ${who()} with a rival this close to measure`);
    }
  }

  // Little ghosts float up off the raw line as it collapses.
  function releaseGhosts(layer, F, bins) {
    bins.forEach((d, i) => {
      if (i === 0 || !shown(d)) return;
      d3.range(3).forEach((k) => {
        const x0 = F.xs[i] + (k - 1) * 12, y0 = F.y(Math.max(F.domain[0], d.rate));
        const gg = layer.append("g").attr("transform", `translate(${x0},${y0}) scale(0.1)`);
        drawGhost(gg);
        gg.transition().delay(i * 90 + k * 140).duration(250).attr("transform", `translate(${x0},${y0 - 6}) scale(1.6)`)
          .transition().duration(1500).ease(d3.easeCubicOut)
          .attr("transform", `translate(${x0 + (Math.random() - 0.5) * 60},${y0 - 140 - Math.random() * 60}) scale(1.6)`)
          .style("opacity", 0).remove();
      });
    });
  }

  // Right-hand chart: at every distance, the share still open with no rival (hollow dot) and with any rival (filled dot).
  // The line between them is the gap. Click a distance to pick it.
  function renderSide() {
    const T = themeOf(sideBox), { ws: w, h } = sizes(), all = data();
    const m = { t: 34, r: 12, b: 68, l: 40 };
    svgS.selectAll("*").remove();
    svgS.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
    const x = d3.scalePoint(LABELS, [m.l, w - m.r]).padding(0.45), step = x.step();
    const ok = (s) => s.any.n >= MIN_ANY;
    const vals = ["naive", "matched"].flatMap((k) => RADII.flatMap((R0) => {
      const s = all[String(R0)][k];
      return ok(s) ? [s.none.rate, s.any.rate] : [s.none.rate];
    }));                                                          // both counts, so the scale holds still when ghosts go
    const y = d3.scaleLinear([Math.floor((d3.min(vals) - 0.02) * 20) / 20, Math.ceil((d3.max(vals) + 0.02) * 20) / 20], [h - m.b, m.t]);
    svgS.append("rect").attr("x", x(LABELS[ri]) - step / 2).attr("y", m.t - 8).attr("width", step)
      .attr("height", h - m.b - m.t + 8).attr("rx", 8).attr("fill", T.ink).attr("opacity", 0.07);
    svgS.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(""));
    svgS.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(5).tickFormat(pct).tickSize(0).tickPadding(8)).call((g) => g.select(".domain").remove());
    svgS.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
      .call(d3.axisBottom(x).tickSize(0).tickPadding(10)).call((g) => g.select(".domain").remove())
      .call((g) => g.selectAll("text").attr("font-weight", (d, i) => (i === ri ? 750 : 400)));
    svgS.append("text").attr("class", "axis-title").attr("x", 4).attr("y", 16).text("Still open: ○ no rival  ● any rival");
    svgS.append("text").attr("class", "axis-title").attr("x", (m.l + w - m.r) / 2).attr("y", h - 10)
      .attr("text-anchor", "middle").text("How far counts as nearby");
    const series = [{ key: "naive", color: C.orange }];
    if (busted) series.push({ key: "matched", color: C.blue });
    series.forEach(({ key, color }, si) => {
      const dx = busted ? (si ? 6 : -6) : 0;                    // side by side once both counts are showing
      const g = svgS.append("g").attr("opacity", busted && !si ? 0.35 : 1);
      RADII.forEach((R0, i) => {
        const s = all[String(R0)][key];
        if (!ok(s)) return;
        const cx = x(LABELS[i]) + dx, y0 = y(s.none.rate), y1 = y(s.any.rate), big = i === ri, rh = big ? 5.5 : 4.5;
        const dir = Math.sign(y1 - y0) || 1;                    // start the line at the ring's edge: the ring stays hollow
        if (Math.abs(y1 - y0) > rh) g.append("line").attr("x1", cx).attr("x2", cx).attr("y1", y0 + dir * rh).attr("y2", y1)
          .attr("stroke", color).attr("stroke-width", 2.5);
        g.append("circle").attr("cx", cx).attr("cy", y0).attr("r", rh).attr("fill", "none")
          .attr("stroke", color).attr("stroke-width", 2);
        g.append("circle").attr("cx", cx).attr("cy", y1).attr("r", big ? 6 : 4.5).attr("fill", color)
          .attr("stroke", T.surface).attr("stroke-width", 2);
      });
    });
    // the chosen distance's two shares, under its label
    const act = all[String(R())][busted ? "matched" : "naive"];
    if (ok(act)) {
      const t = svgS.append("text").attr("y", h - m.b + 34).attr("text-anchor", "middle")
        .attr("font-size", 13).attr("font-weight", 800).attr("fill", T.ink).text(`${pct(act.none.rate)} → ${pct(act.any.rate)}`);
      const half = t.node().getComputedTextLength() / 2 || 36;
      t.attr("x", Math.max(m.l + half - 30, Math.min(w - m.r - half, x(LABELS[ri]))));
    }
    // click or hover anywhere in a distance's column
    LABELS.forEach((l, i) => svgS.append("rect").attr("x", x(l) - step / 2).attr("y", m.t - 8).attr("width", step)
      .attr("height", h - m.t + 8).attr("fill", "transparent").style("cursor", "pointer")
      .on("click", () => setDist(i))
      .on("pointermove", (e) => {
        const s = all[String(RADII[i])];
        const row = (k, name) => (ok(s[k]) ? `${name}: ${pct(s[k].none.rate)} with no rival → <b>${pct(s[k].any.rate)}</b> with any rival`
          : `${name}: <span class="t-sub">too few to measure</span>`);
        showTip(e, `<b>Rivals within ${l}</b><br>${row("naive", "Every listing")}${busted ? "<br>" + row("matched", "Open in 2016") : ""}
          <br><span class="t-sub">${comma(s.matched.any.n)} restaurants had an open rival · click to pick</span>`);
      })
      .on("pointerleave", hideTip));
  }

  function updateText() {
    toggle.textContent = busted ? "Bring the ghosts back" : "Remove the ghosts";
    toggle.className = busted ? "btn secondary toggle" : "btn orange toggle";
    distOut.textContent = distLabel(R());
    slider.setAttribute("aria-valuetext", distLabel(R()));
    const S = cur(), d = distLabel(R()), w = who();
    const textFor = (b, i) => {
      const S = data()[String(RADII[i])], nv = S.naive, mt = S.matched, d = distLabel(RADII[i]);
      const active = b ? mt : nv;
      if (active.any.n < MIN_ANY) {
        return `Only ${active.any.n} ${w} had a rival ${b ? "open " : ""}within ${d}. That's too few to measure. Try a wider distance.`;
      } else if (!b) {
        return `Counting every listing within ${d}, <b>${pct(nv.any.rate)}</b> of ${w} with any rival were still open, vs.
          <b>${pct(nv.none.rate)}</b> with none. Now press <b>Remove the ghosts</b>.`;
      }
      const ghosts = S.ghostShare != null ? `${Math.round(S.ghostShare * 100)}% of the "rivals" in the raw count were ghosts. ` : "";
      const zero = mt.drop.lo <= 0 ? " Those are close enough that there may be no difference at all." : "";
      const hint = scope === "all" ? "Slide the distance: closer rivals look worse, but the gap shrinks at every distance once the ghosts are gone."
        : "One cuisine means fewer restaurants and wider intervals, so don't read much into small differences.";
      return `${ghosts}Counting only rivals open on Jan 1, 2016, <b>${pct(mt.any.rate)}</b> of ${w} with a rival were still
        open, vs. <b>${pct(mt.none.rate)}</b> with none <span class="soft">(with ghosts: ${pct(nv.any.rate)} vs.
        ${pct(nv.none.rate)})</span>.${zero} <span class="soft">${hint}</span>`;
    };
    // The other state's text, and the longest text any distance can give, are laid out too, hidden in the same spot
    // (walk.css .readout.twin), so pressing the toggle or moving the slider doesn't change the plaza's height (the walk
    // below it would have to be redrawn). The visible text is unchanged.
    const plain = (h) => h.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").length;
    const longest = d3.greatest(RADII.flatMap((_, i) => [textFor(false, i), textFor(true, i)]), plain);
    const hidden = (h) => `<span class="ro-alt" aria-hidden="true">${h}</span>`;
    readout.classed("twin", true)
      .html(`<span class="ro-now">${textFor(busted, ri)}</span>${hidden(textFor(!busted, ri))}${hidden(longest)}`);
    const og = S.onlyGhosts;
    how.innerHTML = `<p><b>Who.</b> The ${comma(rivals.n)} independent restaurants (fewer than 5 locations in the data) that were
      open on Jan 1, 2016, judging by their first and last Yelp reviews. Both lines use these same restaurants.</p>
      <p><b>Ghost.</b> A same-cuisine listing nearby that wasn't open on Jan 1, 2016: it had already closed, or hadn't opened
      yet. Rivals that opened later and did compete get left out too, so the blue line can miss some real competition.</p>
      ${og.n ? `<p><b>Why the 0-rival dot moves.</b> Removing ghosts moves ${comma(og.n)} ${w} whose only nearby "rivals" were
      ghosts into the no-rival group (at ${d}). Only ${pct(og.rate)} of them survived, which pulls that dot down.</p>` : ""}
      <p><b>Intervals.</b> Every share has a 95% interval: hover a dot to see it. Shares resting on fewer than ${MIN_N}
      restaurants are hidden, and a comparison needs at least ${MIN_ANY} restaurants with a rival.</p>`;
  }

  function renderAll(animate = false) { renderMain(animate); renderSide(); updateText(); }
  function setDist(i) { ri = i; slider.value = i; renderAll(); }
  function setScope(s) {
    scope = s;
    segAll.setAttribute("aria-pressed", String(s === "all"));
    segMine.setAttribute("aria-pressed", String(s !== "all"));
    renderAll();
  }

  toggle.addEventListener("click", () => {
    busted = !busted;
    Story.busted = busted;
    renderMain(true); renderSide(); updateText();
    Story.emit("bust");
  });
  slider.addEventListener("input", () => setDist(+slider.value));
  segAll.addEventListener("click", () => setScope("all"));
  segMine.addEventListener("click", () => Story.cuisine && setScope(Story.cuisine.key));
  Story.on("cuisine", () => {
    segMine.hidden = false;
    segMine.textContent = `${Story.cuisine.label} only`;
    if (scope !== "all") setScope(Story.cuisine.key);
  });
  Story.on("guess", () => renderMain());

  renderAll();
  onWidthChange(mainBox, () => { renderMain(); renderSide(); });
}
