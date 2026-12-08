(function () {
  "use strict";
  const $ = (sel) => document.querySelector(sel);
  const W = window.World || { ok: false };
  const params = new URLSearchParams(location.search);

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

  const TEAM = { trace: 1, sat: 2, ilo: 3, entity: 4, zkp: 5, c2pa: 6 };
  const SIG = { red: "Risk", green: "Looks OK", grey: "Unclear" };
  const SIG_ICON = { red: "⚠", green: "✓", grey: "?" };
  const VKEY = { clear: "A", remediate: "B", exclude: "C" };

  const settings = {
    hard: params.has("hard") || localStorage.getItem("opacity-hard") === "1",
    classMode: params.has("class") || localStorage.getItem("opacity-class") === "1"
  };

  let state, has3D = false;

  // ---------- state ----------
  function newState() {
    const nodes = {};
    for (const [id, n] of Object.entries(S.nodes))
      nodes[id] = { id, visible: !!n.visible, verdict: null, evidence: [], used: new Set(), blocked: new Set(), extraChildren: [] };
    const unlocked = new Set(Object.keys(S.tools).filter((t) => S.tools[t].start));
    return { daysLeft: S.reviewDays, spent: 0, selected: "kestrel", nodes, unlocked, firedMoves: [], log: [], over: false, started: false, lastEv: null, timer: 60 };
  }
  const log = (msg, cls) => state.log.unshift({ msg, cls: cls || "" });
  const isBad = (id) => S.nodes[id].truth === "exclude";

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

  function spendDays(n) {
    state.daysLeft = Math.max(0, state.daysLeft - n);
    state.spent += n;
    state.timer = 60;
  }

  function useTool(toolId) {
    if (state.over || !state.unlocked.has(toolId)) return;
    const id = state.selected, ns = state.nodes[id], node = S.nodes[id], tool = S.tools[toolId];
    if (ns.used.has(toolId) || ns.blocked.has(toolId)) return;
    if (tool.cost > state.daysLeft) { toast(`Not enough days left for ${tool.label}.`, "warn"); return; }

    spendDays(tool.cost);
    ns.used.add(toolId);
    const clue = node.clues[toolId];
    ns.evidence.push({ tool: toolId, s: clue.s, t: clue.t });
    state.lastEv = { id, idx: ns.evidence.length - 1 };
    log(`${tool.icon} ${tool.label} → <b>${node.name}</b>: ${clue.t}`, clue.s);
    if (has3D) W.toolFx(toolId, id, clue.s);

    const found = toolId === "trace" ? node.children.concat(ns.extraChildren).filter((c) => !state.nodes[c].visible) : [];
    found.forEach((c) => { reveal(c); });
    if (toolId === "c2pa") {
      let caught = false;
      ns.evidence.forEach((e) => {
        if (e.fake && !e.exposed) {
          e.exposed = true; caught = true;
          log(`✓ ${S.adversaryMoves.find((m) => m.id === e.fake).exposed}`, "red");
          state.caughtNow = true;
        }
      });
      if (has3D) W.stamp(id, caught ? "FAKE" : "REAL", caught ? "#fb7185" : "#6ee7a8");
    }
    const rows = [["What you did", `${tool.desc} It cost <b>${tool.cost} day${tool.cost > 1 ? "s" : ""}</b>, so you have <b>${state.daysLeft}</b> left.`]];
    if (toolId === "c2pa") rows.push(["What it means", state.caughtNow
      ? "<b>You caught a fake!</b> The 'clean' audit this supplier sent was AI-generated, so it has been crossed out. Its good news no longer counts, and the supplier was hiding something."
      : "The documents here are genuine. Nothing was faked at this supplier, at least not yet."]);
    else rows.push(["What it means", MEANS[clue.s]]);
    if (found.length) rows.push(["New suppliers found", `${found.map((c) => `<b>${S.nodes[c].name}</b>`).join(", ")} ${found.length > 1 ? "were" : "was"} hiding in the fog. They're now on the map and in the bar at the bottom.`]);
    state.caughtNow = false;
    popup({ kicker: `${tool.icon} ${tool.label} · ${node.name}`, title: clue.s === "red" ? "You found a warning sign" : clue.s === "green" ? "Nothing wrong found here" : "No clear answer", result: { s: clue.s, t: clue.t }, rows, next: false });
    afterTurn();
  }

  function afterTurn() {
    runAdversary();
    if (state.daysLeft <= 0 && !state.over) endGame("The review window has closed.");
    // let the last pop-up of this turn carry the "what to do next" hint
    if (popQ.length) popQ[popQ.length - 1].next = true;
    else if (popOpen && !state.over) { const cur = $("#explain .xcard"); if (cur && !cur.querySelector(".xnext") && !settings.hard) { const st = nextStep(); cur.querySelector("#xok").insertAdjacentHTML("beforebegin", `<div class="xnext"><small>What to do next</small><b>${st.title.replace(/^Step \d · /, "")}</b><p>${st.text}</p></div>`); } }
    render();
  }

  function runAdversary() {
    for (const mv of S.adversaryMoves) {
      if (state.firedMoves.includes(mv.id) || state.spent < mv.atDay) continue;
      state.firedMoves.push(mv.id);
      const t = state.nodes[mv.target];
      if (mv.apply === "deepfake") t.evidence.push({ tool: "submitted", s: mv.fake.s, t: mv.fake.t, fake: mv.id, exposed: t.used.has(mv.exposedBy) });
      else if (mv.apply === "spawn") { state.nodes[mv.parent].extraChildren.push(mv.target); t.visible = true; }
      else if (mv.apply === "block") t.blocked.add(mv.tool);
      else if (mv.apply === "evidence") t.evidence.push({ tool: "submitted", s: mv.evidence.s, t: mv.evidence.t });
      log(`◐ <b>The Opacity: ${mv.name}</b> (${mv.tech}, ${mv.week}). ${mv.text}`, "adversary");
      const newTools = (mv.unlocks || []).filter((u) => !state.unlocked.has(u));
      newTools.forEach((u) => state.unlocked.add(u));
      showAdversaryBanner(mv, newTools);
      if (has3D) W.opacityFx(mv);
      break; // one move at a time keeps it readable
    }
  }

  function moveEffect(mv) {
    const tn = S.nodes[mv.target] ? S.nodes[mv.target].name : "";
    if (mv.apply === "deepfake") return `A spotless audit was added to <b>${tn}</b>'s evidence. It says everything is fine, but it might be AI-generated. Don't trust it until you check it with the <b>✓ Fake photo detector</b>.`;
    if (mv.apply === "spawn") return `A brand-new company, <b>${tn}</b>, just appeared on the map. Companies that pop up out of nowhere are often fronts for a supplier you'd reject. Use <b>◎ Who owns it?</b> to see who is really behind it.`;
    if (mv.apply === "block") return `You can no longer use <b>${S.tools[mv.tool].icon} ${S.tools[mv.tool].label}</b> at <b>${tn}</b>. If you already did, your evidence still counts. Other tools, like looking from space, still work.`;
    if (mv.apply === "evidence") return `<b>${tn}</b> sent new paperwork that looks clean. Paperwork from a supplier is a claim, not proof. Base your verdict on what your own tools found.`;
    return "";
  }
  function showAdversaryBanner(mv, newTools) {
    const rows = [["What happened", mv.text], ["What it means for you", moveEffect(mv)]];
    if (newTools.length) rows.push([`New tool${newTools.length > 1 ? "s" : ""} unlocked`, newTools.map((u) => `${S.tools[u].icon} <b>${S.tools[u].label}</b>: ${S.tools[u].desc}`).join("<br>")]);
    rows.push(["Real-world name", `${mv.tech} (course ${mv.week})`]);
    popup({ kicker: "◐ The Opacity fights back", title: mv.name, rows, cls: "opacity", next: false });
    return;
    const b = $("#adversary-banner");
    const unlock = newTools.length ? `<em>New tool${newTools.length > 1 ? "s" : ""} unlocked: ${newTools.map((u) => `${S.tools[u].icon} ${S.tools[u].label}`).join(", ")}</em>` : "";
    b.innerHTML = `<span class="skull">◐</span><div><small>The Opacity strikes · ${mv.tech}</small><b>${mv.name}</b><span>${mv.text}</span>${unlock}</div>`;
    b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  }

  function setVerdict(v) {
    if (state.over) return;
    const ns = state.nodes[state.selected];
    ns.verdict = ns.verdict === v ? null : v;
    state.timer = 60;
    render();
    const nm = S.nodes[state.selected].name;
    if (!ns.verdict) popup({ kicker: "Verdict removed", title: `${nm} has no verdict`, rows: [["What happened", "You un-picked your verdict. Pick Clear, Fix it or Cut again before you submit."]] });
    else popup({ kicker: `Your verdict · ${nm}`, title: `${S.verdicts[v]}`, cls: "v-" + v, rows: [["What this means", VMEANS[v]], ["Scoring", "You'll find out at the end whether you were right: <b>+15</b> if right, <b>−10</b> if wrong. You can change it any time before you press <b>Submit ruling</b>."]] });
  }

  function endGame(reason) { state.over = true; state.endReason = reason; }

  // ---------- explain pop-up: says exactly what just happened ----------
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
  const popQ = [];
  let popOpen = false;
  function popup(p) { popQ.push(p); if (!popOpen) nextPop(); }
  function nextPop() {
    const p = popQ.shift();
    const el = $("#explain");
    if (!p) { popOpen = false; el.hidden = true; return; }
    popOpen = true;
    const step = !settings.hard && !state.over ? nextStep() : null;
    const next = p.next !== false && step ? `<div class="xnext"><small>What to do next</small><b>${step.title.replace(/^Step \d · /, "")}</b><p>${step.text}</p></div>` : "";
    el.innerHTML = `<div class="xcard ${p.cls || ""}" role="dialog" aria-modal="true">
      <small class="xkick">${p.kicker}</small><h3>${p.title}</h3>
      ${p.result ? `<div class="xresult ${p.result.s}"><span class="sig ${p.result.s}">${SIG_ICON[p.result.s]}</span><div><small>${SIG[p.result.s]}</small>${p.result.t}</div></div>` : ""}
      ${(p.rows || []).map(([h, t]) => `<div class="xrow"><small>${h}</small><p>${t}</p></div>`).join("")}
      ${next}
      <button class="primary" id="xok">Got it</button></div>`;
    el.hidden = false;
    $("#xok").onclick = nextPop;
    $("#xok").focus();
    if (params.has("demo")) setTimeout(() => { if (el.querySelector("#xok")) nextPop(); }, 2000);
  }

  // ---------- coach ----------
  function nextStep() {
    const n = state.nodes, sn = S.nodes;
    const vis = Object.keys(n).filter((id) => n[id].visible);
    const low = state.daysLeft <= 3 ? `⏳ Only ${state.daysLeft} days left. ` : "";
    const fakeMove = S.adversaryMoves.find((m) => m.apply === "deepfake");

    if (!n.kestrel.used.has("trace"))
      return { title: "Step 1 · Follow the paperwork", text: "Your drone is at <b>Kestrel Assembly</b>, who built your batteries. Press <b>⛓ Follow the paperwork</b> to see who supplies them.", node: "kestrel", tool: "trace" };
    if (n.harbor.visible && n.harbor.used.size === 0)
      return { title: "Step 2 · Fly upstream", text: "A supplier appeared out of the fog. Click <b>Harbor</b> to fly there, then try <b>⊙ Look from space</b>.", node: "harbor", tool: "sat" };
    const t = fakeMove && n[fakeMove.target];
    if (fakeMove && state.firedMoves.includes(fakeMove.id) && t.visible && t.evidence.some((e) => e.fake && !e.exposed))
      return { title: "Suspiciously perfect", text: low + `${sn[fakeMove.target].name} sent a spotless audit. Fly there and use the new <b>✓ Fake photo detector</b>.`, node: fakeMove.target, tool: "c2pa" };
    if (state.firedMoves.includes("sybil") && n.bluefin.used.size === 0 && !n.bluefin.verdict)
      return { title: "Who is this?", text: low + "<b>Bluefin Trading</b> appeared from nowhere. Fly over and use the new <b>◎ Who owns it?</b>", node: "bluefin", tool: "entity" };
    const untraced = vis.find((id) => sn[id].children.some((c) => !n[c].visible));
    if (untraced && state.daysLeft >= 1)
      return { title: "Go deeper", text: low + `Suppliers are still hidden in the fog. Fly to <b>${sn[untraced].name}</b> and <b>⛓ Follow the paperwork</b>.`, node: untraced, tool: "trace" };
    const noEv = vis.find((id) => n[id].used.size === 0 && !n[id].verdict);
    if (noEv && state.daysLeft >= 1)
      return { title: "Gather evidence", text: low + `You haven't checked <b>${sn[noEv].name}</b> yet. Talking to workers is the strongest evidence.`, node: noEv };
    const noVerdict = vis.find((id) => !n[id].verdict);
    if (noVerdict)
      return { title: "Make the call", text: low + `Give <b>${sn[noVerdict].name}</b> a verdict: <b class="c-clear">Clear</b>, <b class="c-rem">Fix it</b> or <b class="c-exc">Cut</b>.`, node: noVerdict, verdict: true };
    return { title: "Ready to rule", text: "Every supplier has a verdict. Press <b>Submit ruling</b> to see the headline.", submit: true };
  }

  // ---------- scoring ----------
  function score() {
    let pts = 0; const rows = []; const consequences = [];
    for (const [id, node] of Object.entries(S.nodes)) {
      const ns = state.nodes[id], truth = node.truth;
      let delta = 0, status;
      if (!ns.visible) {
        if (node.spawned) continue;
        if (truth !== "clear") { delta = -10; status = "Missed (hidden)"; } else status = "Never found (was fine)";
      } else if (!ns.verdict) {
        if (truth !== "clear") { delta = -5; status = "No verdict"; } else status = "No verdict (was fine)";
      } else if (ns.verdict === truth) { delta = 15; status = "Correct"; }
      else { delta = -10; status = "Wrong"; }
      pts += delta; rows.push({ id, node, ns, delta, status });
      if (truth === "remediate" && ns.verdict === "exclude" && node.kind === "pits") consequences.push("<b>Cut and run.</b> You cut off the artisanal miners. They sell to an unmonitored trader instead; the child-labour risk didn't end, it just left your view. (Weeks 3, 9)");
      else if (truth === "remediate" && ns.verdict === "exclude") consequences.push(`<b>Cut and run.</b> ${node.name}'s problems were fixable. Cutting them off left their workers with no job and no help. (Weeks 3, 9)`);
      if (truth === "exclude" && ns.verdict === "remediate" && !node.spawned) consequences.push(`<b>Audit theatre.</b> You tried to fix state-imposed forced labour at ${node.name}. Auditors can't get in and workers can't speak freely. (Weeks 3, 7)`);
      if (truth === "clear" && ns.verdict === "exclude") consequences.push(`<b>Over-compliance.</b> You dropped ${node.name}, a supplier that was fine. Compliance that breaks good trade has a cost too. (Week 10)`);
      if (id === "bluefin" && ns.visible && ns.verdict !== "exclude") consequences.push("<b>The copycat got through.</b> Bluefin passed the list check because a brand-new shell isn't on any list yet. (Week 12)");
    }
    const bad = Object.keys(S.nodes).filter((id) => isBad(id) && !S.nodes[id].spawned);
    const leaked = bad.filter((id) => state.nodes[id].verdict !== "exclude");
    const fake = Object.values(state.nodes).flatMap((ns) => ns.evidence).find((e) => e.fake);
    if (fake && !fake.exposed) consequences.push("<b>The fake audit stood.</b> The AI-generated audit photos were never checked. (Week 13)");
    const max = Object.values(S.nodes).filter((n) => !n.spawned || state.nodes.bluefin.visible).length * 15;
    const pct = Math.max(0, Math.round((pts / max) * 100));
    const grade = pct >= 90 ? "A" : pct >= 75 ? "B" : pct >= 60 ? "C" : pct >= 40 ? "D" : "F";

    const badges = [];
    if (fake && fake.exposed) badges.push(["🕵️", "Fake Spotter", "Caught the AI-generated audit"]);
    if (state.nodes.bluefin.visible && state.nodes.bluefin.verdict === "exclude" && state.nodes.bluefin.used.size) badges.push(["🪞", "Copycat Catcher", "Checked and cut the copycat company"]);
    if (Object.keys(S.nodes).every((id) => S.nodes[id].spawned || state.nodes[id].visible)) badges.push(["🌊", "Deep Diver", "Cleared the fog all the way to raw materials"]);
    if (state.nodes.lualaba.verdict === "remediate") badges.push(["🤝", "No One Left Behind", "Helped the artisanal miners instead of cutting them off"]);
    if (state.daysLeft >= 3 && (grade === "A" || grade === "B")) badges.push(["⏱", "Beat the Clock", `Finished with ${state.daysLeft} days to spare`]);

    let headline;
    if (leaked.length) headline = { tone: "bad", kicker: "BREAKING", h: `Forced labour found in ${S.brand.replace(" (fictional)", "")} EV batteries`, sub: `Launch paused after investigators trace parts to ${leaked.map((id) => S.nodes[id].name).join(" and ")}.` };
    else if (consequences.length) headline = { tone: "mixed", kicker: "BUSINESS", h: `${S.brand.replace(" (fictional)", "")} launches, but questions remain`, sub: "The forced-labour suppliers were cut, but critics say the clean-up hurt the wrong people." };
    else headline = { tone: "good", kicker: "GOOD NEWS", h: `${S.brand.replace(" (fictional)", "")} launches with a clean battery chain`, sub: "Investigators praised for stopping forced-labour goods without abandoning vulnerable workers." };
    return { pts, max, pct, grade, rows, consequences, leaked, badges, headline };
  }

  // ---------- rendering ----------
  function render() {
    const cls = settings.classMode;
    document.body.classList.toggle("class-mode", cls);
    document.body.classList.toggle("hard", settings.hard);
    $("#days").textContent = state.daysLeft;
    $("#pips").innerHTML = Array.from({ length: S.reviewDays }, (_, i) => `<i class="${i < state.daysLeft ? "on" : ""}${state.daysLeft <= 3 && i < state.daysLeft ? " low" : ""}"></i>`).join("");
    const struck = state.firedMoves.length;
    $("#moves").innerHTML = struck ? `<b>Struck ${struck}×</b> <span>${"◐".repeat(struck)}</span>` : `<b class="quiet">Watching…</b>`;
    $("#timer").hidden = !cls;
    $("#timer b").textContent = state.timer;
    $("#timer").classList.toggle("low", state.timer <= 10);
    $("#opt-hard").checked = settings.hard;
    $("#opt-class").checked = cls;

    const step = state.over ? null : nextStep();
    const showCoach = step && !settings.hard;
    const team = cls && step && step.tool ? `<span class="team">Team ${TEAM[step.tool]}, you're up!</span>` : "";
    $("#coach").innerHTML = showCoach ? `<small>Next step</small><h3>${step.title}</h3><p>${step.text}</p>${team}` : "";
    $("#coach").hidden = !showCoach;
    $("#submit").classList.toggle("pulse", !!(step && step.submit));
    const hintOn = (cond) => (!settings.hard && cond ? " hint" : "");

    $("#strip").innerHTML = Object.keys(S.nodes).filter((id) => state.nodes[id].visible).map((id) => {
      const n = S.nodes[id], ns = state.nodes[id];
      const reds = ns.evidence.filter((e) => e.s === "red" && !(e.fake && e.exposed)).length;
      return `<button class="chip${state.selected === id ? " sel" : ""}${n.spawned ? " sybil" : ""}${hintOn(step && step.node === id && state.selected !== id)}" data-id="${id}">
        <span class="t">T${n.tier}</span><span class="nm">${n.name}</span>
        ${ns.verdict ? `<span class="vd v-${ns.verdict}">${S.verdicts[ns.verdict]}</span>` : reds ? `<span class="vd risk">⚠ ${reds}</span>` : ""}</button>`;
    }).join("");
    $("#strip").querySelectorAll(".chip").forEach((b) => (b.onclick = () => select(b.dataset.id)));

    const id = state.selected, n = S.nodes[id], ns = state.nodes[id];
    const order = ["trace", "sat", "ilo", "entity", "zkp", "c2pa"];
    const avail = order.filter((t) => state.unlocked.has(t));
    const locked = order.length - avail.length;
    const tools = avail.map((tid, i) => {
      const t = S.tools[tid];
      const used = ns.used.has(tid), blocked = ns.blocked.has(tid);
      const dis = used || blocked || state.over || t.cost > state.daysLeft;
      return `<button class="tool${hintOn(step && step.node === id && step.tool === tid)}${used ? " used" : ""}" data-tool="${tid}" ${dis ? "disabled" : ""} title="${t.desc}">
        <span class="ticon">${t.icon}</span><span class="tname">${t.label}<small>${t.name}${cls ? ` · Team ${TEAM[tid]}` : ""}</small></span>
        <span class="tcost">${blocked ? "BLOCKED" : used ? "✓ done" : t.cost + (t.cost > 1 ? " days" : " day")}</span><kbd>${i + 1}</kbd></button>`;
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
        `<button class="verdict v-${v} ${ns.verdict === v ? "on" : ""}" data-v="${v}" ${state.over ? "disabled" : ""}><kbd>${VKEY[v]}</kbd><b>${label}</b><small>${S.verdictHelp[v]}</small></button>`).join("")}</div>
      <div class="scorebox"><b>Scoring</b><span class="good">+15 right</span><span class="bad">−10 wrong</span><span class="bad">−10 bad supplier you never found</span></div>`;
    $("#inspector").querySelectorAll(".tool").forEach((b) => (b.onclick = () => useTool(b.dataset.tool)));
    $("#inspector").querySelectorAll(".verdict").forEach((b) => (b.onclick = () => setVerdict(b.dataset.v)));
    state.lastEv = null;

    $("#log").innerHTML = state.log.map((l) => `<li class="${l.cls}">${l.msg}</li>`).join("");
    if (has3D) W.sync(state);
    if (state.over) renderDebrief();
  }

  let toastTimer;
  function toast(html, cls) {
    const t = $("#toast");
    t.className = "show " + (cls || ""); t.innerHTML = html;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ""), 4200);
  }

  function renderDebrief() {
    const r = score();
    const cards = r.rows.map(({ node, ns, delta, status }) => `
      <div class="rcard ${delta > 0 ? "ok" : delta < 0 ? "no" : ""}">
        <div class="rtop"><b>${node.name}</b><span class="pts">${delta > 0 ? "+" : ""}${delta}</span></div>
        <div class="rrow"><span>You said</span>${ns.verdict ? `<span class="vd v-${ns.verdict}">${S.verdicts[ns.verdict]}</span>` : "<span class='vd'>—</span>"}
          <span>Truth</span><span class="vd v-${node.truth}">${S.verdicts[node.truth]}</span></div>
        <p>${delta > 0 ? "✓ " : delta < 0 ? "✕ " : ""}${node.why}</p>
      </div>`).join("");
    const H = r.headline;
    $("#debrief").innerHTML = `
      <div class="card debrief">
        <div class="paper ${H.tone}"><small>The Daily Ledger · ${H.kicker}</small><h2>${H.h}</h2><p>${H.sub}</p></div>
        <div class="gradeRow"><div class="grade g-${r.grade}">${r.grade}</div>
          <div><small>${state.endReason} · ${S.caseTitle}</small><h3>Score ${r.pts} of ${r.max}</h3>
          <p>${r.leaked.length ? "Forced-labour goods got through." : "You stopped the forced-labour goods."}</p></div></div>
        ${r.badges.length ? `<div class="badges">${r.badges.map(([i, t, d]) => `<div class="badge"><span>${i}</span><b>${t}</b><small>${d}</small></div>`).join("")}</div>` : ""}
        ${r.consequences.length ? `<h4>Consequences of your choices</h4><ul class="cons">${r.consequences.map((c) => `<li>${c}</li>`).join("")}</ul>` : ""}
        <h4>What was really going on</h4>
        <div class="rcards">${cards}</div>
        <details class="weeks"><summary>The course behind the game</summary><ul>
          ${Object.values(S.tools).map((t) => `<li>${t.icon} <b>${t.label}</b> = ${t.name} · ${t.week}</li>`).join("")}
          ${S.adversaryMoves.map((m) => `<li>◐ <b>${m.name}</b> = ${m.tech} · ${m.week}</li>`).join("")}
        </ul></details>
        <div class="again"><button id="again" class="primary big">Play a new case →</button><span>The answers change every game.</span></div>
      </div>`;
    $("#debrief").hidden = false;
    $("#again").onclick = () => { location.href = location.pathname + (settings.classMode ? "?class" : ""); };
  }

  // ---------- class-mode turn timer ----------
  setInterval(() => {
    if (!settings.classMode || !state.started || state.over || !$("#intro").hidden || popOpen) return;
    state.timer -= 1;
    if (state.timer <= 0) {
      spendDays(1);
      toast("⏰ Time's up! The Opacity gained a day.", "warn");
      log("⏰ Time ran out: one review day lost.", "adversary");
      afterTurn();
      return;
    }
    $("#timer b").textContent = state.timer;
    $("#timer").classList.toggle("low", state.timer <= 10);
  }, 1000);

  // ---------- boot ----------
  state = newState();
  log(`A shipment of <b>${S.product}</b> for ${S.brand} is held at the border. You have ${S.reviewDays} review days.`, "");
  has3D = !!(W.init && W.init($("#stage"), $("#labels"), { scenario: S, onPick: (id) => select(id) }));
  document.body.classList.toggle("no3d", !has3D);
  $("#casefile").textContent = `Case file ${S.caseId.toUpperCase()} of ${caseIds.length}`;

  $("#submit").onclick = () => {
    if (state.over) return;
    const unjudged = Object.keys(S.nodes).filter((id) => state.nodes[id].visible && !state.nodes[id].verdict).length;
    if (unjudged && !params.has("demo") && !confirm(`${unjudged} supplier(s) still have no verdict. Submit anyway?`)) return;
    endGame("You submitted your ruling."); render();
  };
  $("#how").onclick = () => { $("#intro").hidden = false; };
  $("#begin").onclick = () => {
    $("#intro").hidden = true;
    const first = !state.started;
    if (!state.started) { state.started = true; state.timer = 60; if (has3D) W.start("kestrel"); }
    render();
    if (first) popup({ kicker: "Welcome, investigator", title: "How every turn works", rows: [
      ["The situation", `${S.brand.replace(/ \(fictional\)/, "")}'s batteries are stuck at the border. Some of the companies that made them may be using forced labour. You have <b>${S.reviewDays} days</b> to find out which ones.`],
      ["Each turn", "<b>1.</b> Click a company (on the map or in the bar at the bottom).<br><b>2.</b> Press a tool on the right. It costs days and gives you a clue.<br><b>3.</b> A pop-up like this one explains the clue."],
      ["To finish", "Give every company a verdict (<b class='c-clear'>Clear</b>, <b class='c-rem'>Fix it</b> or <b class='c-exc'>Cut</b>), then press <b>Submit ruling</b>."]] });
  };
  $("#mapview").onclick = () => { if (!has3D) return; W.setView(W.getView() === "overview" ? "follow" : "overview"); $("#mapview").classList.toggle("on", W.getView() === "overview"); };
  $("#logtoggle").onclick = () => $("#logbox").classList.toggle("open");
  $("#opt-hard").onchange = (e) => { settings.hard = e.target.checked; localStorage.setItem("opacity-hard", settings.hard ? "1" : "0"); render(); };
  $("#opt-class").onchange = (e) => { settings.classMode = e.target.checked; localStorage.setItem("opacity-class", settings.classMode ? "1" : "0"); state.timer = 60; render(); setTimeout(() => W.resize && W.resize(), 50); };

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || state.over || !$("#intro").hidden) return;
    if (popOpen) { if (e.key === "Enter" || e.key === "Escape" || e.key === " ") { e.preventDefault(); nextPop(); } return; }
    const k = e.key.toUpperCase();
    const avail = ["trace", "sat", "ilo", "entity", "zkp", "c2pa"].filter((t) => state.unlocked.has(t));
    if (/^[1-6]$/.test(k) && avail[+k - 1]) useTool(avail[+k - 1]);
    else if (k === "A") setVerdict("clear");
    else if (k === "B") setVerdict("remediate");
    else if (k === "C") setVerdict("exclude");
    else if (k === "M") $("#mapview").click();
  });
  render();

  // ?demo plays automatically (for screenshots and classroom demos). ?demo=full plays a whole case.
  if (params.has("demo")) {
    $("#begin").click();
    const full = params.get("demo") === "full";
    const fakeT = () => S.adversaryMoves.find((m) => m.apply === "deepfake").target;
    const q = full
      ? [() => useTool("trace"), () => select("harbor"), () => useTool("trace"), () => select("redline"), () => useTool("trace"), () => useTool("ilo"),
         () => select(fakeT()), () => useTool("c2pa"), () => select("bluefin"), () => useTool("entity"),
         () => Object.keys(S.nodes).forEach((id) => { if (state.nodes[id].visible) state.nodes[id].verdict = S.nodes[id].truth; }), () => $("#submit").click()]
      : [() => useTool("trace"), () => select("harbor"), () => useTool("sat"), () => setVerdict("exclude"), () => useTool("trace"), () => select("redline")];
    q.forEach((f, i) => setTimeout(() => { f(); render(); }, 1500 + i * 2600));
    if (has3D) setInterval(() => { const d = W.debug(); document.body.dataset.drone = JSON.stringify(d); }, 250);
  }
})();
