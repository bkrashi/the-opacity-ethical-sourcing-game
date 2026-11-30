// 3D supply-chain world for The Opacity (three.js r147, loaded as a classic script).
// The game logic (game.js) talks to this file only through window.World.
(function () {
  "use strict";
  const W = (window.World = { ok: false });
  if (!window.THREE) return;
  const T = window.THREE;

  const C = {
    ink: 0x0b1020, ground: 0x0a1122, plat: 0x18213a, body: 0x2b3756, body2: 0x354469,
    clarity: 0x5eead4, haze: 0xa78bfa, mint: 0x6ee7a8, amber: 0xfbbf5c, coral: 0xfb7185, slate: 0x8792a8
  };
  const VERDICT_COL = { clear: C.mint, remediate: C.amber, exclude: C.coral };

  let renderer, scene, camera, clock, ray, mouse, container, labelsEl, onPick;
  const N = {};            // id -> node3d
  const links = {};        // "a>b" -> link
  let effects = [];
  let shake = 0;
  let hovered = null, selectedId = null;
  let fogLevel = 1;        // 1 = fully opaque world, 0 = clear
  const cam = { theta: 0.55, phi: 0.92, r: 23, target: new T.Vector3(0, 0, 0), want: new T.Vector3(0, 0, 0), rWant: 23 };
  let drag = null, idle = 0, intro = 0;

  // ---------- helpers ----------
  function radialTexture(inner, outer) {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c); return t;
  }
  const FOG_TEX = radialTexture("rgba(255,255,255,0.9)", "rgba(255,255,255,0)");

  function textTexture(text, color, size, bg) {
    const c = document.createElement("canvas"); const g = c.getContext("2d");
    g.font = `700 ${size}px "Space Grotesk", Inter, sans-serif`;
    const w = Math.ceil(g.measureText(text).width) + size; c.width = w; c.height = size * 1.7;
    g.font = `700 ${size}px "Space Grotesk", Inter, sans-serif`;
    if (bg) { g.fillStyle = bg; roundRect(g, 0, 0, c.width, c.height, size * 0.4); g.fill(); }
    g.fillStyle = color; g.textBaseline = "middle"; g.textAlign = "center";
    g.fillText(text, c.width / 2, c.height / 2 + 2);
    const t = new T.CanvasTexture(c); t.minFilter = T.LinearFilter;
    return { tex: t, aspect: c.width / c.height };
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function mat(color, extra) {
    return new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.25 }, extra || {}));
  }
  function edged(mesh, color, opacity) {
    const e = new T.LineSegments(new T.EdgesGeometry(mesh.geometry, 25),
      new T.LineBasicMaterial({ color: color || C.clarity, transparent: true, opacity: opacity == null ? 0.35 : opacity }));
    mesh.add(e); return mesh;
  }
  function add(parent, geo, material, x, y, z, edgeCol) {
    const m = new T.Mesh(geo, material); m.position.set(x || 0, y || 0, z || 0);
    if (edgeCol !== false) edged(m, edgeCol);
    parent.add(m); return m;
  }
  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

  // ---------- buildings ----------
  function building(kind) {
    const g = new T.Group();
    const body = mat(C.body), body2 = mat(C.body2);
    if (kind === "assembly") {
      add(g, new T.BoxGeometry(1.8, 0.7, 1.2), body, 0, 0.35, 0);
      for (let i = 0; i < 3; i++) {
        const r = add(g, new T.CylinderGeometry(0.01, 0.32, 1.2, 3, 1), body2, -0.6 + i * 0.6, 0.85, 0);
        r.rotation.z = Math.PI / 2; r.rotation.y = Math.PI / 2; r.scale.set(1, 1, 0.6);
      }
      add(g, new T.BoxGeometry(0.5, 0.35, 0.3), mat(C.clarity, { emissive: C.clarity, emissiveIntensity: 0.4 }), 0.55, 0.18, 0.62, false);
    } else if (kind === "cells") {
      add(g, new T.BoxGeometry(1.7, 0.35, 1.1), body, 0, 0.18, 0);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++)
        add(g, new T.CylinderGeometry(0.17, 0.17, 0.9 + ((i + j) % 2) * 0.35, 16), body2, -0.6 + i * 0.4, 0.75 + ((i + j) % 2) * 0.17, -0.22 + j * 0.44);
    } else if (kind === "refinery") {
      add(g, new T.BoxGeometry(1.5, 0.8, 1.1), body, -0.15, 0.4, 0);
      add(g, new T.CylinderGeometry(0.42, 0.42, 0.9, 20), body2, 0.75, 0.45, 0.25);
      for (let i = 0; i < 2; i++) {
        const ch = add(g, new T.CylinderGeometry(0.11, 0.15, 1.8, 12), body2, -0.5 + i * 0.5, 0.9, -0.3);
        ch.userData.smoke = true;
      }
      g.userData.smokers = [new T.Vector3(-0.5, 1.85, -0.3), new T.Vector3(0, 1.85, -0.3)];
    } else if (kind === "mine") {
      add(g, new T.CylinderGeometry(0.5, 1.2, 0.7, 8, 1), body, 0, 0.35, 0);
      add(g, new T.CylinderGeometry(0.45, 0.3, 0.12, 16), mat(0x0a0f1c), 0, 0.71, 0, false);
      add(g, new T.BoxGeometry(0.35, 0.9, 0.35), body2, 0.85, 0.45, -0.6);
    } else if (kind === "pits") {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, rr = 0.45 + (i % 2) * 0.4;
        add(g, new T.CylinderGeometry(0.18, 0.12, 0.08, 10), mat(0x05070d), Math.cos(a) * rr, 0.05, Math.sin(a) * rr, C.amber);
        add(g, new T.ConeGeometry(0.14, 0.22, 6), mat(0x6b5a45), Math.cos(a) * rr + 0.2, 0.11, Math.sin(a) * rr, false);
      }
      add(g, new T.ConeGeometry(0.25, 0.4, 4), body2, 0, 0.2, 0);
    } else if (kind === "brine") {
      const pond = mat(0x7dd3fc, { emissive: 0x38bdf8, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.1 });
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++)
        add(g, new T.BoxGeometry(0.85, 0.08, 0.6), pond, -0.45 + i * 0.9, 0.05, -0.33 + j * 0.66, 0x7dd3fc);
      add(g, new T.BoxGeometry(0.3, 0.5, 0.3), body2, 0.95, 0.25, 0.7);
    } else if (kind === "shell") {
      add(g, new T.BoxGeometry(0.7, 2.4, 0.7), mat(C.haze, { transparent: true, opacity: 0.35, emissive: C.haze, emissiveIntensity: 0.25 }), 0, 1.2, 0, C.haze);
    }
    return g;
  }

  function port() {
    const g = new T.Group();
    add(g, new T.BoxGeometry(3.2, 0.25, 2.4), mat(C.plat), 0, 0.12, 0);
    const cols = [0xfb7185, 0xfbbf5c, 0x5eead4, 0x8792a8, 0xa78bfa];
    let k = 0;
    for (let x = 0; x < 3; x++) for (let z = 0; z < 2; z++) for (let y = 0; y < 1 + ((x + z) % 2); y++)
      add(g, new T.BoxGeometry(0.85, 0.42, 0.42), mat(cols[k++ % cols.length], { roughness: 0.7 }), -0.95 + x * 0.95, 0.47 + y * 0.44, -0.4 + z * 0.8, 0xffffff);
    // customs gate
    add(g, new T.BoxGeometry(0.12, 1.6, 0.12), mat(C.body2), -1.5, 0.8, -1.1);
    add(g, new T.BoxGeometry(0.12, 1.6, 0.12), mat(C.body2), -1.5, 0.8, 1.1);
    add(g, new T.BoxGeometry(0.14, 0.14, 2.4), mat(C.coral, { emissive: C.coral, emissiveIntensity: 0.6 }), -1.5, 1.6, 0, false);
    return g;
  }

  // ---------- nodes ----------
  function makeNode(id, def) {
    const g = new T.Group();
    g.position.set(def.pos[0], 0, def.pos[1]);
    const plat = add(g, new T.CylinderGeometry(1.35, 1.5, 0.28, 6), mat(C.plat), 0, 0.14, 0, C.clarity);
    const b = building(def.kind); b.position.y = 0.28; b.scale.set(1, 0.001, 1); b.visible = false; g.add(b);

    const ring = new T.Mesh(new T.TorusGeometry(1.75, 0.06, 8, 64), new T.MeshBasicMaterial({ color: C.clarity, transparent: true, opacity: 0 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    const sel = new T.Mesh(new T.RingGeometry(1.95, 2.1, 6), new T.MeshBasicMaterial({ color: C.clarity, transparent: true, opacity: 0, side: T.DoubleSide }));
    sel.rotation.x = -Math.PI / 2; sel.position.y = 0.03; g.add(sel);
    const beacon = new T.Mesh(new T.SphereGeometry(0.16, 16, 16), new T.MeshBasicMaterial({ color: C.coral }));
    beacon.position.y = 3.0; beacon.visible = false; g.add(beacon);
    const hit = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 3, 8), new T.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.2; hit.userData.id = id; g.add(hit);

    const fog = [];
    for (let i = 0; i < 9; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: FOG_TEX, color: C.haze, transparent: true, opacity: 0.32, depthWrite: false }));
      const a = Math.random() * Math.PI * 2, rr = Math.random() * 1.1;
      s.userData.base = new T.Vector3(Math.cos(a) * rr, 0.6 + Math.random() * 1.4, Math.sin(a) * rr);
      s.userData.phase = Math.random() * 10;
      s.position.copy(s.userData.base);
      const sc = 2.2 + Math.random() * 1.6; s.scale.set(sc, sc, 1);
      g.add(s); fog.push(s);
    }

    const label = document.createElement("button");
    label.className = "label3d"; label.onclick = () => onPick && onPick(id);
    labelsEl.appendChild(label);

    scene.add(g);
    N[id] = { id, def, g, plat, b, ring, sel, beacon, hit, fog, label, shown: false, revealT: -1, exists: !def.spawned, dome: null, labelKey: "" };
    if (def.spawned) g.visible = false;
  }

  function linkKey(a, b) { return a + ">" + b; }
  function makeLink(from, to, color) {
    // from = upstream, to = downstream; goods flow from -> to
    const p0 = from.clone().setY(0.55), p2 = to.clone().setY(0.55);
    const mid = p0.clone().add(p2).multiplyScalar(0.5); mid.y = 1.9;
    const curve = new T.QuadraticBezierCurve3(p0, mid, p2);
    const geo = new T.TubeGeometry(curve, 48, 0.035, 6, false);
    const tube = new T.Mesh(geo, new T.MeshBasicMaterial({ color: color || C.clarity, transparent: true, opacity: 0.55 }));
    geo.setDrawRange(0, 0);
    scene.add(tube);
    const dots = [];
    for (let i = 0; i < 4; i++) {
      const d = new T.Mesh(new T.SphereGeometry(0.07, 10, 10), new T.MeshBasicMaterial({ color: 0xffffff }));
      d.userData.t = i / 4; d.visible = false; scene.add(d); dots.push(d);
    }
    return { curve, tube, geo, dots, grow: 0, total: geo.index.count };
  }

  // ---------- public API ----------
  W.init = function (el, labels, opts) {
    try {
      container = el; labelsEl = labels; onPick = opts.onPick;
      renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      if (!renderer.getContext()) return false;
    } catch (e) { return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    scene = new T.Scene();
    scene.background = new T.Color(C.ink);
    scene.fog = new T.FogExp2(C.ink, 0.02);
    camera = new T.PerspectiveCamera(42, 1, 0.1, 200);
    clock = new T.Clock(); ray = new T.Raycaster(); mouse = new T.Vector2(-9, -9);

    scene.add(new T.HemisphereLight(0x9fb8ff, 0x0b1020, 0.9));
    const sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(6, 12, 8); scene.add(sun);
    const tealLight = new T.PointLight(C.clarity, 1.2, 18); tealLight.position.set(9, 4, 0); scene.add(tealLight);
    const hazeLight = new T.PointLight(C.haze, 1.4, 22); hazeLight.position.set(-8, 4, 0); scene.add(hazeLight);
    W._haze = hazeLight;

    const ground = new T.Mesh(new T.PlaneGeometry(400, 400), mat(C.ground, { roughness: 1, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const grid = new T.GridHelper(120, 120, C.clarity, 0x1a2442);
    grid.material.transparent = true; grid.material.opacity = 0.18; grid.position.y = 0.005; scene.add(grid);

    // tier lane labels on the ground
    [["TIER 1 · ASSEMBLY", 6.5], ["TIER 2 · CELLS", 2], ["TIER 3 · MATERIALS", -2.6], ["TIER 4 · RAW", -7.2]].forEach(([txt, x]) => {
      const t = textTexture(txt, "rgba(154,163,186,0.55)", 44);
      const m = new T.Mesh(new T.PlaneGeometry(t.aspect * 0.55, 0.55), new T.MeshBasicMaterial({ map: t.tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, 5.6); scene.add(m);
    });
    const portG = port(); portG.position.set(11, 0, 0); scene.add(portG);
    W._portPos = new T.Vector3(11, 0, 0);
    const portLabel = document.createElement("div"); portLabel.className = "label3d port";
    portLabel.innerHTML = `<b>Detained shipment</b><small>VoltCell battery packs</small>`; labelsEl.appendChild(portLabel);
    W._portLabel = portLabel;

    const S = window.SCENARIO;
    for (const [id, def] of Object.entries(S.nodes)) makeNode(id, def);
    links["kestrel>port"] = makeLink(N.kestrel.g.position, W._portPos);

    // interaction
    const cv = renderer.domElement;
    cv.addEventListener("pointermove", (e) => {
      const r = cv.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (drag) {
        cam.theta -= (e.clientX - drag.x) * 0.005; cam.phi = Math.min(1.35, Math.max(0.35, cam.phi - (e.clientY - drag.y) * 0.004));
        drag.moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; idle = 0;
      }
    });
    cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
    window.addEventListener("pointerup", () => {
      if (drag && drag.moved < 6 && hovered && onPick) onPick(hovered);
      drag = null;
    });
    cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.rWant = Math.min(32, Math.max(11, cam.rWant + e.deltaY * 0.012)); idle = 0; }, { passive: false });
    window.addEventListener("resize", resize);
    resize();
    W.ok = true;
    renderer.setAnimationLoop(loop);
    return true;
  };

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    // keep the world centred in the space left of the side panel
    const panel = document.getElementById("inspector");
    const off = w > 900 && panel ? panel.offsetWidth + 28 : 0;
    camera.aspect = (w + off) / h;
    if (off) camera.setViewOffset(w + off, h, off, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  W.intro = function () { intro = 0.0001; cam.r = 44; cam.phi = 0.5; cam.theta = 1.6; };

  W.sync = function (state) {
    const S = window.SCENARIO;
    selectedId = state.selected;
    let shownCount = 0, total = 0;
    for (const [id, n] of Object.entries(N)) {
      const ns = state.nodes[id];
      if (n.def.spawned && !ns.visible) continue;
      total++;
      if (n.def.spawned && ns.visible && !n.exists) { n.exists = true; n.g.visible = true; n.g.scale.set(0.01, 0.01, 0.01); n.spawnT = 0; }
      if (ns.visible && !n.shown) { n.shown = true; n.revealT = 0; n.b.visible = true; }
      if (n.shown) shownCount++;
      // verdict ring
      n.ring.material.color.setHex(ns.verdict ? VERDICT_COL[ns.verdict] : C.clarity);
      n.ring.userData.want = ns.verdict ? 0.95 : 0;
      // risk beacon
      const reds = ns.evidence.filter((e) => e.s === "red").length;
      n.beacon.visible = n.shown && reds > 0;
      // blocked dome
      if (ns.blocked.size && !n.dome) {
        n.dome = new T.Mesh(new T.SphereGeometry(1.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
          new T.MeshBasicMaterial({ color: C.haze, wireframe: true, transparent: true, opacity: 0.0 }));
        n.g.add(n.dome);
      }
      // label
      const key = [n.shown, ns.verdict, reds, id === selectedId, ns.used.size].join("|");
      if (key !== n.labelKey) {
        n.labelKey = key;
        n.label.className = "label3d" + (id === selectedId ? " sel" : "") + (n.shown ? "" : " hidden") + (n.def.spawned ? " sybil" : "");
        n.label.innerHTML = n.shown
          ? `<b>${n.def.name}</b><small>${n.def.role}</small>${ns.verdict ? `<i class="v-${ns.verdict}">${S.verdicts[ns.verdict]}</i>` : reds ? `<i class="risk">${reds} risk</i>` : ""}`
          : `<b>? Hidden</b><small>Tier ${n.def.tier}</small>`;
        n.label.disabled = !n.shown;
      }
      // links from children
      const kids = n.def.children.concat(ns.extraChildren || []);
      kids.forEach((k) => {
        if (!state.nodes[k].visible || !ns.visible) return;
        const key2 = linkKey(k, id);
        if (!links[key2]) links[key2] = makeLink(N[k].g.position, n.g.position, S.nodes[k].spawned ? C.haze : C.clarity);
      });
    }
    fogLevel = 1 - shownCount / Math.max(1, total);
  };

  W.focus = function (id) { selectedId = id; idle = 0; };

  // ---------- effects ----------
  function fx(update, life) { effects.push({ t: 0, life, update }); }
  function fade(obj, a) { obj.material.opacity = a; }

  W.toolFx = function (tool, id, signal) {
    const n = N[id]; if (!n) return;
    const p = n.g.position.clone();
    const col = signal === "red" ? C.coral : signal === "green" ? C.mint : C.clarity;
    if (tool === "sat") {
      const beam = new T.Mesh(new T.ConeGeometry(1.7, 10, 32, 1, true), new T.MeshBasicMaterial({ color: C.clarity, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
      beam.position.copy(p).setY(5); scene.add(beam);
      const sat = new T.Mesh(new T.BoxGeometry(0.6, 0.2, 0.3), mat(0xdfe7f5)); sat.add(new T.Mesh(new T.BoxGeometry(1.6, 0.02, 0.4), mat(0x3b82f6)));
      sat.position.copy(p).setY(10.2); scene.add(sat);
      const scan = new T.Mesh(new T.TorusGeometry(1.4, 0.04, 6, 48), new T.MeshBasicMaterial({ color: col, transparent: true }));
      scan.rotation.x = Math.PI / 2; scan.position.copy(p); scene.add(scan);
      fx((t) => {
        fade(beam, Math.sin(Math.min(1, t / 2.2) * Math.PI) * 0.22);
        sat.position.x = p.x - 4 + t * 3.6;
        scan.position.y = 0.2 + ((t * 1.6) % 2.6); scan.material.opacity = Math.max(0, 1 - t / 2.4);
        if (t >= 2.4) { scene.remove(beam, sat, scan); }
      }, 2.4);
    } else if (tool === "entity") {
      for (let i = 0; i < 3; i++) {
        const r = new T.Mesh(new T.TorusGeometry(1, 0.05, 6, 64), new T.MeshBasicMaterial({ color: col, transparent: true }));
        r.rotation.x = Math.PI / 2; r.position.copy(p).setY(0.4); scene.add(r);
        fx((t) => { const k = Math.max(0, t - i * 0.25); r.scale.setScalar(1 + k * 3.2); fade(r, Math.max(0, 1 - k / 1.4) * (t > i * 0.25 ? 1 : 0)); if (t >= 2) scene.remove(r); }, 2);
      }
    } else if (tool === "ilo") {
      const s = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false }));
      s.position.copy(p).setY(0.8); scene.add(s);
      fx((t) => { s.scale.setScalar(0.3 + ((t * 1.2) % 1) * 2.4); fade(s, (1 - ((t * 1.2) % 1)) * 0.35); if (t >= 2.4) scene.remove(s); }, 2.4);
    } else if (tool === "zkp") {
      const sh = new T.Mesh(new T.IcosahedronGeometry(1.9, 1), new T.MeshBasicMaterial({ color: col, wireframe: true, transparent: true }));
      sh.position.copy(p).setY(1.1); scene.add(sh);
      fx((t) => { sh.rotation.y = t * 1.6; sh.rotation.x = t * 0.6; sh.scale.setScalar(ease(t * 2)); fade(sh, t < 2 ? 0.8 : Math.max(0, 0.8 - (t - 2) * 0.8)); if (t >= 3) scene.remove(sh); }, 3);
      stamp(p, signal === "red" ? "NO PROOF" : "PROOF ✓", signal === "red" ? "#fb7185" : "#6ee7a8");
    } else if (tool === "c2pa") {
      // handled via stamp() calls from game (real vs fake)
      const sc = new T.Mesh(new T.PlaneGeometry(2.6, 0.06), new T.MeshBasicMaterial({ color: C.clarity, transparent: true, side: T.DoubleSide }));
      sc.position.copy(p).setY(0.3); scene.add(sc);
      fx((t) => { sc.position.y = 0.3 + Math.abs(Math.sin(t * 2.4)) * 2.4; sc.lookAt(camera.position.x, sc.position.y, camera.position.z); fade(sc, Math.max(0, 1 - t / 2)); if (t >= 2) scene.remove(sc); }, 2);
    } else if (tool === "trace") {
      const kids = n.def.children;
      kids.forEach((k, i) => {
        const q = N[k].g.position.clone();
        for (let j = 0; j < 6; j++) {
          const d = new T.Mesh(new T.SphereGeometry(0.09, 8, 8), new T.MeshBasicMaterial({ color: C.clarity }));
          scene.add(d);
          const curve = new T.QuadraticBezierCurve3(p.clone().setY(0.6), p.clone().add(q).multiplyScalar(0.5).setY(2.4), q.clone().setY(0.6));
          fx((t) => { const u = Math.min(1, Math.max(0, (t - j * 0.12) / 1.3)); d.position.copy(curve.getPoint(u)); d.visible = u > 0 && u < 1; if (t >= 2.2) scene.remove(d); }, 2.2);
        }
      });
    }
    if (signal === "red") bump(n);
  };

  function stamp(p, text, color) {
    const t = textTexture(text, color, 64, "rgba(11,16,32,0.85)");
    const s = new T.Sprite(new T.SpriteMaterial({ map: t.tex, transparent: true, depthTest: false }));
    s.position.copy(p).setY(3.4); scene.add(s);
    fx((tt) => {
      const k = ease(tt * 3); s.scale.set(t.aspect * 0.9 * k, 0.9 * k, 1);
      s.position.y = 3.4 + tt * 0.3; s.material.opacity = tt < 2.2 ? 1 : Math.max(0, 1 - (tt - 2.2) * 2);
      if (tt >= 2.8) scene.remove(s);
    }, 2.8);
  }
  W.stamp = function (id, text, color) { if (N[id]) stamp(N[id].g.position.clone(), text, color); };

  function bump(n) { n.bumpT = 0; }

  W.opacityFx = function (move) {
    const n = N[move.target]; if (!n) return;
    shake = 0.5;
    const p = n.g.position.clone();
    for (let i = 0; i < 26; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: FOG_TEX, color: C.haze, transparent: true, opacity: 0.6, depthWrite: false }));
      const dir = new T.Vector3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).normalize();
      s.position.copy(p).setY(1); scene.add(s);
      fx((t) => { s.position.copy(p).setY(1).addScaledVector(dir, t * 4); const sc = 1.5 + t * 3; s.scale.set(sc, sc, 1); s.material.opacity = Math.max(0, 0.6 - t * 0.3); if (t >= 2) scene.remove(s); }, 2);
    }
    const labels = { deepfake: "FAKE AUDIT?", sybil: "NEW SUPPLIER", counter: "ACCESS DENIED", relabel: "ORIGIN: VN" };
    stamp(p, labels[move.id] || move.name, "#c4b5fd");
    selectedId = selectedId || move.target;
  };

  // ---------- frame loop ----------
  function loop() {
    const dt = Math.min(0.05, clock.getDelta()); const time = clock.elapsedTime;
    idle += dt;

    // camera
    if (intro > 0) { intro += dt; const k = ease(intro / 2.8); cam.r = 44 - (44 - cam.rWant) * k; cam.phi = 0.5 + (0.92 - 0.5) * k; cam.theta = 1.6 - (1.6 - 0.55) * k; if (intro > 2.8) intro = 0; }
    if (idle > 6 && !drag && intro === 0) cam.theta += dt * 0.025;
    cam.r += (cam.rWant - cam.r) * Math.min(1, dt * 4);
    const focus = selectedId && N[selectedId] ? N[selectedId].g.position : null;
    cam.want.set(focus ? focus.x * 0.3 + 1.5 : 1.5, 0, focus ? focus.z * 0.25 : 0);
    cam.target.lerp(cam.want, Math.min(1, dt * 2.5));
    const sp = Math.sin(cam.phi);
    camera.position.set(cam.target.x + cam.r * sp * Math.sin(cam.theta), cam.r * Math.cos(cam.phi), cam.target.z + cam.r * sp * Math.cos(cam.theta));
    if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 0.8); }
    camera.lookAt(cam.target.x, 0.8, cam.target.z);

    // world fog thins as you reveal more of the chain
    scene.fog.density += ((0.006 + fogLevel * 0.016) - scene.fog.density) * Math.min(1, dt * 1.5);
    W._haze.intensity = 0.6 + fogLevel * 1.6 + Math.sin(time * 1.3) * 0.2;

    // nodes
    for (const n of Object.values(N)) {
      if (!n.exists) continue;
      if (n.spawnT != null && n.spawnT < 1) { n.spawnT = Math.min(1, n.spawnT + dt * 1.2); n.g.scale.setScalar(ease(n.spawnT)); }
      if (n.revealT >= 0 && n.revealT < 1) { n.revealT = Math.min(1, n.revealT + dt * 0.9); n.b.scale.y = Math.max(0.001, ease(n.revealT)); }
      n.fog.forEach((s) => {
        const ph = s.userData.phase + time * 0.4;
        const out = n.shown ? ease(n.revealT) : 0;
        s.position.set(s.userData.base.x * (1 + out * 3) + Math.sin(ph) * 0.25, s.userData.base.y + Math.cos(ph * 0.8) * 0.15 + out * 1.5, s.userData.base.z * (1 + out * 3) + Math.cos(ph) * 0.25);
        s.material.opacity = 0.32 * (1 - out);
        s.visible = s.material.opacity > 0.01;
      });
      n.ring.material.opacity += ((n.ring.userData.want || 0) - n.ring.material.opacity) * Math.min(1, dt * 5);
      const isSel = n.id === selectedId, isHover = n.id === hovered;
      n.sel.material.opacity += ((isSel ? 0.9 : isHover && n.shown ? 0.35 : 0) - n.sel.material.opacity) * Math.min(1, dt * 8);
      n.sel.rotation.z += dt * 0.4;
      n.plat.material.emissive = n.plat.material.emissive || new T.Color();
      n.plat.material.emissive.setHex(isSel ? 0x0f3b38 : 0x000000);
      if (n.beacon.visible) { const k = 0.8 + Math.sin(time * 5) * 0.25; n.beacon.scale.setScalar(k); n.beacon.position.y = 3.0 + Math.sin(time * 2) * 0.08; }
      if (n.bumpT != null && n.bumpT < 1) { n.bumpT += dt * 2.5; const k = Math.sin(n.bumpT * Math.PI * 3) * (1 - n.bumpT) * 0.12; n.b.position.x = k; }
      if (n.dome) { n.dome.material.opacity += (0.45 - n.dome.material.opacity) * dt; n.dome.rotation.y += dt * 0.15; }
      // refinery smoke
      if (n.shown && n.b.userData.smokers && Math.random() < dt * 6) smoke(n);
    }

    // links grow + goods flow
    for (const l of Object.values(links)) {
      if (l.grow < 1) { l.grow = Math.min(1, l.grow + dt * 0.8); l.geo.setDrawRange(0, Math.floor(l.total * l.grow / 3) * 3); }
      l.dots.forEach((d) => {
        d.visible = l.grow >= 1; d.userData.t = (d.userData.t + dt * 0.18) % 1;
        d.position.copy(l.curve.getPoint(d.userData.t));
      });
    }

    // effects
    effects = effects.filter((e) => { e.t += dt; e.update(e.t); return e.t < e.life; });

    // hover
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObjects(Object.values(N).filter((n) => n.exists && n.shown).map((n) => n.hit));
    hovered = hits.length ? hits[0].object.userData.id : null;
    renderer.domElement.style.cursor = hovered ? "pointer" : drag ? "grabbing" : "grab";

    renderer.render(scene, camera);
    placeLabels();
  }

  function smoke(n) {
    const pts = n.b.userData.smokers; const src = pts[Math.floor(Math.random() * pts.length)];
    const s = new T.Sprite(new T.SpriteMaterial({ map: FOG_TEX, color: 0x9aa3ba, transparent: true, opacity: 0.35, depthWrite: false }));
    const p = n.g.position.clone().add(src).add(new T.Vector3(0, 0.28, 0));
    s.position.copy(p); s.scale.set(0.4, 0.4, 1); scene.add(s);
    fx((t) => { s.position.set(p.x + t * 0.5, p.y + t * 1.1, p.z); const sc = 0.4 + t * 0.9; s.scale.set(sc, sc, 1); s.material.opacity = Math.max(0, 0.35 - t * 0.14); if (t >= 2.5) scene.remove(s); }, 2.5);
  }

  const v = new T.Vector3();
  function place(el, pos, yOff) {
    v.copy(pos).setY(yOff).project(camera);
    const w = container.clientWidth, h = container.clientHeight;
    if (v.z > 1) { el.style.display = "none"; return; }
    el.style.display = "";
    el.style.transform = `translate(-50%, -100%) translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
  }
  function placeLabels() {
    for (const n of Object.values(N)) {
      if (!n.exists) { n.label.style.display = "none"; continue; }
      place(n.label, n.g.position, n.shown ? 3.5 : 2.6);
    }
    place(W._portLabel, W._portPos, 2.4);
  }
})();
