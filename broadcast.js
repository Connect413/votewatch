// Broadcast screen: the whole of Dominica on one 16:9 screen, for TV and live streams.
// Voting day: who has turned out, per constituency, against the register, and when stations opened/closed.
// Count night: the map colours in as station counts arrive; projected when every station is counted, declared when official.
// Uses the same data calls as the National Watch, so the database decides who may see it.
(function () {
  const W = window, Q = (s) => document.querySelector(s);
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const f = (n) => (n == null ? "—" : Number(n).toLocaleString("en-US"));
  const TZ = () => (API.mode === "live" ? { timeZone: "America/Dominica" } : {}); // live: always Dominica time, wherever the viewer is
  const hm = (iso) => { if (!iso) return "—"; return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...TZ() }); };
  const hm12 = (iso) => { if (!iso) return ""; return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...TZ() }).toLowerCase(); };
  // dark text on light party colours (e.g. yellow), white text on dark ones
  function ink(hex) { const n = parseInt(String(hex || "#777777").slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? "#111111" : "#FFFFFF"; }
  function mix(hex, w, bg) { const n = parseInt(String(hex || "#777777").slice(1), 16), b0 = parseInt((bg || "#0E4A2F").slice(1), 16);
    const c = (sh) => Math.round(((n >> sh) & 255) * w + ((b0 >> sh) & 255) * (1 - w)); return `rgb(${c(16)},${c(8)},${c(0)})`; }
  let S = { mode: null, manual: false, prev: {}, queue: [], showing: false, majFor: null, ticks: [], miles: new Set(), timer: null };

  function stageHTML(label) {
    return `<div id="bcStage">
      <header class="bch"><div class="bcbrand"><div class="bclogo"><svg width="34" height="34" viewBox="0 0 40 40"><path d="M6 8 L20 34 L34 8" fill="none" stroke="#FCD116" stroke-width="6" stroke-linejoin="round"/><circle cx="20" cy="13" r="5" fill="#D41C30"/></svg></div>
        <div><b>VOTE WATCH DOMINICA</b><small id="bcSub">GENERAL ELECTION · 16 DECEMBER 2026</small></div></div>
        <div class="bclive">${label ? `<div class="bcpill bcmut">${e(label)}</div>` : ""}<div class="bcpill bcred"><i></i>LIVE</div><div class="bcclock"><span id="bcClk">--:--</span><small>DOMINICA TIME</small></div></div></header>
      <div class="bcflag"><i style="background:#FCD116"></i><i style="background:#111"></i><i style="background:#fff"></i><i style="background:#D41C30"></i></div>
      <section id="bcTop"></section>
      <div id="bcMap" class="bcpanel"><h3 id="bcMapH">MAP</h3><div id="bcMapIn"></div><div id="bcKey" class="bckey"></div></div>
      <div id="bcFeat" class="bcpanel"><h3 id="bcFeatH"></h3><div id="bcFeatIn" class="bcfeat"></div></div>
      <div id="bcGrid" class="bcpanel"><h3>EVERY CONSTITUENCY</h3><div id="bcTiles" class="bctiles"></div></div>
      <div class="bcdisc">INDEPENDENT AND UNOFFICIAL · COUNTS ONLY, NO NAMES OR BALLOTS · ONLY THE ELECTORAL OFFICE DECLARES RESULTS</div>
      <footer class="bcf"><div class="bctag">LATEST</div><div id="bcTick"></div></footer>
      <div id="bcBanner"><div class="k" id="bcBK"></div><div class="t"><b id="bcBT"></b><span id="bcBS"></span></div><div class="g" id="bcBG"></div></div>
      <div id="bcMaj"><div class="bg" id="bcMajBg"></div><div class="box" id="bcMajBox"><div class="a">MAJORITY REACHED</div><div class="b" id="bcMajT"></div><div class="c" id="bcMajS"></div></div></div>
      <div id="bcWait" class="hide"><div><b>Live coverage begins when the polls close</b><span id="bcWaitS"></span></div></div>
    </div>`;
  }
  function drawMapSVG() {
    const M = W.VW_MAP, [x, y, w, h] = M.viewBox;
    let s = `<svg viewBox="${x} ${y} ${w} ${h}"><path class="bccoast" d="${M.coast}" fill="#000" opacity=".35" transform="translate(4,6)"/>`;
    M.consts.forEach((c) => (s += `<path class="bccell" id="bcc-${c.code}" d="${c.d}" fill="#2F6B4E"/>`));
    s += `<path class="bccoast" d="${M.coast}" fill="none" stroke="#FCD116" stroke-width="2.6"/>`;
    M.consts.forEach((c) => (s += `<text class="bcml" id="bcl-${c.code}" x="${c.cx}" y="${c.cy + 5}" font-size="${c.code === "RCE" ? 11 : 15}">${c.code}</text>`));
    Q("#bcMapIn").innerHTML = s + `<g id="bcLift"></g></svg>`;
  }
  // ---------------------------------------------------------------- the map comes apart when a seat is declared
  // Only on an official declaration (every station's official count entered), never on an early lead.
  // One piece at a time: it lifts out of the island in the winner's colour, then settles back. When every seat is
  // declared, all 21 pieces spread apart and come back together as one Dominica.
  const animOn = () => { try { return localStorage.getItem("vw_bc_anim") !== "0"; } catch (x) { return true; } };
  function mapGeo(code) { const M = W.VW_MAP, [x, y, w, h] = M.viewBox, c = M.consts.find((k) => k.code === code);
    return c && { c, X0: x + w / 2, Y0: y + h * 0.48 }; }
  function liftCell(code, color, on) {
    const g = Q("#bcLift"), cell = Q("#bcc-" + code); if (!g || !cell) return;
    if (!on) { g.classList.remove("on"); cell.classList.remove("hole"); setTimeout(() => { if (!g.classList.contains("on")) g.innerHTML = ""; }, 950); return; }
    const o = mapGeo(code); if (!o) return; const { c, X0, Y0 } = o, dx = c.cx - X0, dy = c.cy - Y0, L = Math.hypot(dx, dy) || 1;
    g.innerHTML = `<path d="${c.d}" fill="${color}" stroke="#fff" stroke-width="3"/><text class="bcml" x="${c.cx}" y="${c.cy + 5}" font-size="${c.code === "RCE" ? 11 : 15}" fill="${ink(color)}">${c.code}</text>`;
    g.style.transformOrigin = `${c.cx}px ${c.cy}px`; g.style.setProperty("--lx", (dx / L) * 34 + "px"); g.style.setProperty("--ly", (dy / L) * 34 + "px");
    cell.classList.add("hole"); void g.getBBox(); requestAnimationFrame(() => g.classList.add("on"));
  }
  function spread(on) {
    const M = W.VW_MAP, [x, y, w, h] = M.viewBox, X0 = x + w / 2, Y0 = y + h * 0.48;
    M.consts.forEach((c, i) => { const k = on ? 0.22 : 0, t = `translate(${(c.cx - X0) * k}px, ${(c.cy - Y0) * k}px)`;
      [Q("#bcc-" + c.code), Q("#bcl-" + c.code)].forEach((el) => { if (!el) return; el.style.transitionDelay = on ? i * 40 + "ms" : (20 - i) * 30 + "ms"; el.style.transform = on ? t : ""; }); });
    $$("#bcMapIn .bccoast").forEach((el) => el.classList.toggle("gone", on));
  }
  function fit() { const wrap = Q("#bcWrap"), st = Q("#bcStage"); if (!wrap || !st) return;
    const fs = document.fullscreenElement === wrap, W0 = fs ? innerWidth : wrap.clientWidth, H0 = fs ? innerHeight : W0 * 9 / 16;
    const sc = Math.min(W0 / 1920, H0 / 1080); st.style.transform = `scale(${sc})`; wrap.style.height = fs ? "100vh" : 1080 * sc + "px";
    st.style.left = fs ? (innerWidth - 1920 * sc) / 2 + "px" : "0"; st.style.top = fs ? (innerHeight - 1080 * sc) / 2 + "px" : "0"; }
  function tick(html) { const t = API.now(); S.ticks.unshift(`${hm(t.toISOString())} · ${html}`); S.ticks = S.ticks.slice(0, 8);
    const h = S.ticks.map((x) => `<span>${x}</span>`).join(""); Q("#bcTick").innerHTML = h + h; }
  function runQueue() {
    if (S.showing || !S.queue.length || !Q("#bcBanner")) return; S.showing = true; const q = S.queue.shift();
    if ((q.lift || q.fin) && !animOn()) { S.showing = false; return runQueue(); }
    if (q.lift || q.fin) {
      const B = Q("#bcBanner"); B.classList.add("low"); B.style.background = q.color; B.style.color = ink(q.color); Q("#bcBK").textContent = q.k; Q("#bcBT").textContent = q.title; Q("#bcBS").textContent = q.sub;
      Q("#bcBG").textContent = q.tag || ""; Q("#bcBG").style.display = q.tag ? "" : "none";
      if (q.lift) liftCell(q.lift, q.color, true); else spread(true);
      setTimeout(() => B.classList.add("on"), 500);
      setTimeout(() => { if (q.lift) liftCell(q.lift, q.color, false); else spread(false); Q("#bcBanner")?.classList.remove("on");
        setTimeout(() => { Q("#bcBanner")?.classList.remove("low"); S.showing = false; runQueue(); }, q.fin ? 1600 : 1100); }, q.fin ? 7000 : 5200);
      return; }
    if (q.maj) { Q("#bcMajT").textContent = q.maj.name.toUpperCase(); Q("#bcMajS").textContent = `reaches ${q.maj.n} of 21 seats on station counts · projected to form the government`;
      Q("#bcMajBox").style.background = `linear-gradient(160deg, ${q.maj.color}, #000 140%)`;
      const bg = Q("#bcMajBg"); bg.innerHTML = "";
      for (let i = 0; i < 120; i++) { const d = document.createElement("i"); d.className = "bcconf"; d.style.left = Math.random() * 1920 + "px";
        d.style.background = [q.maj.color, "#FCD116", "#fff", "#006B3F"][i % 4]; d.style.animationDuration = 2.5 + Math.random() * 3 + "s"; d.style.animationDelay = Math.random() * 1.5 + "s"; bg.appendChild(d); }
      Q("#bcMaj").classList.add("on");
      setTimeout(() => { Q("#bcMaj")?.classList.remove("on"); setTimeout(() => { S.showing = false; runQueue(); }, 900); }, 7000); return; }
    Q("#bcBanner").style.background = q.color; Q("#bcBanner").style.color = ink(q.color); Q("#bcBK").textContent = q.k; Q("#bcBT").textContent = q.title; Q("#bcBS").textContent = q.sub; Q("#bcBG").textContent = q.tag || "";
    Q("#bcBG").style.display = q.tag ? "" : "none"; Q("#bcBanner").classList.add("on");
    setTimeout(() => { Q("#bcBanner")?.classList.remove("on"); setTimeout(() => { S.showing = false; runQueue(); }, 800); }, 3400);
  }
  function pop(code) { const c = Q("#bcc-" + code); if (!c) return; c.classList.remove("pop"); void c.getBBox(); c.classList.add("pop"); }

  // ---------------------------------------------------------------- voting day
  // the middle panel takes turns: (voting day) top constituencies ↔ hour by hour; (count night) the constituency ↔ its stations
  function paintFeat() {
    if (!Q("#bcFeatIn")) return;
    if (S.mode === "results") {
      const st = S.stRes, F = S.featR;
      if (S.rot && F && st && st.length) {
        const cs = F.cs, won = new Map(); let nc = 0;
        st.forEach((x) => { const w = stationWinner(x.votes, cs); if (!x.votes) nc++; else if (w && !w.tie) won.set(w.c.id, (won.get(w.c.id) || 0) + 1); });
        const nm = (x) => { const a = String(x.station_name || "").split(" · ")[0], r = (String(x.station_name).match(/surnames ([A-Z]-[A-Z])/) || [])[1]; return a + (r && r !== "A-Z" ? ` (${r})` : ""); };
        const rows = st.slice().sort((a, b) => (b.received_at || "").localeCompare(a.received_at || "") || a.official_code.localeCompare(b.official_code));
        const shown = rows.slice(0, 8);
        Q("#bcFeatH").textContent = "STATION BY STATION · " + String(F.r.name).toUpperCase();
        Q("#bcFeatIn").innerHTML = `<div class="bcwon">STATIONS WON ${cs.filter((c) => won.get(c.id)).map((c) => `<span><i style="background:${e(c.color)}"></i>${e(candShort(c))} <b>${won.get(c.id)}</b></span>`).join("") || "<span>none yet</span>"}${nc ? `<span class="mut">${nc} still counting</span>` : ""}</div>` +
          shown.map((x) => { const w = stationWinner(x.votes, cs);
            return `<div class="bcst"><div class="sc">${e(String(x.official_code).replace(/^OLD-/, ""))}</div><div class="sn">${e(nm(x))}</div>${!x.votes ? `<div class="sw mut">NOT COUNTED</div>` : w && !w.tie ? `<div class="sw" style="background:${e(w.c.color)};color:${ink(w.c.color)}">${e(candShort(w.c))}<small>+${f(w.margin)}</small></div>` : `<div class="sw mut">TIE</div>`}</div>`; }).join("") +
          (rows.length > shown.length ? `<div class="bcmore">+ ${rows.length - shown.length} more stations · the seat goes to the most votes across all stations</div>` : `<div class="bcmore">The seat goes to the most votes across all stations</div>`);
      } else { Q("#bcFeatH").textContent = S.resH || ""; Q("#bcFeatIn").innerHTML = S.resHTML || ""; }
      return;
    }
    if (S.pin) { // the operator chose a constituency: its turnout and its own hour-by-hour
      const r = (S.sumRows || []).find((x) => x.code === S.pin); if (!r) return;
      const o = (S.byC || {})[r.constituency_id] || { n: 0, open: 0, closed: 0 }, p = r.electors_listed ? r.voted / r.electors_listed : 0;
      const hrs = S.pinHrs || [], sm = hrs.length >= 2 ? hourSummary(hrs) : null;
      Q("#bcFeatH").textContent = String(r.name).toUpperCase() + " · TURNOUT";
      Q("#bcFeatIn").innerHTML = `<div class="bchl">HAVE VOTED<b class="num">${r.electors_listed ? (p * 100).toFixed(1) + "%" : f(r.voted)}</b><span class="num">${f(r.voted)} of ${f(r.electors_listed)} registered</span></div>` +
        `<div class="bcmore" style="margin:4px 0 8px">${o.n ? `${o.open - o.closed} of ${o.n} stations open · ${o.closed} closed` : ""}${sm && sm.busy ? ` · busiest hour ${e(hourRange(sm.busy.h))} (${f(sm.busy.n)})` : ""}</div>` +
        (sm ? `<div class="bchours">${hourBars(hrs, { w: 520, h: 250, fs: 15, c: "#4FA37A", hi: "#FCD116", t: "#FFFFFF", t2: "#CFE3D7" })}</div>` : `<div class="bcempty">The hour-by-hour chart appears after the first two hours.</div>`);
      return;
    }
    const hrs = S.hrs || [];
    if (S.rot && hrs.length >= 2) {
      const sm = hourSummary(hrs);
      Q("#bcFeatH").textContent = "VOTERS HOUR BY HOUR · ALL OF DOMINICA";
      Q("#bcFeatIn").innerHTML = `<div class="bchl">BUSIEST HOUR${sm.busy.now ? " SO FAR" : ""}<b>${e(hourRange(sm.busy.h)).toUpperCase()}</b><span class="num">${f(sm.busy.n)} voters</span></div>` +
        `<div class="bchours">${hourBars(hrs, { w: 520, h: 300, fs: 15, c: "#4FA37A", hi: "#FCD116", t: "#FFFFFF", t2: "#CFE3D7" })}</div>` +
        (sm.quiet ? `<div class="bcmore">Quietest hour: ${e(hourRange(sm.quiet.h))} · ${f(sm.quiet.n)} voters</div>` : "");
    } else { Q("#bcFeatH").textContent = S.rankH || ""; Q("#bcFeatIn").innerHTML = S.rankHTML || ""; }
  }

  async function paintTurnout(sum, times, tl) {
    const cs = sum.map((r) => ({ ...r, p: r.electors_listed ? r.voted / r.electors_listed : 0 }));
    const V = cs.reduce((a, r) => a + +r.voted, 0), E = cs.reduce((a, r) => a + +r.electors_listed, 0), P = E ? V / E : 0;
    const byC = {}; S.sumRows = cs; S.byC = byC; times.forEach((t) => { const o = (byC[t.constituency_id] = byC[t.constituency_id] || { n: 0, open: 0, closed: 0, first: null }); o.n++;
      if (t.opened_at) { o.open++; if (!o.first || t.opened_at < o.first) o.first = t.opened_at; } if (t.closed_at) o.closed++; });
    const nOpen = times.filter((t) => t.opened_at && !t.closed_at).length, nClosed = times.filter((t) => t.closed_at).length, nAll = times.length;
    const first = times.map((t) => t.opened_at).filter(Boolean).sort()[0];
    const close = SETTINGS?.poll_close ? new Date(SETTINGS.poll_close) : null, mins = close ? Math.round((close - API.now()) / 60000) : null;
    Q("#bcTop").innerHTML = `<div class="bcturn"><div class="big num">${f(V)}</div><div class="lbl">HAVE VOTED<span>${E ? (P * 100).toFixed(1) + "% of " + f(E) + " registered voters" : "register not loaded yet"}</span></div>
      <div class="st">${nAll ? `<b class="num">${nOpen}</b> stations open · <b class="num">${nClosed}</b> closed · ${nAll} in all` : ""}${first ? `<br>First station opened ${hm12(first)}` : ""}${mins !== null ? `<br>${mins > 0 ? `Polls close in <b>${Math.floor(mins / 60)}h ${mins % 60}m</b>` : "<b>Polls have closed</b>"}` : ""}</div></div>
      <div class="bcbar"><div class="seg" style="width:${Math.min(100, P * 100)}%;background:#FCD116"></div>${[25, 50, 75].map((m) => `<div class="tickm" style="left:${m}%"><span>${m}%</span></div>`).join("")}</div>`;
    [25, 50, 60, 70].forEach((m) => { if (P * 100 >= m && !S.miles.has(m)) { S.miles.add(m); if (S.ready) tick(`Turnout passes <b>${m}%</b> across Dominica`); } });
    Q("#bcMapH").textContent = "TURNOUT · % OF REGISTERED VOTERS WHO HAVE VOTED";
    const ps = cs.filter((r) => r.voted && r.electors_listed).map((r) => r.p), lo = ps.length ? Math.min(...ps) : 0, hi = ps.length ? Math.max(...ps) : 1;
    const wOf = (p) => 0.15 + 0.85 * (hi - lo > 0.005 ? (p - lo) / (hi - lo) : 1);
    Q("#bcKey").innerHTML = ps.length ? `<span>${(lo * 100).toFixed(0)}%</span><span class="ramp"></span><span>${(hi * 100).toFixed(0)}% · brightest = highest turnout</span>` : "";
    cs.forEach((r) => { const cell = Q("#bcc-" + r.code), lab = Q("#bcl-" + r.code); if (!cell) return;
      cell.setAttribute("fill", r.voted ? mix("#FCD116", wOf(r.p)) : "#2F6B4E"); cell.classList.remove("decl");
      lab.textContent = r.voted && r.code !== "RCE" ? Math.round(r.p * 100) + "%" : r.code; lab.setAttribute("fill", r.voted && wOf(r.p) > 0.55 ? "#022E1B" : "#fff"); lab.style.stroke = r.voted && wOf(r.p) > 0.55 ? "none" : "";
      const o = byC[r.constituency_id]; const prev = S.prev["o" + r.code] || 0;
      if (S.ready && o && o.open === o.n && prev < o.n) tick(`All polling stations open in <b>${e(r.name)}</b>`);
      if (o) S.prev["o" + r.code] = o.open; });
    const top = cs.filter((r) => r.electors_listed).sort((a, b) => b.p - a.p).slice(0, 7);
    S.rankH = "WHICH CONSTITUENCY IS VOTING THE MOST?";
    S.rankHTML = top.map((r, i) => `<div class="bcrank"><div class="pos">${i + 1}</div><div class="nm">${e(r.name)}<div class="track"><i style="width:${Math.min(100, r.p * 100 / 0.8)}%"></i></div></div><div class="v num">${(r.p * 100).toFixed(1)}%<small>${f(r.voted)}</small></div></div>`).join("")
      || `<div class="bcempty">Turnout figures appear here as soon as stations report.</div>`;
    S.hrs = hourlyFrom(tl || []);
    const sm = hourSummary(S.hrs), key = sm.busy ? sm.busy.h + ":" + sm.busy.n : "";
    if (S.ready && sm.busy && !sm.busy.now && S.prev.busy !== sm.busy.h && S.hrs.filter((x) => !x.now).length >= 2) tick(`Busiest hour so far: <b>${hourRange(sm.busy.h)}</b>, ${f(sm.busy.n)} voters`);
    if (sm.busy && !sm.busy.now) S.prev.busy = sm.busy.h;
    paintFeat();
    Q("#bcTiles").innerHTML = cs.map((r) => { const o = byC[r.constituency_id];
      const st = !o ? "" : o.closed === o.n && o.n ? "ALL CLOSED" : o.open === o.n && o.n ? "ALL OPEN" : o.open ? `${o.open}/${o.n} OPEN` : "NOT OPEN YET";
      return `<div class="bctile" style="--c:${r.voted ? mix("#FCD116", wOf(r.p)) : "#2F6B4E"}"><div class="tn">${e(r.name)}</div>
        <div class="ts"><span>${st}${o?.first ? " · " + hm12(o.first) : ""}</span><b>${r.electors_listed ? (r.p * 100).toFixed(1) + "%" : ""}</b></div><div class="ts"><span class="num">${f(r.voted)} / ${f(r.electors_listed)}</span></div></div>`; }).join("");
  }

  // ---------------------------------------------------------------- count night
  function paintResults(rows, plist) {
    const pname = (c) => (plist || []).find((p) => p.id === c.party_id)?.name;
    const keyOf = (c) => c.party_id || "ind"; // every independent counted together as "Independents" (not a party)
    const parties = {}, ord = [];
    const S2 = rows.map((r) => { const cs = r.candidates || [], unop = cs.length === 1, sum = cs.reduce((a, c) => a + +c.votes, 0), L = sum || unop ? cs[0] : null;
      const st = unop ? "decl" : !r.stations_counted ? "none" : r.stations_counted < r.stations_total ? "counting" : r.stations_total && r.stations_official >= r.stations_total ? "decl" : "proj";
      const tie = L && cs[1] && +cs[1].votes === +L.votes;
      if (L && !tie) { const k = keyOf(L); if (!parties[k]) { parties[k] = { name: L.party_id ? pname(L) || L.party : "Independents", short: L.party_id ? L.party : "IND", color: L.party_id ? L.color : "#A6ACB5", ind: !L.party_id, d: 0, pr: 0, lead: 0 }; ord.push(k); } }
      return { r, cs, sum, unop, L: tie ? null : L, st, margin: unop ? 1 : sum && L ? (L.votes - (cs[1]?.votes || 0)) / sum : 0 }; });
    S2.forEach((x) => { if (!x.L) return; const p = parties[keyOf(x.L)]; if (x.st === "decl") p.d++; else if (x.st === "proj") p.pr++; else p.lead++; });
    ord.sort((a, b) => (parties[a].ind ? 1 : 0) - (parties[b].ind ? 1 : 0) || parties[b].d + parties[b].pr - (parties[a].d + parties[a].pr) || parties[b].lead - parties[a].lead);
    const called = S2.filter((x) => x.st === "proj" || x.st === "decl").length, stDone = rows.reduce((a, r) => a + r.stations_counted, 0), stAll = rows.reduce((a, r) => a + r.stations_total, 0);
    Q("#bcTop").innerHTML = `<div class="bcrace">${ord.slice(0, 4).map((k) => { const p = parties[k]; return `<div class="pc"><div class="sw" style="background:${p.color}"></div><div class="n num">${p.d + p.pr}</div><div class="l">${e(p.name).toUpperCase()}<span>seats won · leading in ${p.lead}</span></div></div>`; }).join("") || '<div class="pc"><div class="l">WAITING FOR THE FIRST STATION COUNTS</div></div>'}
      <div class="tot">${called === 21 && !ord.some((k) => !parties[k].ind && parties[k].d + parties[k].pr >= 11) ? `CONSTITUENCIES CALLED <b class="num">21 / 21</b><br><b class="nomaj">NO PARTY HAS 11 SEATS</b>` : `STATIONS COUNTED <b class="num">${stDone} / ${stAll}</b><br>CONSTITUENCIES CALLED <b class="num">${called} / 21</b>`}</div></div>
      <div class="bcbar">${ord.map((k) => { const p = parties[k]; return `<div class="seg" style="width:${p.d / 21 * 100}%;background:${p.color}"></div><div class="seg proj" style="width:${p.pr / 21 * 100}%;background-color:${p.color}"></div>`; }).join("")}<div class="magic"><span>11 SEATS TO FORM THE GOVERNMENT</span></div></div>`;
    Q("#bcMapH").textContent = "RESULTS MAP · 21 CONSTITUENCIES";
    Q("#bcKey").innerHTML = `<span>▢ light = leading</span><span>■ solid = all stations counted</span><span>■ white edge = declared</span>`;
    let feat = S.pin || S.feat;
    S2.forEach((x) => { const code = x.r.code, cell = Q("#bcc-" + code), lab = Q("#bcl-" + code); if (!cell) return;
      const col = x.L?.color; cell.setAttribute("fill", !col ? "#2F6B4E" : x.st === "counting" ? mix(col, 0.32 + 0.4 * Math.min(1, x.margin / 0.25)) : col);
      cell.classList.toggle("decl", x.st === "decl"); lab.textContent = code; lab.setAttribute("fill", col && x.st !== "counting" ? ink(col) : "#fff");
      const was = S.prev[code];
      if (S.ready && was !== x.st) {
        if (x.st === "counting" && (!was || was === "none")) { tick(`First station count in from <b>${e(x.r.name)}</b>${x.L ? `: ${e(x.L.party)} ahead` : ""}`); feat = feat || code; }
        if (x.st === "proj" && x.L) { if (!S.pin) feat = code; pop(code); tick(`<b>${e(x.r.name)}</b>: ${e(x.L.party_id ? x.L.party : x.L.name)} wins on station counts · all ${x.r.stations_total} counted`);
          S.queue.push({ k: "PROJECTED", color: x.L.color, title: x.r.name.toUpperCase(), sub: `${x.L.name} (${x.L.party}) wins · ${(x.margin * 100).toFixed(1)}% ahead with all ${x.r.stations_total} stations counted`, tag: x.L.party }); }
        if (x.st === "decl" && x.L) { tick(`Official count entered for every station in <b>${e(x.r.name)}</b>: ${e(x.L.party)} ✓`);
          if (!S.pin) feat = code;
          if (animOn()) S.queue.push({ lift: code, k: "DECLARED", color: x.L.color, title: x.r.name.toUpperCase(),
            sub: `${x.L.name} (${x.L.party_id ? x.L.party : "Independent"}) wins · ${(x.margin * 100).toFixed(1)}% ahead · official count, every station`, tag: x.L.party_id ? x.L.party : "IND" });
          else pop(code); }
      }
      S.prev[code] = x.st; });
    if (S.ready && !S.finDone && S2.length && S2.every((x) => x.st === "decl" && x.L)) { S.finDone = true;
      const tl = ord.map((k) => `${parties[k].short || parties[k].name} ${parties[k].d}`).join(" · "), maj = ord.find((k) => !parties[k].ind && parties[k].d >= 11);
      S.queue.push({ fin: true, k: "FINAL", color: maj ? parties[maj].color : "#2B3A33", title: "ALL 21 SEATS DECLARED", sub: tl + (maj ? "" : " · No party has reached 11 seats"), tag: "" });
      tick(`All 21 seats declared: ${e(tl)}`); }
    if (S.ready) ord.forEach((k) => { const p = parties[k]; if (!p.ind && p.d + p.pr >= 11 && S.majFor !== k) { S.majFor = k; S.queue.push({ maj: { name: p.name, n: p.d + p.pr, color: p.color } }); tick(`<b>${e(p.name)}</b> passes 11 seats: projected to form the government`); } });
    runQueue();
    if (!feat) { const c = S2.filter((x) => x.st !== "none").sort((a, b) => b.r.stations_counted / b.r.stations_total - a.r.stations_counted / a.r.stations_total)[0]; feat = c?.r.code; }
    S.feat = feat; S.sumRows = rows; const F = S2.find((x) => x.r.code === feat);
    S.featR = F || null;
    if (!F) { S.resH = "POLLS HAVE CLOSED"; S.resHTML = `<div class="bcempty">Every polling station counts its ballots. The totals appear here, live, as each one comes in.</div>`; }
    else { const col = F.L?.color || "#2F6B4E", win = F.st === "proj" || F.st === "decl";
      S.resH = win ? "JUST CALLED" : "LATEST COUNT";
      S.resHTML = `<div class="fhead" style="background:${win ? col : mix(col, 0.5)};color:${win ? ink(col) : "#fff"}"><div class="st">${F.st === "decl" ? "OFFICIAL COUNT ENTERED FOR EVERY STATION" : win ? "PROJECTED WINNER · ALL STATIONS COUNTED" : "COUNTING"}</div><div class="nm">${e(F.r.name)}</div>
        <div class="sub">${F.L ? (win ? `${e(F.L.name)} (${e(F.L.party)}) wins` : `${e(F.L.party)} leads by ${f(F.L.votes - (F.cs[1]?.votes || 0))} votes`) : "Level"}</div></div>` +
        F.cs.map((c, i) => `<div class="cand ${win && i === 0 ? "win" : ""}"><div class="who">${e(c.name)}<span>${e(c.party)}</span></div><div class="v num">${f(c.votes)}<small>${F.sum ? (c.votes / F.sum * 100).toFixed(1) : 0}%</small></div><div class="track"><i style="width:${F.sum ? c.votes / F.sum * 100 : 0}%;background:${c.color}"></i></div></div>`).join("") +
        `<div class="fmeta"><div>STATIONS COUNTED<b class="num">${F.r.stations_counted} / ${F.r.stations_total}</b></div><div>BALLOTS COUNTED<b class="num">${f(F.r.ballots)}</b></div><div>REJECTED<b class="num">${f(F.r.rejected)}</b></div></div>`; }
    paintFeat();
    Q("#bcTiles").innerHTML = S2.map((x) => { const col = x.L?.color || "#2F6B4E";
      const lab = x.st === "none" ? "NOT COUNTED" : x.st === "counting" ? `${e(x.L?.party || "LEVEL")} LEADS · ${x.r.stations_counted}/${x.r.stations_total}` : x.st === "proj" ? `<b>${e(x.L?.party)}</b> · PROJECTED` : `<b>${e(x.L?.party)}</b> · OFFICIAL ✓`;
      return `<div class="bctile ${x.st}" style="--c:${col};${x.st === "proj" || x.st === "decl" ? `background:${mix(col, 0.55)}` : ""}"><div class="tn">${e(x.r.name)}</div><div class="ts"><span>${lab}</span><b>${x.sum ? (x.margin * 100).toFixed(1) + "%" : ""}</b></div></div>`; }).join("");
  }

  // count night: the featured constituency's stations; a ticker line as each station's count comes in
  async function stations() {
    const F = S.featR; if (!F) { S.stRes = null; return; }
    const cid = F.r.constituency_id, st = await API.nationalStationResults(cid).catch(() => null); if (!st || !Q("#bcStage")) return;
    const seen = (S.stSeen = S.stSeen || {}), first = !seen["c" + cid]; seen["c" + cid] = true;
    st.forEach((x) => { if (!x.votes) return; const k = x.station_id + "@" + x.received_at; if (seen[k]) return; seen[k] = true;
      if (!first && S.ready) { const w = stationWinner(x.votes, F.cs), nm = String(x.station_name || "").split(" · ")[0];
        tick(`<b>${e(nm)}</b> (${e(F.r.name)}) counted: ${w && !w.tie ? `${e(candShort(w.c))} wins the station by ${f(w.margin)}` : "a tie at this station"}`); } });
    S.stRes = st; paintFeat();
  }

  async function load() {
    if (!Q("#bcStage")) return;
    Q("#bcClk").textContent = hm(API.now().toISOString());
    try { SETTINGS = await API.appSettings(); } catch (x) {}
    const closed = SETTINGS?.polls_closed, media = SETTINGS?.media;
    if (!SETTINGS?.national) { Q("#bcWait").classList.remove("hide");
      Q("#bcWaitS").textContent = media && !media.live ? `Your package shows the results from ${hm12(SETTINGS.poll_close)}, when the polls close.` : "This screen is not available on your login.";
      return; }
    Q("#bcWait").classList.add("hide");
    if (!S.manual) S.mode = closed ? "results" : "turnout";
    $$("#bcCtl [data-m]").forEach((b) => b.classList.toggle("on", b.dataset.m === S.mode));
    if (S.mode !== S.drawn) { S.drawn = S.mode; S.prev = {}; S.ready = false; S.feat = null; S.queue = []; S.stRes = null; S.featR = null; S.stSeen = {}; S.hrs = []; S.finDone = false; }
    if (S.mode === "results") { const [res, pl] = await Promise.all([API.nationalResults(), API.parties().catch(() => [])]); paintResults(res, pl); await stations(); }
    else { const pc = S.pin && (S.sumRows || []).find((x) => x.code === S.pin);
      const [sum, times, tl, ph] = await Promise.all([API.nationalSummary(), API.stationTimes(null), API.nationalTimeline().catch(() => []),
        pc ? API.turnoutTimeline(pc.constituency_id).catch(() => []) : null]);
      S.pinHrs = ph ? hourlyFrom(ph) : []; await paintTurnout(sum, times, tl); }
    markPin();
    if (!S.ready) { S.ready = true; tick(S.mode === "results" ? "Polls closed. Station counts appear here as they come in" : "Polling stations are open across Dominica"); }
  }

  // ---------------------------------------------------------------- live steering by the operator
  // Click a constituency on the map, or use the keys: ← → next/previous, N whole island, A automatic, T voting day, R count night.
  // Returns to automatic by itself after the chosen quiet time. The PINNED marker is in the control bar, never on the stage.
  function markPin() {
    $$("#bcMapIn .bccell").forEach((c) => c.classList.toggle("pin", !!S.pin && c.id === "bcc-" + S.pin));
    const m = Q("#bcPin"); if (!m) return;
    const r = (S.sumRows || []).find((x) => x.code === S.pin);
    m.innerHTML = S.pin ? `<span class="pill p-flag">📌 PINNED: ${e(r?.name || S.pin)}</span>` : `<span class="pill p-ok">AUTOMATIC</span>`;
    const sel = Q("#bcPick"); if (sel) sel.value = S.pin || "";
  }
  function pin(code) {
    S.pin = code || null; S.pinAt = Date.now(); if (S.pin) S.feat = S.pin; else if (S.mode === "results") S.feat = null;
    S.rot = false; markPin(); paintFeat(); load();
  }
  function step(d) {
    const rows = (S.sumRows || []).slice().sort((a, b) => String(a.name).localeCompare(b.name)); if (!rows.length) return;
    const i = rows.findIndex((x) => x.code === S.pin), n = rows.length;
    pin(rows[i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n].code);
  }
  function onKey(ev) {
    if (!Q("#bcStage")) { document.removeEventListener("keydown", onKey); return; }
    const t = ev.target; if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key.toLowerCase(), sw = ME.role !== "media";
    if (k === "arrowright") step(1); else if (k === "arrowleft") step(-1);
    else if (k === "n") pin(null);
    else if (k === "a") { S.manual = false; pin(null); }
    else if (k === "t" && sw) { S.manual = true; S.mode = "turnout"; pin(S.pin); }
    else if (k === "r" && sw) { S.manual = true; S.mode = "results"; pin(S.pin); }
    else return;
    ev.preventDefault();
  }

  W.viewBroadcast = async function () {
    const label = [SETTINGS?.media ? "ON " + String(SETTINGS.media.outlet).toUpperCase() : "", API.mode === "demo" ? "DEMO · MADE-UP DATA" : ""].filter(Boolean).join(" · ");
    const canSwitch = ME.role !== "media";
    $("#main").innerHTML = `<div class="row noprint" id="bcCtl" style="margin-bottom:10px">
        ${canSwitch ? `<div class="seg"><button data-m="turnout">🗳 Voting day</button><button data-m="results">📊 Count night</button></div><button class="btn sm ghost" data-m="auto">Automatic</button>` : ""}
        <button class="btn sm" id="bcFs">⛶ Full screen</button>
        <select class="inp" id="bcPick" style="width:auto;padding:4px 8px"><option value="">Whole island</option>${CONSTS.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${e(c.code)}">${e(c.name)}</option>`).join("")}</select>
        <span id="bcPin"></span>
        <label class="small"><input type="checkbox" id="bcAnim"> Map comes apart when a seat is declared</label>
        <label class="small">Back to automatic after <select class="inp" id="bcBack" style="width:auto;padding:4px 8px"><option value="3">3 min</option><option value="10">10 min</option><option value="0">never</option></select></label>
        <span class="small muted">${API.mode === "demo" ? "Press Esc to leave full screen." : "Full screen, then stream this window with OBS Studio or StreamYard to Facebook, YouTube or TikTok. Press Esc to leave full screen."}</span>
        <span class="small muted" style="flex-basis:100%">Steer it live: click a constituency on the map · <b>← →</b> next / previous · <b>N</b> whole island · <b>A</b> automatic${ME.role !== "media" ? " · <b>T</b> voting day · <b>R</b> count night" : ""}. Keys work in full screen too; the PINNED marker shows only here, never on air.</span></div>
      <div id="bcWrap">${stageHTML(label)}</div>`;
    addWatermark(Q("#bcWrap"));
    drawMapSVG(); S = { ...S, prev: {}, queue: [], showing: false, ticks: [], ready: false, drawn: null, feat: null, pin: null, pinHrs: [] };
    Q("#bcMapIn").onclick = (ev) => { const c = ev.target.closest(".bccell"); if (!c) return; const code = c.id.slice(4); pin(S.pin === code ? null : code); };
    Q("#bcPick").onchange = (ev) => pin(ev.target.value || null);
    try { Q("#bcBack").value = localStorage.getItem("vw_bc_back") || "3"; } catch (x) {}
    Q("#bcAnim").checked = animOn(); Q("#bcAnim").onchange = (ev) => { try { localStorage.setItem("vw_bc_anim", ev.target.checked ? "1" : "0"); } catch (x) {} };
    Q("#bcBack").onchange = (ev) => { try { localStorage.setItem("vw_bc_back", ev.target.value); } catch (x) {} };
    document.removeEventListener("keydown", onKey); document.addEventListener("keydown", onKey);
    clearInterval(S.backT); S.backT = setInterval(() => { if (!Q("#bcStage")) return clearInterval(S.backT);
      const mins = +(Q("#bcBack")?.value || 3); if (S.pin && mins && Date.now() - S.pinAt > mins * 60000) pin(null); }, 5000);
    markPin();
    $$("#bcCtl [data-m]").forEach((b) => (b.onclick = () => { if (b.dataset.m === "auto") { S.manual = false; S.pin = null; } else { S.manual = true; S.mode = b.dataset.m; } markPin(); load(); }));
    Q("#bcFs").onclick = () => { const w = Q("#bcWrap"); (w.requestFullscreen ? w.requestFullscreen() : Promise.reject()).catch(() => toast("Full screen is not available here.", true)); };
    document.onfullscreenchange = fit; W.onresize = fit; fit();
    clearInterval(S.timer); S.timer = setInterval(() => { if (!Q("#bcStage")) return clearInterval(S.timer); Q("#bcClk").textContent = hm(API.now().toISOString()); }, 1000);
    clearInterval(S.rotT); S.rot = false; S.rotT = setInterval(() => { if (!Q("#bcStage")) return clearInterval(S.rotT); S.rot = !S.rot; paintFeat(); }, 12000);
    REFRESH = load; await load();
  };
})();
