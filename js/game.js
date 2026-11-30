(function () {
  "use strict";
  const S = window.SCENARIO;
  const $ = (sel) => document.querySelector(sel);
  const W = window.World || { ok: false };
  let state;
  let has3D = false;

  // ---------- state ----------
  function newState() {
    const nodes = {};
    for (const [id, n] of Object.entries(S.nodes)) {
      nodes[id] = { id, visible: !!n.visible, verdict: null, evidence: [], used: new Set(), blocked: new Set(), extraChildren: [] };
    }
    return { daysLeft: S.reviewDays, spent: 0, selected: "kestrel", nodes, firedMoves: [], log: [], over: false, lastEv: null };
  }

  function log(msg, cls) { state.log.unshift({ msg, cls: cls || "" }); }

  function reveal(id) {
    const ns = state.nodes[id];
    if (!ns.visible) {
      ns.visible = true;
      log(`Revealed <b>${S.nodes[id].name}</b> in Tier ${S.nodes[id].tier}.`, "reveal");
      toast(`New supplier found: <b>${S.nodes[id].name}</b>`, "reveal");
    }
  }

  function select(id) {
    if (!state.nodes[id] || !state.nodes[id].visible) return;
    state.selected = id;
    if (has3D) W.focus(id);
    render();
  }

  function useTool(toolId) {
    if (state.over) return;
    const id = state.selected, ns = state.nodes[id], node = S.nodes[id], tool = S.tools[toolId];
    if (ns.used.has(toolId) || ns.blocked.has(toolId)) return;
    if (tool.cost > state.daysLeft) { toast(`Not enough days left for ${tool.label}.`, "warn"); return; }

    state.daysLeft -= tool.cost;
    state.spent += tool.cost;
    ns.used.add(toolId);

    const clue = node.clues[toolId];
    ns.evidence.push({ tool: toolId, s: clue.s, t: clue.t });
    state.lastEv = { id, idx: ns.evidence.length - 1 };
    log(`${tool.icon} ${tool.label} → <b>${node.name}</b>: ${clue.t}`, clue.s);
    if (has3D) W.toolFx(toolId, id, clue.s);
    toast(`${clue.s === "red" ? "Risk found" : clue.s === "green" ? "Looks OK" : "Inconclusive"}: ${clue.t}`, clue.s);

    if (toolId === "trace") node.children.concat(ns.extraChildren).forEach((c) => setTimeout(() => { reveal(c); render(); }, 900));
    if (toolId === "c2pa") {
      let caught = false;
      ns.evidence.forEach((e) => {
        if (e.fake && !e.exposed) {
          e.exposed = true; caught = true;
          const mv = S.adversaryMoves.find((m) => m.id === e.fake);
          log(`✓ ${mv.exposed}`, "red");
          toast(`You caught a deepfake! ${mv.exposed}`, "red");
        }
      });
      if (has3D) W.stamp(id, caught ? "FAKE" : "AUTHENTIC", caught ? "#fb7185" : "#6ee7a8");
    }

    setTimeout(() => { runAdversary(); if (state.daysLeft <= 0 && !state.over) endGame("The review window has closed."); render(); }, 1300);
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
      log(`◐ <b>The Opacity: ${mv.name}</b> (${mv.week}). ${mv.text}`, "adversary");
      showAdversaryBanner(mv);
      if (has3D) W.opacityFx(mv);
      break; // one move at a time keeps it readable
    }
  }

  function showAdversaryBanner(mv) {
    const b = $("#adversary-banner");
    b.innerHTML = `<span class="skull">◐</span><div><small>The Opacity strikes back · ${mv.week}</small><b>${mv.name}</b><span>${mv.text}</span></div>`;
    b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  }

  function setVerdict(v) {
    if (state.over) return;
    const ns = state.nodes[state.selected];
    ns.verdict = ns.verdict === v ? null : v;
    render();
  }

  function endGame(reason) { state.over = true; state.endReason = reason; }

  // ---------- coach: always tells the player what to do next ----------
  function nextStep() {
    const n = state.nodes, sn = S.nodes;
    const vis = Object.keys(n).filter((id) => n[id].visible);
    const low = state.daysLeft <= 3 ? "⏳ Only " + state.daysLeft + " days left. " : "";

    if (!n.kestrel.used.has("trace"))
      return { title: "Step 1 · Follow the paperwork", text: "Your shipment came from <b>Kestrel Assembly</b> (selected). Press <b>⛓ Follow the paperwork</b> to find out who supplies them.", node: "kestrel", tool: "trace" };
    if (n.harbor.visible && n.harbor.used.size === 0)
      return { title: "Step 2 · Investigate", text: "A supplier appeared out of the fog. Click <b>Harbor Cell Tech</b> and try <b>◎ Who owns it?</b> It only costs 1 day.", node: "harbor", tool: "entity" };

    const df = state.firedMoves.includes("deepfake") && n.redline.visible && !n.redline.used.has("c2pa") && n.redline.evidence.some((e) => e.fake && !e.exposed);
    if (df) return { title: "The Opacity planted evidence", text: low + "Redline sent a suspiciously perfect audit. Select <b>Redline Materials</b> and use <b>✓ Is the evidence real?</b>", node: "redline", tool: "c2pa" };
    if (state.firedMoves.includes("sybil") && n.bluefin.used.size === 0 && !n.bluefin.verdict)
      return { title: "A brand-new supplier?", text: low + "<b>Bluefin Trading</b> appeared from nowhere. Check <b>◎ Who owns it?</b> before trusting it.", node: "bluefin", tool: "entity" };

    const untraced = vis.find((id) => sn[id].children.some((c) => !n[c].visible));
    if (untraced && state.daysLeft >= 1)
      return { title: "Go deeper", text: low + `Suppliers are still hidden in the fog. Use <b>⛓ Follow the paperwork</b> on <b>${sn[untraced].name}</b>.`, node: untraced, tool: "trace" };

    const noEv = vis.find((id) => n[id].used.size === 0 && !n[id].verdict);
    if (noEv && state.daysLeft >= 1)
      return { title: "Gather evidence", text: low + `You haven't checked <b>${sn[noEv].name}</b> yet. Pick any tool. Satellite and worker interviews are strongest.`, node: noEv };

    const noVerdict = vis.find((id) => !n[id].verdict);
    if (noVerdict)
      return { title: "Make the call", text: low + `Give <b>${sn[noVerdict].name}</b> a verdict: <b class="c-clear">Clear</b>, <b class="c-rem">Remediate</b> (keep, but fix it) or <b class="c-exc">Exclude</b>.`, node: noVerdict, verdict: true };

    return { title: "Ready to rule", text: "Every supplier has a verdict. Press <b>Submit ruling</b> to see what was really going on.", submit: true };
  }

  // ---------- scoring ----------
  function score() {
    let pts = 0; const rows = []; const consequences = [];
    for (const [id, node] of Object.entries(S.nodes)) {
      const ns = state.nodes[id], truth = node.truth;
      let delta = 0, status;
      if (!ns.visible) {
        if (node.spawned) continue;
        if (truth !== "clear") { delta = -10; status = "Never found"; } else status = "Never found (was clean)";
      } else if (!ns.verdict) {
        if (truth !== "clear") { delta = -5; status = "No verdict"; } else status = "No verdict (was clean)";
      } else if (ns.verdict === truth) { delta = 15; status = "Correct"; }
      else { delta = -10; status = "Wrong"; }
      pts += delta; rows.push({ id, node, ns, delta, status });

      if (id === "lualaba" && ns.verdict === "exclude") consequences.push("<b>Cut and run.</b> You excluded the artisanal co-op. The miners sell to an unmonitored trader instead; the child-labour risk didn't end, it just left your view. (Weeks 3, 9)");
      if (id === "redline" && ns.verdict === "remediate") consequences.push("<b>Audit theatre.</b> You chose to remediate state-imposed forced labour. Auditors can't get in and workers can't speak freely. (Weeks 3, 7)");
      if (id === "silvergate" && ns.verdict === "exclude") consequences.push("<b>Over-compliance.</b> You dropped a clean, well-documented supplier. Compliance that breaks good trade has a cost too. (Week 10)");
      if (id === "bluefin" && ns.visible && ns.verdict !== "exclude") consequences.push("<b>The Sybil got through.</b> Bluefin passed the list check because a brand-new shell isn't on any list yet. (Week 12)");
    }
    const released = ["harbor", "redline"].some((id) => state.nodes[id].verdict !== "exclude");
    const fake = state.nodes.redline.evidence.find((e) => e.fake);
    if (fake && !fake.exposed) consequences.push("<b>The deepfake stood.</b> Redline's AI-generated audit was never checked for content credentials. (Week 13)");
    const max = Object.values(S.nodes).filter((n) => !n.spawned || state.nodes.bluefin.visible).length * 15;
    const pct = Math.max(0, Math.round((pts / max) * 100));
    const grade = pct >= 90 ? "A" : pct >= 75 ? "B" : pct >= 60 ? "C" : pct >= 40 ? "D" : "F";
    return { pts, max, pct, grade, rows, consequences, released };
  }

  // ---------- rendering ----------
  const SIG = { red: "Risk", green: "Reassuring", grey: "Inconclusive" };

  function render() {
    // HUD
    $("#days").textContent = state.daysLeft;
    $("#pips").innerHTML = Array.from({ length: S.reviewDays }, (_, i) => `<i class="${i < state.daysLeft ? "on" : ""}${state.daysLeft <= 3 && i < state.daysLeft ? " low" : ""}"></i>`).join("");
    $("#moves").innerHTML = S.adversaryMoves.map((m) => `<i class="${state.firedMoves.includes(m.id) ? "on" : ""}" title="${state.firedMoves.includes(m.id) ? m.name : "Not yet played"}">◐</i>`).join("");

    // coach
    const step = state.over ? null : nextStep();
    $("#coach").innerHTML = step ? `<small>Next step</small><h3>${step.title}</h3><p>${step.text}</p>` : "";
    $("#coach").hidden = !step;
    $("#submit").classList.toggle("pulse", !!(step && step.submit));

    // supplier strip (works with or without 3D)
    $("#strip").innerHTML = Object.keys(S.nodes).filter((id) => state.nodes[id].visible).map((id) => {
      const n = S.nodes[id], ns = state.nodes[id];
      const reds = ns.evidence.filter((e) => e.s === "red").length;
      const hint = step && step.node === id && state.selected !== id ? " hint" : "";
      return `<button class="chip${state.selected === id ? " sel" : ""}${n.spawned ? " sybil" : ""}${hint}" data-id="${id}">
        <span class="t">T${n.tier}</span><span class="nm">${n.name}</span>
        ${ns.verdict ? `<span class="vd v-${ns.verdict}">${S.verdicts[ns.verdict]}</span>` : reds ? `<span class="vd risk">${reds}⚑</span>` : ""}</button>`;
    }).join("");
    $("#strip").querySelectorAll(".chip").forEach((b) => (b.onclick = () => select(b.dataset.id)));

    // inspector
    const id = state.selected, n = S.nodes[id], ns = state.nodes[id];
    const tools = Object.entries(S.tools).map(([tid, t]) => {
      const used = ns.used.has(tid), blocked = ns.blocked.has(tid);
      const dis = used || blocked || state.over || t.cost > state.daysLeft;
      const hint = step && step.node === id && step.tool === tid ? " hint" : "";
      return `<button class="tool${hint}${used ? " used" : ""}" data-tool="${tid}" ${dis ? "disabled" : ""} title="${t.desc}">
        <span class="ticon">${t.icon}</span><span class="tname">${t.label}<small>${t.name}</small></span>
        <span class="tcost">${blocked ? "BLOCKED" : used ? "✓" : t.cost + (t.cost > 1 ? " days" : " day")}</span></button>`;
    }).join("");
    const ev = ns.evidence.length
      ? ns.evidence.slice().reverse().map((e, ri) => {
          const idx = ns.evidence.length - 1 - ri;
          const isNew = state.lastEv && state.lastEv.id === id && state.lastEv.idx === idx;
          const label = e.tool === "submitted" ? "Submitted by the supplier" : S.tools[e.tool].label;
          const fake = e.fake && e.exposed ? ` <span class="fake">FAKE · exposed by C2PA</span>` : "";
          return `<li class="ev ${e.s}${e.fake && e.exposed ? " struck" : ""}${isNew ? " new" : ""}"><span class="dot ${e.s}" title="${SIG[e.s]}"></span><div><small>${label} · ${SIG[e.s]}</small><span class="et">${e.t}</span>${fake}</div></li>`;
        }).join("")
      : `<li class="empty">No evidence yet. Pick a tool above. Each one costs review days.</li>`;
    const vhint = step && step.verdict && step.node === id ? " hint" : "";
    $("#inspector").innerHTML = `
      <div class="ihead"><span class="tierbadge">Tier ${n.tier}</span>${n.spawned ? `<span class="tierbadge sybil">appeared suddenly</span>` : ""}</div>
      <h2>${n.name}</h2><div class="sub">${n.role} · ${n.place}</div>
      <h4>Investigate</h4><div class="tools">${tools}</div>
      <h4>Evidence <span class="count">${ns.evidence.length}</span></h4><ul class="evidence">${ev}</ul>
      <h4>Your verdict</h4>
      <div class="verdicts${vhint}">${Object.entries(S.verdicts).map(([v, label]) =>
        `<button class="verdict v-${v} ${ns.verdict === v ? "on" : ""}" data-v="${v}" ${state.over ? "disabled" : ""}><b>${label}</b><small>${S.verdictHelp[v]}</small></button>`).join("")}</div>`;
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
    const rows = r.rows.map(({ node, ns, delta, status }) =>
      `<tr><td><b>${node.name}</b><br><small>Tier ${node.tier} · ${node.role}</small></td>
       <td>${ns.verdict ? `<span class="vd v-${ns.verdict}">${S.verdicts[ns.verdict]}</span>` : "—"}</td>
       <td><span class="vd v-${node.truth}">${S.verdicts[node.truth]}</span></td>
       <td class="${delta > 0 ? "good" : delta < 0 ? "bad" : ""}">${status}<br><small>${delta > 0 ? "+" : ""}${delta}</small></td>
       <td><small>${node.why}</small></td></tr>`).join("");
    $("#debrief").innerHTML = `
      <div class="card">
        <div class="gradeRow"><div class="grade g-${r.grade}">${r.grade}</div>
          <div><small>${state.endReason}</small><h2>${r.released ? "Tainted goods got through" : "You stopped the forced-labour goods"}</h2>
          <p>${r.released ? "Harbor Cell Tech or Redline Materials was not excluded, so goods made with forced labour entered the market." : "Harbor Cell Tech and Redline Materials were excluded."} Score <b>${r.pts}</b> of ${r.max}.</p></div></div>
        ${r.consequences.length ? `<h4>Consequences of your choices</h4><ul class="cons">${r.consequences.map((c) => `<li>${c}</li>`).join("")}</ul>` : `<h4>Consequences</h4><p class="good">No unintended consequences. Nicely balanced.</p>`}
        <h4>What was really true</h4>
        <div class="tablewrap"><table><tr><th>Supplier</th><th>You said</th><th>Truth</th><th>Result</th><th>Why</th></tr>${rows}</table></div>
        <h4>The course behind the game</h4>
        <ul class="weeks">
          ${Object.values(S.tools).map((t) => `<li>${t.icon} <b>${t.label}</b> = ${t.name} · ${t.week}</li>`).join("")}
          ${S.adversaryMoves.map((m) => `<li>◐ <b>${m.name}</b> · ${m.week}</li>`).join("")}
        </ul>
        <button id="again" class="primary big">Play again</button>
      </div>`;
    $("#debrief").hidden = false;
    $("#again").onclick = () => location.reload();
  }

  function start() {
    state = newState();
    $("#debrief").hidden = true;
    log(`A shipment of <b>${S.product}</b> for ${S.brand} is detained at the border. You have ${S.reviewDays} review days.`, "");
    render();
  }

  // ---------- boot ----------
  has3D = !!(W.init && W.init($("#stage"), $("#labels"), { onPick: (id) => select(id) }));
  document.body.classList.toggle("no3d", !has3D);

  $("#submit").onclick = () => {
    if (state.over) return;
    const unjudged = Object.keys(S.nodes).filter((id) => state.nodes[id].visible && !state.nodes[id].verdict).length;
    if (unjudged && !confirm(`${unjudged} supplier(s) still have no verdict. Submit anyway?`)) return;
    endGame("You submitted your ruling."); render();
  };
  $("#how").onclick = () => { $("#intro").hidden = false; };
  $("#begin").onclick = () => { $("#intro").hidden = true; if (has3D) W.intro(); };
  $("#logtoggle").onclick = () => $("#logbox").classList.toggle("open");
  start();

  // ?demo plays a few moves automatically (used for screenshots and classroom demos)
  if (/[?&]demo/.test(location.search)) {
    $("#intro").hidden = true;
    const full = /demo=full/.test(location.search);
    const v = (id, verdict, tools) => [() => select(id)].concat((tools || []).map((t) => () => useTool(t))).concat([() => setVerdict(verdict)]);
    const steps = full
      ? [].concat(v("kestrel", "clear", ["trace"]), v("harbor", "exclude", ["trace", "entity"]), v("redline", "exclude", ["trace", "c2pa"]),
          v("bluefin", "exclude", ["entity"]), v("silvergate", "clear", ["zkp"]), v("lualaba", "remediate", ["sat"]), v("altiplano", "remediate", ["sat"]),
          [() => $("#submit").click()])
      : [() => useTool("trace"), () => select("harbor"), () => useTool("entity"), () => setVerdict("exclude"), () => useTool("trace"), () => select("redline"), () => useTool("sat")];
    steps.forEach((f, i) => setTimeout(f, 600 + i * (full ? 1600 : 1500)));
  }
})();
