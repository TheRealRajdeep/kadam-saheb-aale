# Kadam Saheb Aale! · Parallel build checklist

Use this alongside [spec.md](https://app.devin.ai/attachments/e5a42897-6d11-4538-a4c4-42c3879ef78c/spec.md). The spec defines the game. This checklist assigns work to implementation agents. All boxes refer to future build work. Check a box only when the owner has supplied the stated evidence.

## Dispatch

Give each agent both documents, its letter and a separate branch from the same starting revision. The integrator maintains this checklist. Agents return their revision, changed paths, checks run, evidence and unresolved blockers. Route cross-owner changes through the relevant owner.

| Agent | Owns exclusively | Can start immediately | Needs before integration |
| --- | --- | --- | --- |
| A · Integration | Root config, lockfile, app entry, src/contracts, src/app | Browser shell, shared types and fixtures | All modules for release |
| B · Rules | src/rules and its unit tests | Cases, clock, scoring, audit examples | A's types |
| C · First person | src/world | Camera, geometry queries, test room, input | A's types, D's prop interface |
| D · Evidence art | src/props, public/shared, shared asset register | Realistic service counter and material library | C's viewer for camera checks |
| E · Dhaba | src/venues/dhaba, public/dhaba | Floor plan, architecture, signage and ambient sound | D's materials and props, C's viewer |
| F · Café | src/venues/cafe, public/cafe | Floor plan, architecture, signage and ambient sound | D's materials and props, C's viewer |
| G · Player interface | src/ui, public/ui | Briefing, HUD, test overlay, timed report and reviews | A's fixtures, B's state |
| H · Verification | tests/acceptance, performance routes and review evidence | Expected results, routes and art review sheet | Integrated build for measured results |

With four agents combine A+C, B+G, D+H and E+F. In that arrangement A reviews D's artwork. With more agents split D by evidence family after agreeing asset paths. Only A changes shared contracts, dependencies or the app entry. Keep master art outside the deployed asset tree.

**Start order.** A publishes the initial types and fixtures first. Other agents can start the independent work above immediately. Once the types land, each agent integrates against fixtures. A connects one finished counter interaction before joining the venues. E and F can build their room shells in parallel while the counter is under review.

## Gate 0 · Common assumptions

- [x] **A** initializes TypeScript, Vite, Three.js, local decoders and a unit test runner. Pin compatible stable releases and commit a single lockfile. Supply working dev, typecheck, test, build and preview scripts. Confirm a production build runs from a subdirectory.
  - _Evidence: guided.mjs 7/7 and edge.mjs 12/12 against the production build served from /games/kadam/_
- [ ] **A + B** publish the contract below as types and example objects. Give C and G a fake clock and a sample state for every phase, including zero evidence, a busy report and an accepted offer.
- [ ] **C + D + E + F** agree on metres, Y up, floor at y=0, spawn facing local −Z, anchor orientation, interactable pivots, collider naming, close-up camera clearance and shared material IDs. Test with a metre reference and an actual counter.
- [ ] **E + F** hand C a top-down layout with entrance, service, prep, cold storage, wash, dry store, door swings, station IDs and safe alternate positions. H marks a complete route through each layout.

### Minimum handoff contract

| Exchange | Required data and rule |
| --- | --- |
| Venue → world | Venue ID dhaba or cafe, spawn transform, room root, collision volumes, station anchors, inspection camera transforms, audio and dispose operation. Each distinct anchor has a stable ID and a station key. |
| Rules → scene | Mode, seed and exactly one selected anchor and state per station. Stable keys in order are pest, hands, waste, board, storage, date, water, paneer, chemicals, display. The dhaba uses the first eight. World renders the assigned variant. |
| World → rules | Interact, begin, cancel and finish-early intentions with station key and monotonic event time. Rules own completion times and evidence IDs. Only the world checks distance, occlusion and open covers. |
| Rules → UI | Phase, remaining time, progress, collected observations, selected IDs, offer, locked IDs, cash and integrity. Evidence contains venue, key, location, observation and time left. Keep hidden outcomes out of the live report model. |
| UI → rules | Start, pause, resume, toggle citation, accept, refuse, submit, next, replay or new shift. Validate actions by phase. Report submission and payout are single-use. |
| Rules → review | Per-station disposition, integer rupees, correct and total stations, rejected citations, response, audit outcome and retained cash. Reveal truth only after filing. |

Freeze the public contract after the first fixture integrates. If it changes, A updates the examples and tells affected owners before merging dependent changes.

## Parallel work

### B · Rules and evidence

- [x] Implement the phase sequence in spec §2 with one monotonic clock. Freeze remaining time on pause, resolve due checks before the evidence lock and reject late clicks. Keep active evidence and filed snapshots immutable across transitions.
  - _Evidence: src/rules/rules.test.ts, 26 passing (npm test)_
- [x] Implement both guided cases and seeded replay from §4. Generate separate streams for venue state, placement and offer eligibility. Supply a controllable audit draw for tests. Verify replay never changes a case on reinspection.
  - _Evidence: src/rules/rules.test.ts, 26 passing (npm test)_
- [x] Implement single-record checks, cancellation, no duplicate scoring and the §5 citation rules. Separate penalties from officer cash. Apply the follow-up threshold once per venue.
  - _Evidence: src/rules/rules.test.ts, 26 passing (npm test)_
- [x] Implement offer eligibility, target order, one payment per venue, locked suppression, cumulative risk, dismissal and alternative endings. Run every numerical example below as a unit test.
  - _Evidence: src/rules/rules.test.ts, 26 passing (npm test)_

### C · First-person controls and browser rendering

- [ ] Boot WebGL2, show a useful failure state and handle pointer lock with a click to start or resume. Implement WASD, mouse look, crouch, collision and an unobstructed 1.8 m reticle ray. Exercise the route at standing and crouching height.
- [x] Toggle the flashlight with T. Implement soft falloff and occlusion. Require the lit, unobstructed pest target within 1.8 m for the full one-second E check. Send cancel on loss of aim or light. Reset the flashlight at venue start.
  - _Evidence: edge.mjs: unlit, interrupted and completed checks. The beam starts at the eye, so it only lights what the player can see_
- [ ] Connect Web Audio on the first user gesture. Attach the listener to the camera and room sounds to the active prop anchors. Apply distance falloff and partition muffling. Suspend playback on pause, fade the room at reporting and dispose of sounds on exit.
- [x] Support lids, doors, close-up transitions, one-second observations, five-second held tests, cancellation and repeat views. Distinguish a deliberate unlock for reporting from an unexpected unlock. Reset held keys when focus changes.
  - _Evidence: guided.mjs, edge.mjs and walk.mjs_
- [ ] Supply a viewer for one real prop and one room using production lighting, color management and camera settings. Expose frame time, draw calls and triangles to H in development.
- [ ] Load and warm only the current venue. Dispose of old resources and handlers. Cap internal pixels separately from the HUD. Implement quality defaults and optional adaptive scale and 30 FPS pacing per §7.

### D · Photorealistic props and materials

- [ ] Build the service-counter benchmark first. Include a realistic steel tumbler with a rolled rim, a water jug, porous paneer, a test tray, printed label and a lit counter. Send E and F material samples and dimensions.
- [x] Produce both variants for every §3 station. Include openable fridge, covered bin, board history, use-by label, soap pump, original test props, chemical spill and glass display. Keep identical inspection reach and prompts in both states.
  - _Evidence: sweep.mjs: 54/54 positions reachable, screenshots reviewed_
- [ ] Animate a believable rat with planted feet, a moving tail and a repeatable path. Leave persistent droppings. Pair moving flies and scratching with visual or caption cues. Check that all pest traces disappear in the compliant variant.
- [ ] Export GLB and compressed texture sets. Compare in-browser close-ups with full-quality masters. Preserve label clarity, surface detail, correct scale and smooth highlights. Supply source and license entries for every shared asset.

### E and F · Build independently

- [ ] **E** deliver Mile 47 Dhaba with evening canopy, light-edged food sign, mixed seating, woven charpoys, stainless tableware, tandoor and the full eight-station route. Add readable fictional Marathi and English signage, road ambience and tutorial trigger positions.
- [x] **F** deliver Station Road Café with deep street frontage, patterned mosaic, ceiling fans, dark wood, pink linens, cake counter, fridge and the ten-station route. Preserve clear sightlines to the narrow prep passage and easy navigation past chairs.
  - _Evidence: walk.mjs full keyboard route, guided.mjs 10/10 stations_
- [ ] **Each owner** mount D's variants on the agreed anchors and verify every allowed position. Bake lighting without movable props or evidence. Test for false clue shadows, incorrect collision and duplicate meshes. Preserve labeled ownership of room-specific assets.
- [x] **E + F** stage the dark search behind the dhaba sacks and below the café shelf. Check the clean floor and persistent droppings from the crouched player camera with the flashlight on.
  - _Evidence: sweep.mjs all pest: 6/6, droppings readable at all four positions_
- [ ] **E + F** place the §3 kitchen and service sounds in each room. Sync the fridge seal, fan and close sound to the door. **D** supplies shared prop recordings and animation cues for the fridge, tools, samples, wash station and pests. Record audio credits with each asset.
- [ ] **Each owner** provide an asset register with attribution and redistribution terms, a route recording and the §6 comparison views. Have H review each venue separately.

### G · Player interface and feedback

- [ ] Make a ready screen, guided and randomized shift choices, controls, short standards card, simulated screening notice and loading or retry state. Start the clock only when control is available.
- [ ] Stage both §2 opening conversations during briefing with speaker captions. E supplies the truck and steel plate sounds, F the teaspoon and cup. Show Skip from the first line and clear pending cues on skip or restart. End both on the licence card from §2: stamping it Verified unlocks a separate Start inspection click.
- [ ] **G + H** review human character art against the §6 stylized cast. Check expressive faces, distinctive clothing and consistent first-person sleeves and watch wherever visible. Use the same greeting expressions for clean and violating cases. Apply the photographic quality checks to rooms and props.
- [ ] Display clock, evidence count, reticle prompts, test progress, explicit results, captions, mute, pause cover and deadline warnings. Keep standards and evidence available on Tab. Check visual hierarchy at 1366 × 768.
- [ ] Play the §3 pencil tick or test result sound once per newly saved evidence ID. Pair cues with text, caption nearby scratching and buzzing, and lower ambience under conversation, results and warnings.
- [ ] Show the four field tools in the briefing. Teach T at the first dark gap with the same hint for clean and infested cases. Show flashlight state and keep F reserved for finishing early.
- [ ] Fit ten report rows, citation controls, a visible 30-second clock, owner caption, risk before and after accepting and the submit action in one usable screen. Verify mouse and keyboard operation. Never let the offer cover the targeted row.
- [x] Show restaurant action, a location-by-location debrief, accuracy, integrity, audit and endings. Surface missed clues only after filing. Support early filing, no citations, replay and clean reset.
  - _Evidence: guided.mjs and edge.mjs_

## Gate 1 · One finished interaction

- [x] **A** integrate B, C, D and G on the dhaba counter. Walk up, test water, cancel and retry, inspect paneer, lock evidence, select a row, accept or refuse a fixture offer and see the exact outcome.
  - _Evidence: guided.mjs and edge.mjs_
- [ ] **H** compare the real-time camera with reference photography at eye level and close range. Review steel, water, food, light and shadow in motion. Reject visible faceting, generic proxies, unreadable print and uniform plastic surfaces. Send concrete defects to D and C before repeating materials across both venues.
- [x] **H** take a first performance reading on the i3 if available. Identify CPU, GPU or loading bottlenecks before scene dressing is complete. Label measurements taken on any substitute hardware.
  - _Evidence: perf.mjs on the i3-1115G4, 8 GB, Intel UHD, Edge: median 59.9 FPS, p95 at most 17.1 ms, no stalls in ten 4-second views at 1280x720_

## Gate 2 · Integrated cases and regression checks

A merges E and F independently after Gate 1. H checks the production build. Each failing row returns to the owning agent and is rerun after integration.

| Done | Case | Expected result |
| --- | --- | --- |
| [ ] | Watch both openings on mute, then replay and skip by click or Space | Captions follow §2 for every case and end on the same valid licence card. Start inspection stays locked until it is stamped. No early pest cues, evidence or leftover lines. Both paths give the full 180 seconds once Start inspection captures the mouse. |
| [ ] | Approach each fridge, turn away, open and close twice, walk behind a partition, pause and resume | Sound follows the fridge. Seal and fan match the door, walls muffle the hum and only one compressor loop resumes. Room sounds fade at reporting. |
| [ ] | Record clean and failing visuals, run both outcomes of each test, cancel, time out mid-test and reopen saved results | Same pencil tick for either visual state. Two beeps for detection or one chime for clear results, once per completed test. No result cue on cancellation, interruption or repeat. Muting preserves text and clue captions. |
| [x] | Guided dhaba, all checked, cite pest, hands and water | 8/8, ₹11,000, follow-up, no offer |
| [ ] | Sweep a dark gap, try E unlit, interrupt mid-check, then inspect with the torch on in both venues | Only the completed lit check records evidence. Clean floor or droppings remain readable even after the rat moves. |
| [ ] | Sweep the beam over steel, glass, closed fridge and open shelves during the §7 benchmark | No light through solid doors, automatic clues or washed-out labels. Record frame times with the flashlight on. |
| [x] | Guided café, all checked, refuse and cite paneer, storage and date | 10/10, ₹12,000, follow-up, no audit risk if honest throughout |
| [x] | Same café, accept, cite storage and date | Paneer locked out, 9/10, ₹7,000, ₹2,000 private cash, 75 integrity, 35% risk |
| [x] | Complete both guided visits with only the café bribe | 17/18 rounds to 94%. Audit draw 0.34 dismisses and forfeits cash. Draw 0.35 lets the officer retain it. |
| [x] | Two accepted offers in a replay fixture | ₹4,000 before audit, 50 integrity, 70% risk, one final audit even after revisiting results |
| [x] | Clean café, all ten checked, blank report | 10/10, ₹0, no action, no offer |
| [x] | Clean café, cite only the passing water test after all checks | 9/10, one false accusation, ₹0 |
| [x] | Zero checks at timeout | Empty report opens, 0 correct, ₹0, no offer, no automatic full score |
| [x] | Miss water at the guided dhaba, correctly handle all others | 7/8, ₹6,000, no follow-up. Missed water appears only in review. |
| [x] | Complete a test exactly at zero, then repeat with 1 ms less available | First result retained, second discarded. No new check during reporting. |
| [x] | Release at four seconds, repeat completed sample, spam Accept and Submit | No partial evidence, duplicate record, duplicate payment or duplicate review |
| [x] | Leave offer unanswered, wait 30 seconds, send a late click | Current selection files once, no bribe, late click ignored |
| [ ] | Blur, hide tab, lose mouse capture, resume and open report | No clock drift, stuck movement or unintended pause on deliberate unlock |
| [x] | Replay a fixed seed and sweep all authored alternate anchors | Same cases on replay, no unreachable or occluded prompts, no interactions through walls |
| [ ] | Play both clean and maximum-failure fixtures | Observations match visible world, all clean outcomes possible, no early disclosure of failure counts |

## Gate 3 · Release evidence

- [ ] **H** compare entrance, service, crouched kitchen and closest inspection views against spec §6 in each venue. Check a moving camera, both variants of every prop and the rat loop. A second reviewer signs off each venue. Clear all visible placeholder, lighting, scale and asset defects.
- [ ] **H** run the §7 benchmark on the 8 GB, 11th-gen i3 PC. Record GPU, browser, power mode, fixed resolution, median FPS, p95 frame time and stalls for all six runs. Separate adaptive results. Mark target performance unverified if the machine is unavailable.
- [x] **C + H** run three full restarts and verify no accumulating meshes, audio, listeners or growing resource counts. Optimize hidden work before changing screen resolution. Preserve close-up quality and disclose any missed performance target.
  - _Evidence: restarts.mjs: 114 textures, 144 geometries, 4 sound loops on every restart_
- [ ] **A** verify typecheck, tests, production build, relative asset URLs, decoder loading and credits. Serve the production output over HTTP and open in clean desktop Chrome and Edge sessions. Check startup, both levels, an audit, replay and recovery from a failed load.
- [ ] **A** prepare the judging link and a reproducible Guided Shift walkthrough. Demonstrate the rat, a failed quick test, the deadline, a report and the owner choice. Provide actual performance results alongside the build.

**Stretch gate.** Start the hotel buffet only after both required levels, visual review and core acceptance checks pass. Define hot and cold holding rules from current catering guidance before adding the probe. Keep the two-venue Guided Shift available for judging.
