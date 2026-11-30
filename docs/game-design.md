# Game design: The Opacity

## One-line pitch

A turn-based investigation game where the class uses emerging technologies to see through a supply chain, while the supply chain itself (The Opacity) fights back.

## Design goals

1. **Teach the course's central tension:** evidence vs. opacity, and compliance vs. unintended consequences.
2. **Every mechanic maps to a syllabus week.** No mechanic exists only for fun.
3. **Playable in 10–15 minutes** in class, on a projector, with the room voting on moves.
4. **Modular:** each student can build one level, tool or Opacity move.
5. **Honest:** fictional companies, real concepts, clearly labelled as a teaching model.

## Core loop

```
pick a supplier → spend days on a tool → read the clue → The Opacity may move → repeat
                                                     ↓
                              days run out or you submit → verdicts → debrief
```

## Resources

| Resource | Meaning | Course link |
|---|---|---|
| **Review days** (14) | The time window before a detained shipment must be decided | Week 2 (UFLPA enforcement), Week 3 (VW border hold) |
| **Visibility** | Deeper tiers are hidden until traced | Week 6 (material complexity), Week 9 (traceability) |

## Tools (the player's emerging tech)

| Tool | Cost | Reveals | Limitation the player learns | Week |
|---|---|---|---|---|
| Traceability ledger | 1 day | Upstream suppliers; record gaps | Only as good as what suppliers upload | 7, 9 |
| Entity resolution | 1 day | Ownership, shared directors and addresses | Shell companies are cheap to create | 7, 9, 10 |
| Satellite imagery | 2 days | Whether a site exists and matches its claimed capacity | Can't see labor conditions inside | 4 |
| Worker voice / ILO indicators | 2 days | Forced-labor indicators | Can be blocked by counter-policy | 3, 7 |
| Zero-knowledge proof request | 1 day | Supplier proves "not affiliated with any listed entity" without revealing its books | Proves only the claim asked; new shells aren't listed yet | 10 |
| Content credentials (C2PA) | 1 day | Whether submitted photos and audits are authentic | Only works on evidence that was signed | 13 |

## Opacity moves (the adversary)

Triggered as days are spent. Each is a real adversarial pattern from the syllabus.

| Move | Effect in game | Week |
|---|---|---|
| **Deepfake audit** | A clean-looking social audit appears on a risky refiner. Only C2PA exposes it. | 13 |
| **Sybil supplier** | A brand-new trading company appears as an alternative source. It passes the ZK list check. | 12 |
| **Counter-policy** | An anti-espionage-style law blocks on-site interviews in one region. Satellite still works. | 3 |
| **Transshipment relabel** | A fresh certificate of origin moves the cell maker's paperwork to a third country. | 2, 7 |

## Verdicts and scoring

Each supplier gets **Clear**, **Remediate** or **Exclude**.

- Correct verdict: **+15**. Wrong: **−10**.
- Visible but unreviewed risky supplier: **−5**.
- Risky supplier you never discovered: **−10** (the cost of not going deep).
- Special consequence: **Excluding** an artisanal mining co-op that should be **remediated** triggers a "cut and run" consequence: the miners sell to unmonitored buyers and the harm moves out of sight.

The debrief shows what was really true at each node, which Opacity moves you beat, and the course week behind each lesson.

## Full campaign (for the joint class project)

The prototype is **Level 5**. The full campaign walks the semester:

| Level | Title | Product | Focus | Weeks |
|---|---|---|---|---|
| 1 | Cotton Customs | T-shirt | UFLPA, entity list, detention | 1–2 |
| 2 | Policy Ping-Pong | Polysilicon | Policy and counter-policy, sanctions | 3 |
| 3 | Eye in the Sky | Aluminum | Satellite imagery vs. GPS claims, CBAM | 4–5 |
| 4 | Fish to Fish? | Seafood | Material complexity, IoT, mislabeling | 6 |
| 5 | **The Opacity** (prototype) | EV battery pack | Forced labor + emissions, traceability, ZK | 7–10 |
| 6 | Byzantine Suppliers | Multi-brand consortium | Consensus, reputation, Sybil resistance | 11–12 |
| 7 | Deepfake Desk | Any | Disinformation, C2PA, provenance | 13 |
| Final | **The Final Level** | All of the above | The class plays together; each team holds one tool | 14 |

### Multiplayer idea for the final level

Each team in the class holds **one tool only** (ledger team, satellite team, ZK team...). No single team can win. Teams must share evidence, and The Opacity can inject one fake message into the shared channel per round. This turns the Byzantine Generals problem (Week 12) into something the room experiences directly.
