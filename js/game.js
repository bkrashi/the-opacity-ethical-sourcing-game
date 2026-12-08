(function () {
  "use strict";
  const $ = (sel) => document.querySelector(sel);
  const W = window.World || { ok: false };
  const R = window.ROUNDS;
  const params = new URLSearchParams(location.search);
  const DEMO = params.has("demo") ? (params.get("demo") || "full") : null; // ?demo / ?demo=lose

  // Pick a case file at random (or ?case=a|b|c), so the answers change every game.
  const caseIds = Object.keys(window.SCENARIO.cases);
  const lastCase = localStorage.getItem("opacity-last-case");
  let pick = params.get("case");
  if (!caseIds.includes(pick)) {
    const pool = caseIds.filter((c) => c !== lastCase);
    pick = pool[Math.floor(Math.random() * pool.length)];
  }
  localStorage.setItem("opacity-last-case", pick);
  const S = window.SCENARIO.build(pick);
  const BRAND = S.brand.replace(/ \(fictional\)/, "");

  const SIG = { red: "Risk", green: "Looks OK", grey: "Unclear" };
  const SIG_ICON = { red: "⚠", green: "✓", grey: "?" };
  const VKEY = { clear: "A", remediate: "B", exclude: "C" };
  const ORDER = ["trace", "sat", "ilo", "entity", "zkp", "c2pa"];
  const ROLE_IDS = Object.keys(R.roles);
  const TOOL_ROLE = {};
  ROLE_IDS.forEach((r) => R.roles[r].tools.forEach((t) => (TOOL_ROLE[t] = r)));
  const PHASES = [["alert", "Alert"], ["vote", "Room vote"], ["investigate", "Investigate"], ["task", "Room task"], ["results", "Results"]];
  const LINE_IDS = ["fl", "lc", "hm"];

  // ---------- settings (saved between games) ----------
  const saved = JSON.parse(localStorage.getItem("opacity-settings") || "{}");
  const settings = {
    hard: params.has("hard") || !!saved.hard,
    classMode: params.has("class") || !!saved.classMode,
    tasks: saved.tasks !== false && !params.has("notasks"),
    timers: saved.timers !== false && !DEMO,
    practice: saved.practice !== false && !DEMO,
    seats: new Set(DEMO ? [] : saved.seats || ROLE_IDS)
  };
  const saveSettings = () => { if (!DEMO) localStorage.setItem("opacity-settings", JSON.stringify({ ...settings, seats: [...settings.seats] })); };
  const isBot = (role) => !settings.seats.has(role);

  let state, has3D = false;

  // ---------- state ----------
  function newState() {
    const nodes = {};
    for (const [id, n] of Object.entries(S.nodes))
      nodes[id] = { id, visible: !!n.visible, verdict: null, evidence: [], used: new Set(), blocked: new Set(), extraChildren: [] };
    const unlocked = new Set(Object.keys(S.tools).filter((t) => S.tools[t].start));
    return {
      round: 0, phase: "setup", t: null, roundDays: 0, spent: 0, selected: "kestrel", nodes, unlocked, firedMoves: [],
      log: [], over: false, started: false, lastEv: null, base: { fl: 0, lc: 0, hm: 0 }, toolUse: {}, jammed: null, jamCount: 0,
      newTools: [], card: null, cardChoices: [], vote: null, taskAns: null, signed: {}, notes: [], history: [], lost: null, roundStart: null
    };
  }
  const log = (msg, cls) => state.log.unshift({ msg, cls: cls || "" });
  const isBad = (id) => S.nodes[id].truth === "exclude";
  const inPlay = (id) => !S.nodes[id].spawned || state.nodes[id].visible;
  const visibleIds = () => Object.keys(S.nodes).filter((id) => state.nodes[id].visible);
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;

  // ---------- red lines ----------
  function bars() {
    const b = { ...state.base }, r = R.rules;
    for (const id of visibleIds()) {
      const v = state.nodes[id].verdict, t = S.nodes[id].truth;
      if (v === "exclude") { b.lc += r.cutCost; if (t === "remediate") b.hm += r.cutFixable; else if (t === "clear") b.hm += r.cutGood; }
      else if (v === "remediate") b.lc += r.fixCost;
    }
    LINE_IDS.forEach((k) => (b[k] = Math.max(0, Math.round(b[k]))));
    return b;
  }
  function addFx(fx, note) {
    LINE_IDS.forEach((k) => { if (fx[k]) state.base[k] = Math.max(0, state.base[k] + fx[k]); });
    if (note) state.notes.push(note);
  }
  const fxChips = (fx) => LINE_IDS.filter((k) => fx && fx[k]).map((k) =>
    `<span class="fx ${fx[k] > 0 ? "up" : "down"}" title="${R.lines[k].name}">${R.lines[k].icon} ${fx[k] > 0 ? "▲ +" : "▼ "}${fx[k]}</span>`).join("");

  // ---------- world actions ----------
  function reveal(id) {
    const ns = state.nodes[id];
    if (ns.visible) return;
    ns.visible = true;
    log(`Revealed <b>${S.nodes[id].name}</b> in Tier ${S.nodes[id].tier}.`, "reveal");
  }

  function select(id) {
    if (!state.nodes[id] || !state.nodes[id].visible) return;
    state.selected = id;
    if (has3D) W.focus(id);
    render();
  }

  function canUse(t, id) {
    const ns = state.nodes[id];
    return state.phase === "investigate" && !state.over && state.unlocked.has(t) && state.jammed !== t && !ns.used.has(t) && !ns.blocked.has(t) && S.tools[t].cost <= state.roundDays;
  }

  function useTool(toolId, targetId, opts) {
    const quiet = opts && opts.quiet;
    const id = targetId || state.selected, ns = state.nodes[id], node = S.nodes[id], tool = S.tools[toolId];
    if (!canUse(toolId, id)) {
      if (state.jammed === toolId && !quiet) popup({ kicker: "Jammed", title: `${tool.label} is jammed this round`, rows: [["Why", "The Opacity noticed you rely on this tool, so it's hiding from it until next round. Try a different tool."]] });
      return null;
    }
    state.roundDays -= tool.cost; state.spent += tool.cost;
    addFx({ lc: R.rules.dayCost * tool.cost });
    state.toolUse[toolId] = (state.toolUse[toolId] || 0) + 1;
    ns.used.add(toolId);
    const clue = node.clues[toolId];
    ns.evidence.push({ tool: toolId, s: clue.s, t: clue.t });
    state.lastEv = { id, idx: ns.evidence.length - 1 };
    log(`${tool.icon} ${tool.label} → <b>${node.name}</b>: ${clue.t}`, clue.s);
    if (has3D) W.toolFx(toolId, id, clue.s);

    const found = toolId === "trace" ? node.children.concat(ns.extraChildren).filter((c) => !state.nodes[c].visible) : [];
    found.forEach(reveal);
    let caught = false;
    if (toolId === "c2pa") {
      ns.evidence.forEach((e) => {
        if (e.fake && !e.exposed) { e.exposed = true; caught = true; log(`✓ ${S.adversaryMoves.find((m) => m.id === e.fake).exposed}`, "red"); }
      });
      if (has3D) W.stamp(id, caught ? "FAKE" : "REAL", caught ? "#fb7185" : "#6ee7a8");
    }
    if (!quiet) {
      const owner = R.roles[TOOL_ROLE[toolId]];
      const rows = [["What you did", `${tool.desc} It cost <b>${tool.cost} day${tool.cost > 1 ? "s" : ""}</b> (💰 +${R.rules.dayCost * tool.cost}). <b>${state.roundDays}</b> day${state.roundDays === 1 ? "" : "s"} left this round.`]];
      rows.push(["What it means", toolId === "c2pa" ? (caught
        ? "<b>You caught a fake!</b> The 'clean' audit this supplier sent was AI-generated, so it's crossed out. Its good news no longer counts, and the supplier was hiding something."
        : "The documents here are genuine. Nothing was faked at this supplier.") : MEANS[clue.s]]);
      if (found.length) rows.push(["New suppliers found", `${found.map((c) => `<b>${S.nodes[c].name}</b>`).join(", ")} ${found.length > 1 ? "were" : "was"} hiding in the fog. They're now on the map and in the bar at the bottom.`]);
      popup({ kicker: `${tool.icon} ${tool.label} · ${owner.icon} ${owner.name}'s tool · ${node.name}`, title: clue.s === "red" ? "You found a warning sign" : clue.s === "green" ? "Nothing wrong found here" : "No clear answer", result: { s: clue.s, t: clue.t }, rows });
    }
    render();
    return { tool, node, clue, found, caught };
  }

  function setVerdict(v) {
    if (state.over || state.phase !== "investigate") return;
    const ns = state.nodes[state.selected];
    ns.verdict = ns.verdict === v ? null : v;
    render();
    const nm = S.nodes[state.selected].name;
    if (!ns.verdict) popup({ kicker: "Verdict removed", title: `${nm} has no verdict`, rows: [["What happened", "You un-picked your verdict. Pick Clear, Fix it or Cut again before the last round ends."]] });
    else popup({ kicker: `Your verdict · ${nm}`, title: S.verdicts[v], cls: "v-" + v, rows: [["What this means", VMEANS[v]], ["Red lines", VLINES[v]]] });
  }

  function fireMove(mv) {
    if (!mv || state.firedMoves.includes(mv.id)) return [];
    state.firedMoves.push(mv.id);
    const t = state.nodes[mv.target];
    if (mv.apply === "deepfake") t.evidence.push({ tool: "submitted", s: mv.fake.s, t: mv.fake.t, fake: mv.id, exposed: t.used.has(mv.exposedBy) });
    else if (mv.apply === "spawn") { state.nodes[mv.parent].extraChildren.push(mv.target); t.visible = true; }
    else if (mv.apply === "block") t.blocked.add(mv.tool);
    else if (mv.apply === "evidence") t.evidence.push({ tool: "submitted", s: mv.evidence.s, t: mv.evidence.t });
    log(`◐ <b>The Opacity: ${mv.name}</b> (${mv.tech}, ${mv.week}). ${mv.text}`, "adversary");
    const newTools = (mv.unlocks || []).filter((u) => !state.unlocked.has(u));
    newTools.forEach((u) => state.unlocked.add(u));
    if (has3D) W.opacityFx(mv);
    return newTools;
  }

  function moveEffect(mv) {
    const tn = S.nodes[mv.target] ? S.nodes[mv.target].name : "";
    if (mv.apply === "deepfake") return `A spotless audit was added to <b>${tn}</b>'s evidence. It says everything is fine, but it might be AI-generated. Don't trust it until the 🔬 Tech Auditors check it with the <b>✓ Fake photo detector</b>.`;
    if (mv.apply === "spawn") return `A brand-new company, <b>${tn}</b>, just appeared on the map. Companies that pop up out of nowhere are often fronts for a supplier you'd reject. The 🛃 Customs Officer can use <b>◎ Who owns it?</b> to see who is really behind it.`;
    if (mv.apply === "block") return `You can no longer use <b>${S.tools[mv.tool].icon} ${S.tools[mv.tool].label}</b> at <b>${tn}</b>. If you already did, your evidence still counts. Looking from space still works.`;
    if (mv.apply === "evidence") return `<b>${tn}</b> sent new paperwork that looks clean. Paperwork from a supplier is a claim, not proof. Base your verdict on what your own tools found.`;
    return "";
  }

  // ---------- rounds ----------
  function go(phase) {
    state.phase = phase;
    state.t = settings.timers && R.timers[phase] ? R.timers[phase] : null;
    render();
  }

  function startRound(n) {
    state.round = n;
    state.roundDays = R.days[n - 1];
    state.card = null; state.vote = null; state.taskAns = null; state.signed = {}; state.notes = [];
    state.cardChoices = shuffle(R.cards).slice(0, 3);
    state.roundStart = bars();
    // The Opacity hides from your most-used tool.
    const top = Object.entries(state.toolUse).sort((a, b) => b[1] - a[1])[0];
    state.jammed = top ? top[0] : null;
    state.jamCount = top ? top[1] : 0;
    state.newTools = fireMove(S.adversaryMoves[n - 1]);
    go("alert");
  }

  function pickCard(i) {
    if (state.card || state.phase !== "alert") return;
    const c = state.cardChoices[i];
    let fx = c.fx || {}, text = c.text;
    if (c.gamble) {
      const win = Math.random() < 0.5, d = win ? -c.gamble : c.gamble;
      fx = { fl: d, lc: d, hm: d };
      text = win ? `🎉 Heads! All three red lines −${c.gamble}.` : `💥 Tails! All three red lines +${c.gamble}.`;
    }
    if (c.day) state.roundDays += c.day;
    addFx(fx, `${c.icon} Wildcard <b>${c.name}</b>: ${text}`);
    state.card = { ...c, text, fx };
    render();
  }

  // A computer seat votes for whatever is best for its own red line.
  function botVote(role, opts) {
    const bar = R.roles[role].bar;
    const sc = opts.map((o, i) => [(o.fx[bar] || 0) * 10 + LINE_IDS.reduce((s, k) => s + (o.fx[k] || 0), 0), i]);
    sc.sort((a, b) => a[0] - b[0]);
    return sc[0][1];
  }
  function roundVote() {
    const v = R.votes[state.round - 1];
    const mv = S.adversaryMoves[state.round - 1];
    return { q: v.q.replace("{t}", `<b>${S.nodes[mv.target].name}</b>`), opts: v.opts };
  }
  function chooseVote(i) {
    if (state.phase !== "vote" || state.vote !== null) return;
    const o = roundVote().opts[i];
    state.vote = i;
    addFx(o.fx, `🗳 Room vote: <b>${o.icon} ${o.label}</b> ${fxChips(o.fx)}`);
    log(`🗳 The room chose <b>${o.label}</b>.`, "");
    popup({ kicker: "🗳 Room vote result", title: `${o.icon} ${o.label}`, rows: [["What happened", `The room chose: <b>${o.label}</b>. ${o.desc}`], ["Red lines", fxChips(o.fx) || "No change."]] });
    startInvestigate();
  }

  function botTarget(t) {
    const vis = visibleIds().filter((id) => canUse(t, id));
    const n = state.nodes;
    if (t === "trace") return vis.find((id) => S.nodes[id].children.concat(n[id].extraChildren).some((c) => !n[c].visible));
    if (t === "entity") return vis.includes("bluefin") ? "bluefin" : vis.find((id) => S.nodes[id].tier >= 2);
    if (t === "c2pa") return vis.find((id) => n[id].evidence.some((e) => e.fake && !e.exposed));
    if (t === "zkp") return vis.find((id) => S.nodes[id].tier >= 2);
    return vis.find((id) => n[id].used.size === 0) || vis[0];
  }
  function startInvestigate() {
    go("investigate");
    if (!state.started) { state.started = true; if (has3D) W.start("kestrel"); }
    // Each computer seat takes one action, using at most half of the round's days in total.
    const budget = Math.floor(state.roundDays / 2);
    let botSpent = 0; const lines = [];
    for (const role of ROLE_IDS.filter(isBot)) {
      for (const t of R.roles[role].tools) {
        const target = botTarget(t);
        if (!target || botSpent + S.tools[t].cost > budget) continue;
        const r = useTool(t, target, { quiet: true });
        if (!r) continue;
        botSpent += S.tools[t].cost;
        lines.push(`🤖 ${R.roles[role].icon} <b>${R.roles[role].name}</b> used ${r.tool.icon} ${r.tool.label} on <b>${r.node.name}</b>: ${SIG_ICON[r.clue.s]} ${r.clue.t}${r.found.length ? ` <i>Found: ${r.found.map((c) => S.nodes[c].name).join(", ")}.</i>` : ""}${r.caught ? " <b>Fake caught!</b>" : ""}`);
        break;
      }
    }
    if (lines.length) popup({ kicker: "🤖 Computer seats", title: "The empty seats took a turn", rows: [["What they did", lines.join("<br><br>")], ["Days left this round", `<b>${state.roundDays}</b>. The rest are yours.`]] });
    render();
  }

  function endInvestigate() {
    if (state.phase !== "investigate") return;
    if (!settings.tasks) return toResults();
    go("task");
    if (R.tasks[state.round - 1].id === "twoperson") {
      ROLE_IDS.filter(isBot).forEach((r) => (state.signed[r] = true));
      if (!cutsNow().length || (state.signed.customs && state.signed.ngo)) finishTwoPerson(true);
      else render();
    }
  }

  function answerTask(i) {
    if (state.phase !== "task" || state.taskAns !== null) return;
    const task = R.tasks[state.round - 1];
    if (task.id === "twoperson") return;
    const ok = i === task.ok;
    state.taskAns = { i, ok };
    addFx(ok ? task.win : task.lose, `${task.icon} Room task <b>${task.name}</b>: ${ok ? "solved ✓" : "missed ✕"} ${fxChips(ok ? task.win : task.lose)}`);
    state.t = null;
    render();
  }
  function cutsNow() { return visibleIds().filter((id) => state.nodes[id].verdict === "exclude"); }
  function sign(role) {
    if (state.phase !== "task" || state.taskAns !== null) return;
    state.signed[role] = true;
    if (state.signed.customs && state.signed.ngo) finishTwoPerson(true); else render();
  }
  function finishTwoPerson(ok) {
    const task = R.tasks[3];
    const cuts = cutsNow();
    if (!ok) cuts.forEach((id) => (state.nodes[id].verdict = "remediate"));
    state.taskAns = { i: ok ? 0 : -1, ok, none: !cuts.length, downgraded: ok ? [] : cuts };
    addFx(ok ? task.win : task.lose, `${task.icon} Two-person rule: ${!cuts.length ? "no Cuts to sign" : ok ? "both signed ✓" : `not signed, so ${cuts.length} Cut${cuts.length === 1 ? " was" : "s were"} turned into Fix it ✕`} ${fxChips(ok ? task.win : task.lose)}`);
    state.t = null;
    render();
  }

  function toResults() {
    const r = R.rules;
    let leaking = 0;
    for (const id of Object.keys(S.nodes)) {
      if (!inPlay(id)) continue;
      const v = state.nodes[id].verdict, t = S.nodes[id].truth;
      if (t === "exclude" && v !== "exclude") { leaking++; addFx({ fl: r.badPerRound }); }
      if (state.round === 4) {
        if (t === "exclude" && v !== "exclude") addFx({ fl: r.badAtEnd });
        if (t === "remediate" && v !== "remediate" && v !== "exclude") addFx({ fl: r.fixableIgnored });
      }
    }
    if (leaking) state.notes.push(`⛓ Forced labour still flowing from <b>${leaking}</b> supplier${leaking > 1 ? "s" : ""} you haven't Cut (some may still be hidden): <span class="fx up">⛓ ▲ +${leaking * r.badPerRound}</span>${state.round === 4 ? ` and <span class="fx up">⛓ ▲ +${leaking * r.badAtEnd}</span> at the final ruling` : ""}`);
    const after = bars(), before = state.roundStart;
    const delta = {}; LINE_IDS.forEach((k) => (delta[k] = after[k] - before[k]));
    let right = 0, wrong = 0;
    visibleIds().forEach((id) => { const v = state.nodes[id].verdict; if (v) (v === S.nodes[id].truth ? right++ : wrong++); });
    const pts = 100 - 1.2 * LINE_IDS.reduce((s, k) => s + Math.max(0, delta[k]), 0) + (state.taskAns && state.taskAns.ok ? 10 : 0) + 5 * right - 5 * wrong;
    const grade = (R.grades.find(([min]) => pts >= min) || [0, "F"])[1];
    const crossed = LINE_IDS.find((k) => after[k] >= 100);
    state.history.push({ round: state.round, grade, delta, after, pts: Math.round(pts) });
    if (crossed) state.lost = crossed;
    go("results");
  }
  function nextRound() {
    if (state.phase !== "results") return;
    if (state.lost || state.round >= 4) { state.over = true; render(); return; }
    startRound(state.round + 1);
  }

  // ---------- explain pop-up ----------
  const MEANS = {
    red: "<b>This is a warning sign.</b> Bad suppliers usually show one or more of these. Think about <b class='c-rem'>Fix it</b> or <b class='c-exc'>Cut</b>.",
    green: "<b>This looks fine.</b> Good suppliers mostly show these. But one clean result is not proof, especially paperwork the supplier sent you.",
    grey: "<b>This tool couldn't tell either way.</b> Try a different tool on this supplier."
  };
  const VMEANS = {
    clear: "You believe this supplier is safe. Northwind keeps buying from them.",
    remediate: "You believe there's a real problem, but it can be fixed. Northwind keeps the supplier and works with them to fix it (e.g. paying back recruitment fees).",
    exclude: "You believe this supplier can't be trusted. Northwind stops buying from them. Use this for forced labour, fakes and shell companies, not for fixable problems."
  };
  const VLINES = {
    clear: "No cost now. But if this supplier really uses forced labour, ⛓ rises every round and jumps at the end.",
    remediate: `💰 +${R.rules.fixCost}. If the problem was fixable, this is the best outcome for workers. If it's state-imposed forced labour, ⛓ keeps rising.`,
    exclude: `💰 +${R.rules.cutCost} (you need a new supplier). Stops ⛓ rising if they were bad. If they were fixable or fine, 🌍 Harm moved elsewhere jumps (+${R.rules.cutGood} to +${R.rules.cutFixable}). You can change it until the last round ends.`
  };
  const popQ = [];
  let popOpen = false;
  function popup(p) { popQ.push(p); if (!popOpen) nextPop(); }
  function nextPop() {
    const p = popQ.shift();
    const el = $("#explain");
    if (!p) { popOpen = false; el.hidden = true; render(); return; }
    popOpen = true;
    const step = p.next !== false && !settings.hard && !state.over && state.phase === "investigate" && !popQ.length ? nextStep() : null;
    const next = step ? `<div class="xnext"><small>Next step</small><b>${step.title}</b><p>${step.text}</p></div>` : "";
    el.innerHTML = `<div class="xcard ${p.cls || ""}" role="dialog" aria-modal="true">
      <small class="xkick">${p.kicker}</small><h3>${p.title}</h3>
      ${p.result ? `<div class="xresult ${p.result.s}"><span class="sig ${p.result.s}">${SIG_ICON[p.result.s]}</span><div><small>${SIG[p.result.s]}</small>${p.result.t}</div></div>` : ""}
      ${(p.rows || []).map(([h, t]) => `<div class="xrow"><small>${h}</small><p>${t}</p></div>`).join("")}
      ${next}
      <button class="primary" id="xok">Got it</button></div>`;
    el.hidden = false;
    $("#xok").onclick = nextPop;
    $("#xok").focus();
  }

  // ---------- coach: "Next step" ----------
  function nextStep() {
    const n = state.nodes, sn = S.nodes;
    const vis = visibleIds();
    const who = (t) => { const r = R.roles[TOOL_ROLE[t]]; return `${r.icon} <b>${r.name}</b>${isBot(TOOL_ROLE[t]) ? " (computer seat, so anyone may press it)" : ""}`; };
    const toolStep = (title, id, t, why) => canUse(t, id) ? { title, text: `${who(t)}: ${state.selected === id ? "" : `click <b>${sn[id].name}</b>, then `}press <b>${S.tools[t].icon} ${S.tools[t].label}</b>. ${why}`, node: id, tool: t } : null;
    const own = (id) => n[id].evidence.filter((e) => e.tool !== "submitted").length;
    const ready = (id) => !n[id].verdict && (own(id) >= 2 || n[id].evidence.some((e) => (e.s === "red" && !e.fake) || (e.fake && e.exposed)));
    const callStep = (id) => ({ title: "Make the call", text: `${state.selected === id ? "Give it" : `Click <b>${sn[id].name}</b> and give it`} a verdict: <b class="c-clear">Clear</b>, <b class="c-rem">Fix it</b> or <b class="c-exc">Cut</b>. You've found enough to decide.`, node: id, verdict: true });
    if (state.roundDays <= 0) {
      const r = vis.find((id) => !n[id].verdict && n[id].evidence.length);
      return r ? callStep(r) : { title: "This round's days are used up", text: "Press <b>End investigation →</b> (top right).", end: true };
    }
    let s;
    if ((s = toolStep("Follow the paperwork", "kestrel", "trace", "It shows who supplies Kestrel."))) return s;
    const fake = S.adversaryMoves.find((m) => m.apply === "deepfake");
    if (fake && n[fake.target].visible && n[fake.target].evidence.some((e) => e.fake && !e.exposed) && (s = toolStep("Suspiciously perfect", fake.target, "c2pa", "That spotless audit might be fake."))) return s;
    if (n.bluefin.visible && !n.bluefin.verdict && (s = toolStep("Who is this?", "bluefin", "entity", "Bluefin appeared from nowhere."))) return s;
    const rd = vis.find(ready);
    if (rd) return callStep(rd);
    for (const id of vis) if (sn[id].children.concat(n[id].extraChildren).some((c) => !n[c].visible) && (s = toolStep("Go deeper", id, "trace", "Suppliers are still hidden in the fog."))) return s;
    for (const id of vis) {
      if (n[id].verdict || n[id].evidence.filter((e) => e.tool !== "submitted").length >= 2) continue;
      for (const t of ["ilo", "sat", "zkp", "entity"]) if ((s = toolStep("Gather evidence", id, t, "Two clues per supplier make a fair verdict."))) return s;
    }
    const noVerdict = vis.find((id) => !n[id].verdict && n[id].evidence.length);
    if (noVerdict) return callStep(noVerdict);
    return { title: "Nothing urgent left", text: "Press <b>End investigation →</b> (top right) to move on.", end: true };
  }

  function phaseStep() {
    if (settings.hard) return "";
    const box = (t, p) => `<div class="xnext"><small>Next step</small><b>${t}</b><p>${p}</p></div>`;
    if (state.phase === "alert") return state.card ? box("Continue to the room vote", "Press <b>Continue</b>.") : box("Pick a wildcard", "Read the alert out loud, then pick one face-down card. It could help… or hurt.");
    if (state.phase === "vote") return box("Vote as a room", "Discuss for a minute. Show hands for 1, 2 or 3 (each computer seat counts as one hand), then click the winner. The icons show which red line each choice moves.");
    if (state.phase === "task") return state.taskAns ? box("See the round's results", "Press <b>Continue</b>.") : box("Solve it together", "Talk it through, then click your answer before the timer runs out.");
    if (state.phase === "results") return box(state.lost ? "Game over" : state.round >= 4 ? "Final results" : "Next round", state.lost ? "A red line was crossed, so everyone loses. See what happened." : "Check the three red lines. If one is getting close to 100, change your plan next round.");
    return "";
  }

  // ---------- rendering ----------
  function lineBars(b, delta) {
    return LINE_IDS.map((k) => {
      const v = b[k], L = R.lines[k];
      const d = delta && delta[k] ? `<em class="${delta[k] > 0 ? "up" : "down"}">${delta[k] > 0 ? "▲ +" : "▼ "}${delta[k]}</em>` : "";
      return `<div class="line ${v >= 100 ? "crossed" : v >= 75 ? "warn" : ""}"><div class="lt"><span>${L.icon} ${L.short}</span>${d}<b>${v}<small>/100</small></b></div><div class="lbar"><i style="width:${Math.min(100, v)}%"></i></div></div>`;
    }).join("");
  }
  function phaseStrip(cur) {
    return `<div class="phstrip">${PHASES.filter(([p]) => settings.tasks || p !== "task").map(([p, name]) => `<span class="${p === cur ? "on" : ""}">${name}</span>`).join("<i>›</i>")}</div>`;
  }

  function render() {
    const cls = settings.classMode;
    document.body.classList.toggle("class-mode", cls);
    document.body.classList.toggle("hard", settings.hard);
    const inv = state.phase === "investigate";
    const budget = state.round ? Math.max(state.roundDays, R.days[state.round - 1] + (state.card && state.card.day ? state.card.day : 0)) : 0;
    $("#days").textContent = state.round ? state.roundDays : "–";
    $("#pips").innerHTML = Array.from({ length: budget }, (_, i) => `<i class="${i < state.roundDays ? "on" : ""}"></i>`).join("");
    $("#roundm").innerHTML = state.round ? `<b>${state.round}</b><span>/4 · ${(PHASES.find(([p]) => p === state.phase) || ["", ""])[1]}</span>` : "<b>–</b>";
    $("#timer").hidden = state.t == null;
    if (state.t != null) { $("#timer b").textContent = mmss(state.t); $("#timer").classList.toggle("low", state.t <= 10); }
    $("#endinv").hidden = !inv;
    $("#lines").innerHTML = `<small>Red lines · if one hits 100, everyone loses</small>${lineBars(bars())}`;

    const step = inv && !state.over ? nextStep() : null;
    const showCoach = step && !settings.hard;
    $("#coach").innerHTML = showCoach ? `<small>Next step · Round ${state.round}</small><h3>${step.title}</h3><p>${step.text}</p>` : "";
    $("#coach").hidden = !showCoach;
    $("#endinv").classList.toggle("pulse", !!(step && step.end));
    const hintOn = (cond) => (!settings.hard && cond ? " hint" : "");

    $("#strip").innerHTML = visibleIds().map((id) => {
      const n = S.nodes[id], ns = state.nodes[id];
      const reds = ns.evidence.filter((e) => e.s === "red" && !(e.fake && e.exposed)).length;
      return `<button class="chip${state.selected === id ? " sel" : ""}${n.spawned ? " sybil" : ""}${hintOn(step && step.node === id && state.selected !== id)}" data-id="${id}">
        <span class="t">T${n.tier}</span><span class="nm">${n.name}</span>
        ${ns.verdict ? `<span class="vd v-${ns.verdict}">${S.verdicts[ns.verdict]}</span>` : reds ? `<span class="vd risk">⚠ ${reds}</span>` : ""}</button>`;
    }).join("");
    $("#strip").querySelectorAll(".chip").forEach((b) => (b.onclick = () => select(b.dataset.id)));

    const id = state.selected, n = S.nodes[id], ns = state.nodes[id];
    const avail = ORDER.filter((t) => state.unlocked.has(t));
    const locked = ORDER.length - avail.length;
    const tools = avail.map((tid, i) => {
      const t = S.tools[tid], role = R.roles[TOOL_ROLE[tid]];
      const used = ns.used.has(tid), blocked = ns.blocked.has(tid), jam = state.jammed === tid;
      const dis = !inv || used || blocked || jam || state.over || t.cost > state.roundDays;
      return `<button class="tool${hintOn(step && step.node === id && step.tool === tid)}${used ? " used" : ""}${jam ? " jammed" : ""}" data-tool="${tid}" ${dis ? "disabled" : ""} title="${t.desc}">
        <span class="ticon">${t.icon}</span><span class="tname">${t.label}<small>${role.icon} ${role.name}${isBot(TOOL_ROLE[tid]) ? " 🤖" : ""} · ${t.name}</small></span>
        <span class="tcost">${jam ? "JAMMED" : blocked ? "BLOCKED" : used ? "✓ done" : t.cost + (t.cost > 1 ? " days" : " day")}</span><kbd>${i + 1}</kbd></button>`;
    }).join("") + (locked ? `<div class="locked">🔒 ${locked} more tool${locked > 1 ? "s" : ""} unlock as The Opacity makes its moves</div>` : "");
    const ev = ns.evidence.length
      ? ns.evidence.slice().reverse().map((e, ri) => {
          const idx = ns.evidence.length - 1 - ri;
          const isNew = state.lastEv && state.lastEv.id === id && state.lastEv.idx === idx;
          const label = e.tool === "submitted" ? "Sent by the supplier" : S.tools[e.tool].label;
          const fake = e.fake && e.exposed ? ` <span class="fake">FAKE · caught by the fake photo detector</span>` : "";
          return `<li class="ev ${e.s}${e.fake && e.exposed ? " struck" : ""}${isNew ? " new" : ""}"><span class="sig ${e.s}" aria-label="${SIG[e.s]}">${SIG_ICON[e.s]}</span><div><small>${label} · ${SIG[e.s]}</small><span class="et">${e.t}</span>${fake}</div></li>`;
        }).join("")
      : `<li class="empty">No evidence yet. Pick a tool above; each one costs days.</li>`;
    $("#inspector").innerHTML = `
      <div class="ihead"><span class="tierbadge">Tier ${n.tier}</span>${n.spawned ? `<span class="tierbadge sybil">appeared suddenly</span>` : ""}</div>
      <h2>${n.name}</h2><div class="sub">${n.role} · ${n.place}</div>
      <h4>Investigate</h4><div class="tools">${tools}</div>
      <h4>Evidence <span class="count">${ns.evidence.length}</span></h4><ul class="evidence">${ev}</ul>
      <h4>Your verdict</h4>
      <div class="verdicts${hintOn(step && step.verdict && step.node === id)}">${Object.entries(S.verdicts).map(([v, label]) =>
        `<button class="verdict v-${v} ${ns.verdict === v ? "on" : ""}" data-v="${v}" ${!inv || state.over ? "disabled" : ""}><kbd>${VKEY[v]}</kbd><b>${label}</b><small>${S.verdictHelp[v]}</small></button>`).join("")}</div>
      <div class="scorebox"><b>Red lines</b><span>Each day 💰+${R.rules.dayCost}</span><span>Cut 💰+${R.rules.cutCost}</span><span>Cutting a fixable or good supplier 🌍+${R.rules.cutGood}–${R.rules.cutFixable}</span><span>Bad supplier not Cut ⛓+${R.rules.badPerRound} a round</span></div>`;
    $("#inspector").querySelectorAll(".tool").forEach((b) => (b.onclick = () => useTool(b.dataset.tool)));
    $("#inspector").querySelectorAll(".verdict").forEach((b) => (b.onclick = () => setVerdict(b.dataset.v)));
    state.lastEv = null;

    $("#log").innerHTML = state.log.map((l) => `<li class="${l.cls}">${l.msg}</li>`).join("");
    renderPhase();
    if (has3D) W.sync(state);
    if (state.over) renderDebrief();
  }

  // Phase screens: at most 3 buttons each.
  function renderPhase() {
    const el = $("#phase");
    const ph = state.phase;
    if (state.over || !["alert", "vote", "task", "results"].includes(ph)) { el.hidden = true; el.dataset.key = ""; return; }
    const key = [ph, state.round, !!state.card, state.vote, JSON.stringify(state.taskAns), JSON.stringify(state.signed), settings.hard, settings.classMode].join("|");
    if (el.dataset.key === key) return; // don't rebuild for timer ticks
    el.dataset.key = key;
    const head = `<div class="phead"><span class="rnd">Round ${state.round} of 4</span>${phaseStrip(ph)}</div>`;
    let body = "", cls = "";
    if (ph === "alert") {
      cls = "alertcard";
      const mv = S.adversaryMoves[state.round - 1];
      const jam = state.jammed
        ? `<div class="jam">👁 <b>The Opacity noticed you rely on ${S.tools[state.jammed].icon} ${S.tools[state.jammed].label}</b> (used ${state.jamCount}×). This round it hides from it, so that tool is <b>jammed</b> until next round.</div>`
        : `<div class="jam">👁 The Opacity is watching which tool you use most. Next round it will hide from that one, so spread your tools out.</div>`;
      const nt = state.newTools.length ? `<div class="xrow"><small>New tool${state.newTools.length > 1 ? "s" : ""} unlocked</small><p>${state.newTools.map((u) => `${S.tools[u].icon} <b>${S.tools[u].label}</b> (${R.roles[TOOL_ROLE[u]].icon} ${R.roles[TOOL_ROLE[u]].name}): ${S.tools[u].desc}`).join("<br>")}</p></div>` : "";
      const cards = state.card
        ? `<div class="wild picked r-${state.card.rarity}"><span class="wicon">${state.card.icon}</span><div><small>${state.card.rarity} card</small><b>${state.card.name}</b><p>${state.card.text}</p>${fxChips(state.card.fx)}</div></div>
           <button class="primary big" data-act="continue">Continue to the vote →</button>`
        : `<h4>Wildcard: pick a card</h4><div class="cards3">${state.cardChoices.map((c, i) => `<button class="wild back" data-card="${i}"><span>?</span><small>Card ${i + 1}</small></button>`).join("")}</div>
           <p class="fine">The deck has 2 common, 1 rare, 1 cursed and 1 gamble card. You draw 3 face down.</p>`;
      body = `<small class="xkick">◐ The Opacity strikes · ${mv.tech} · course ${mv.week}</small><h2>${mv.name}</h2><p class="lead">${mv.text}</p>
        <div class="xrow"><small>What it means for you</small><p>${moveEffect(mv)}</p></div>${jam}${nt}${cards}`;
    } else if (ph === "vote") {
      const v = roundVote();
      const bots = ROLE_IDS.filter(isBot).map((r) => `<span>🤖 ${R.roles[r].icon} ${R.roles[r].name} → <b>${botVote(r, v.opts) + 1}</b></span>`).join("");
      const humans = ROLE_IDS.filter((r) => !isBot(r)).map((r) => R.roles[r].icon).join(" ");
      body = `<small class="xkick">🗳 Room vote</small><h2>${v.q}</h2>
        <div class="opts3">${v.opts.map((o, i) => `<button class="opt" data-opt="${i}"><span class="onum">${i + 1}</span><span class="oicon">${o.icon}</span><b>${o.label}</b><small>${o.desc}</small><span class="fxrow">${fxChips(o.fx)}</span></button>`).join("")}</div>
        <div class="votes">${humans ? `<span>🙋 ${humans}: show hands!</span>` : ""}${bots}</div>`;
    } else if (ph === "task") {
      const task = R.tasks[state.round - 1];
      const a = state.taskAns;
      let inner;
      if (task.id === "twoperson") {
        const signBtn = (r) => isBot(r) ? `<span class="signed">🤖 ${R.roles[r].icon} ${R.roles[r].name} signed</span>`
          : state.signed[r] ? `<span class="signed">✓ ${R.roles[r].icon} ${R.roles[r].name} signed</span>` : `<button class="opt sign" data-sign="${r}">${R.roles[r].icon} <b>${R.roles[r].name} signs</b></button>`;
        inner = a ? (a.none ? `<p class="lead">You haven't Cut anyone, so there was nothing to sign.</p>` : "")
          : `<div class="xrow"><small>Cuts waiting for signatures</small><p>${cutsNow().map((id) => `<b>${S.nodes[id].name}</b>`).join(", ")}</p></div>
          <p class="lead">The 🛃 Customs Officer and the ✊ Worker-Rights NGO must <b>both</b> sign before the timer runs out, or every Cut becomes <b class="c-rem">Fix it</b>.</p>
          <div class="opts3 two">${signBtn("customs")}${signBtn("ngo")}</div>`;
      } else {
        inner = `${task.body}<h4>${task.q}</h4>${a ? "" : `<div class="opts3 small">${task.opts.map((o, i) => `<button class="opt" data-ans="${i}"><span class="onum">${i + 1}</span><b>${o}</b></button>`).join("")}</div>`}`;
      }
      const res = a ? `<div class="xresult ${a.ok ? "green" : "red"}"><span class="sig ${a.ok ? "green" : "red"}">${a.ok ? "✓" : "✕"}</span><div><small>${a.ok ? "Solved" : a.i === -1 ? "Time ran out" : "Not quite"}</small>${task.why}${a.downgraded && a.downgraded.length ? `<br><br>Turned into Fix it: <b>${a.downgraded.map((id) => S.nodes[id].name).join(", ")}</b>.` : ""}<div class="fxrow">${fxChips(a.ok ? task.win : task.lose)}</div></div></div>
        <button class="primary big" data-act="results">Continue to results →</button>` : "";
      body = `<small class="xkick">${task.icon} Room task</small><h2>${task.name}</h2><p class="lead">${task.intro}</p>${inner}${res}`;
    } else if (ph === "results") {
      const h = state.history[state.history.length - 1];
      cls = "resultcard";
      body = `<div class="stamp g-${h.grade}">${h.grade}</div>
        <small class="xkick">Round ${state.round} results</small><h2>${state.lost ? `🚨 Red line crossed: ${R.lines[state.lost].name}` : state.round >= 4 ? "The final ruling is in" : "Round complete"}</h2>
        ${state.lost ? `<p class="lead bad">${R.lines[state.lost].icon} ${R.lines[state.lost].name} reached 100. When any red line is crossed, <b>everyone loses</b>, whatever their personal goals.</p>` : ""}
        <div class="lines big">${lineBars(h.after, h.delta)}</div>
        <div class="xrow"><small>What moved the lines</small><p>${state.notes.length ? state.notes.join("<br>") : ""}${state.notes.length ? "<br>" : ""}💰 Days spent and verdicts given this round also count.</p></div>
        <button class="primary big" data-act="next">${state.lost || state.round >= 4 ? "See the final results →" : `Start round ${state.round + 1} →`}</button>`;
    }
    el.innerHTML = `<div class="card phasecard ${cls}">${head}${body}${phaseStep()}</div>`;
    el.hidden = false;
    el.querySelectorAll("[data-card]").forEach((b) => (b.onclick = () => pickCard(+b.dataset.card)));
    el.querySelectorAll("[data-opt]").forEach((b) => (b.onclick = () => chooseVote(+b.dataset.opt)));
    el.querySelectorAll("[data-ans]").forEach((b) => (b.onclick = () => answerTask(+b.dataset.ans)));
    el.querySelectorAll("[data-sign]").forEach((b) => (b.onclick = () => sign(b.dataset.sign)));
    const act = el.querySelector("[data-act]");
    if (act) act.onclick = () => ({ continue: () => go("vote"), results: toResults, next: nextRound })[act.dataset.act]();
  }

  // ---------- debrief ----------
  function finalReport() {
    const b = bars();
    const ruled = visibleIds().filter((id) => state.nodes[id].verdict);
    const ctx = {
      bars: b,
      cuts: ruled.filter((id) => state.nodes[id].verdict === "exclude").length,
      verdict: (id) => state.nodes[id] && state.nodes[id].visible ? state.nodes[id].verdict : null,
      ruledWithEvidence: ruled.length > 0 && ruled.every((id) => state.nodes[id].evidence.filter((e) => e.tool !== "submitted").length >= 2),
      fakeExposed: Object.values(state.nodes).some((ns) => ns.evidence.some((e) => e.fake && e.exposed))
    };
    const won = !state.lost;
    const roles = ROLE_IDS.map((r) => {
      const role = R.roles[r], pub = role.check.pub(ctx), sec = role.check.sec(ctx);
      return { r, role, pub, sec, pts: won ? 10 + (pub ? 10 : 0) + (sec ? 15 : 0) : 0 };
    });
    const rows = Object.entries(S.nodes).filter(([id]) => inPlay(id)).map(([id, node]) => {
      const ns = state.nodes[id];
      const status = !ns.visible ? "hidden" : !ns.verdict ? "none" : ns.verdict === node.truth ? "ok" : "no";
      return { id, node, ns, status };
    });
    const leaked = rows.filter((x) => x.node.truth === "exclude" && x.ns.verdict !== "exclude");
    let headline;
    if (state.lost === "fl" || (won && leaked.length)) headline = { tone: "bad", kicker: "BREAKING", h: `Forced labour found in ${BRAND} EV batteries`, sub: leaked.length ? `Investigators trace parts to ${leaked.map((x) => x.node.name).join(" and ")}.` : "The red line on forced labour was crossed." };
    else if (state.lost === "lc") headline = { tone: "bad", kicker: "BUSINESS", h: `${BRAND} launch collapses under costs`, sub: "Endless checks and replacement suppliers sank the budget. Doing the right thing has to stay affordable." };
    else if (state.lost === "hm") headline = { tone: "bad", kicker: "INVESTIGATION", h: `${BRAND} 'clean-up' left workers worse off`, sub: "Cut suppliers sold to unmonitored buyers. The harm didn't end, it moved out of sight." };
    else if (b.hm >= 40 || b.fl >= 40 || b.lc >= 80) headline = { tone: "mixed", kicker: "BUSINESS", h: `${BRAND} launches, but questions remain`, sub: "The chain held, but only just. Critics point to the red lines that came close." };
    else headline = { tone: "good", kicker: "GOOD NEWS", h: `${BRAND} launches with a clean battery chain`, sub: "Investigators praised for stopping forced-labour goods without abandoning vulnerable workers." };
    return { b, won, roles, rows, headline };
  }

  function renderDebrief() {
    if (!$("#debrief").hidden) return;
    const r = finalReport(), H = r.headline;
    const cards = r.rows.map(({ node, ns, status }) => `
      <div class="rcard ${status === "ok" ? "ok" : status === "none" ? "" : "no"}">
        <div class="rtop"><b>${node.name}</b><span class="pts">${status === "ok" ? "✓" : status === "none" ? "–" : "✕"}</span></div>
        <div class="rrow"><span>You said</span>${ns.verdict ? `<span class="vd v-${ns.verdict}">${S.verdicts[ns.verdict]}</span>` : `<span class='vd'>${ns.visible ? "—" : "never found"}</span>`}
          <span>Truth</span><span class="vd v-${node.truth}">${S.verdicts[node.truth]}</span></div>
        <p>${node.why}</p></div>`).join("");
    const stamps = state.history.map((h) => `<div class="mini"><span class="stamp sm g-${h.grade}">${h.grade}</span><small>Round ${h.round}</small></div>`).join("");
    const roleRows = r.roles.map(({ role, pub, sec, pts, r: id }) => `<tr><td>${role.icon} <b>${role.name}</b>${isBot(id) ? " 🤖" : ""}</td>
      <td class="${pub ? "y" : "n"}">${pub ? "✓" : "✕"} <small>${role.pub}</small></td><td class="${sec ? "y" : "n"}">${sec ? "✓" : "✕"} <small>${role.sec}</small></td><td class="pts">${pts}</td></tr>`).join("");
    $("#debrief").innerHTML = `
      <div class="card debrief">
        <div class="paper ${H.tone}"><small>The Daily Ledger · ${H.kicker}</small><h2>${H.h}</h2><p>${H.sub}</p></div>
        <div class="teamres ${r.won ? "win" : "lose"}"><b>${r.won ? "🏆 The team held every red line" : `🚨 Everyone loses: ${R.lines[state.lost].name} crossed the red line`}</b>
          <span>${S.caseTitle}</span></div>
        <div class="lines big">${lineBars(r.b)}</div>
        <div class="stamps">${stamps}</div>
        <h4>Public goals and secret goals ${r.won ? "" : "<small>(points don't count: the team lost)</small>"}</h4>
        <table class="roles"><tr><th>Role</th><th>Public goal</th><th>Secret goal</th><th>Points</th></tr>${roleRows}</table>
        <p class="fine">Points: team holds the red lines +10 · public goal +10 · secret goal +15.</p>
        <h4>What was really going on</h4>
        <div class="rcards">${cards}</div>
        <details class="weeks"><summary>The course behind the game</summary><ul>
          ${Object.values(S.tools).map((t) => `<li>${t.icon} <b>${t.label}</b> = ${t.name} · ${t.week}</li>`).join("")}
          ${S.adversaryMoves.map((m) => `<li>◐ <b>${m.name}</b> = ${m.tech} · ${m.week}</li>`).join("")}
        </ul></details>
        <div class="again"><button id="again" class="primary big">Play a new case →</button><span>The answers change every game.</span></div>
      </div>`;
    $("#debrief").hidden = false;
    $("#again").onclick = () => { location.href = location.pathname; };
  }

  // ---------- setup, role cards, practice ----------
  function renderSetup() {
    $("#seats").innerHTML = ROLE_IDS.map((r) => `<label class="seat"><input type="checkbox" data-seat="${r}" ${settings.seats.has(r) ? "checked" : ""}>
      <span class="sicon">${R.roles[r].icon}</span><span><b>${R.roles[r].name}</b><small>${R.roles[r].tools.map((t) => S.tools[t].icon + " " + S.tools[t].label).join(" · ")}</small></span></label>`).join("");
    $("#seats").querySelectorAll("[data-seat]").forEach((c) => (c.onchange = () => { c.checked ? settings.seats.add(c.dataset.seat) : settings.seats.delete(c.dataset.seat); saveSettings(); }));
    [["opt-tasks", "tasks"], ["opt-timers", "timers"], ["opt-practice", "practice"], ["opt-hard", "hard"], ["opt-class", "classMode"]].forEach(([elId, k]) => {
      const c = $("#" + elId); c.checked = settings[k];
      c.onchange = () => { settings[k] = c.checked; saveSettings(); render(); if (k === "classMode") setTimeout(() => W.resize && W.resize(), 50); };
    });
  }

  let roleQueue = [], roleShown = false;
  function showRoleCards() {
    roleQueue = ROLE_IDS.filter((r) => settings.seats.has(r));
    roleShown = false;
    nextRoleCard();
  }
  function nextRoleCard() {
    const el = $("#rolecard");
    const r = roleQueue[0];
    if (!r) { el.hidden = true; afterRoles(); return; }
    const role = R.roles[r], seated = ROLE_IDS.filter((x) => settings.seats.has(x));
    el.innerHTML = roleShown
      ? `<div class="card rolec"><span class="sicon big">${role.icon}</span><small class="xkick">Your role</small><h2>${role.name}</h2>
          <div class="xrow"><small>Your tools</small><p>${role.tools.map((t) => `${S.tools[t].icon} <b>${S.tools[t].label}</b>: ${S.tools[t].desc}`).join("<br>")}</p></div>
          <div class="xrow"><small>Public goal (tell everyone)</small><p>${role.pub}</p></div>
          <div class="xrow secret"><small>🤫 Secret goal (keep it to yourselves)</small><p>${role.sec}</p></div>
          <p class="fine">If any red line is crossed, everyone loses, including you.</p>
          <button class="primary big" id="rolenext">Got it, hide our card</button></div>`
      : `<div class="card rolec"><small class="xkick">Role cards · ${seated.indexOf(r) + 1} of ${seated.length}</small>
          <h2>Pass the screen to<br><span class="sicon big">${role.icon}</span><br>${role.name}</h2>
          <p class="lead">Everyone else, look away for a moment!</p>
          <button class="primary big" id="rolenext">Show our role</button></div>`;
    el.hidden = false;
    $("#rolenext").onclick = () => { if (roleShown) roleQueue.shift(); roleShown = !roleShown; nextRoleCard(); };
  }
  function afterRoles() { if (settings.practice) startPractice(); else startRound(1); }

  // A 60-second scripted practice round. It doesn't touch the real game.
  const PR = [{ name: "Alert", t: 10 }, { name: "Room vote", t: 12 }, { name: "Investigate", t: 15 }, { name: "Room task", t: 15 }, { name: "Results", t: 8 }];
  let pr = null;
  function startPractice() { pr = { i: 0, t: PR[0].t, done: false }; renderPractice(); }
  function practiceNext() { pr.i++; if (pr.i >= PR.length) return endPractice(); pr.t = PR[pr.i].t; pr.done = false; renderPractice(); }
  function endPractice() { pr = null; $("#practice").hidden = true; startRound(1); }
  function renderPractice() {
    const el = $("#practice");
    const strip = `<div class="phstrip">${PR.map((p, i) => `<span class="${i === pr.i ? "on" : ""}">${p.name}</span>`).join("<i>›</i>")}</div>`;
    const box = (t, p) => `<div class="xnext"><small>Next step</small><b>${t}</b><p>${p}</p></div>`;
    let body = "";
    if (pr.i === 0) body = `<small class="xkick">◐ Practice alert</small><h2>The Opacity is watching</h2><p class="lead">Each round starts with an alert: The Opacity's new trick, and which of your tools it's hiding from. Then you draw a wildcard.</p>
      ${pr.done ? `<div class="wild picked r-common"><span class="wicon">☕</span><div><small>common card</small><b>Free coffee</b><p>No effect. It's practice!</p></div></div>` : `<div class="cards3">${[1, 2, 3].map((i) => `<button class="wild back" data-p="1"><span>?</span><small>Card ${i}</small></button>`).join("")}</div>`}
      ${box(pr.done ? "Wait for the vote" : "Pick any card", pr.done ? "Real cards can help, hurt, or gamble." : "Click one of the three cards.")}`;
    if (pr.i === 1) body = `<small class="xkick">🗳 Practice vote</small><h2>What's for the team lunch?</h2>
      ${pr.done ? `<p class="lead">Lunch ordered! In real votes, the icons show which red line each option moves: <span class="fx up">⛓ ▲</span> forced labour, <span class="fx up">💰 ▲</span> launch cost, <span class="fx up">🌍 ▲</span> harm moved elsewhere.</p>`
        : `<div class="opts3">${[["🍕", "Pizza", { lc: 3 }], ["🥗", "Salads", { lc: 5, hm: -2 }], ["🌮", "Tacos", { lc: 2 }]].map(([ic, l, fx], k) => `<button class="opt" data-p="1"><span class="onum">${k + 1}</span><span class="oicon">${ic}</span><b>${l}</b><span class="fxrow">${fxChips(fx)}</span></button>`).join("")}</div>`}
      ${box("Show hands, then click", "The room votes by hands; one person clicks the winner.")}`;
    if (pr.i === 2) body = `<small class="xkick">🔍 Practice investigation</small><h2>Use a tool</h2><p class="lead">In real rounds your drone flies to a company on the 3D map and you press tools in the panel on the right. Each tool belongs to one role.</p>
      ${pr.done ? `<div class="xresult grey"><span class="sig grey">?</span><div><small>Unclear</small>Ledger shows one cell supplier: Harbor Cell Tech. A new company appears out of the fog!</div></div>`
        : `<div class="tools one"><button class="tool" data-p="1"><span class="ticon">⛓</span><span class="tname">Follow the paperwork<small>🏷 Northwind Brand's tool</small></span><span class="tcost">1 day</span></button></div>`}
      ${box(pr.done ? "Every clue gets a pop-up" : "Press the tool", pr.done ? "⚠ means risk, ✓ looks OK, ? unclear. You give each company a verdict: Clear, Fix it or Cut." : "Try it. It's free in practice.")}`;
    if (pr.i === 3) {
      const WC = R.whisper, flash = pr.t > PR[3].t - 4;
      body = `<small class="xkick">${WC.icon} Practice room task</small><h2>${WC.name}</h2><p class="lead">${WC.intro}</p>
        ${pr.done ? `<div class="xresult ${pr.ok ? "green" : "red"}"><span class="sig ${pr.ok ? "green" : "red"}">${pr.ok ? "✓" : "✕"}</span><div><small>${pr.ok ? "Correct" : "Not quite"}</small>The code was ${WC.codes[WC.ok]}. Real tasks are about evidence: chains of custody, interviews, fake messages.</div></div>`
          : flash ? `<div class="code">${WC.codes[WC.ok]}</div>` : `<h4>Which code did you see?</h4><div class="opts3 small">${shuffle([0, 1, 2]).map((k) => `<button class="opt" data-w="${k}"><b>${WC.codes[k]}</b></button>`).join("")}</div>`}
        ${box(flash && !pr.done ? "Memorise it!" : "Pick the code", "Room tasks are timed. Work together.")}`;
    }
    if (pr.i === 4) body = `<div class="stamp g-S">S</div><small class="xkick">Practice results</small><h2>You're ready</h2>
      <p class="lead">Each round ends with a grade stamp (S to F) and the three red lines. <b>If any line reaches 100, everyone loses.</b></p>
      <div class="lines big">${lineBars({ fl: 12, lc: 20, hm: 5 })}</div>`;
    el.innerHTML = `<div class="card phasecard"><div class="phead"><span class="rnd">Practice · 60 seconds</span>${strip}<span class="ptime">${pr.t}s</span></div>${body}
      <div class="prbtns"><button class="${pr.i === 4 ? "primary big" : "ghost"}" id="prskip">${pr.i === 4 ? "Start round 1 →" : "Skip practice"}</button></div></div>`;
    el.hidden = false;
    el.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { pr.done = true; renderPractice(); }));
    el.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { pr.done = true; pr.ok = +b.dataset.w === R.whisper.ok; renderPractice(); }));
    $("#prskip").onclick = endPractice;
  }

  // ---------- timers ----------
  setInterval(() => {
    if (pr) {
      pr.t -= 1;
      if (pr.t <= 0) return practiceNext();
      if (pr.i === 3 && pr.t === PR[3].t - 4) return renderPractice();
      const e = $("#practice .ptime"); if (e) e.textContent = pr.t + "s";
      return;
    }
    if (state.t == null || popOpen || state.over || !$("#rolecard").hidden) return;
    state.t -= 1;
    if (state.t > 0) { $("#timer b").textContent = mmss(state.t); $("#timer").classList.toggle("low", state.t <= 10); return; }
    state.t = null;
    const ph = state.phase;
    if (ph === "alert") {
      if (!state.card) { pickCard(Math.floor(Math.random() * 3)); popup({ kicker: "⏰ Time's up", title: `Card drawn for you: ${state.card.icon} ${state.card.name}`, rows: [["Effect", state.card.text]] }); }
      go("vote");
    } else if (ph === "vote") {
      const v = roundVote(), tally = [0, 0, 0];
      ROLE_IDS.filter(isBot).forEach((r) => tally[botVote(r, v.opts)]++);
      const most = Math.max(...tally);
      chooseVote(most ? tally.indexOf(most) : 1);
    } else if (ph === "investigate") endInvestigate();
    else if (ph === "task") { if (R.tasks[state.round - 1].id === "twoperson") finishTwoPerson(false); else answerTask(-1); }
  }, 1000);

  // ---------- boot ----------
  state = newState();
  log(`A shipment of <b>${S.product}</b> for ${S.brand} is held at the border. You have ${S.reviewDays} review days over 4 rounds.`, "");
  has3D = !!(W.init && W.init($("#stage"), $("#labels"), { scenario: S, onPick: (id) => select(id) }));
  document.body.classList.toggle("no3d", !has3D);
  $("#casefile").textContent = `Case file ${S.caseId.toUpperCase()} of ${caseIds.length}`;
  renderSetup();

  $("#endinv").onclick = endInvestigate;
  $("#how").onclick = () => popup({ kicker: "How to play", title: "4 rounds, 3 red lines", next: false, rows: [
    ["Goal", "Work as a team to find the bad suppliers in 14 review days, without crossing a red line."],
    ["Each round", "① <b>Alert</b>: The Opacity's trick + a wildcard card · ② <b>Room vote</b> · ③ <b>Investigate</b> with the drone and tools · ④ <b>Room task</b> · ⑤ <b>Results</b> with a grade stamp."],
    ["Red lines", "⛓ Forced labour let through · 💰 Launch cost · 🌍 Harm moved elsewhere. If any reaches 100, <b>everyone loses</b>."],
    ["Roles", ROLE_IDS.map((r) => `${R.roles[r].icon} <b>${R.roles[r].name}</b>: ${R.roles[r].tools.map((t) => S.tools[t].label).join(", ")}${isBot(r) ? " (computer)" : ""}`).join("<br>")],
    ["Verdicts", "<b class='c-clear'>Clear</b> keep buying · <b class='c-rem'>Fix it</b> keep and fix · <b class='c-exc'>Cut</b> stop buying. You can change verdicts until the last round ends."]] });
  $("#begin").onclick = () => {
    $("#intro").hidden = true;
    render();
    if (DEMO) return startRound(1);
    showRoleCards();
  };
  $("#mapview").onclick = () => { if (!has3D) return; W.setView(W.getView() === "overview" ? "follow" : "overview"); $("#mapview").classList.toggle("on", W.getView() === "overview"); };
  $("#logtoggle").onclick = () => $("#logbox").classList.toggle("open");

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || state.over || !$("#intro").hidden) return;
    if (popOpen) { if (e.key === "Enter" || e.key === "Escape" || e.key === " ") { e.preventDefault(); nextPop(); } return; }
    const k = e.key.toUpperCase();
    if (state.phase === "vote" && /^[1-3]$/.test(k)) return chooseVote(+k - 1);
    if (state.phase === "task" && /^[1-3]$/.test(k)) return answerTask(+k - 1);
    if (state.phase === "alert" && !state.card && /^[1-3]$/.test(k)) return pickCard(+k - 1);
    if (state.phase !== "investigate") return;
    const avail = ORDER.filter((t) => state.unlocked.has(t));
    if (/^[1-6]$/.test(k) && avail[+k - 1]) useTool(avail[+k - 1]);
    else if (k === "A") setVerdict("clear");
    else if (k === "B") setVerdict("remediate");
    else if (k === "C") setVerdict("exclude");
    else if (k === "M") $("#mapview").click();
  });
  render();

  // ?demo plays a whole game by following its own "Next step" hints (for testing and class demos).
  // ?demo=lose plays badly on purpose to show the losing path.
  if (DEMO) {
    const lose = DEMO === "lose";
    let acts = 0;
    $("#begin").click();
    setInterval(() => {
      if (state.over) return;
      if (popOpen) return nextPop();
      const ph = state.phase;
      if (ph === "alert") return state.card ? go("vote") : pickCard(0);
      if (ph === "vote") return chooseVote(lose ? 0 : 1);
      if (ph === "task") {
        const task = R.tasks[state.round - 1];
        if (state.taskAns) return toResults();
        if (task.id === "twoperson") return lose ? finishTwoPerson(false) : (sign("customs"), sign("ngo"));
        return answerTask(lose ? (task.ok + 1) % 3 : task.ok);
      }
      if (ph === "results") { acts = 0; return nextRound(); }
      if (ph !== "investigate") return;
      if (++acts > 14) return endInvestigate();
      const step = nextStep();
      if (step.end) return endInvestigate();
      if (step.node && state.selected !== step.node) return select(step.node);
      if (step.tool) return useTool(step.tool);
      if (step.verdict) { state.nodes[step.node].verdict = lose ? "clear" : S.nodes[step.node].truth; return render(); }
      endInvestigate();
    }, 700);
    if (has3D) setInterval(() => { document.body.dataset.drone = JSON.stringify(W.debug()); }, 250);
  }
})();
