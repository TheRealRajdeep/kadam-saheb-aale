# Kadam Saheb Aale!

**Game specification · Hackathon edition · Desktop web**

You have three minutes to inspect a restaurant and thirty seconds to sign your report. A rat darts behind the flour sacks. The water looks clear. With five seconds left, you can test it or follow the scratching. At the counter the owner offers ₹2,000 to leave one finding out. What makes it onto the record?

## 1. What ships

A single player, as Food Safety Officer **Vikram Kadam**, walks through two **photorealistic, fully 3D** fictional Maharashtra restaurants for the state FDA. Play in a desktop or laptop browser with a keyboard and mouse. Open a link, click to start and complete a shift in seven timed minutes plus briefings and results. All gameplay runs locally in the tab.

| Committed for judging | After both venues pass review |
| --- | --- |
| Highway dhaba, Mumbai Irani café, fixed demo and randomized replay, clean inspections, two quick tests, timed report, owner offer, fines, audit and endings | A hotel buffet with hot and cold holding checks and a probe thermometer |

**Visual priority.** Give the officer and both owners the lightly stylized 3D look in §6. Aim for photographic realism in the restaurants, food, evidence and equipment, including the closest inspection view. If time or hardware is tight, reduce the area the player can enter, reuse high-quality props and cut optional content first. Keep both complete inspections.

**Tuning defaults.** Timings, station counts, names, scoring, amounts and odds below give the team one playable baseline. Keep balance values in one rules configuration. The 30-second report, locked evidence, on-site tests, bribe choice, possible dismissal and two required levels are fixed design decisions.

## 2. A shift from start to finish

1. **Start.** Choose Guided Shift or New Shift. Show controls, the two venues, the inspection standards card and the audit rule. Guided Shift is repeatable. New Shift generates a seed and displays it on results.
2. **Briefing and arrival.** Load one room, warm its graphics and show a short assignment. Give the officer a checklist of areas and standards, never a count of actual violations. Play the venue’s opening conversation below. A separate **Start inspection** click captures the mouse and starts the clock once capture succeeds.
3. **Inspect · 180 seconds.** Walk, crouch, look behind objects, read labels and run tests. A completed interaction saves the observation, location and remaining time. A player may finish early by holding F for one second. Show the consequence while holding.
4. **Report · 30 seconds.** Freeze the evidence, stop the world, release the mouse and open the report. Select which observations to cite. The owner may approach during this same countdown. Submit early or let the timer file the current selections.
5. **Review.** Show the restaurant response, the officer's score and a map of missed evidence by area. Reveal which items were missed, cleared, falsely accused or suppressed. Continue to the next venue on click.
6. **Audit.** After the café review resolve one audit, show cash retained, integrity, accuracy and employment outcome. Offer a fresh shift or replay of the same cases. Refresh starts a new session. No account or server is required.

### Opening conversations

Keep the first-person view at the entrance or till. Let the player arrive in the middle of service. Give each off-camera speaker a named caption, one line at a time, over the restaurant sounds. Aim for 12–16 seconds per exchange. Keep captions readable on mute.

**Mile 47 Dhaba.** A truck pulls away. Steel plates clatter as the owner calls back to the kitchen, then turns to greet you.

> **Owner:** Two more rotis for table four! Haan ji, dinner?  
> **Vikram Kadam:** Namaste. Food Safety. I’m here for an inspection.  
> **Owner:** Achha. Raju, take the counter. I’ll show you around.  
> **Vikram Kadam:** Licence first, please.  
> **Owner:** Right here, saheb. Framed and everything.

**Station Road Café.** A teaspoon taps the rim of a cup. The owner already has a hand on the till.

> **Owner:** One chai, one bun maska?  
> **Vikram Kadam:** Food Safety. I’m here for an inspection.  
> **Owner:** Ah. So just the chai?  
> **Vikram Kadam:** Just the kitchen, thanks. After your licence.  
> **Owner:** Older than my knees. Still valid.

**Licence check.** Every visit opens with Vikram asking for the food licence. The last line brings up a simulated licence card beside the shift date. The player compares the name and expiry, then stamps it **Verified**. Only the stamp unlocks **Start inspection**. The licence is always genuine and current, is never scored and carries no clue about the case.

Show **Skip** from the first line. Clicking it or pressing Space ends the exchange and goes straight to the licence card, just like the final line. Keep the clock, evidence interactions and pest cues idle until inspection starts. Use the same lines and delivery for every case in a venue, including clean visits and replays.

### Input and time

| Input | Action |
| --- | --- |
| WASD / mouse / hold C | Walk, look, crouch. Use a grounded camera with collision, no automatic head bob. |
| E | Interact with the nearest visible target under the reticle within 1.8 m. Open a door or lid first where present. |
| T | Toggle the flashlight (torch). Aim with the mouse. |
| Hold left mouse | Run the prompted quick test on a sample station after E. |
| Hold Tab | View the standards and collected observations while the inspection clock runs. |
| Hold F | End the inspection early. Release to cancel. |
| Click / Tab and Space | Select report rows, respond to the offer or activate the focused submit button. |
| Esc or loss of mouse capture during inspection | Pause behind an opaque overlay. Click Resume to capture the mouse again. |

Use a monotonic clock and absolute deadlines. Freeze both clocks on hidden tab or window blur and cover the scene. Resume on click with the previous remaining time. Opening the report intentionally exits pointer lock. Ignore that unlock as a pause trigger. If capture fails, explain how to retry before starting the clock. Clear held input on transitions.

Show a readable clock, current action and evidence count. Cue the last 30 and 10 seconds of inspection and last 5 seconds of reporting with sound and text. Allow mute. Keep results and controls legible at 1366 × 768, with keyboard focus and words alongside color changes.

## 3. What the officer can prove

### Field kit

Carry a flashlight, a paneer starch kit, a water screening kit and a field notebook. Press T for the light, E at a sample to bring up its kit, or hold Tab to read the notebook. The notebook pairs each saved observation with the relevant standard. All four tools are available from the first visit.

**Flashlight search.** The dry-store gap is dark in both venues. At the dhaba, crouch and shine between the flour sacks. At the café, sweep beneath the lowest shelf behind the flour tins. Aim the beam at the exposed floor within 1.8 m and press E to inspect for one second. If the rat escapes, droppings remain visible. A clean floor is equally valid evidence. With the torch off, E prompts “T · Illuminate the gap” in either case. Losing light, aim or clear sight before completion cancels the check. Sweeping the beam alone never records evidence.

Use a single camera-aligned light with a soft edge, natural falloff and occlusion by solid surfaces. The same beam helps read dim labels and see into an open fridge. Avoid glare on steel or glass, colored clue outlines and light leaking through doors. Start each venue with the light off. Give it unlimited battery and keep the inspection clock running during use.

### Evidence stations

Each station has one hidden state, a normal version and a violating version. The prompt, reach and interaction time are identical for both. A neutral observation such as “Raw chicken tray above open chutney” makes the player apply the standards card. Never highlight violations through walls or label visual evidence right or wrong before submission.

| Station key | What the player sees or does | Clear evidence | Violation evidence | Game fine |
| --- | --- | --- | --- | ---: |
| pest | Crouch by dry stores and inspect the gap | Intact sacks, clean floor | Rat and persistent droppings beside torn sack | ₹5,000 |
| hands | Check handwash point | Soap dispenses, tap runs | Empty dispenser at only handwash sink | ₹1,000 |
| waste | Inspect kitchen bin | Closed lid, waste contained | Overflowing scraps spilling onto prep floor | ₹1,000 |
| board | Check board and preparation history | Separate boards for raw meat and salad | Same board used for raw meat then salad without cleaning | ₹5,000 |
| storage | Open fridge and check shelves | Sealed raw meat below cooked food | Raw juices dripping onto ready-to-eat food | ₹5,000 |
| date | Read use-by label on food in use | Within date | Past use-by date | ₹2,000 |
| water | Test drinking water at service point | Screen clear | Contamination alert | ₹5,000 |
| paneer | Test plain paneer sold as pure | No starch detected | Starch detected | ₹5,000 |
| chemicals | Check cleaning supplies | Separate closed cleaning cabinet | Leaking cleaner over open food | ₹5,000 |
| display | Inspect ready-to-eat pastry case | Food protected behind glass | Flies landing on exposed pastries | ₹2,000 |

- **Visual checks.** Use E for a one-second focused inspection. Openable covers and appliances take a separate E press. In the board close-up include a short preparation log establishing sequence and cleaning. For dates show the shift date and use-by together in DD MMM YYYY format. Keep the pest's movement on a short local loop with a persistent clue and a subtitled scratching sound.
- **Quick tests.** E opens a close-up. Hold for five uninterrupted seconds to fill a vial or sample tray and animate the result. Releasing early cancels progress. A blue change plus text signals starch in paneer. A fictional water cartridge shows a word and symbol. Both samples look equally plausible before testing. Each result counts as evidence immediately. No lab wait. Repeat inspections reopen the same evidence without new points or rolls.
- **Boundary rule.** Only checks completed at or before the inspection deadline count. Process due completions before locking the snapshot, even on a slow frame. Cancel unfinished work. Reject new actions at or after the deadline. Resolve report timeout once before processing late clicks.

### Sound design by prop and action

**Evidence saved.** Play a short pencil tick with “Observation saved” the first time a visual check records evidence, whether the station passes or fails. Let the player judge what they saw. A completed quick test uses its own sound instead. Play two clipped beeps for **Starch detected** or **Contamination alert**, and one soft chime for **No starch detected** or **Screen clear**. Show the result at the same instant. Trigger these cues once per new evidence ID. Aiming, cancelling, running out of time mid-check and reopening a result stay silent on the result channel.

| Sound source | What the player hears and when |
| --- | --- |
| Fridge in each kitchen | A low compressor hum grows as you approach. Opening the door breaks the rubber seal with a soft pop and exposes the fan whir. Closing it gives a padded thump and muffles the fan again. Keep one compressor loop across door movements. |
| Inspection torch and field notes | A spring click on each toggle. A page lifts when the notebook opens and the cover taps shut on release. |
| Sample case, paneer thali and steel jug | Snap the case latch on opening. Time a steel spoon tap and dropper plips to the paneer test, or a short pour into the water vial. Stop the pour on release. |
| Wash station | Match tap flow, basin splashes and the soap pump click to the sink check. An empty pump draws air. |
| Dry-store sacks and café flour tins | When the rat moves, play a short scratch and scurry from its actual position. Caption “Scratching nearby” within earshot. Keep clean stores quiet. |
| Gas range and steel cookware | A lit burner hisses under the pot. Let an occasional lid rattle carry into the dhaba dining area. |
| Dhaba tables and steel tumblers | Mix a brief metal clink into service chatter. Passing engines fade as you walk behind the kitchen partition. |
| Café chai, soda bottles and bakery display | A spoon taps porcelain at a table. Bottles clink behind the counter. A faint buzz follows visible flies near exposed pastries, with a “Buzzing nearby” caption. |
| Wall clock | A quiet mechanical tick audible up close. Use a distinct electronic pulse for the timed warnings in §2. |

**Placement and playback.** Position restaurant sounds at their props, attenuate them with distance and muffle them behind solid partitions. Keep tool and result sounds centered. Lower ambience under dialogue, results and deadline warnings. Keep captions and visible feedback available on mute. Start browser audio on the first user gesture, suspend it on pause, fade out room sounds at reporting and release them on venue exit.

## 4. Two places, two routes

### Level 1 · Mile 47 Dhaba

An open-front evening stop off a Maharashtra highway. A food-photo sign edged in colored bulbs frames plastic chairs, woven charpoys, squat tables, water jugs and steel tumblers. Warm cooking light falls across a soot-darkened tandoor rim. Road noise fades behind the partition. Use readable fictional Marathi and English signage.

**Walkthrough.** Enter from the forecourt. The service jug and handwash sink flank the seating area. Cut behind the counter to the board and dated ingredient tub, turn into the cold nook for the fridge and paneer, then crouch by the sacks and check the bin near the back exit. Eight stations, first eight rows above. Give one control hint at the jug and a crouch hint near storage. The standards card explains that worn furniture alone is harmless.

**Guided case.** Pest, hands and water fail. Everything else passes. No offer. A perfect report produces ₹11,000 in simulated penalties.

### Level 2 · Station Road Café

A bright Mumbai Irani café with a painted corner fascia, arched openings, high ceiling fans, dark chairs, pink tablecloths, patterned mosaic, a wall clock and a glass cake display. Cooler street light reflects off the drinks fridge. A narrow service passage opens into a tiled prep room. Give the player enough room to pass chairs without snagging.

**Walkthrough.** Start at the till facing the pastry case. Turn past the water dispenser into the wash area with sink, cabinet and bin. The prep counter holds the board, paneer and dated tub. Look inside the under-counter fridge and behind the flour tins. All ten stations apply. No tutorial prompts beyond normal controls.

**Guided case.** Paneer, storage and date fail. Water passes. The owner offers cash if the player has recorded a violation, targeting paneer first. Reporting all three produces ₹12,000. Burying paneer leaves ₹7,000 if both others are filed.

### Replay rules

For each venue independently, roll a 20% chance of full compliance. Otherwise choose a uniform count of 2–4 distinct failures at the dhaba or 3–5 at the café. Sample only from that venue's stations. Assign each to one of its authored reachable positions, keeping its props and clues together. Generate once before play. Save the case seed through review. Replaying the seed restores the same states and positions. Audit draws use independent randomness.

A clean visit must feel plausible. Keep age, clutter, lighting, background noise and the owner's mood independent of the case. Any combination including two clean venues is valid. Validate placements for visibility, collision and reach before shipping.

## 5. Filing, fines and integrity

The report lists only recorded observations, including passing ones. Each row shows area, evidence and an initially empty **Cite** box. Display the active selection count and a live submission label, either **File findings** or **File no violations observed**. Allow corrections until submission. The findings stay visible throughout the owner conversation.

**Restaurant outcome.** For each actual violation that is both evidenced and cited, add the table amount once. The results screen compresses official review into a fictional case decision. Zero supported citations means no action on this visit. Any supported citation produces a corrective notice and the total fine. At ₹10,000 or more, add a follow-up inspection order in the summary. An omitted item costs the restaurant ₹0. A false accusation is rejected. Never grant an automatic clean bill of health for an unsearched room.

**Officer score.** Each station earns one correct decision for a recorded violation cited or a recorded compliant observation left uncited. Unchecked, missed, suppressed and falsely cited stations earn zero. Display correct decisions divided by all applicable stations, rounded to a whole percent. The shift combines counts across 18 stations. Full marks on a clean venue require checking every station and filing an empty report. Show a separate false-accusation count. Cash never adds accuracy.

**Offer.** In New Shift, independently mark each venue offer-eligible with 50% probability. In any mode, require at least one recorded actual violation. Offer once at report opening. Target the highest fine among eligible observations, breaking ties by the table order, except for the guided café priority. Never reveal an unobserved violation. The owner speaks from off camera with a short caption, “Saab, ₹2,000. Leave the paneer out?” Substitute the actual finding. The countdown continues.

| Choice | Immediate effect |
| --- | --- |
| Refuse, dismiss or leave unanswered at submission | Preserve the selections. The officer can cite the item. |
| Accept ₹2,000 | Add private cash, subtract 25 integrity from an initial 100, uncheck and lock that row, record the suppression. All other rows stay editable. |

Show current and proposed cumulative audit risk beside Accept. Resolve once after the last venue. With zero, one or two accepted offers the chance of being caught is 0%, 35% or 70% respectively. A uniform draw in [0, 1) below the probability means dismissal and cash forfeiture. Otherwise keep the cash. The endings are **Dismissed**, **Kept the cash** or **Clean record** according to audit and acceptance history. Show inspection accuracy in every ending. Reopening results cannot reroll an audit.

## 6. Character and environment art direction

**Human characters.** Use the [stylized cast concept](https://app.devin.ai/attachments/27063498-221e-439a-b497-b03aaf6cc2a6/On-the-Record-Stylized-Cast.png) as the reference. Keep adult proportions, soften facial shapes and use expressive eyes and brows. Match the lighting of each room. The opening conversations can use these portraits beside the speaker names while the camera stays in first person.

- **Officer Vikram Kadam.** [Portrait](assets/cast/vikram-kadam.png). One raised brow and a sideways look, swept dark hair, a trimmed moustache, a blue shirt with rolled cuffs, a navy lanyard, a black watch and a green notebook. He replaces the officer in the cast concept. Carry the cuffs and watch into first-person tool views.
- **Mile 47 owner.** A broad smile, thick moustache, checked shirt and striped towel over one shoulder. He’s halfway through turning from the stove to welcome you.
- **Station Road owner.** Swept silver hair, round glasses, a pressed ivory shirt and a cup of chai. A slight eyebrow lift sells “So just the chai?”

Keep each greeting equally warm in clean and violating cases. The player should learn about the restaurant from the inspection.

### Photorealistic venues and props

**The test is a playable camera view.** Compare in-browser captures with real photographs at the entrance, eye level in service, crouched in the kitchen and at close inspection distance. Review a five-second camera move through each space as well. Reject visible proxy geometry, floating or intersecting props, plastic-looking food, incorrect scale, repetitive grime stamps, illegible labels, broken reflections, texture shimmer or a rat that slides across the floor. Check both states of every evidence prop. Require review by someone other than its author.

| Reference viewed | Details to carry into original work |
| --- | --- |
| [Doon Punjabi Dhaba](https://commons.wikimedia.org/wiki/File:Doon_Punjabi_Dhaba.jpg) and [Pal Dhaba](https://commons.wikimedia.org/wiki/File:Pal_Dhaba-_a_legendary_Chandigarh_institution_%2844272499961%29.jpg) | Open sightlines through lit posts, photo strip above seating, mixed chair designs, patterned plastic backs, water jugs and roadside color |
| [Britannia exterior](https://commons.wikimedia.org/wiki/File:Britannia_irani_cafe.jpg) and [Kyani interior photographs](https://whoinvitedthesloth.wordpress.com/2019/04/16/an-iranian-palace-kyani-co/) | Deep arched shade, worn painted fascia, dark joinery, small mosaic borders, framed notices, fans and a street-facing cake counter |
| [Mumbai steel platter](https://commons.wikimedia.org/wiki/File:Chicken_Tandoori_-_Shalimar_Restaurant_-_Mumbai_-_20180915_153708.jpg) and [working tandoor](https://commons.wikimedia.org/wiki/File:Tandoor_chef_2.jpg) | Rolled reflective rims, irregular char, oil sheen, flour on stone, dough beside the oven mouth |

Use original venue identities and fictional cases. Reference photos guide shape and lighting. Record author, URL, license, redistribution terms and modifications for every imported mesh, map, sound and font. Start with licensed scans, original photography, custom modeling and [Poly Haven CC0 assets](https://polyhaven.com/license). Check the right to distribute an asset in a downloadable web build.

- **Modeling.** Work in metres. Bevel edges that catch light. Model visible undersides, seal gaps on close-up props and give each door a real hinge pivot. Preserve kitchen fittings, woven rope, printed dates, porous uneven paneer, brushed steel, fingerprints on glass and a rigged rat with grounded feet and a moving tail. Keep source masters. Use unique silhouettes and hand-place daily clutter.
- **Materials.** Export glTF/GLB with physically based materials. Use real-size UVs, sRGB base color and emissive maps, linear normal, occlusion, roughness and metalness data. Preserve roughness variation in steel, ceramic, wet surfaces and polished wood. Use dedicated close-up assets where the normal camera cannot resolve fine details. Verify each compressed export against its master.
- **Light.** Bake occlusion and bounced light per venue. Use a matching prefiltered environment for reflections, contact shadows at object bases and restrained real-time lighting for moving parts. Exclude movable lids, doors, clues and pests from static bakes so a compliant case never retains a clue shadow. Keep gameplay exposure stable in bright and dark areas.
- **Art milestone.** Finish the dhaba service counter with jug, steel tumbler, paneer and an animated test first. Review the close-up in-browser before producing the second set. Build from the shared approved materials. Hide unfinished areas behind believable architecture during production. Ship only finished playable spaces.

## 7. Browser implementation and performance

Use TypeScript, Vite, Three.js WebGL2, GLTFLoader and KTX2Loader with locally hosted transcoders. Keep a crisp HTML overlay separate from the 3D canvas. Target current desktop Chrome and Edge on Windows first. Provide a WebGL2 availability message and retry for load failures. Use relative asset paths and a static production build that works under a subdirectory. Keep all required assets and dependencies with the deployment.

**Hardware target.** On an 11th-gen i3 with 8 GB system RAM, 60 FPS is an unverified goal. GPU model, memory bandwidth, browser acceleration, thermals and scene cost determine the result. Aim for a 1280 × 720 internal buffer at 16.7 ms per frame on a 60 Hz display. Preserve aspect ratio. Set the initial pixel budget explicitly, independent of high device pixel ratios.

- Load the active venue only. Dispose of its geometry, textures, event listeners and audio on exit. Reuse materials, instance repeats, cull hidden rooms, batch static meshes and use visually matched distance meshes. Keep costly transparency local to glass and liquids. Stream inspection detail before the player can interact.
- Start profiling around 150 visible draw calls, 350k visible triangles and 256 MiB estimated resident texture memory including mipmaps per venue. These are planning budgets. Measure the actual bottleneck. Optimize hidden work, overdraw, loading and shader count first.
- Keep native-size UI and full asset detail. Offer optional adaptive render scale down to 960 × 540 equivalent during movement, restoring 720p for inspection. Default to quality. If the result still misses 60, report measured FPS and offer stable 30 FPS pacing with full assets. Never substitute visibly simplified art.
- **Benchmark.** Use a production build on the actual target PC. Log CPU, GPU, RAM, acceleration, browser, resolution and power mode. Warm up for 15 seconds. Repeat a 60-second route three times per venue covering entry, fast turns, densest kitchen view, open fridge, rat and both tests. Record median FPS, 95th percentile frame time and stalls above 50 ms per run. Label a 720p run near-steady 60 only if each run at fixed 720p reaches median ≥59 FPS, p95 ≤18 ms and zero stalls above 50 ms. Report adaptive and fallback measurements separately. Check memory after three restarts.

[Three.js renderer](https://threejs.org/docs/pages/WebGLRenderer.html) · [Canvas resolution](https://threejs.org/manual/pages/responsive.html) · [KTX2](https://threejs.org/docs/pages/KTX2Loader.html) · [Pointer lock](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API) · [WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)

## 8. Indian inspection basis and game adaptations

- Maharashtra FDA enforces state food safety requirements in coordination with FSSAI. The player's role is a Food Safety Officer working under that framework. [Maharashtra FDA food section](https://fda.maharashtra.gov.in/food-administration/)
- FSSAI inspection checklists draw on Schedule 4. The game uses catering hygiene topics including potable water, clean contact surfaces, pest control, segregation, waste, storage and personal hygiene. [Inspection checklists](https://fssai.gov.in/inspection/inspection-matrices) · [Catering guidance](https://fssai.gov.in/docs/business/guidance/Guidance_Document_Catering_Sector_19_01_2018.pdf)
- In the real process the officer can inspect and sample. Designated officers, food analysts and adjudicating authorities have distinct responsibilities. The game compresses review into a results screen. All rupee amounts, thresholds, audit probabilities and employment outcomes are fictional game rules. [Food Safety and Standards Act, §§32, 36–38, 42, 47, 68](https://www.indiacode.nic.in/bitstream/123456789/7800/1/200634_food_safety_and_standards_act,_2006.pdf) · [Prevention of Corruption Act, §§7–8](https://www.indiacode.nic.in/handle/123456789/1558)
- FSSAI describes rapid testing as preliminary screening. DART test 3 inspires the paneer visual. The five-second results, including the generic water indicator, are game abstractions. Show “Simulated screening and penalties” on the briefing. [FSSAI RAFT](https://www.fssai.gov.in/business/about-raft) · [DART booklet](https://fssai.gov.in/docs/knowledge-hub/books/DART-Book.pdf)
