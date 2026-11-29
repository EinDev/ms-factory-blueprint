# MS Factory Blueprint — Automated Solver

A pure-planning solver that takes a **goal item + desired rate** and outputs an optimised recipe tree with machine counts. No physical placement — it works on top of the existing `plan()` engine in `planner.js`.

## Goal

You say "I want 10 Warp Cores/min" → the solver figures out the full ingredient chain, picks the best recipes for your optimisation goal, tells you exactly how many machines of each type you need, and how many station blocks that roughly takes.

---

## UI: "Solver" Tab (new panel in the existing right-side panel group)

### Inputs

| Field | Description |
|---|---|
| **Goal item** | Searchable dropdown — same item list as the planner |
| **Rate (items/min)** | Target output rate |
| **Belt Mk** | Mk1 / Mk2 / Mk3 — belt speed used for all belt checks |
| **Optimisation mode** | See below |
| **Existing capacity** | Toggle + multi-item list: items you already produce elsewhere (fed into `opts.ext`) with optional rate override |
| **Protomatter chain** | Toggle (default off) — same as planner `opts.proto` |
| **Enriched ores** | Toggle (default off) — same as planner `opts.enr` |

### Optimisation Modes

#### 🗜️ Minimal Space
Minimise the number of station blocks needed.

- Prefer recipes with **shorter ingredient chains** (fewer intermediate items → fewer blocks)
- Pick the **largest block size** that still fits (30×30 > 14×30 > 14×14) to pack more machines per block
- Score = estimated total blocks; solver picks the `pick` map that minimises it

#### 🧱 Minimal Building Resources
Minimise total machines and belt runs.

- Prefer recipes with **fewer ingredient types** (fewer parallel input lines)
- Use the **lowest belt Mk** that satisfies the required throughput (don't over-engineer)
- Avoid the Protomatter / enriched-ore chains unless they genuinely reduce machine count
- Score = sum of `node.N` (total machines) across the plan

#### ⚡ Most Output Efficiency
Maximise throughput per machine (best yield per cycle).

- Prefer **enriched-ore recipes** when available (higher output rate per crafter)
- Use **Mk3 belts** to never bottleneck on transport
- Pick recipes with the best `output_rate / machines` ratio
- Score = total output rate ÷ total machines

---

## Existing Capacity (reuse parameter)

A collapsible section with a list of `{ item, rate? }` pairs.

- Items in this list are passed to `opts.ext` → treated as raw inputs (no recipe planned for them)
- If a `rate` is given, that amount is subtracted from the needed rate before planning the remaining demand
- Example: "I already make 5 Iron Plates/min on another floor" → solver only plans the delta

---

## Output

### Summary card
```
Goal: Warp Core × 10/min  |  Mode: Minimal Space  |  Belt: Mk3

Estimated station blocks: 6
Total machines:           42
Recipe choices:           12 items (3 alternatives available)
```

### Recipe tree table
| Item | Rate/min | Machines | Crafter | Block type | Alts |
|---|---|---|---|---|---|
| Warp Core | 10 | 4 | RelicSynthesizer | 14×14 | 1 |
| Neutronium Sheet | 20 | 6 | Fabricator Mk2 | 14×30 | 2 |
| … | … | … | … | … | … |

Rows where the solver picked a non-default recipe are **highlighted**. Clicking "Alts" opens the recipe picker (same as the existing planner panel).

### "Copy to Planner" button
Applies the solver's `pick` map + `rate` to the existing Planner tab so you can refine from there.

---

## Implementation Notes

### New file: `js/solver.js`

Exports:
- `solverScore(plan, mode, mk)` → numeric score (lower = better for space/resources, higher = better for efficiency)
- `solverPickRecipes(item, rate, mk, mode, opts)` → `{ pick, score }` — iterates candidate recipe combinations using `plnBy()` and scores each with `solverScore`
- `solverRun(item, rate, mk, mode, opts)` → calls `plan()` with the best `pick` map, returns enriched result with `score`, `blockEstimate`, `machineTotal`

### Block estimate formula
```
blockEstimate(node) = ceil(node.N / machinesPerBlock(node.crafter, blockSize))
```
where `machinesPerBlock` reads from `CATALOG.buildables` footprint data (same as `plnCb` in `planner.js`).

### Recipe search strategy
- Enumerate all `plnBy()` output combinations for the item tree
- For small trees (≤8 craftable nodes): exhaustive search
- For larger trees: greedy per-node scoring (pick best recipe for each node independently, then score the whole plan)

---

## Parameters summary (for the UI)

```js
solverRun(
  item,       // e.g. "ITEM_WarpCore"
  rate,       // items/min, e.g. 10
  mk,         // 0=Mk1, 1=Mk2, 2=Mk3
  mode,       // "space" | "resources" | "efficiency"
  {
    ext,      // Set of item IDs already produced elsewhere
    extRates, // Map of item ID → already-available rate
    proto,    // include Protomatter chain
    enr,      // prefer enriched-ore recipes
    obs,      // include Observatory recipes
  }
)
```
