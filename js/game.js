(function () {
  "use strict";
  const S = window.SCENARIO;
  const $ = (sel) => document.querySelector(sel);

  let state;

  function newState() {
    const nodes = {};
    for (const [id, n] of Object.entries(S.nodes)) {
      nodes[id] = {
        id, visible: !!n.visible, verdict: null,
        evidence: [],          // {tool, s, t, fake?, exposed?}
        used: new Set(),
        blocked: new Set(),
        extraChildren: []
      };
    }
    return { daysLeft: S.reviewDays, spent: 0, selected: "kestrel", nodes, firedMoves: [], log: [], over: false };
  }

  function log(msg, cls) {
    state.log.unshift({ msg, cls: cls || "" });
  }

  function reveal(id, from) {
    const ns = state.nodes[id];
    if (!ns.visible) {
      ns.visible = true;
      log(`Revealed: <b>${S.nodes[id].name}</b> (Tier ${S.nodes[id].tier})${from ? " via " + from : ""}.`, "reveal");
    }
  }

  function useTool(toolId) {
    if (state.over) return;
    const id = state.selected;
    const ns = state.nodes[id];
    const node = S.nodes[id];
    const tool = S.tools[toolId];
    if (ns.used.has(toolId) || ns.blocked.has(toolId)) return;
    if (tool.cost > state.daysLeft) { log(`Not enough days left for ${tool.name}.`, "warn"); render(); return; }

    state.daysLeft -= tool.cost;
    state.spent += tool.cost;
    ns.used.add(toolId);

    const clue = node.clues[toolId];
    ns.evidence.push({ tool: toolId, s: clue.s, t: clue.t });
    log(`${tool.icon} ${tool.name} on <b>${node.name}</b>: ${clue.t}`, clue.s);

    if (toolId === "trace") {
      node.children.concat(ns.extraChildren).forEach((c) => reveal(c, "traceability ledger"));
    }
    if (toolId === "c2pa") {
      ns.evidence.forEach((e) => {
        if (e.fake && !e.exposed) {
          e.exposed = true;
          const mv = S.adversaryMoves.find((m) => m.id === e.fake);
          log(`✓ ${mv.exposed}`, "red");
        }
      });
    }

    runAdversary();
    if (state.daysLeft <= 0) endGame("The review window has closed.");
    render();
  }

  function runAdversary() {
    for (const mv of S.adversaryMoves) {
      if (state.firedMoves.includes(mv.id) || state.spent < mv.atDay) continue;
      state.firedMoves.push(mv.id);
      const t = state.nodes[mv.target];
      if (mv.apply === "deepfake") {
        t.evidence.push({ tool: "submitted", s: mv.fake.s, t: mv.fake.t, fake: mv.id, exposed: t.used.has(mv.exposedBy) });
      } else if (mv.apply === "spawn") {
        state.nodes[mv.parent].extraChildren.push(mv.target);
        t.visible = true;
      } else if (mv.apply === "block") {
        t.blocked.add(mv.tool);
      } else if (mv.apply === "evidence") {
        t.evidence.push({ tool: "submitted", s: mv.evidence.s, t: mv.evidence.t });
      }
      log(`◐ <b>THE OPACITY: ${mv.name}</b> (${mv.week}). ${mv.text}`, "adversary");
      showAdversaryBanner(mv);
    }
  }

  function showAdversaryBanner(mv) {
    const b = $("#adversary-banner");
    b.innerHTML = `<span class="skull">◐</span><div><b>${mv.name}</b><br>${mv.text}</div>`;
    b.classList.remove("show");
    void b.offsetWidth;
    b.classList.add("show");
  }

  function setVerdict(v) {
    if (state.over) return;
    state.nodes[state.selected].verdict = v;
    render();
  }

  function endGame(reason) {
    state.over = true;
    state.endReason = reason;
  }

  function score() {
    let pts = 0;
    const rows = [];
    const consequences = [];
    for (const [id, node] of Object.entries(S.nodes)) {
      const ns = state.nodes[id];
      const truth = node.truth;
      let delta = 0, status;
      if (!ns.visible) {
        if (node.spawned) continue; // never spawned: not part of this playthrough
        if (truth !== "clear") { delta = -10; status = "Never discovered"; }
        else { status = "Never discovered (was clean)"; }
      } else if (!ns.verdict) {
        if (truth !== "clear") { delta = -5; status = "No verdict"; }
        else { status = "No verdict (was clean)"; }
      } else if (ns.verdict === truth) {
        delta = 15; status = "Correct";
      } else {
        delta = -10; status = "Wrong";
      }
      pts += delta;
      rows.push({ id, node, ns, delta, status });

      if (id === "lualaba" && ns.verdict === "exclude")
        consequences.push("<b>Cut and run.</b> You excluded the artisanal co-op. The miners sell to an unmonitored trader instead; the child-labor risk didn't end, it just left your view. (Weeks 3, 9)");
      if (id === "redline" && ns.verdict === "remediate")
        consequences.push("<b>Audit theatre.</b> You chose to remediate state-imposed forced labor. Auditors can't get in, and the workers can't speak freely. (Weeks 3, 7)");
      if (id === "silvergate" && ns.verdict === "exclude")
        consequences.push("<b>Over-compliance.</b> You dropped a clean, well-documented supplier. Compliance that breaks good trade has a cost too. (Week 10)");
      if (id === "bluefin" && ns.visible && ns.verdict !== "exclude")
        consequences.push("<b>The Sybil got through.</b> Bluefin passed the list check because a new shell isn't on any list. Same goods, new name. (Week 12)");
    }

    const released = ["harbor", "redline"].some((id) => state.nodes[id].verdict !== "exclude");
    const fakeNode = state.nodes.redline.evidence.find((e) => e.fake);
    if (fakeNode && !fakeNode.exposed)
      consequences.push("<b>The deepfake stood.</b> Redline's AI-generated audit was never checked with content credentials. (Week 13)");

    const max = Object.values(S.nodes).filter((n) => !n.spawned || state.nodes.bluefin.visible).length * 15;
    const pct = Math.max(0, Math.round((pts / max) * 100));
    const grade = pct >= 90 ? "A" : pct >= 75 ? "B" : pct >= 60 ? "C" : pct >= 40 ? "D" : "F";
    return { pts, max, pct, grade, rows, consequences, released };
  }

  // ---------- rendering ----------
  const sig = { red: "Risk", green: "Reassuring", grey: "Inconclusive" };

  function render() {
    $("#days").textContent = state.daysLeft;
    $("#days-bar").style.width = (state.daysLeft / S.reviewDays) * 100 + "%";
    $("#adversary-count").textContent = `${state.firedMoves.length}/${S.adversaryMoves.length} moves played`;

    // chain
    const tiers = {};
    for (const [id, ns] of Object.entries(state.nodes)) {
      if (!ns.visible) continue;
      (tiers[S.nodes[id].tier] = tiers[S.nodes[id].tier] || []).push(id);
    }
    const chain = $("#chain");
    chain.innerHTML = "";
    for (let t = 1; t <= 4; t++) {
      const col = document.createElement("div");
      col.className = "tier";
      col.innerHTML = `<h3>Tier ${t}</h3>`;
      (tiers[t] || []).forEach((id) => {
        const n = S.nodes[id], ns = state.nodes[id];
        const reds = ns.evidence.filter((e) => e.s === "red").length;
        const card = document.createElement("button");
        card.className = "node" + (state.selected === id ? " sel" : "") + (n.spawned ? " spawned" : "");
        card.innerHTML = `<div class="nname">${n.name}</div><div class="nrole">${n.role}</div><div class="nplace">${n.place}</div>
          <div class="nfoot"><span class="pill">${ns.used.size} ${ns.used.size === 1 ? "check" : "checks"}</span>${reds ? `<span class="pill red">${reds} risk</span>` : ""}${ns.verdict ? `<span class="pill v-${ns.verdict}">${S.verdicts[ns.verdict]}</span>` : ""}</div>`;
        card.onclick = () => { state.selected = id; render(); };
        col.appendChild(card);
      });
      if (!(tiers[t] || []).length) col.innerHTML += `<div class="fog">? hidden<br><small>trace upstream to reveal</small></div>`;
      chain.appendChild(col);
    }

    // inspector
    const id = state.selected, n = S.nodes[id], ns = state.nodes[id];
    const tools = Object.entries(S.tools).map(([tid, t]) => {
      const used = ns.used.has(tid), blocked = ns.blocked.has(tid);
      const dis = used || blocked || state.over || t.cost > state.daysLeft;
      return `<button class="tool" data-tool="${tid}" ${dis ? "disabled" : ""} title="${t.week}">
        <span class="ticon">${t.icon}</span><span class="tname">${t.name}</span>
        <span class="tcost">${blocked ? "BLOCKED" : used ? "done" : t.cost + "d"}</span></button>`;
    }).join("");
    const ev = ns.evidence.length
      ? ns.evidence.map((e) => {
          const label = e.tool === "submitted" ? "Submitted by supplier" : S.tools[e.tool].name;
          const fake = e.fake && e.exposed ? ` <span class="fake">FAKE (exposed by C2PA)</span>` : "";
          return `<li class="ev ${e.fake && e.exposed ? "struck" : ""}"><span class="dot ${e.s}" title="${sig[e.s]}"></span><div><small>${label}</small><br>${e.t}${fake}</div></li>`;
        }).join("")
      : `<li class="empty">No evidence yet. Pick a tool.</li>`;
    $("#inspector").innerHTML = `
      <h2>${n.name}</h2><div class="sub">Tier ${n.tier} · ${n.role} · ${n.place}</div>
      <h4>Tools</h4><div class="tools">${tools}</div>
      <h4>Evidence</h4><ul class="evidence">${ev}</ul>
      <h4>Your verdict</h4>
      <div class="verdicts">${Object.entries(S.verdicts).map(([v, label]) =>
        `<button class="verdict v-${v} ${ns.verdict === v ? "on" : ""}" data-v="${v}" ${state.over ? "disabled" : ""}>${label}</button>`).join("")}</div>`;
    $("#inspector").querySelectorAll(".tool").forEach((b) => (b.onclick = () => useTool(b.dataset.tool)));
    $("#inspector").querySelectorAll(".verdict").forEach((b) => (b.onclick = () => setVerdict(b.dataset.v)));

    $("#log").innerHTML = state.log.map((l) => `<li class="${l.cls}">${l.msg}</li>`).join("");

    if (state.over) renderDebrief();
  }

  function renderDebrief() {
    const r = score();
    const rows = r.rows.map(({ node, ns, delta, status }) =>
      `<tr><td>${node.name}<br><small>Tier ${node.tier}</small></td>
       <td>${ns.verdict ? S.verdicts[ns.verdict] : "—"}</td>
       <td><b>${S.verdicts[node.truth]}</b></td>
       <td class="${delta > 0 ? "good" : delta < 0 ? "bad" : ""}">${status} (${delta > 0 ? "+" : ""}${delta})</td>
       <td><small>${node.why}</small></td></tr>`).join("");
    $("#debrief").innerHTML = `
      <div class="card">
        <h2>Debrief: grade ${r.grade}</h2>
        <p class="sub">${state.endReason} Score ${r.pts} / ${r.max}.</p>
        <p class="${r.released ? "bad" : "good"}"><b>${r.released
          ? "Goods with forced-labor exposure entered the market: Harbor or Redline was not excluded."
          : "You stopped the forced-labor goods: Harbor and Redline were excluded."}</b></p>
        ${r.consequences.length ? `<h4>Consequences</h4><ul>${r.consequences.map((c) => `<li>${c}</li>`).join("")}</ul>` : ""}
        <h4>What was really true</h4>
        <table><tr><th>Supplier</th><th>You</th><th>Truth</th><th>Result</th><th>Why</th></tr>${rows}</table>
        <h4>The course behind the game</h4>
        <ul class="weeks">
          ${Object.values(S.tools).map((t) => `<li>${t.icon} <b>${t.name}</b>: ${t.week}</li>`).join("")}
          ${S.adversaryMoves.map((m) => `<li>◐ <b>${m.name}</b>: ${m.week}</li>`).join("")}
        </ul>
        <button id="again" class="primary">Play again</button>
      </div>`;
    $("#debrief").hidden = false;
    $("#again").onclick = start;
  }

  function start() {
    state = newState();
    $("#debrief").hidden = true;
    log(`A shipment of <b>${S.product}</b> for ${S.brand} is detained. You have ${S.reviewDays} review days. Start with Tier 1.`, "");
    render();
  }

  $("#submit").onclick = () => {
    if (state.over) return;
    endGame("You submitted your ruling.");
    render();
  };
  $("#how").onclick = () => ($("#help").hidden = !$("#help").hidden);
  start();
})();
