# The Opacity

**A gamified experience for _Beyond the Brand: Harnessing Emerging Technology in Ethical Sourcing_ (NYU SPS GLOB1-GC 2620, Fall 2026).**

You are an import-review team. A shipment of battery packs is sitting at the border. Somewhere upstream, hidden behind tiers of suppliers, are forced labor, a shell company and a refinery nobody has seen. You have a limited review window and a toolkit made of the emerging technologies from this course: traceability ledgers, entity resolution, satellite imagery, worker-voice interviews, zero-knowledge proofs and content credentials (C2PA).

The adversary is not a person. It is **The Opacity**: the system-level ability of a supply chain to hide. Every few days it fights back with a move taken straight from the syllabus: a deepfaked audit, a Sybil supplier, a counter-policy that blocks auditors, a transshipment relabel.

▶ **Playable prototype:** https://bkrashi.github.io/the-opacity-ethical-sourcing-game/ (or open `index.html` locally; no build step)

> All companies in the game are **fictional**. The mechanics are a teaching model, not an enforcement simulator. Real-world references come from the course syllabus and are cited in [docs/course-map.md](docs/course-map.md).

---

## Why a game?

The course keeps returning to one hard idea: **verifiable evidence that does not create unintended consequences.** That idea is easier to *feel* than to read about. In the game:

- Investigating costs time, so you can't check everything (Week 6: how deep is your supply chain?).
- Some evidence is fake, and only the right tool exposes it (Week 13: deepfakes and C2PA).
- A zero-knowledge proof can prove you are *not on a list*, but not that you are *clean* (Week 10: proving a negative).
- "Cut and run" from an artisanal mine looks safe but moves the harm somewhere else (Weeks 3, 9: unintended consequences).
- The adversary adapts (Weeks 11–12: designing for adversarial environments, Sybil attacks).

## How to play (prototype)

**Goal: clean up Northwind's battery supply chain as a team, without crossing a red line.** 4 rounds, 14 review days, about 25 minutes, plus an optional 60-second scripted practice round.

**Every round runs the same five steps:**

| Step | Time | What happens |
|---|---|---|
| ① Alert | 20 s | The Opacity plays a trick (fake audit, copycat company, auditors banned, new label). It also **jams the tool you've used most** and says so. The room picks 1 of 3 face-down **wildcards** (common / rare / cursed / gamble). |
| ② Room vote | 60 s | 3 options; icons show which red line each one moves. Show hands, click the winner. |
| ③ Investigate | 2 min | Fly the drone between companies and use tools (they cost days). Give verdicts: **Clear**, **Fix it** or **Cut**. A pop-up explains every clue. |
| ④ Room task | 45 s | Chain of custody, worker interview, fake-message vote, two-person rule to Cut (optional in setup). |
| ⑤ Results | – | Grade stamp S–F and the three red lines. |

**Three red lines:** ⛓ Forced labour let through, 💰 Launch cost, 🌍 Harm moved elsewhere. If any reaches 100, **everyone loses**. If the team holds, each role scores its own **public and secret goals**.

**Four roles,** each owning tools: 🏷 Northwind Brand (Follow the paperwork), 🛃 Customs Officer (Look from space, Who owns it?), ✊ Worker-Rights NGO (Talk to workers), 🔬 Tech Auditors (Secret yes/no check, Fake photo detector). The computer plays empty seats.

A **Next step** box always says what to do. Screens have at most three buttons. Every game draws a random **case file** (3 versions). Print the one-page [cheat sheet](cheatsheet.html) for class.

URL options: `?demo` (plays a full game by itself), `?demo=lose` (shows the losing path), `?case=a|b|c`, `?class` (projector text), `?hard`, `?notasks`.

The round structure (timed phases, room votes, team roles with secret goals, shared red lines, wildcards) was inspired by the structure of CASCADE; all content, companies and art here are original and fictional.

## Repo contents

| Path | What it is |
|---|---|
| [`index.html`](index.html), [`js/`](js/), [`css/`](css/) | Playable 3D prototype (`js/world.js` = 3D scene, `js/game.js` = rules, `js/scenario.js` = suppliers and case files, `js/rounds.js` = rounds, roles, votes, tasks, wildcards, red lines) |
| [`docs/game-design.md`](docs/game-design.md) | Full design: loop, tools, Opacity moves, scoring, multi-level campaign |
| [`docs/course-map.md`](docs/course-map.md) | Every course week mapped to a mechanic or level |
| [`docs/ideas-backlog.md`](docs/ideas-backlog.md) | Other game concepts considered for the joint class project |
| [`docs/prior-work.md`](docs/prior-work.md) | My earlier course builds and how they plug in as levels |
| [`docs/roadmap.md`](docs/roadmap.md) | Plan for moving into the shared lab repo |
| [`cheatsheet.html`](cheatsheet.html) | Printable one-page cheat sheet for class |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | How classmates can add a level, tool or Opacity move |
| [`AI_USAGE.md`](AI_USAGE.md) | Generative AI attribution, as the syllabus requires |

## Joint class project

This is my personal starting repo. The ideas will be moved into the shared lab repo, [Ethical-Tech-CoLab/final-boss-fall-2026](https://github.com/Ethical-Tech-CoLab/final-boss-fall-2026), when it opens in class. The design is built so **each student can own one level or one Opacity move** (see [CONTRIBUTING.md](CONTRIBUTING.md)).

## Run locally

Open `index.html` in a browser. Or, from this folder: `python3 -m http.server 8000` and go to http://localhost:8000.

## License

[MIT](LICENSE)
