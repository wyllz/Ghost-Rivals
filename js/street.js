// Ghost street: real storefronts from the data line the path. As the walker passes each one,
// the restaurants that used to be there rise out of the door as ghosts.
function GhostStreet(leaseData) {
  const host = document.querySelector("#street .street-rows");
  const CAPS = [
    `<span class="big">But…</span>there's something the raw count can't see. Look at the storefronts on this street.`,
    `Storefronts turn over. A restaurant closes, a new one moves in, and <b>Yelp keeps the old listing</b>.`,
    `So when we counted "rivals within 200 m", we also counted restaurants that had closed before ours opened, or opened after it was gone.`,
    `They never competed with anyone. They're ${ghostIconHTML(22)} <b>ghosts</b>.<br><span style="color:var(--ink2);font-size:.95rem">Hover one to see who it was.</span>`,
  ];
  // the four real storefronts with the longest histories (deterministic), each address once: the game can hold
  // two tenants of the same storefront
  const shops = d3.groups(leaseData.rounds.filter((r) => r.past.length > 0), (r) => `${r.addr}|${r.city}`)
    .map(([, rs]) => d3.greatest(rs, (r) => r.past.length))
    .sort((a, b) => b.past.length - a.past.length || d3.ascending(a.addr, b.addr)).slice(0, 4);

  const rows = shops.map((r, i) => {
    const row = d3.select(host).append("div").attr("class", "street-row" + (i % 2 ? " flip" : ""));
    row.append("div").attr("class", "cap").html(CAPS[i]);
    const shop = row.append("div").attr("class", "shop");
    const reveal = drawShop(shop, r);
    shop.append("div").attr("class", "addr").text(`${r.addr}, ${r.city}, ${r.state}`);
    return { el: row.node(), reveal: () => { row.classed("lit", true); reveal(); } };
  });
  return rows;
}

function drawShop(sel, r) {
  const W = 320, H = 290, bx = 50, by = 152, bw = 220, bh = 132;
  const svg = sel.append("svg").attr("viewBox", [0, 0, W, H]).attr("width", "100%").attr("role", "img")
    .attr("aria-label", `Storefront at ${r.addr}, with ${r.past.length} earlier restaurants`);
  const trunc = (s, k) => (s.length > k ? s.slice(0, k - 1) + "…" : s);
  // a paper pop-up facade: the front sheet with a folded side panel behind it (the box's depth), a raised sign and
  // awning, a recessed window and door, all casting flat paper shadows; it stands on a folded base. Nothing rises
  // above the cornice, so the ghosts' labels always sit on clear sky.
  const SH = "rgba(10, 6, 24, .34)";
  // At night its window light (walk.js turns it on as the chef comes near; CSS shows it only at dusk): a soft halo
  // behind the whole building, centred on it so it is symmetric (its top stays below the cornice, so the ghosts'
  // labels keep clear sky), a pool of light on the pavement and a wash on the wall around the window. Light cream,
  // never orange. A closed shop goes dark once its ghosts rise.
  svg.append("ellipse").attr("class", "sf-light").attr("cx", bx + bw / 2 + 6).attr("cy", by + bh / 2 + 4)
    .attr("rx", bw / 2 + 44).attr("ry", bh / 2 + 12).attr("fill", "url(#pt-halo)");
  svg.append("polygon").attr("points", `${bx - 16},${by + bh} ${bx + bw + 16},${by + bh} ${bx + bw + 4},${by + bh + 9} ${bx - 4},${by + bh + 9}`)
    .attr("fill", "#cfc4ad");                                                      // folded base
  svg.append("ellipse").attr("class", "sf-light").attr("cx", bx + 76).attr("cy", by + bh + 1).attr("rx", 88).attr("ry", 5)
    .attr("fill", "url(#pt-pool)");                                                // the window's light on the pavement (inside the SVG)
  svg.append("polygon").attr("points", `${bx + bw},${by + 2} ${bx + bw + 13},${by - 6} ${bx + bw + 13},${by + bh - 9} ${bx + bw},${by + bh}`)
    .attr("fill", "#c9bea7");                                                      // side panel
  svg.append("rect").attr("x", bx + 5).attr("y", by + 5).attr("width", bw).attr("height", bh).attr("fill", SH);
  svg.append("rect").attr("x", bx).attr("y", by).attr("width", bw).attr("height", bh).attr("fill", "#efe9dd");
  svg.append("rect").attr("x", bx - 4).attr("y", by - 7).attr("width", bw + 12).attr("height", 12).attr("rx", 2).attr("fill", SH);
  svg.append("rect").attr("x", bx - 6).attr("y", by - 10).attr("width", bw + 12).attr("height", 12).attr("rx", 2).attr("fill", "#d9cfbb");
  svg.append("ellipse").attr("class", "sf-light").attr("cx", bx + 76).attr("cy", by + 101).attr("rx", 96).attr("ry", 40)
    .attr("fill", "url(#pt-wash)");                                                // the wash on the wall around the window
  // sign: a raised card
  svg.append("rect").attr("x", bx + 19).attr("y", by + 14).attr("width", bw - 32).attr("height", 30).attr("rx", 3).attr("fill", "rgba(58, 44, 30, .22)");
  svg.append("rect").attr("x", bx + 16).attr("y", by + 10).attr("width", bw - 32).attr("height", 30).attr("rx", 3)
    .attr("fill", "#fff").attr("stroke", "#d8cfbd");
  const sign = svg.append("text").attr("x", bx + bw / 2).attr("y", by + 30).attr("text-anchor", "middle")
    .attr("font-size", 13).attr("font-weight", 750).attr("fill", C.ink).text(trunc(r.name, 22));
  // awning stripes, popped out over a shadow
  const aw = svg.append("g");
  const scallops = d3.range(11).map((k) => { const x0 = bx + 6 + k * 19.0909; return `M${x0},${by + 62} q9.5,9 19.09,0`; }).join(" ");
  aw.append("rect").attr("x", bx + 6).attr("y", by + 52).attr("width", bw - 12).attr("height", 16).attr("fill", "rgba(58, 44, 30, .2)");
  aw.append("path").attr("d", scallops).attr("fill", "rgba(58, 44, 30, .2)").attr("transform", "translate(0,6)");
  d3.range(11).forEach((k) => aw.append("rect").attr("x", bx + 6 + k * 19.0909).attr("y", by + 48).attr("width", 19.0909)
    .attr("height", 14).attr("fill", k % 2 ? "#cfc6b2" : "#b5ab99"));
  aw.append("path").attr("d", scallops).attr("fill", "#b5ab99");
  // window + door, cut out of the facade (an inner shadow along the top and left edges of each hole)
  const hole = (x, y, w, h) => svg.append("path").attr("d", `M${x},${y}h${w}v3.5h${-(w - 3.5)}v${h - 3.5}h-3.5Z`).attr("fill", "rgba(40, 28, 20, .28)");
  const win = svg.append("rect").attr("class", "sf-win").attr("x", bx + 16).attr("y", by + 78).attr("width", 120).attr("height", 46).attr("rx", 2);   // fill: walk.css
  hole(bx + 16, by + 78, 120, 46);
  const winText = svg.append("text").attr("x", bx + 76).attr("y", by + 106).attr("text-anchor", "middle")
    .attr("font-size", 11).attr("font-weight", 800).attr("letter-spacing", "0.08em").attr("fill", "#fff").attr("opacity", 0).text("FOR LEASE");
  svg.append("rect").attr("x", bx + 150).attr("y", by + 78).attr("width", 52).attr("height", bh - 78).attr("rx", 1).attr("fill", "#8b8172");
  hole(bx + 150, by + 78, 52, bh - 78);
  svg.append("circle").attr("cx", bx + 192).attr("cy", by + 108).attr("r", 2.2).attr("fill", "#efe9dd");

  // ghosts: every past tenant, plus the current one if it closed too
  const ghosts = [...r.past.map((p) => ({ ...p })), ...(r.open ? [] : [{ name: r.name, first: r.first, last: r.last }])];
  const door = [bx + 176, by + 110];
  // more than three ghosts: stagger them on two levels so their labels have room
  const tiers = ghosts.length > 3;
  const gap = Math.min(96, (W - 30) / ghosts.length);
  const gx0 = W / 2 - (gap * (ghosts.length - 1)) / 2;
  const chars = Math.min(15, Math.floor(((tiers ? 2 : 1) * gap) / 7.2));
  const gl = svg.append("g");

  let done = false;
  return function reveal() {
    if (done) return;
    done = true;
    ghosts.forEach((d, i) => {
      const tx = gx0 + i * gap, ty = tiers && i % 2 ? 90 : 26;
      const g = gl.append("g").attr("class", "ghost-g")
        .attr("transform", `translate(${door[0]},${door[1]}) scale(0.3)`).attr("opacity", 0)
        .on("pointermove", (e) => showTip(e, `<b>${d.name}</b><br><span class="t-sub">${yr(d.first)} – closed ${yr(d.last)}</span>`))
        .on("pointerleave", hideTip);
      g.append("rect").attr("x", -14).attr("y", -14).attr("width", 28).attr("height", 30).attr("fill", "transparent");
      // a paper cut-out on a thread: it sways gently once it has risen (not under reduced motion)
      const len = tiers && i % 2 ? 11 : 14;
      const sway = g.append("g").attr("class", "sway").style("animation-delay", `${(-i * 0.83).toFixed(2)}s`);
      sway.append("rect").attr("x", -14).attr("y", -len).attr("width", 28).attr("height", 1).attr("fill", "transparent");
      sway.append("line").attr("class", "ghost-thread").attr("y1", -6.2).attr("y2", -len).attr("opacity", 0)
        .transition().delay(dur(1100 + i * 450)).duration(dur(500)).attr("opacity", 1);
      sway.append("path").attr("d", GHOST_PATH).attr("fill", "rgba(10, 6, 24, .42)").attr("transform", "translate(1.3,1.7)");
      drawGhost(sway);
      g.transition().delay(dur(250 + i * 450)).duration(dur(1100)).ease(d3.easeCubicOut)
        .attr("opacity", 1).attr("transform", `translate(${tx},${ty}) scale(2.2)`);
      gl.append("text").attr("x", tx).attr("y", ty + 30).attr("text-anchor", "middle").attr("font-size", 12)
        .style("fill", "var(--ink2)").attr("opacity", 0).text(trunc(d.name, chars))
        .transition().delay(dur(900 + i * 450)).duration(dur(400)).attr("opacity", 1);
      gl.append("text").attr("x", tx).attr("y", ty + 45).attr("text-anchor", "middle").attr("font-size", 11.5)
        .style("fill", "var(--muted)").attr("opacity", 0).text(`${yr(d.first)}–${String(yr(d.last)).slice(2)}`)
        .transition().delay(dur(900 + i * 450)).duration(dur(400)).attr("opacity", 1);
    });
    if (!r.open) {
      setTimeout(() => svg.classed("closed", true), dur(400));                      // the window greys out and its light goes off (walk.css)
      winText.transition().delay(dur(900)).duration(dur(400)).attr("opacity", 1);
      sign.transition().delay(dur(400)).duration(dur(700)).attr("fill", C.muted);
    }
  };
}
