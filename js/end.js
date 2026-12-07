// End plaza: everything the reader did on the walk, side by side, as the share of restaurants still open in 2022.
// Each row is a dumbbell: a hollow dot for the baseline (no rival, or a fresh address) and a filled dot for the
// comparison (a rival nearby, or restaurants that already failed at the address). Rivals: restaurants open in 2016.
// Storefronts: restaurants that opened 2012-2017.
function EndPlaza(walk) {
  const root = document.getElementById("p-end");
  const box = root.querySelector(".chart");
  const svg = d3.select(box).append("svg").attr("role", "img")
    .attr("aria-label", "Share still open: no rival versus a rival nearby, and a fresh address versus one where restaurants already failed");
  const head = root.querySelector(".headline");
  const text = root.querySelector(".end-text");
  const all = walk.rivals.all["200"], rates = walk.lease.rates;
  const [fresh, once, twice] = rates;
  const STORE = "#8b8172";                                    // neutral: storefront history isn't open/closed
  const mine = () => (Story.cuisine ? walk.rivals.cuisines[Story.cuisine.key]["200"].matched : null);

  head.innerHTML = `With a real rival nearby, <b>${pct(all.matched.any.rate)}</b> survived, vs. ${pct(all.matched.none.rate)}
    with none. At an address where a restaurant had already failed, <b>${pct(once.rate)}</b> survived, vs.
    ${pct(fresh.rate)} at a fresh one.`;

  function render() {
    const T = themeOf(box);
    const { w } = chartSize(box);
    const narrow = w < 560, labelW = narrow ? 0 : 230;
    const m = mine(), c = Story.cuisine;
    const NO = "No rival within 200 m", FRESH = "A fresh address";
    const rows = [{ group: narrow ? "A rival within 200 m" : "A same-cuisine rival within 200 m" }];
    if (Story.guessAny != null) rows.push({ label: "Your guess", base: { rate: Story.guess[0] }, val: { rate: Story.guessAny },
      kind: "guess", from: NO, to: "Your guess, with a rival" });
    rows.push({ label: "Every listing (ghosts included)", base: all.naive.none, val: all.naive.any, color: C.orange,
      from: NO, to: "Any rival listed" });
    rows.push({ label: "Only rivals open in 2016", base: all.matched.none, val: all.matched.any, color: C.blue,
      from: NO, to: "A rival open in 2016" });
    if (c) rows.push(m.any.n >= MIN_ANY
      ? { label: `${c.label} only, open rivals`, base: m.none, val: m.any, color: C.blue, light: true, from: NO, to: "A rival open in 2016" }
      : { label: `${c.label} only`, note: narrow ? `Too few to measure (${m.any.n} with a rival)`
        : `Too few ${c.noun}s had an open rival nearby to measure (${m.any.n})` });
    rows.push({ group: narrow ? "Failures at your address" : "Restaurants that already failed at your address" });
    rows.push({ label: "1 failed there before", base: fresh, val: once, color: STORE, from: FRESH, to: "1 failed there before" });
    rows.push({ label: "2 or more failed there before", base: fresh, val: twice, color: STORE, from: FRESH, to: "2 or more failed there before" });

    let yy = 0;
    rows.forEach((d, i) => {
      if (d.group) { if (i > 0) yy += 16; d.y = yy; yy += 28; } else { d.y = yy; yy += narrow ? 46 : 34; }
    });
    const axisY = yy + 2, h = yy + 40;                      // the axis title gets its own line under the ticks
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
    const vals = rows.filter((d) => d.base).flatMap((d) => [d.base.rate, d.val.rate]);
    const x = d3.scaleLinear([Math.min(0.4, d3.min(vals) - 0.03), Math.max(0.8, d3.max(vals) + 0.03)],
      [narrow ? 18 : labelW + 8, w - (narrow ? 84 : 96)]).nice();

    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${axisY})`)
      .call(d3.axisBottom(x).ticks(narrow ? 4 : 6).tickSize(-(axisY - 26)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${axisY + 2})`)
      .call(d3.axisBottom(x).ticks(narrow ? 4 : 6).tickSize(0).tickPadding(4).tickFormat(pct))
      .call((g) => g.select(".domain").remove());

    const line = (name, r) => `${name}: <b>${pct(r.rate)}</b> still open${r.n
      ? ` <span class="t-sub">(95% interval ${pctRange(r)} · ${comma(r.n)} restaurants)</span>` : ""}`;
    rows.forEach((d) => {
      if (d.group) {
        svg.append("text").attr("class", "halo").attr("x", 0).attr("y", d.y + 14).attr("font-size", 12).attr("font-weight", 700)
          .attr("letter-spacing", "0.05em").attr("fill", T.muted).text(d.group.toUpperCase());
        return;
      }
      const cy = narrow ? d.y + 31 : d.y + 15;
      svg.append("text").attr("class", "halo").attr("x", narrow ? 0 : labelW - 12).attr("y", narrow ? d.y + 14 : cy + 4.5)
        .attr("text-anchor", narrow ? "start" : "end").attr("font-size", 13).attr("fill", T.ink2).text(d.label);
      if (d.note) {
        svg.append("text").attr("x", narrow ? 0 : labelW + 8).attr("y", cy + 4.5).attr("font-size", 12.5).attr("fill", T.muted).text(d.note);
        return;
      }
      const xb = x(d.base.rate), xv = x(d.val.rate), col = d.kind === "guess" ? T.ink : d.color, op = d.light ? 0.6 : 1;
      svg.append("line").attr("x1", xb).attr("x2", xv).attr("y1", cy).attr("y2", cy).attr("stroke", col).attr("stroke-width", 3)
        .attr("stroke-linecap", "round").attr("stroke-dasharray", d.kind === "guess" ? "1 5" : null).attr("opacity", op);
      svg.append("circle").attr("cx", xb).attr("cy", cy).attr("r", 5.5).attr("fill", T.surface)
        .attr("stroke", col).attr("stroke-width", 2).attr("opacity", op);
      svg.append("circle").attr("cx", xv).attr("cy", cy).attr("r", 6).attr("fill", col)
        .attr("stroke", T.surface).attr("stroke-width", 2).attr("opacity", op);
      svg.append("text").attr("class", "halo").attr("x", Math.max(xb, xv) + 12).attr("y", cy + 4.5).attr("font-size", 13).attr("font-weight", 750)
        .attr("fill", T.ink).text(`${pct(d.base.rate)} → ${pct(d.val.rate)}`);
      svg.append("rect").attr("x", 0).attr("y", d.y).attr("width", w).attr("height", narrow ? 44 : 32).attr("fill", "transparent")
        .on("pointermove", (e) => showTip(e, `<b>${d.label}</b><br>${line(d.from, d.base)}<br>${line(d.to, d.val)}`))
        .on("pointerleave", hideTip);
    });
    svg.append("text").attr("x", (x.range()[0] + x.range()[1]) / 2).attr("y", h - 3).attr("text-anchor", "middle").attr("font-size", 11.5)
      .attr("fill", T.muted).text("share still open in 2022");
  }

  function writeText() {
    const c = Story.cuisine, m = mine();
    const noun = c ? `your ${c.noun}` : "your restaurant";
    const ghosts = Math.round(all.ghostShare * 100);
    const bits = [];
    if (Story.guessAny != null) {
      bits.push(`You guessed about <b>${pct(Story.guessAny)}</b> of restaurants like ${noun} would survive with a rival nearby.`);
    }
    bits.push(`The raw count said ${pct(all.naive.any.rate)} (vs. ${pct(all.naive.none.rate)} with no rival), but ${ghosts}% of
      those "rivals" were ghosts. Counting only rivals that were open, it's <b>${pct(all.matched.any.rate)}</b> vs.
      <b>${pct(all.matched.none.rate)}</b>.`);
    if (c && m.any.n >= MIN_ANY) bits.push(`For ${c.noun}s alone it's ${pct(m.any.rate)} vs. ${pct(m.none.rate)}, give or take
      a lot.`);
    const p1 = bits.join(" ");
    const shop = Story.shop;
    const p2 = shop ? `The chef opened at <b>${shop.addr}</b> in ${shop.city}, ${shop.state}, ${shop.past
      ? `where ${shop.past === 1 ? "one restaurant" : `${shop.past} restaurants`} had already failed. Only ${pct(shop.rate)} of restaurants at addresses like that were still open in 2022`
      : `a fresh storefront. ${pct(shop.rate)} of restaurants at addresses like that were still open in 2022`}.` : "";
    text.innerHTML = `<p>${p1}</p><p>${p2} So would you open next to a rival? It isn't nothing, but the drop is about a third of
      what the raw data suggests. A storefront where restaurants keep failing is the bigger warning sign: check the address's
      history before you sign.</p>
      <p class="note">Correlations, not causes. The rival numbers and the storefront numbers come from different groups of
      restaurants (open on Jan 1, 2016 vs. opened 2012–2017), so compare their sizes roughly.</p>`;
  }

  root.querySelector(".again").addEventListener("click", () => {
    Fullscreen.close();
    window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
  });
  ["guess", "lease", "cuisine", "shop"].forEach((ev) => Story.on(ev, () => { render(); writeText(); }));
  render();
  writeText();
  onWidthChange(box, render);
}
