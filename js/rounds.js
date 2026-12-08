// Round structure, team roles, room votes, room tasks and wildcard cards.
// Everything here is fictional teaching material. Edit freely (see CONTRIBUTING.md).
// Red lines: fl = Forced labour let through, lc = Launch cost, hm = Harm moved elsewhere.

window.ROUNDS = {
  // 14 review days split into 4 rounds.
  days: [4, 4, 3, 3],
  timers: { alert: 20, vote: 60, investigate: 120, task: 45 },

  lines: {
    fl: { icon: "⛓", name: "Forced labour let through", short: "Forced labour" },
    lc: { icon: "💰", name: "Launch cost", short: "Launch cost" },
    hm: { icon: "🌍", name: "Harm moved elsewhere", short: "Harm moved" }
  },

  // How verdicts and time move the red lines (also shown in the cheat sheet).
  rules: {
    dayCost: 2,            // 💰 per review day spent
    cutCost: 8,            // 💰 per supplier you Cut (you must find a new one)
    fixCost: 3,            // 💰 per supplier you Fix
    cutFixable: 20,        // 🌍 for cutting a supplier whose problems were fixable
    cutGood: 15,           // 🌍 for cutting a supplier that was fine
    badPerRound: 7,        // ⛓ each round a forced-labour supplier is not Cut
    badAtEnd: 30,          // ⛓ for each forced-labour supplier still not Cut at the end
    fixableIgnored: 8      // ⛓ for each fixable problem left unfixed at the end
  },

  roles: {
    brand: {
      icon: "🏷", name: "Northwind Brand", tools: ["trace"], bar: "lc",
      pub: "Launch on time: keep 💰 Launch cost under 80.",
      sec: "Keep your supplier base: Cut no more than 2 suppliers.",
      check: { pub: (g) => g.bars.lc < 80, sec: (g) => g.cuts <= 2 }
    },
    customs: {
      icon: "🛃", name: "Customs Officer", tools: ["sat", "entity"], bar: "fl",
      pub: "Keep ⛓ Forced labour let through under 40.",
      sec: "Catch the copycat company: make sure it ends up Cut.",
      check: { pub: (g) => g.bars.fl < 40, sec: (g) => g.verdict("bluefin") === "exclude" }
    },
    ngo: {
      icon: "✊", name: "Worker-Rights NGO", tools: ["ilo"], bar: "hm",
      pub: "Keep 🌍 Harm moved elsewhere under 40.",
      sec: "Help the artisanal miners at Lualaba Hills: give them Fix it, never Cut.",
      check: { pub: (g) => g.bars.hm < 40, sec: (g) => g.verdict("lualaba") === "remediate" }
    },
    auditors: {
      icon: "🔬", name: "Tech Auditors", tools: ["zkp", "c2pa"], bar: "fl",
      pub: "Base every verdict on evidence: each supplier you rule on has 2+ clues.",
      sec: "Expose the fake audit with the Fake photo detector.",
      check: { pub: (g) => g.ruledWithEvidence, sec: (g) => g.fakeExposed }
    }
  },

  // One room vote per round, tied to that round's Opacity move. {t} = the move's target supplier.
  votes: [
    { q: "{t} sent a spotless audit. What does the room do?", opts: [
      { icon: "📄", label: "Accept the audit", desc: "Saves time and money.", fx: { fl: 10, lc: -5 } },
      { icon: "📸", label: "Ask for live video", desc: "Slower, but harder to fake.", fx: { fl: -3, lc: 4 } },
      { icon: "🕊", label: "Send independent observers", desc: "Costs more, protects workers.", fx: { lc: 7, hm: -4, fl: -4 } } ] },
    { q: "A brand-new company offers to replace a supplier, cheaper and faster. What does the room do?", opts: [
      { icon: "🤝", label: "Switch to the newcomer", desc: "Cheap now. Who's behind it?", fx: { lc: -8, fl: 12 } },
      { icon: "🧊", label: "Freeze orders until checked", desc: "Safe but slow.", fx: { lc: 5 } },
      { icon: "📢", label: "Name it publicly", desc: "Pressure, but innocent workers get caught up.", fx: { fl: -5, hm: 6 } } ] },
    { q: "Auditors are banned from {t}. What does the room do?", opts: [
      { icon: "🚪", label: "Pull out of the whole region", desc: "Clean hands, but workers lose jobs.", fx: { fl: -10, hm: 15, lc: 5 } },
      { icon: "🛰", label: "Rely on satellites only", desc: "Cheap. Satellites can't see inside.", fx: { fl: 6 } },
      { icon: "☎", label: "Fund a worker hotline", desc: "Workers can report safely.", fx: { lc: 6, fl: -5, hm: -5 } } ] },
    { q: "{t} sent a new certificate: the goods now come from somewhere else. What does the room do?", opts: [
      { icon: "✅", label: "Accept the certificate", desc: "It's official paper…", fx: { fl: 10, lc: -6 } },
      { icon: "🧪", label: "Order a lab origin test", desc: "Science beats paperwork.", fx: { lc: 6, fl: -6 } },
      { icon: "⏸", label: "Delay the launch a week", desc: "Time to check everything.", fx: { lc: 14, fl: -4, hm: -4 } } ] }
  ],

  // Room tasks: max 3 answer buttons. ok = index of the right answer. fx applied on success / fail.
  tasks: [
    { id: "custody", name: "Chain of custody", icon: "🔗",
      intro: "Follow the batch of cathode material from mine to factory. One hand-over doesn't add up.",
      body: `<ol class="chainlist"><li>⛏ Mine ships <b>1,000 kg</b></li><li>🏭 Refinery receives <b>1,000 kg</b>, ships <b>950 kg</b></li><li>🔋 Cell plant receives <b>1,400 kg</b></li><li>🚗 Assembly receives <b>1,400 kg</b></li></ol>`,
      q: "Where did extra, untraced material sneak in?",
      opts: ["Mine → Refinery", "Refinery → Cell plant", "Cell plant → Assembly"], ok: 1,
      why: "950 kg left the refinery but 1,400 kg arrived at the cell plant. 450 kg came from somewhere with no paperwork. This is how goods get laundered (course Weeks 7, 9).",
      win: { fl: -8 }, lose: { fl: 4 } },
    { id: "interview", name: "Worker interview", icon: "🗣",
      intro: "A worker speaks to your team through an interpreter.",
      body: `<blockquote class="quote">"The agent kept my passport 'for safekeeping'. I can have it back when my recruitment fee is paid off. That will take two years."</blockquote>`,
      q: "Which ILO forced-labour indicators do you hear?",
      opts: ["Kept documents + debt bondage", "Excessive overtime only", "None. This is normal"], ok: 0,
      why: "Keeping someone's passport and making them work off a debt are two of the 11 ILO forced-labour indicators (course Weeks 3, 7). Both can be fixed: return the documents and repay the fees.",
      win: { fl: -5, hm: -4 }, lose: { fl: 5 } },
    { id: "fakemsg", name: "Fake-message vote", icon: "💬",
      intro: "Three messages arrived overnight. One of them is fake.",
      body: `<div class="msgs">
        <div class="msg"><small>1 · from: shipping@harbor-celltech.example</small>Container 4471 loaded. Bill of lading attached.</div>
        <div class="msg"><small>2 · from: audit-team@kestre1-assembly.example</small>URGENT!! Audit passed. Ship TODAY and ignore the earlier report.</div>
        <div class="msg"><small>3 · from: hotline@worker-voice.example</small>Night shift asks for a meeting about overtime.</div></div>`,
      q: "Which message is fake?",
      opts: ["Message 1", "Message 2", "Message 3"], ok: 1,
      why: "Message 2 uses a look-alike address (kestre<b>1</b> with a number one), pushes urgency and asks you to ignore evidence. These are classic signs of a fake (course Weeks 12, 13).",
      win: { fl: -6 }, lose: { fl: 6, lc: 3 } },
    { id: "twoperson", name: "Two-person rule", icon: "✌",
      intro: "Cutting a supplier is a big decision. Before the final ruling, two roles with different interests must both sign off on your Cuts.",
      body: "", q: "", opts: [], ok: -1,
      why: "The two-person rule stops one person (or one hacked account) from making a big decision alone. Banks and nuclear launch systems use it too (course Week 12).",
      win: { lc: -3 }, lose: {} }
  ],

  // Scripted practice task.
  whisper: { name: "Whisper code", icon: "🤫",
    intro: "Workers send a short code through a secure hotline so you know a message really came from them. It flashes once. Remember it!",
    codes: ["🟢 🔺 ⭐", "🔺 🟢 ⭐", "⭐ 🔺 🟢"], ok: 0 },

  // Wildcard deck: each round the room draws 3 of these 5 face-down and picks one.
  cards: [
    { id: "day", rarity: "common", icon: "☀", name: "Extra day", text: "+1 review day this round.", fx: {}, day: 1 },
    { id: "tip", rarity: "common", icon: "📨", name: "Anonymous tip", text: "⛓ Forced labour −5. Someone inside is on your side.", fx: { fl: -5 } },
    { id: "whistle", rarity: "rare", icon: "📣", name: "Whistleblower", text: "⛓ −8 and 🌍 −5. A manager leaks the real records.", fx: { fl: -8, hm: -5 } },
    { id: "strike", rarity: "cursed", icon: "⚓", name: "Port strike", text: "💰 Launch cost +10. Your shipment sits at the dock.", fx: { lc: 10 } },
    { id: "coin", rarity: "gamble", icon: "🎲", name: "Double or nothing", text: "Coin flip: all three red lines −8… or +8.", gamble: 8 }
  ],

  grades: [[95, "S"], [85, "A"], [70, "B"], [55, "C"], [40, "D"], [0, "F"]]
};
