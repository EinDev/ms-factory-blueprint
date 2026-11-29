# MS Factory Blueprint

Browser tool to plan a station factory for **Main Sequence**: a top-down grid of station blocks, plus the factory floor inside them (machines, belts, ports, doors, recipes and items/min rates).

**Live site:** https://xxalex3xx97.github.io/ms-factory-blueprint/

## Features
- Station block layout with the in-game palette, rotation, move, copy, delete.
- Internal factory floor per block (14x14, 14x30, 30x30) with doorways.
- Machines and belts with toggleable ports, belt link overlay, underground length warnings.
- Splitters: the input side is drawn as a small chevron (not a port); the three output ports (right, front, left, rotating with the machine) are toggleable and exported in the game's byte order. Importing a station block file keeps the block positions as in the file.
- Recipe selection per machine, items/min rates and belt speed (Mk1-3) checks.
- Solver (Windows > Solver; on the phone page Tools > Solver): goal item + rate, picks the recipes for Minimal Space, Minimal Building Resources or Most Output Efficiency, with machine counts, a station block estimate, existing capacity (items you already make, all or a rate) and Copy to Planner.
- Solver Max (next to the rate): the highest rate this level supports: every ore from free drone bays (no miner warning) and the factory must place on the free floor (selected blocks only, if any). Place in station then uses the layout that fitted. The Recipe column lists the recipes for each item: pick one to fix it.
- Solver research: a checkbox per machine past the base Assembler / Refinery (Advanced Assembler, Enrichment Chamber, Growth Chamber, Supercomputer, Relic Synthesizer, Armoury) per belt tier (Logistics Mk2 / Mk3) and per alternate recipe research (Ore Enrichment: plates from enriched ore; Magnetic Coils Alt; Maglev Coupling Alt; the Reinforced Plates alt comes with the Advanced Assembler; recipe-to-research from extract/rea/research.json). All off by default (nothing assumed unlocked), remembered in the browser. A machine not ticked is never used; the solver avoids recipes whose inputs only a locked machine makes, and warns when there is no other way (those come from containers).
- Place in station (Solver): puts the solved factory into the free floor of the station blocks you already built on the current level (or only the selected blocks). No fixed scheme: machines are placed by simulated annealing, belts routed like PCB traces (A* maze routing, undergrounds as vias, side merges for fan-in, splitters for fan-out, rip-up and reroute). Unused machine ports are switched off; raw ores come from the Mining Drone Bays on the level (free output ports): a bay already set to that ore first, then bays with no ore set (set to it; a set ore is never switched). When the miners fall short the Solver and the placement show a warning and the rest comes from source containers; other raw inputs come from source containers, the goal goes to containers, growth loops get a seed container, Armoury steps are hand-crafted (ingredients collected in containers). One Undo removes it.
- Live simulation: play/pause, 1x/10x/60x; containers, machines (idle/working/starved/blocked), splitters, balancers, merges and undergrounds.
- Bottlenecks view: Flow / Blockage colours from the plan or the live simulation.
- Configurable containers (items, amounts, infinite source), recipe supply vs need, hotbar, autosave in your browser.
- Item and block icons.
- JSON export / import. Static page (index.html + css/ + js/ plain scripts), no build step, opens from file://.

## Companion mod: Blueprint Unit
[**MSBlueprintUnit**](https://github.com/xxalex3xx97/MSBlueprintUnit) turns a plan from this site into a real factory in Main Sequence. Its page is linked from the Help dialog (**?** in the site header).

**What it does**
- Adds a **Blueprint Unit** station block (researched under Computation Science).
- You export the JSON here (File > Export), open the unit in the game and paste it in.
- The window shows the net **modification cost** before anything is built.
- **Build** places the machines, belts and ports on your station. Parts that already match are kept, different ones are changed in place, stale ones are removed and refunded to the unit. A splitter whose ports differ is replaced.
- With the optional **Station Build** checkbox the unit also places the station blocks of the JSON first (a block in the way is removed, research and cost are checked).

**What you need:** Main Sequence and MSCore (installed with MSCoreManager): MSCore 0.7.6 or newer, 0.8.0 for Station Build, 0.8.1 so hand deconstruction refunds into your own inventory. Install steps are in the mod's README.

## Roadmap
- [x] Savegame station selection: load a save and pick one of its stations to plan or edit.
- [x] In-game blueprint construction: see the Blueprint Unit mod below.

## Notes
Game data and icons belong to the Main Sequence developers. This is an unofficial fan tool.

## Deploy (Docker)
`docker compose up -d --build` serves the site with nginx on http://localhost:8080 (`Dockerfile`, `deploy/nginx.conf`). The files are baked into the image (no volume), so a deploy always serves the commit it was built from; HTML/JS/CSS are sent with `Cache-Control: no-cache` so a new deploy shows up on the next load. Coolify: Build Pack "Docker Compose", domain on the `web` service. Tests, extract data and dev tools are not in the image (`.dockerignore`).

## File map
- `index.html`: markup only (header, panels, dialogs). Loads `css/style.css` and the `js/*.js` scripts.
- `css/style.css`: all styles.
- `js/*.js`: classic scripts, global scope (no modules, no IIFE). `<script defer>` in this order: catalog, core, model, sim, draw, input, snippets, palette, inspector, planner, pcb, solver, panel, io, simui, panels, autosave, boot. Order matters; boot.js last (sets `window.__fb`, restores autosave, first draw).
- `js/catalog.js`: generated `CATALOG` line (icon data URIs). EA data pipeline, in order: `powershell extract/decode_bpo.ps1` (all BuildingBlocks to a temp dir) -> `python -I extract/ea_floors.py <dir>` (floors.json) -> `python -I extract/ea_blocks.py` (shapes_src.json: station blocks, levels) -> `python -I extract/gen_shapes.py` (js/shapes.js) -> `python -I extract/ea_catalog.py` (recipes, research, items, toggleable containers) -> `MS_MODS_ROOT=<EA root> python -I extract/hd_icons.py --catalog js/catalog.js`.
- `js/pcb.js`: `pcbRun(solverResult, level, mk, {only, seed})` -> pieces, `pcbApply` writes them (undo). Grid from `areas()`, nets per item, annealing placement, A* routing.
- `js/solver.js`: `solverRun(item, rate, mk, mode, opts)` (see SOLVER_CONCEPT.md) over `plan()`, plus the Solver window.
- Tests: `node tests/harness.mjs`, `node tests/snippets-planner.mjs`, `node tests/solver.mjs`, `node tests/solver_mobile.mjs`, `node tests/pcb.mjs`.
