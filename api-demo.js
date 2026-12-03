// Demo data layer: same functions as api-live.js, but in memory with SYNTHETIC data and a simulated clock.
// Used when no Supabase keys are configured, or when the address ends with ?demo
(function () {
  if (window.VW_API) return; // live mode configured
  const MAP = window.VW_MAP;
  let seed = 1216;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "d-" + Math.random().toString(16).slice(2));
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const OPEN = 7 * 60, CLOSE = 17 * 60;
  const END = CLOSE + 330; // simulation runs to 22:30 so the evening count and declarations can be shown
  let simMin = OPEN, speed = 1, playing = true;
  const T = (m) => new Date(day.getTime() + m * 60000).toISOString();
  const nowIso = () => T(simMin);

  const parties = [
    { id: "pA", name: "Sample Party One (demo)", short_name: "SP1", color: "#8E44EC", share_counts: false, share_incidents: false },
    { id: "pB", name: "Sample Party Two (demo)", short_name: "SP2", color: "#8B5A2B", share_counts: false, share_incidents: false },
    { id: "pC", name: "Sample Party Three (demo)", short_name: "SP3", color: "#D9C29B", share_counts: false, share_incidents: false },
  ];
  const constituencies = MAP.consts.map((c, i) => ({ id: i + 1, code: c.code, name: c.name }));
  const stations = [];
  constituencies.forEach((c) => {
    const n = 3 + Math.floor(rnd() * 5), nd = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) stations.push({ id: c.code + "-" + (i + 1), official_code: "DEMO-" + c.code + "-" + String(i + 1).padStart(2, "0"),
      name: "Demo station " + (i + 1), district: "Demo district " + String.fromCharCode(65 + (i % nd)), constituency_id: c.id,
      electors_listed: 300 + Math.floor(rnd() * 600) });
  });
  const stById = Object.fromEntries(stations.map((s) => [s.id, s]));
  const cOf = (sid) => stById[sid].constituency_id;
  const lean = {}; constituencies.forEach((c) => (lean[c.id] = 0.25 + rnd() * 0.5)); // synthetic Party One share of the two-party vote
  // made-up contests, deliberately NOT the real 2026 pattern: Parties One and Two everywhere, Party Three in four seats, independents in four
  const indep = {}; constituencies.forEach((c) => (indep[c.id] = ["CLH", "WES", "STJ", "VCA"].includes(c.code) ? 0.08 + rnd() * 0.12 : 0)); // synthetic independent share
  const third = {}; constituencies.forEach((c) => (third[c.id] = ["PSM", "MAR", "LPL", "RVA"].includes(c.code) ? 0.10 + rnd() * 0.15 : 0)); // synthetic Party Three share
  const shareOf = (p, cid) => p === "pC" ? third[cid] : (p === "pA" ? lean[cid] : 1 - lean[cid]) * (1 - indep[cid] - third[cid]);
  const sim = {}; stations.forEach((s) => (sim[s.id] = { rate: 0.5 + rnd() * 0.28, next: { pA: OPEN + 10 + rnd() * 50, pB: OPEN + 10 + rnd() * 50, cnt: OPEN + 5 + rnd() * 15 },
    every: 30 + rnd() * 35, cntEvery: 8 + rnd() * 8, last: 0, coveredBy: rnd() < 0.85 ? ["pA", "pB"] : [rnd() < 0.5 ? "pA" : "pB"],
    counter: (rnd(), true), /* every station has a presiding officer / poll clerk reporting */ miss: { pA: 0.955 + rnd() * 0.04, pB: 0.955 + rnd() * 0.04 }, recog: { pA: 0.78 + rnd() * 0.3, pB: 0.78 + rnd() * 0.3 },
    resultAt: CLOSE + 35 + rnd() * 190 }));
  const trueVoted = (s, t) => { const x = Math.max(0, Math.min(1, (Math.min(t, CLOSE) - OPEN) / (CLOSE - OPEN))); return Math.round(s.electors_listed * sim[s.id].rate * (1 - Math.pow(1 - x, 1.7))); };

  const people = [
    { id: "u-rep", full_name: "Party agent · our supporters, one station (Party One)", role: "rep", party_id: "pA", station: "RNO-1", email: "rep@demo" },
    { id: "u-cnt", full_name: "Presiding officer / poll clerk · one station", role: "counter", party_id: null, station: "RNO-2", email: "counter@demo" },
    { id: "u-watch", full_name: "Constituency room · Roseau North (Party One)", role: "watch", party_id: "pA", constituency: 15, email: "watch@demo" },
    { id: "u-hq", full_name: "Party leader · all of Dominica (Party One)", role: "hq", party_id: "pA", email: "hq@demo" },
    { id: "u-adminA", full_name: "Party office · team & invites (Party One)", role: "party_admin", party_id: "pA", email: "admin@demo" },
    { id: "u-adminB", full_name: "Party office (Party Two) · cannot see Party One", role: "party_admin", party_id: "pB", email: "adminb@demo" },
    { id: "u-ec", full_name: "Electoral Commission office · presiding officers, counts, incidents", role: "commission", party_id: null, email: "ec@demo" },
    { id: "u-sys", full_name: "System administrator · everything the Commission sees, plus accounts", role: "sys_admin", party_id: null, email: "sys@demo" },
    { id: "u-media", full_name: "Demo News Desk (DBS Radio)", role: "media", party_id: null, email: "media@demo" },
  ];
  const MEDIA = [{ user_id: "u-media", outlet: "DBS Radio (demo)", live: true }];
  // station opening and closing (synthetic): most open on time, a few late
  stations.forEach((s) => { const z = sim[s.id]; z.openAt = OPEN - 3 + Math.random() * 12 + (Math.random() < 0.1 ? 20 + Math.random() * 25 : 0);
    z.closeAt = CLOSE + Math.random() * 20 + (Math.random() < 0.08 ? 25 : 0); z.officialAt = z.resultAt + 20 + Math.random() * 45; });
  sim["RNO-2"].counter = true; // simulated until the demo counter persona starts tapping; then it is worked by hand
  sim["RNO-2"].coveredBy = ["pA", "pB"];
  sim["RNO-1"].coveredBy = ["pA", "pB"]; // the demo polling agent's own station always has a Party One agent reporting
  // the demo restarts on every load, so forget the demo people's tap counters (never touches real accounts)
  try { Object.keys(localStorage).filter((k) => /^vw_tally_[a-z]+_u-/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
  let meId = localStorage.getItem("vw_demo_persona2") || "u-hq"; if (!people.some((x) => x.id === meId && !["sys_admin", "media"].includes(x.role))) meId = "u-hq";
  const DB = { events: [], subs: [], recon: [], est: [], inc: [], notes: [], ratings: [], invites: [], audit: [], imports: [], keys: new Set(), counts: [], results: [], targets: new Map(), cands: [] };
  // synthetic expected supporters per station (some optimistic, some cautious, so weak areas appear)
  ["pA", "pB"].forEach((p) => stations.forEach((s) => { if (rnd() < 0.92) DB.targets.set(p + "|" + s.id, Math.round(s.electors_listed * 0.66 * shareOf(p, s.constituency_id) * (0.85 + rnd() * 0.45))); }));
  // synthetic candidates: one per party in every constituency, plus Party Three in four and an independent in four
  constituencies.forEach((c) => {
    DB.cands.push({ id: "c" + c.id + "A", constituency_id: c.id, name: "Candidate One · " + c.code, party_id: "pA", label: null, color: "#8E44EC", ballot_order: 1, active: true });
    DB.cands.push({ id: "c" + c.id + "B", constituency_id: c.id, name: "Candidate Two · " + c.code, party_id: "pB", label: null, color: "#8B5A2B", ballot_order: 2, active: true });
    if (third[c.id]) DB.cands.push({ id: "c" + c.id + "C", constituency_id: c.id, name: "Candidate Three · " + c.code, party_id: "pC", label: null, color: "#D9C29B", ballot_order: 3, active: true });
    if (indep[c.id]) DB.cands.push({ id: "c" + c.id + "I", constituency_id: c.id, name: "Independent · " + c.code, party_id: null, label: "Independent", color: "#A6ACB5", ballot_order: 4, active: true });
  });
  const candAff = (c) => (c.party_id ? parties.find((p) => p.id === c.party_id)?.short_name : c.label || "Independent");
  ["pA", "pB"].forEach((p) => constituencies.forEach((c) => {
    const l = p === "pA" ? lean[c.id] : 1 - lean[c.id];
    const r = l > 0.62 ? "stronghold" : l > 0.52 ? "leaning" : l > 0.45 ? "competitive" : l > 0.36 ? "opponent_leaning" : "opponent_stronghold";
    DB.ratings.push({ party_id: p, constituency_id: c.id, rating: r, note: null });
  }));
  DB.notes.push({ id: 1, party_id: "pA", body: "All Roseau reps confirmed and briefed.", created_at: T(OPEN - 40), profiles: { full_name: "Party leader (Party One)" } });
  DB.notes.push({ id: 2, party_id: "pB", body: "Party Two-only note: transport for the south-east is ready.", created_at: T(OPEN - 30), profiles: { full_name: "Party office (Party Two)" } });
  let nextId = 1;
  const me = () => people.find((p) => p.id === meId);
  const party = () => parties.find((p) => p.id === me().party_id);
  const audit = (action, entity, id, detail) => DB.audit.push({ id: DB.audit.length + 1, actor: meId, party_id: me()?.party_id || null, action, entity, entity_id: String(id), detail, at: nowIso() });

  // ---- derived state (mirrors the SQL) ----
  // indexes rebuilt only when data or the clock changes (keeps the demo fast)
  let IX = { key: "" };
  function idx() {
    const key = DB.subs.length + "|" + DB.recon.length + "|" + simMin;
    if (IX.key === key) return IX;
    const corrected = new Set(), rec = new Map();
    DB.subs.forEach((c) => c.corrects_id && corrected.add(c.corrects_id));
    DB.recon.forEach((r) => { if (!r._due || r._due <= simMin) rec.set(r.submission_id, r); }); // scheduled reviews count once their time comes
    return (IX = { key, corrected, rec });
  }
  function status(s) {
    const I = idx();
    if (I.corrected.has(s.id)) return "superseded";
    const r = I.rec.get(s.id);
    if (r && r.decision === "reconciled") return "reconciled";
    if (r && r.decision === "rejected") return "rejected";
    if (s.flags.length) return "flagged";
    return "unverified";
  }
  const withStatus = (s) => ({ ...s, status: status(s), superseded_by: (DB.subs.find((c) => c.corrects_id === s.id) || {}).id || null });
  function latest(party_id, sid, ok) {
    for (let i = DB.subs.length - 1; i >= 0; i--) { const s = DB.subs[i]; if (s.party_id === party_id && s.station_id === sid) { const st = status(s); if (ok(st)) return { ...s, status: st }; } }
    return null;
  }
  const latestEff = (p, sid) => latest(p, sid, (st) => st !== "superseded" && st !== "rejected");
  const latestGood = (p, sid) => latest(p, sid, (st) => st === "unverified" || st === "reconciled");
  const latestRec = (p, sid) => latest(p, sid, (st) => st === "reconciled");
  const latestEst = (p, sid) => { for (let i = DB.est.length - 1; i >= 0; i--) if (DB.est[i].party_id === p && DB.est[i].station_id === sid) return DB.est[i]; return null; };
  const canSeeStation = (sid) => { const u = me(); if (u?.role === "counter") return u.station === sid; if (u?.role === "commission") return true; if (!u || !u.party_id) return false; if (u.role === "hq" || u.role === "party_admin") return true;
    if (u.role === "watch") return cOf(sid) === u.constituency; return u.station === sid; };
  const canSeeC = (cid) => { const u = me(); return u.role === "hq" || u.role === "party_admin" || (u.role === "watch" && u.constituency === cid); };
  const deny = (m) => { throw new Error(m || "Not permitted"); };
  const canNat = () => { const u = me(); if (!u) return false; if (u.role === "hq" || u.role === "sys_admin" || u.role === "commission") return true;
    if (u.role === "media") { const m = MEDIA.find((x) => x.user_id === u.id); return !!m && u.active !== false && (m.live || simMin >= CLOSE); } return false; };

  const notSup = (arr, x) => !arr.some((y) => y.corrects_id === x.id);
  function neutral(sid) { let best = null; DB.counts.forEach((c) => { if (c.station_id !== sid || !notSup(DB.counts, c)) return;
      if (!best || (c.source === "official") > (best.source === "official") || ((c.source === "official") === (best.source === "official") && c.received_at >= best.received_at)) best = c; }); return best; }
  const PRI = { official: 3, counter: 2, party: 1 };
  function latestResult(sid) { let best = null; DB.results.forEach((r) => { if (r.station_id !== sid || !notSup(DB.results, r)) return;
      if (r.party_id && !parties.find((p) => p.id === r.party_id)?.share_counts) return;
      if (!best || PRI[r.source] > PRI[best.source] || (PRI[r.source] === PRI[best.source] && r.received_at >= best.received_at)) best = r; }); return best; }
  function natStation(s) {
    const sharing = parties.filter((p) => p.share_counts);
    const goods = sharing.map((p) => ({ p, g: latestGood(p.id, s.id) })).filter((x) => x.g);
    const n = neutral(s.id), pmax = goods.length ? Math.max(...goods.map((x) => x.g.attendance)) : null;
    const plast = goods.length ? goods.map((x) => x.g.received_at).sort().slice(-1)[0] : null;
    const recent = goods.filter((x) => simMin - minOf(x.g.received_at) <= 45).map((x) => x.g.attendance);
    if (n && simMin - minOf(n.received_at) <= 45) recent.push(n.voted);
    const voted = n ? n.voted : pmax;
    return { station_id: s.id, official_code: s.official_code, station_name: s.name, district: s.district, constituency_id: s.constituency_id,
      electors_listed: s.electors_listed, voted, source: n ? n.source : pmax !== null ? "party" : null, last_at: n ? n.received_at : plast,
      party_figures: goods.length ? goods.map((x) => ({ party: x.p.short_name, color: x.p.color, attendance: x.g.attendance, at: x.g.received_at })).sort((a, b) => a.party.localeCompare(b.party)) : null,
      over_list: voted !== null && voted > s.electors_listed,
      disagreement: recent.length > 1 && Math.max(...recent) - Math.min(...recent) > 0.1 * Math.max(...recent, 1) };
  }
  const minOf = (iso) => (new Date(iso) - day) / 60000;

  function addSub(p, sid, user, key, att, extra = {}) {
    const k = p + "|" + key;
    if (DB.keys.has(k)) { const ex = DB.subs.find((s) => s.party_id === p && s.client_key === key); return { duplicate: true, id: ex?.id }; }
    DB.keys.add(k);
    const flags = [];
    if (!extra.corrects_id) {
      const prev = latestEff(p, sid);
      if (prev && att < prev.attendance) flags.push("Lower than previous total (" + prev.attendance + ")");
      if (att > stById[sid].electors_listed) flags.push("Higher than electors on list (" + stById[sid].electors_listed + ")");
    }
    const s = { id: nextId++, party_id: p, station_id: sid, user_id: user, client_key: key, kind: extra.corrects_id ? "correction" : "report",
      attendance: att, corrects_id: extra.corrects_id || null, reason: extra.reason || null, note: extra.note || null,
      device_time: extra.device_time || nowIso(), received_at: nowIso(), flags };
    DB.subs.push(s);
    if (flags.length) DB.inc.push({ id: nextId++, party_id: p, station_id: sid, user_id: user, category: "Discrepancy", severity: "high",
      description: flags.join("; ") + " — reported " + att, submission_id: s.id, status: "open", created_at: nowIso() });
    if (extra.corrects_id) DB.inc.filter((i) => i.submission_id === extra.corrects_id && i.status === "open").forEach((i) => { i.status = "resolved"; i.resolution_note = "Corrected by representative"; i.resolved_at = nowIso(); });
    return { duplicate: false, id: s.id, received_at: s.received_at, flags };
  }

  // ---- simulation ----
  const INC = ["Station opened late", "Long queue outside", "Representative refused entry", "Power outage", "Access problem for elderly voters", "Crowd concern near station"];
  function addCount(sid, user, voted, source, extra = {}) {
    const s = stById[sid], flags = voted > s.electors_listed ? ["Higher than electors on list (" + s.electors_listed + ")"] : [];
    const c = { id: nextId++, station_id: sid, user_id: user, client_key: extra.key || uid(), source, kind: extra.corrects_id ? "correction" : "report", voted,
      corrects_id: extra.corrects_id || null, reason: extra.reason || null, note: extra.note || null, flags, received_at: nowIso() };
    DB.counts.push(c); return c;
  }
  function addResult(sid, user, votes, rejected, source, extra = {}) {
    const s = stById[sid], tot = Object.values(votes).reduce((a, v) => a + v, 0) + rejected, nv = natStation(s).voted, flags = [];
    if (tot > s.electors_listed) flags.push("More ballots than electors on list (" + s.electors_listed + ")");
    if (nv !== null && tot > nv) flags.push("More ballots than voters recorded today (" + nv + ")");
    if (extra.party_id) { const other = DB.results.filter((x) => x.station_id === sid && x.source === "party" && x.party_id !== extra.party_id && notSup(DB.results, x)).slice(-1)[0];
      if (other && (other.rejected !== rejected || Object.keys(votes).some((k) => other.votes[k] !== votes[k]))) flags.push("Differs from another party's count for this station"); }
    const r = { id: nextId++, station_id: sid, user_id: user, client_key: extra.key || uid(), source, party_id: extra.party_id || null, kind: extra.corrects_id ? "correction" : "report", votes, rejected,
      total_ballots: tot, corrects_id: extra.corrects_id || null, reason: extra.reason || null, flags, received_at: nowIso() };
    DB.results.push(r); return r;
  }
  function tick(dm) {
    simMin = Math.min(END, simMin + dm);
    stations.forEach((s) => {
      const z = sim[s.id];
      // neutral counter: the true running total, sent every 8-16 minutes
      if (z.counter) while (z.next.cnt <= simMin && z.next.cnt <= CLOSE + 10) {
        const t = z.next.cnt, save = simMin; simMin = t; addCount(s.id, "sim-counter", trueVoted(s, t), "counter"); simMin = save; z.next.cnt += z.cntEvery;
      }
      // party agents: their own count (they miss a few people) + supporters they recognise
      z.coveredBy.forEach((p) => {
        if (z.manualFor === p) return;
        while (z.next[p] <= simMin && z.next[p] <= CLOSE + 25) {
          const t = z.next[p];
          let v = Math.round(trueVoted(s, t) * z.miss[p] * (0.98 + Math.random() * 0.03));
          const prev = latestEff(p, s.id); if (prev) v = Math.max(v, prev.attendance);
          if (prev && Math.random() < 0.02) v = Math.round(prev.attendance * 0.6);
          const save = simMin; simMin = t;
          const who = s.id === "RNO-1" && p === "pA" ? "u-rep" : "sim"; // the demo agent's own station shows as their own reports until they take over
          const r = addSub(p, s.id, who, uid(), v);
          DB.est.push({ id: nextId++, party_id: p, station_id: s.id, user_id: who, client_key: uid(), estimated_supporters: Math.round(trueVoted(s, t) * shareOf(p, s.constituency_id) * z.recog[p]),
            confidence: ["low", "medium", "high"][Math.floor(Math.random() * 3)], received_at: nowIso() });
          simMin = save;
          if (!r.flags?.length && Math.random() < 0.85) DB.recon.push({ submission_id: r.id, party_id: p, decision: "reconciled", by_user: "sim", at: T(t + 20 + Math.random() * 30), _due: t + 20 + Math.random() * 30 });
          z.next[p] += z.every + (Math.random() * 14 - 7);
        }
      });
      // evening count: each station's counter sends the totals between 17:35 and 20:45
      if ((z.counter || z.coveredBy.length) && !z.manualCounter && !z.resultSent && z.resultAt <= simMin) {
        z.resultSent = true; const save = simMin; simMin = Math.max(z.resultAt, CLOSE + 1);
        const total = trueVoted(s, CLOSE), rejected = Math.round(total * (0.006 + Math.random() * 0.014)), valid = total - rejected, cid = s.constituency_id;
        const cs = DB.cands.filter((c) => c.constituency_id === cid && c.active), votes = {}; let left = valid;
        const two = 1 - indep[cid] - third[cid], wA = Math.max(0.05, Math.min(0.95, lean[cid] + (Math.random() * 0.16 - 0.08))) * two;
        cs.forEach((c, i) => { const w = c.party_id === "pA" ? wA : c.party_id === "pB" ? two - wA : c.party_id === "pC" ? third[cid] : indep[cid];
          const v = i === cs.length - 1 ? left : Math.min(left, Math.round(valid * w)); votes[c.id] = v; left -= v; });
        if (z.counter) addResult(s.id, "sim-counter", votes, rejected, "counter");
        else { const p = z.coveredBy.find((q) => z.manualFor !== q); if (p) addResult(s.id, "sim", votes, rejected, "party", { party_id: p }); }
        simMin = save;
      }
    });
    stations.forEach((s) => { const z = sim[s.id];
      if (!z.manualCounter && !z.openSent && z.openAt <= simMin) { z.openSent = true; DB.events.push({ station_id: s.id, kind: "opened", at: T(z.openAt), source: z.counter ? "counter" : "party", user_id: "sim" }); }
      if (!z.manualCounter && !z.closeSent && z.closeAt <= simMin) { z.closeSent = true; DB.events.push({ station_id: s.id, kind: "closed", at: T(z.closeAt), source: z.counter ? "counter" : "party", user_id: "sim" }); }
      if (z.resultSent && !z.officialSent && z.officialAt <= simMin) { const r = latestResult(s.id);
        if (r) { z.officialSent = true; const save = simMin; simMin = Math.max(z.officialAt, CLOSE + 1); addResult(s.id, "sim-official", { ...r.votes }, r.rejected, "official"); simMin = save; } } });
    if (simMin <= CLOSE && Math.random() < dm * 0.01) {
      const s = stations[Math.floor(Math.random() * stations.length)];
      DB.inc.push({ id: nextId++, party_id: null, user_id: "sim-counter", station_id: s.id, category: INC[Math.floor(Math.random() * INC.length)], severity: ["low", "medium", "high"][Math.floor(Math.random() * 3)],
        description: "Simulated report", status: "open", created_at: nowIso() });
    }
  }

  let listeners = [];
  let last = performance.now(), acc = 0;
  setInterval(() => {
    const n = performance.now(), dt = (n - last) / 1000; last = n;
    if (!playing || simMin >= END) return;
    acc += dt * speed; if (acc >= 1) { const m = Math.floor(acc); acc -= m; tick(m); listeners.forEach((f) => f("tick")); }
  }, 250);
  tick(0);
  while (simMin < 11 * 60 + 30) tick(5); // open the demo mid-morning with every constituency already reporting

  const R = (v) => Promise.resolve(JSON.parse(JSON.stringify(v)));
  window.VW_API = {
    mode: "demo",
    now: () => new Date(day.getTime() + simMin * 60000),
    demo: {
      people, get persona() { return meId; },
      setPersona(id) { meId = id; localStorage.setItem("vw_demo_persona2", id); listeners.forEach((f) => f("auth")); },
      get playing() { return playing; }, toggle() { playing = !playing; return playing; },
      setSpeed(s) { speed = s; }, get speed() { return speed; },
      jump(m) { while (simMin < Math.min(m, END)) tick(5); listeners.forEach((f) => f("tick")); },
    },
    async init() {},
    onChange(cb) { listeners.push(cb); },
    setLive() {},
    async session() { return true; },
    async signIn() {}, async signUp() { return { needsConfirm: false }; }, async signOut() {}, async resetPassword() {}, async updatePassword() {},
    async me() {
      const u = me(); if (!u) return null;
      return R({ id: u.id, email: u.email, full_name: u.full_name, role: u.role, party: party() || null, active: u.active !== false,
        stations: u.station ? [stById[u.station]] : [], constituencies: u.constituency ? [u.constituency] : [] });
    },
    async redeem() { deny("Invites are not used in demo mode"); },
    async registerDevice() { const u = me(); return { allowed: true, limit: { rep: 1, counter: 1, sys_admin: 1000 }[u?.role] || 2 }; },
    async resetDevices() { return 1; },
    async memberDevices() { const ip = (i) => "203.0.113." + (10 + i);
      return Object.fromEntries(people.map((p, i) => [p.id, { user_id: p.id, devices: p.role === "rep" || p.role === "counter" ? 1 : 2, last_ip: ip(i), last_seen: T(OPEN - 20 + i * 7), refused: p.id === "u-rep" ? 1 : 0 }])); },
    async accessLog(user) { const i = Math.max(0, people.findIndex((p) => p.id === user)), ip = "203.0.113." + (10 + i);
      const rows = [{ at: T(OPEN - 1440), action: "new_device", ip, device: "Android phone · Chrome" }, { at: T(OPEN - 30), action: "opened_app", ip, device: "Android phone · Chrome" }];
      if (user === "u-rep") rows.push({ at: T(OPEN + 95), action: "device_refused", ip: "198.51.100.23", device: "iPhone · Safari" });
      rows.push({ at: T(Math.min(simMin, OPEN + 120)), action: "sent_submissions", ip: "203.0.113.77", device: "Android phone · Chrome" });
      return R(rows.sort((a, b) => (a.at < b.at ? 1 : -1))); },
    constituencies: () => R([...constituencies].sort((a, b) => a.name.localeCompare(b.name))),
    stations: (cid) => R(stations.filter((s) => !cid || s.constituency_id === cid)),
    nationalSummary() {
      if (!canNat()) return R([]);
      const ns = stations.map(natStation);
      return R(constituencies.map((c) => {
        const xs = ns.filter((n) => n.constituency_id === c.id);
        return { constituency_id: c.id, code: c.code, name: c.name, stations_total: xs.length, stations_reporting: xs.filter((x) => x.voted !== null).length,
          voted: xs.reduce((a, x) => a + (x.voted || 0), 0), electors_listed: xs.reduce((a, x) => a + x.electors_listed, 0),
          from_counter: xs.filter((x) => x.source === "counter" || x.source === "official").length, from_party: xs.filter((x) => x.source === "party").length,
          last_at: xs.map((x) => x.last_at).filter(Boolean).sort().slice(-1)[0] || null,
          over_list: xs.filter((x) => x.over_list).length, disagreements: xs.filter((x) => x.disagreement).length,
          shared_incidents: DB.inc.filter((i) => i.status === "open" && cOf(i.station_id) === c.id && (parties.find((p) => p.id === i.party_id) || {}).share_incidents).length };
      }).sort((a, b) => a.name.localeCompare(b.name)));
    },
    nationalStations: (cid) => R(stations.filter((s) => (!cid || s.constituency_id === cid) && (canNat() || canSeeStation(s.id))).map(natStation)),
    turnoutTimeline(cid) { return window.VW_API.nationalTimeline(cid); },
    nationalTimeline(cid) {
      if (!canNat()) return R([]);
      const inC = (sid) => !cid || stations.find((s) => s.id === sid)?.constituency_id === cid;
      const sharing = new Set(parties.filter((p) => p.share_counts).map((p) => p.id));
      const ev = [];
      DB.counts.filter((c) => notSup(DB.counts, c) && inC(c.station_id)).forEach((c) => ev.push({ m: minOf(c.received_at), sid: c.station_id, k: c.source === "official" ? "off" : "cnt", v: c.voted }));
      DB.subs.filter((x) => sharing.has(x.party_id) && inC(x.station_id)).forEach((x) => { const st = status(x); if (st === "unverified" || st === "reconciled") ev.push({ m: minOf(x.received_at), sid: x.station_id, k: x.party_id, v: x.attendance }); });
      ev.sort((a, b) => a.m - b.m);
      const cur = {}, out = []; let i = 0;
      for (let m = OPEN - 30; m <= Math.min(simMin, CLOSE + 60) + 15; m += 15) {
        while (i < ev.length && ev[i].m <= m) { const e = ev[i++]; (cur[e.sid] = cur[e.sid] || {})[e.k] = e.v; }
        let t = 0; Object.values(cur).forEach((o) => { const parts = Object.entries(o).filter(([k]) => k !== "off" && k !== "cnt").map(([, v]) => v);
          t += o.off ?? o.cnt ?? (parts.length ? Math.max(...parts) : 0); });
        out.push({ t: T(m), voted: t });
      }
      return R(out);
    },
    nationalResults() {
      if (!canNat()) return R([]);
      return R(constituencies.map((c) => {
        const xs = stations.filter((s) => s.constituency_id === c.id), lr = xs.map((s) => latestResult(s.id)).filter(Boolean);
        const cs = DB.cands.filter((x) => x.constituency_id === c.id && x.active).map((x) => ({ id: x.id, name: x.name, party: candAff(x), party_id: x.party_id, color: x.color, ballot_order: x.ballot_order,
          votes: lr.reduce((a, r) => a + (r.votes[x.id] || 0), 0) })).sort((a, b) => b.votes - a.votes || a.ballot_order - b.ballot_order);
        return { constituency_id: c.id, code: c.code, name: c.name, stations_total: xs.length, stations_counted: lr.length, ballots: lr.reduce((a, r) => a + r.total_ballots, 0),
          rejected: lr.reduce((a, r) => a + r.rejected, 0), candidates: cs, last_at: lr.map((r) => r.received_at).sort().slice(-1)[0] || null, flagged: lr.filter((r) => r.flags.length).length,
          stations_official: lr.filter((r) => r.source === "official").length };
      }).sort((a, b) => a.name.localeCompare(b.name)));
    },
    nationalStationResults(cid) {
      if (!canNat()) return R([]);
      return R(stations.filter((s) => s.constituency_id === cid).map((s) => { const n = natStation(s), r = latestResult(s.id);
        return { station_id: s.id, official_code: s.official_code, station_name: s.name, electors_listed: s.electors_listed, voted: n.voted,
          source: r?.source ?? null, votes: r?.votes ?? null, rejected: r?.rejected ?? null, total_ballots: r?.total_ballots ?? null, received_at: r?.received_at ?? null, flags: r?.flags ?? null }; }));
    },
    candidates(cid, all) { return R(DB.cands.filter((c) => (!cid || c.constituency_id === cid) && (all || c.active)).map((c) => ({ ...c, party: candAff(c) })).sort((a, b) => a.ballot_order - b.ballot_order)); },
    async addCandidate(x) { if (me().role !== "sys_admin") deny(); const p = parties.find((q) => q.id === x.party);
      const c = { id: "c" + nextId++, constituency_id: x.constituency, name: x.name, party_id: x.party || null, label: x.party ? null : x.label || "Independent", color: x.color || p?.color || "#777777", ballot_order: x.order || 9, active: true };
      DB.cands.push(c); audit("add_candidate", "candidate", c.id); return c.id; },
    async setCandidateActive(id, a) { if (me().role !== "sys_admin") deny(); const c = DB.cands.find((x) => x.id === id); if (c) c.active = a; },
    async submitCount(x) { const u = me(), src = u.role === "counter" && u.station === x.station ? "counter" : u.role === "sys_admin" ? "official" : deny("Only the neutral counter for this station (or a system administrator) can do this");
      if (src === "counter") { sim[x.station].counter = false; sim[x.station].manualCounter = true; }
      const k = "cnt|" + x.key; if (DB.keys.has(k)) return R({ duplicate: true }); DB.keys.add(k);
      const c = addCount(x.station, u.id, x.voted, src, { key: x.key, note: x.note }); audit("submit_count", "station_count", c.id); return R({ duplicate: false, id: c.id, received_at: c.received_at, flags: c.flags }); },
    async correctCount(x) { const u = me(), o = DB.counts.find((c) => c.id === x.original); if (!o || o.user_id !== u.id) deny("You can only correct your own figures");
      if (!x.reason || x.reason.trim().length < 3) deny("A reason is required"); if (DB.counts.some((c) => c.corrects_id === o.id)) deny("This figure was already corrected; correct the latest version");
      const c = addCount(o.station_id, u.id, x.voted, o.source, { key: x.key, corrects_id: o.id, reason: x.reason.trim() }); audit("correct_count", "station_count", c.id); return R({ duplicate: false, id: c.id, received_at: c.received_at, flags: c.flags }); },
    async submitResults(x) { const u = me(), src = u.role === "counter" && u.station === x.station ? "counter" : u.role === "rep" && u.station === x.station ? "party" : u.role === "sys_admin" ? "official" : deny("Only someone assigned to this station (or a system administrator) can do this");
      const k = "res|" + x.key; if (DB.keys.has(k)) return R({ duplicate: true }); DB.keys.add(k);
      const cid = stById[x.station].constituency_id, cs = DB.cands.filter((c) => c.constituency_id === cid && c.active);
      if (!cs.length) deny("No candidates have been entered for this constituency yet");
      if (cs.some((c) => !(x.votes[c.id] >= 0))) deny("Enter a number for every candidate (0 if none)");
      if (x.corrects) { const o = DB.results.find((r) => r.id === x.corrects); if (!o || o.user_id !== u.id) deny("You can only correct your own results"); if (!x.reason || x.reason.length < 3) deny("A reason is required"); }
      const r = addResult(x.station, u.id, x.votes, x.rejected, src, { key: x.key, corrects_id: x.corrects || null, reason: x.reason, party_id: src === "party" ? u.party_id : null }); audit("submit_results", "station_result", r.id);
      return R({ duplicate: false, id: r.id, received_at: r.received_at, flags: r.flags }); },
    myCounts(sid) { const u = me(), mine = (x) => x.station_id === sid && (u.role === "sys_admin" || x.user_id === u.id);
      return R({ counts: DB.counts.filter(mine).reverse().map((c) => ({ ...c, superseded: !notSup(DB.counts, c) })), results: DB.results.filter(mine).reverse().map((r) => ({ ...r, superseded: !notSup(DB.results, r) })),
        incidents: DB.inc.filter((i) => i.station_id === sid && i.user_id === u.id).slice().reverse() }); },
    async setTarget(sid, n) { const u = me(); if (!["hq", "party_admin", "watch"].includes(u.role) || !canSeeStation(sid)) deny(); const k = u.party_id + "|" + sid; n === null ? DB.targets.delete(k) : DB.targets.set(k, n); audit("set_expected", "station", sid); },
    async myTarget(sid) { const u = me(); if (!u.party_id || !canSeeStation(sid)) return null; return DB.targets.get(u.party_id + "|" + sid) ?? null; },
    partySummary() {
      const u = me(); if (!u.party_id || !["hq", "party_admin", "watch"].includes(u.role)) deny();
      const p = u.party_id;
      return R(constituencies.filter((c) => canSeeC(c.id)).map((c) => {
        const xs = stations.filter((s) => s.constituency_id === c.id);
        return { constituency_id: c.id, stations_total: xs.length, stations_reporting: xs.filter((s) => latestEff(p, s.id)).length,
          observed: xs.reduce((a, s) => a + (latestGood(p, s.id)?.attendance || 0), 0), reconciled: xs.reduce((a, s) => a + (latestRec(p, s.id)?.attendance || 0), 0),
          est_supporters: xs.reduce((a, s) => a + (latestEst(p, s.id)?.estimated_supporters || 0), 0), electors_listed: xs.reduce((a, s) => a + s.electors_listed, 0),
          open_alerts: DB.inc.filter((i) => i.party_id === p && i.status === "open" && cOf(i.station_id) === c.id).length,
          last_at: xs.map((s) => latestEff(p, s.id)?.received_at).filter(Boolean).sort().slice(-1)[0] || null,
          rating: u.role === "watch" ? null : (DB.ratings.find((r) => r.party_id === p && r.constituency_id === c.id) || {}).rating || null,
          voted: xs.reduce((a, s) => a + (natStation(s).voted || 0), 0), expected: xs.reduce((a, s) => a + (DB.targets.get(p + "|" + s.id) || 0), 0) };
      }));
    },
    partyStations(cid) {
      const u = me(); if (!u.party_id || (cid ? !canSeeC(cid) : !["hq", "party_admin"].includes(u.role))) deny(); const p = u.party_id;
      return R(stations.filter((s) => !cid || s.constituency_id === cid).map((s) => {
        const l = latestEff(p, s.id), e = latestEst(p, s.id), n = natStation(s);
        return { station_id: s.id, official_code: s.official_code, station_name: s.name, district: s.district, constituency_id: s.constituency_id, electors_listed: s.electors_listed,
          latest_id: l?.id ?? null, latest_attendance: l?.attendance ?? null, latest_at: l?.received_at ?? null, latest_status: l?.status ?? null,
          latest_flags: l?.flags ?? null, latest_kind: l?.kind ?? null, reconciled: latestRec(p, s.id)?.attendance ?? null,
          est_supporters: e?.estimated_supporters ?? null, est_confidence: e?.confidence ?? null, est_at: e?.received_at ?? null, reps: sim[s.id].coveredBy.includes(p) ? 1 : 0,
          voted: n.voted, voted_source: n.source, expected: DB.targets.get(p + "|" + s.id) ?? null };
      }));
    },
    subLog(cid) { const p = me().party_id; return R(DB.subs.filter((s) => s.party_id === p && cOf(s.station_id) === cid && canSeeStation(s.station_id)).slice(-80).reverse().map(withStatus)); },
    incidents(cid) { const u = me(), ec = u.role === "commission" || u.role === "sys_admin", p = u.party_id;
      return R(DB.inc.filter((i) => (ec ? !i.party_id : p && i.party_id === p && canSeeStation(i.station_id)) && (!cid || cOf(i.station_id) === cid)).slice(-100).reverse()); },
    myReports(sid) {
      const u = me(), p = u.party_id; if (!canSeeStation(sid)) deny();
      const mine = (x) => x.party_id === p && x.station_id === sid && (u.role !== "rep" || x.user_id === u.id);
      return R({ subs: DB.subs.filter(mine).reverse().map(withStatus), estimates: DB.est.filter(mine).reverse(), incidents: DB.inc.filter(mine).reverse() });
    },
    async submitAttendance(x) { const u = me(); if (u.role !== "rep" || !canSeeStation(x.station)) deny("You are not assigned to this station");
      sim[x.station].manualFor = u.party_id; // the simulation stops for this station once the person starts tapping
      const r = addSub(u.party_id, x.station, u.id, x.key, x.attendance, { note: x.note, device_time: x.device_time }); if (!r.duplicate) audit("submit_attendance", "submission", r.id); return R(r); },
    async submitCorrection(x) {
      const u = me(), o = DB.subs.find((s) => s.id === x.original);
      if (!o || o.user_id !== u.id) deny("You can only correct your own reports"); if (!x.reason || x.reason.trim().length < 3) deny("A reason is required");
      if (DB.subs.some((s) => s.corrects_id === o.id)) deny("This report was already corrected; correct the latest version");
      const r = addSub(u.party_id, o.station_id, u.id, x.key, x.attendance, { corrects_id: o.id, reason: x.reason.trim(), device_time: x.device_time }); audit("submit_correction", "submission", r.id); return R(r);
    },
    async submitEstimate(x) { const u = me(); if (u.role !== "rep" || !canSeeStation(x.station)) deny("You are not assigned to this station");
      const k = u.party_id + "|e|" + x.key; if (DB.keys.has(k)) return R({ duplicate: true }); DB.keys.add(k);
      const e = { id: nextId++, party_id: u.party_id, station_id: x.station, user_id: u.id, client_key: x.key, estimated_supporters: x.estimate, confidence: x.confidence, note: x.note, received_at: nowIso() };
      DB.est.push(e); audit("submit_estimate", "support_estimate", e.id); return R({ duplicate: false, id: e.id, received_at: e.received_at }); },
    async reportIncident(x) { const u = me(); if (!canSeeStation(x.station)) deny(); if (u.role !== "counter") throw new Error("Incidents are reported by the presiding officer or poll clerk.");
      const k = u.party_id + "|i|" + x.key; if (DB.keys.has(k)) return R({ duplicate: true }); DB.keys.add(k);
      const i = { id: nextId++, party_id: u.party_id, station_id: x.station, user_id: u.id, client_key: x.key, category: x.category, severity: x.severity, description: x.description, status: "open", created_at: nowIso() };
      DB.inc.push(i); audit("report_incident", "incident", i.id); return R({ duplicate: false, id: i.id, received_at: i.created_at }); },
    async reconcile(id, decision, note) { const u = me(), s = DB.subs.find((x) => x.id === id && x.party_id === u.party_id);
      if (!s || !["watch", "hq", "party_admin"].includes(u.role) || !canSeeStation(s.station_id)) deny();
      DB.recon.push({ submission_id: id, party_id: u.party_id, decision, by_user: u.id, note, at: nowIso() });
      if (decision !== "correction_requested") DB.inc.filter((i) => i.submission_id === id && i.status === "open").forEach((i) => { i.status = "resolved"; i.resolution_note = decision === "reconciled" ? "Accepted as reported" : "Rejected by watch room"; });
      audit("reconcile", "submission", id, { decision }); },
    async resolveIncident(id, note) { const u = me(), ec = u.role === "commission" || u.role === "sys_admin", i = DB.inc.find((x) => x.id === id && (ec ? !x.party_id : u.party_id && x.party_id === u.party_id)); if (!i) deny();
      i.status = "resolved"; i.resolution_note = note || "Resolved"; i.resolved_at = nowIso(); audit("resolve_incident", "incident", id); },
    notes() { const u = me(); if (!["hq", "party_admin", "watch"].includes(u.role)) return R([]); return R(DB.notes.filter((n) => n.party_id === u.party_id).slice().reverse()); },
    async addNote(body) { const u = me(); DB.notes.push({ id: nextId++, party_id: u.party_id, body, created_at: nowIso(), profiles: { full_name: u.full_name } }); },
    ratings() { const u = me(); if (!["hq", "party_admin"].includes(u.role)) return R([]); return R(DB.ratings.filter((r) => r.party_id === u.party_id)); },
    async setRating(cid, rating, note) { const u = me(); if (!["hq", "party_admin"].includes(u.role)) deny();
      const r = DB.ratings.find((x) => x.party_id === u.party_id && x.constituency_id === cid); if (r) { r.rating = rating; r.note = note; } else DB.ratings.push({ party_id: u.party_id, constituency_id: cid, rating, note }); },
    async setSharing(c, i) { const u = me(); if (u.role !== "party_admin") deny("Only the party administrator can change sharing"); Object.assign(party(), { share_counts: c, share_incidents: i }); audit("set_sharing", "party", u.party_id, { counts: c, incidents: i }); },
    async createInvite(x) { const u = me();
      const okRole = (u.role === "party_admin" && ["rep", "watch", "hq", "party_admin"].includes(x.role)) || (u.role === "sys_admin" && ["party_admin", "sys_admin", "counter", "commission"].includes(x.role)) || (u.role === "commission" && x.role === "counter");
      if (!okRole) deny("Not permitted to create this invite");
      const code = Math.random().toString(16).slice(2, 6).toUpperCase() + "-" + Math.random().toString(16).slice(2, 6).toUpperCase() + "-" + Math.random().toString(16).slice(2, 6).toUpperCase();
      if ((x.role === "rep" || x.role === "counter") && !x.station) deny("This invite needs a polling station"); if (x.role === "watch" && !x.constituency) deny("A watch room invite needs a constituency");
      DB.invites.push({ code, party_id: u.role === "sys_admin" ? x.party || null : u.party_id, role: x.role, station_id: x.station || null, constituency_id: x.constituency || null, label: x.label, created_at: nowIso(), expires_at: T(simMin + 14 * 1440), used_by: null, revoked: false });
      audit("create_invite", "invite", code, { role: x.role }); return code; },
    invites() { const u = me(); return R(DB.invites.filter((i) => (u.role === "party_admin" && i.party_id === u.party_id) || (u.role === "sys_admin" && ["party_admin", "sys_admin", "counter", "media", "commission"].includes(i.role)) || (u.role === "commission" && i.role === "counter")).slice().reverse()); },
    appSettings() { const u = me(), m = MEDIA.find((x) => x.user_id === u?.id);
      return R({ poll_open: T(OPEN), poll_close: T(CLOSE), polls_closed: simMin >= CLOSE, national: canNat(), media: m ? { outlet: m.outlet, live: m.live } : null }); },
    async setPollTimes() { if (me().role !== "sys_admin") deny(); deny("In the demo the poll times are fixed at 7:00 am and 5:00 pm."); },
    async createMediaInvite(outlet, live) { if (me().role !== "sys_admin") deny(); if (!String(outlet || "").trim()) deny("Type the media outlet's name");
      const code = Math.random().toString(16).slice(2, 6).toUpperCase() + "-" + Math.random().toString(16).slice(2, 6).toUpperCase() + "-" + Math.random().toString(16).slice(2, 6).toUpperCase();
      DB.invites.push({ code, party_id: null, role: "media", station_id: null, constituency_id: null, label: outlet.trim(), media_outlet: outlet.trim(), media_live: live !== false, created_at: nowIso(), expires_at: T(simMin + 14 * 1440), used_by: null, revoked: false });
      audit("create_invite", "invite", code, { role: "media" }); return code; },
    async setMediaLive(user, live) { if (me().role !== "sys_admin") deny(); const m = MEDIA.find((x) => x.user_id === user); if (!m) deny("Not a media outlet"); m.live = live; },
    mediaOutlets() { return R(me().role === "sys_admin" ? MEDIA : MEDIA.filter((m) => m.user_id === meId)); },
    async reportStationEvent(x) { const u = me(); if (!["rep", "counter"].includes(u.role) || !canSeeStation(x.station)) deny("Not your polling station");
      if (new Date(x.at) > new Date(day.getTime() + (simMin + 5) * 60000)) deny("That time is in the future");
      if (DB.keys.has(x.key)) return null; DB.keys.add(x.key);
      DB.events.push({ station_id: x.station, kind: x.kind, at: x.at, source: u.role === "counter" ? "counter" : "party", user_id: u.id }); audit("station_" + x.kind, "station", x.station); return 1; },
    stationTimes(cid) { const rank = { official: 1, counter: 2, party: 3 };
      return R(stations.filter((s) => (!cid || s.constituency_id === cid) && (canNat() || canSeeStation(s.id))).map((s) => {
        const pick = (k) => { const ev = DB.events.filter((e) => e.station_id === s.id && e.kind === k); if (!ev.length) return [null, null];
          const best = Math.min(...ev.map((e) => rank[e.source])), xs = ev.filter((e) => rank[e.source] === best).map((e) => e.at).sort();
          return [k === "opened" ? xs[0] : xs[xs.length - 1], ev.find((e) => rank[e.source] === best).source]; };
        const [o, os] = pick("opened"), [c, cs] = pick("closed");
        return { station_id: s.id, constituency_id: s.constituency_id, opened_at: o, opened_source: os, closed_at: c, closed_source: cs }; })); },
    async loadPracticeStations() { if (me().role !== "sys_admin") deny(); return 0; },
    async clearPracticeStations() { if (me().role !== "sys_admin") deny(); return 0; },
    async revokeInvite(code) { const i = DB.invites.find((x) => x.code === code); if (i) i.revoked = true; },
    members() { const u = me();
      // demo: every station's presiding officer / clerk, so the Commission's list is full (synthetic names)
      const clerks = stations.filter((s) => sim[s.id].counter && s.id !== "RNO-2").map((s) => ({ id: "sim-c-" + s.id, full_name: "Demo clerk " + s.official_code, role: "counter", party_id: null, station: s.id }));
      return R(people.concat(clerks).filter((p) => (u.role === "party_admin" && p.party_id === u.party_id) || u.role === "sys_admin" || (u.role === "commission" && p.role === "counter"))
      .map((p) => ({ id: p.id, full_name: p.full_name, role: p.role, active: p.active !== false, party_id: p.party_id, assignments: [p.station ? { station_id: p.station } : null, p.constituency ? { constituency_id: p.constituency } : null].filter(Boolean) }))); },
    async setMemberActive(id, a) { if (id === meId) deny("You cannot deactivate yourself"); const p = people.find((x) => x.id === id); if (p) p.active = a; },
    audit() { const u = me(); return R(DB.audit.filter((a) => (u.role === "party_admin" && a.party_id === u.party_id) || (u.role === "sys_admin" && !a.party_id)).slice(-200).reverse()); },
    parties: () => R(parties),
    async createParty(name, short, color) { if (me().role !== "sys_admin") deny(); const id = "p" + nextId++; parties.push({ id, name, short_name: short, color, share_counts: true, share_incidents: false }); audit("create_party", "party", id); return id; },
    async uploadImport(rows) { const names = new Set(constituencies.map((c) => c.name.toLowerCase())), seen = new Set(), errors = [];
      rows.forEach((r, i) => { if (!names.has(String(r.constituency || "").trim().toLowerCase())) errors.push(`Row ${i + 2}: unknown constituency "${r.constituency}"`);
        else if (!r.station_code || !r.station_name || !r.polling_district) errors.push(`Row ${i + 2}: missing district, station code or station name`);
        else if (seen.has(r.station_code)) errors.push(`Row ${i + 2}: duplicate station code ${r.station_code}`); seen.add(r.station_code); });
      const b = { id: "b" + nextId++, uploaded_by: meId, uploaded_at: nowIso(), row_count: rows.length, errors, status: "pending" }; DB.imports.push(b); audit("upload_import", "import_batch", b.id); return { id: b.id, errors }; },
    imports: () => R(DB.imports.slice().reverse()),
    async decideImport(id, approve) { const b = DB.imports.find((x) => x.id === id); if (approve && b.uploaded_by === meId) deny("A second administrator must approve this import");
      if (approve && b.errors.length) deny("Fix the errors and upload again"); b.status = approve ? "approved" : "rejected"; b.decided_at = nowIso(); },
  };
})();
