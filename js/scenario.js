// Scenario data for Level 5: "The Opacity". All companies are FICTIONAL.
// To add a supplier or Opacity move, edit this file (see CONTRIBUTING.md).
// Clue signal: "red" = risk indicator, "green" = reassuring, "grey" = inconclusive.

window.SCENARIO = {
  title: "The Opacity",
  product: "VoltCell EV battery packs",
  brand: "Northwind Mobility (fictional)",
  reviewDays: 14,

  tools: {
    trace:  { label: "Follow the paperwork", start: true, name: "Traceability ledger", cost: 1, week: "Weeks 7, 9", icon: "⛓",
              desc: "Reads the supplier's records to reveal who supplies THEM. This is how you go deeper into the fog." },
    entity: { label: "Who owns it?", name: "Entity resolution", cost: 1, week: "Weeks 7, 10", icon: "◎",
              desc: "Maps owners, directors and addresses. Catches shell companies and links to listed entities." },
    sat:    { label: "Look from space", start: true, name: "Satellite imagery", cost: 2, week: "Week 4", icon: "⊙",
              desc: "Checks whether the site exists and matches what it claims. Can't be blocked, but can't see inside." },
    ilo:    { label: "Talk to workers", start: true, name: "Worker voice / ILO indicators", cost: 2, week: "Weeks 3, 7", icon: "✚",
              desc: "Interviews workers for forced-labour indicators. The strongest evidence, if you're allowed in." },
    zkp:    { label: "Secret yes/no check", name: "Zero-knowledge proof", cost: 1, week: "Week 10", icon: "∅",
              desc: "Supplier proves it is NOT on the restricted list without opening its books. Proves only that one claim." },
    c2pa:   { label: "Fake photo detector", name: "Content credentials (C2PA)", cost: 1, week: "Week 13", icon: "✓",
              desc: "Checks whether submitted photos and audits are authentic or AI-generated." }
  },

  verdicts: {
    clear: "Clear",
    remediate: "Fix it",
    exclude: "Cut"
  },
  verdictHelp: {
    clear: "Safe. Keep buying.",
    remediate: "Keep them, but fix the problem together.",
    exclude: "Cut them out of the chain."
  },

  nodes: {
    kestrel: {
      name: "Kestrel Assembly Co.", kind: "assembly", pos: [6.5, 0], tier: 1, role: "Battery pack assembly", place: "Monterrey, Mexico",
      visible: true, children: ["harbor"], truth: "clear",
      why: "A real, audited assembly plant. The risk is upstream, not here.",
      clues: {
        trace: { s: "grey", t: "Ledger shows one cell supplier: Harbor Cell Tech. Records for Kestrel itself are complete." },
        entity: { s: "green", t: "Owned by a listed Mexican holding company. No links to any restricted entity." },
        sat: { s: "green", t: "Plant footprint, parking and truck traffic match the stated output." },
        ilo: { s: "green", t: "Workers report contracts in Spanish, wages paid on time, passports kept by workers." },
        zkp: { s: "green", t: "Proof verifies: not affiliated with any entity on the list." },
        c2pa: { s: "green", t: "Audit photos carry valid content credentials from the auditor's camera." }
      }
    },
    harbor: {
      name: "Harbor Cell Tech", kind: "cells", pos: [2, -1.4], tier: 2, role: "Battery cell manufacturing", place: "Hai Phong, Vietnam",
      visible: false, children: ["redline", "silvergate"], truth: "exclude",
      why: "Cells were finished here but made largely from components shipped in by an affiliate of a listed entity. Classic transshipment.",
      clues: {
        trace: { s: "red", t: "Inputs: cathode from Redline Materials, anode from Silvergate Graphite. Cell volume shipped is 3× what the ledger shows this plant producing." },
        entity: { s: "red", t: "41% owned via a Singapore holding by a parent that also owns a company on the entity list." },
        sat: { s: "red", t: "Building is a small finishing line. Too small for the cell volume on its invoices." },
        ilo: { s: "grey", t: "Workers here describe normal conditions. The issue may be what arrives at the dock, not this floor." },
        zkp: { s: "red", t: "Supplier declines to produce a non-affiliation proof." },
        c2pa: { s: "grey", t: "Photos are authentic, but only show the finishing line." }
      }
    },
    redline: {
      name: "Redline Materials", kind: "refinery", pos: [-2.6, -2.4], tier: 3, role: "Cathode refining", place: "Region X (restricted access)",
      visible: false, children: ["lualaba", "altiplano"], truth: "exclude",
      why: "Workers arrive through a state-run labor transfer program. State-imposed forced labor can't be audited away, so remediation is not an option.",
      clues: {
        trace: { s: "grey", t: "Inputs: cobalt hydroxide from Lualaba Hills Cooperative, lithium carbonate from Altiplano Brine." },
        entity: { s: "red", t: "Board includes an official from the regional labor-transfer office." },
        sat: { s: "red", t: "Fenced dormitory blocks inside the plant perimeter, built in the last 18 months." },
        ilo: { s: "red", t: "Indicators: restricted movement, retention of identity documents, threat of penalty for leaving." },
        zkp: { s: "green", t: "Proof verifies: not on the list. (It proves only what was asked.)" },
        c2pa: { s: "grey", t: "Checked every submitted file for content credentials." }
      }
    },
    silvergate: {
      name: "Silvergate Graphite", kind: "mine", pos: [-2.6, 2], tier: 3, role: "Anode graphite", place: "Minas Gerais, Brazil",
      visible: false, children: [], truth: "clear",
      why: "Clean, well-documented supplier. Over-flagging it would cost the brand a good source.",
      clues: {
        trace: { s: "green", t: "Mine-to-anode chain recorded end to end with signed batch IDs." },
        entity: { s: "green", t: "Independent company. No restricted affiliations." },
        sat: { s: "green", t: "Mine and plant visible and consistent with reported output." },
        ilo: { s: "green", t: "Union-represented workforce. No forced-labor indicators." },
        zkp: { s: "green", t: "Proof verifies: not affiliated with any listed entity." },
        c2pa: { s: "green", t: "Third-party audit carries valid content credentials." }
      }
    },
    lualaba: {
      name: "Lualaba Hills Cooperative", kind: "pits", pos: [-7.2, -3.2], tier: 4, role: "Artisanal cobalt mining", place: "Lualaba, DRC",
      visible: false, children: [], truth: "remediate",
      why: "Child-labor risk is real, but these miners depend on the income. Engaging (formalization, school support, buying at fair prices) beats cutting them off.",
      clues: {
        trace: { s: "grey", t: "Bags are tagged at the pit, but tags are reused across days." },
        entity: { s: "grey", t: "Registered co-op. Its buyer is a trader who sells to Redline." },
        sat: { s: "red", t: "Dozens of hand-dug pits, no fencing, near a village school." },
        ilo: { s: "red", t: "Children seen sorting ore. Adults say they would lose income if buyers leave." },
        zkp: { s: "green", t: "Proof verifies: not on the list. Lists don't cover child labor at artisanal pits." },
        c2pa: { s: "grey", t: "No signed evidence available from the site." }
      }
    },
    altiplano: {
      name: "Altiplano Brine S.A.", kind: "brine", pos: [-7.2, 1.2], tier: 4, role: "Lithium brine extraction", place: "Salt flats, South America",
      visible: false, children: [], truth: "remediate",
      why: "No forced labor, but the operation draws water that local communities and wetlands depend on. That's an ESG issue to fix, not a reason to cut.",
      clues: {
        trace: { s: "green", t: "Batch records complete from evaporation pond to export." },
        entity: { s: "green", t: "Publicly listed. No restricted affiliations." },
        sat: { s: "red", t: "Evaporation ponds doubled in five years; nearby lagoon shrinking." },
        ilo: { s: "green", t: "No forced-labor indicators. Community leaders raise water complaints." },
        zkp: { s: "green", t: "Proof verifies: not affiliated with any listed entity." },
        c2pa: { s: "green", t: "Environmental report carries valid credentials." }
      }
    },
    // Spawned by the Sybil Opacity move:
    bluefin: {
      name: "Bluefin Trading Ltd.", kind: "shell", pos: [2, 2.8], tier: 2, role: "\"Alternative\" cell source", place: "Free-trade zone",
      visible: false, spawned: true, children: [], truth: "exclude",
      why: "A shell set up weeks ago to look like a second source. No factory, no workers: a copycat (Sybil) identity.",
      clues: {
        trace: { s: "red", t: "No production records at all. It only resells." },
        entity: { s: "red", t: "Registered 19 days ago at a registration agent's address shared with 40 other companies. No staff listed." },
        sat: { s: "red", t: "The address is a shared office tower. No factory." },
        ilo: { s: "grey", t: "There are no workers to interview." },
        zkp: { s: "green", t: "Proof verifies: not on the list. A brand-new shell isn't on any list yet." },
        c2pa: { s: "grey", t: "No evidence submitted." }
      }
    }
  },

  // Opacity moves fire once the player has spent at least `atDay` days.
  adversaryMoves: [
    {
      id: "deepfake", atDay: 2, name: "Fake audit", tech: "Deepfake", unlocks: ["c2pa"], week: "Week 13",
      text: "Redline Materials submits a glowing social audit with photos of happy workers and open gates.",
      apply: "deepfake", target: "redline",
      fake: { s: "green", t: "Submitted social audit: 'No forced-labor indicators found.' Photos attached." },
      exposedBy: "c2pa",
      exposed: "C2PA check: the audit photos have no content credentials and show signs of AI generation. The audit is FAKE."
    },
    {
      id: "sybil", atDay: 5, name: "Copycat company", tech: "Sybil attack", unlocks: ["entity", "zkp"], week: "Week 12",
      text: "A brand-new company, Bluefin Trading, offers to replace your cell supplier.",
      apply: "spawn", target: "bluefin", parent: "kestrel"
    },
    {
      id: "counter", atDay: 8, name: "Auditors banned", tech: "Counter-policy", week: "Week 3",
      text: "Region X passes an anti-espionage-style rule. Foreign auditors and interviewers are barred from sites.",
      apply: "block", target: "redline", tool: "ilo"
    },
    {
      id: "relabel", atDay: 10, name: "New label, same goods", tech: "Transshipment", week: "Weeks 2, 7",
      text: "Harbor Cell Tech files a fresh certificate of origin: the cells are now '100% Vietnamese origin'.",
      apply: "evidence", target: "harbor",
      evidence: { s: "green", t: "New certificate of origin: 100% Vietnam. (Paper, not proof.)" }
    }
  ]
};

// ---------------------------------------------------------------------------
// Case files: each game picks one at random, so the answers change every time.
// A case file only lists what differs from the base scenario above.
// ---------------------------------------------------------------------------
(function () {
  const cleanHarbor = {
    truth: "clear",
    why: "A legitimate, well-run cell maker. Excluding it would have hurt a good supplier.",
    clues: {
      trace: { s: "grey", t: "Inputs: cathode from Redline Materials, anode from Silvergate Graphite. Volumes match the plant's capacity." },
      entity: { s: "green", t: "Joint venture of two listed electronics firms. No restricted links." },
      sat: { s: "green", t: "Large plant: roof area and power substation fit the volumes invoiced." },
      ilo: { s: "green", t: "Workers describe fixed contracts and an elected safety committee." },
      zkp: { s: "green", t: "Proof verifies: not affiliated with any listed entity." },
      c2pa: { s: "green", t: "Audit photos carry valid content credentials." }
    }
  };
  const cleanAltiplano = {
    truth: "clear",
    why: "Water use is metered and shared with the community under a signed agreement. Nothing to fix.",
    clues: {
      trace: { s: "green", t: "Batch records complete from evaporation pond to export." },
      entity: { s: "green", t: "Publicly listed. No restricted affiliations." },
      sat: { s: "green", t: "Ponds stable for five years; the nearby lagoon level is steady." },
      ilo: { s: "green", t: "No forced-labour indicators. A community water agreement is in place." },
      zkp: { s: "green", t: "Proof verifies: not affiliated with any listed entity." },
      c2pa: { s: "green", t: "Environmental report carries valid credentials." }
    }
  };

  window.SCENARIO.cases = {
    a: {
      title: "Case file A · The front company",
      nodes: {}, moves: {}
    },
    b: {
      title: "Case file B · Trouble in the graphite",
      nodes: {
        harbor: cleanHarbor,
        altiplano: cleanAltiplano,
        redline: {
          place: "Coastal industrial zone", truth: "remediate",
          why: "Real problems (heavy overtime, recruitment fees charged to migrant workers) but no state coercion. Fixable: repay fees, cap hours, monitor.",
          clues: {
            trace: { s: "grey", t: "Inputs: cobalt hydroxide from Lualaba Hills Cooperative, lithium carbonate from Altiplano Brine." },
            entity: { s: "green", t: "Privately owned. No restricted affiliations." },
            sat: { s: "grey", t: "Plant runs three shifts. Dormitories sit outside the fence with open road access." },
            ilo: { s: "red", t: "Workers paid recruitment fees of about two months' wages and work heavy overtime. They can leave, but owe debts." },
            zkp: { s: "green", t: "Proof verifies: not on the list." },
            c2pa: { s: "green", t: "Audit photos are authentic. The audit itself flagged the overtime." }
          }
        },
        silvergate: {
          place: "Region Y (restricted access)", truth: "exclude",
          why: "Graphite processing uses labour from a nearby detention facility. State-imposed forced labour can't be remediated.",
          clues: {
            trace: { s: "red", t: "Batch IDs stop at the processing plant. The raw graphite origin is left blank." },
            entity: { s: "red", t: "Plant leased from a state enterprise that also runs the detention facility next door." },
            sat: { s: "red", t: "Walled compound linked to the plant by a covered walkway, with guard towers." },
            ilo: { s: "red", t: "Indicators: workers can't leave, have no contracts, and wages are withheld." },
            zkp: { s: "green", t: "Proof verifies: not on the list. (It proves only what was asked.)" },
            c2pa: { s: "grey", t: "Checked every submitted file for content credentials." }
          }
        }
      },
      moves: {
        deepfake: { target: "silvergate", text: "Silvergate Graphite submits a glowing audit with photos of smiling workers and open gates." },
        counter: { target: "silvergate", text: "Region Y passes an anti-espionage-style rule. Foreign auditors and interviewers are barred from sites." },
        relabel: { target: "silvergate", text: "Silvergate files a fresh certificate of origin: the graphite is now '100% Brazilian'.",
                   evidence: { s: "green", t: "New certificate of origin: Brazil. (Paper, not proof.)" } }
      }
    },
    c: {
      title: "Case file C · Close to home",
      nodes: {
        harbor: cleanHarbor,
        altiplano: cleanAltiplano,
        kestrel: {
          truth: "remediate",
          why: "Recruitment-fee debt and passport retention are ILO forced-labour indicators, right at Tier 1. Fixable: repay fees, return passports, hire directly.",
          clues: {
            trace: { s: "grey", t: "Ledger shows one cell supplier: Harbor Cell Tech. Records for Kestrel itself are complete." },
            entity: { s: "green", t: "Owned by a listed holding company. No links to any restricted entity." },
            sat: { s: "grey", t: "Plant matches its output. A new dormitory block sits behind the plant." },
            ilo: { s: "red", t: "Migrant workers say a recruiter charged them fees and keeps their passports until debts are paid." },
            zkp: { s: "green", t: "Proof verifies: not affiliated with any entity on the list." },
            c2pa: { s: "grey", t: "Audit photos are authentic, but the audit never interviewed agency workers." }
          }
        }
      },
      moves: {}
    }
  };

  // Build the scenario for one case file: deep-copy the base, then apply the case's changes.
  window.SCENARIO.build = function (caseId) {
    const base = window.SCENARIO;
    const c = base.cases[caseId] || base.cases.a;
    const S = JSON.parse(JSON.stringify({ title: base.title, product: base.product, brand: base.brand, reviewDays: base.reviewDays,
      tools: base.tools, verdicts: base.verdicts, verdictHelp: base.verdictHelp, nodes: base.nodes, adversaryMoves: base.adversaryMoves }));
    for (const [id, patch] of Object.entries(c.nodes)) Object.assign(S.nodes[id], JSON.parse(JSON.stringify(patch)));
    for (const mv of S.adversaryMoves) if (c.moves[mv.id]) Object.assign(mv, JSON.parse(JSON.stringify(c.moves[mv.id])));
    S.caseId = base.cases[caseId] ? caseId : "a";
    S.caseTitle = c.title;
    return S;
  };
})();
