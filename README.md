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

**Goal: find the bad suppliers before time runs out, without hurting the good ones.**

The supply chain is a **3D world**. You fly a drone from company to company along the trade routes; suppliers you haven't found yet hide in violet fog (The Opacity). A **Next step** box tells you what to do.

1. **Fly.** Click a company and your drone flies there; the camera follows it.
2. **Investigate.** Tools use plain names, with the tech term underneath. You start with 3 (*Follow the paperwork*, *Look from space*, *Talk to workers*). The rest unlock as The Opacity plays tricks: *Who owns it?*, *Secret yes/no check* (zero-knowledge proof), *Fake photo detector* (C2PA). Each costs review days. Clues show ⚠ risk, ✓ looks OK or ? unclear.
3. **Survive The Opacity.** A fake audit (deepfake), a copycat company (Sybil attack), auditors banned, a new label on the same goods (transshipment).
4. **Decide.** **A · Clear**, **B · Fix it** or **C · Cut** each supplier. Scoring: +15 right, −10 wrong, −10 for a bad supplier you never found.
5. **Debrief.** A front-page headline, a grade, badges (Fake Spotter, Copycat Catcher…), one card per supplier, and the course week behind every mechanic.

Every game draws a random **case file** (3 versions), so the answers change.

**In class:** tick **Class mode** for big projector text, 60-second turns, team tools (one team per tool, keys 1–6) and A/B/C voting. Tick **Hard mode** to turn off hints. Print the one-page [cheat sheet](cheatsheet.html).

URL options: `?demo` (plays itself), `?demo=full` (plays to the end), `?case=a|b|c`, `?class`, `?hard`.

## Repo contents

| Path | What it is |
|---|---|
| [`index.html`](index.html), [`js/`](js/), [`css/`](css/) | Playable 3D prototype of one level (`js/world.js` = 3D scene, `js/game.js` = rules, `js/scenario.js` = data) |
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
