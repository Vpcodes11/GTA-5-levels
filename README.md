# Sunreach Bay

An open-world crime game for the browser: a coastal city with traffic, pedestrians, police chases, missions, weapons, radio stations, a day/night cycle and save games. Built with Three.js (0.186, loaded through an import map) and plain JavaScript modules, with no build step.

## The idea: five levels of an open-world game

Sunreach Bay began with a question: big AI models can write code, so why can't they build a game like GTA V or GTA VI? To answer it, we split "an open-world crime game" into five levels, from the simplest thing that counts as a 3D game up to a top studio release. The scale gives the project a direction and keeps it honest about what is and isn't within reach.

| Level | What it is | Who can build it |
| --- | --- | --- |
| **1. A simple 3D world** | Ground, a few buildings, one character who walks, runs and jumps, and a camera that follows. | AI alone, in about an hour. |
| **2. A small sandbox** | A few city blocks, cars you can drive, people on the sidewalks, basic shooting, a simple wanted meter, one or two missions, simple art. | AI with one person steering it, over days. |
| **3. An indie open world** | A small city with traffic AI, a full police system, 10 to 20 missions, saving, menus, radio and sound. Roughly the scope of early-2000s open-world games, without their polish. | AI writes most of the code; people are still needed for art, testing and judging whether it is fun. This is where AI hits its limit today. |
| **4. An AA open world** | A big city, a full story with cutscenes, voice acting, motion-captured animation, many interiors, online play. | A studio of dozens to hundreds of people. AI speeds them up but cannot replace them. |
| **5. GTA V / GTA VI** | A huge, dense, near-photorealistic world, thousands of unique animations, hundreds of voice actors, handmade detail everywhere, tuned to run on consoles. | Public estimates run to thousands of developers, many years and well over a billion dollars for the latest entries. |

### Why the wall is around Level 3

Code turns out to be the smaller part of a big game, perhaps a fifth to a third of the work. The rest is where the effort goes:

1. **Content.** Every person, car, building, texture and animation has to be made, and at the top level each is crafted by hand, with motion capture and recorded actors. AI tools for 3D art, animation and voice exist, but they are not yet at that quality or consistency.
2. **Scale and consistency.** A studio game has millions of lines of code and assets that depend on one another, changed over years. AI is very good at individual pieces and much weaker at keeping a project that size coherent.
3. **Feel.** Whether driving feels right or a mission drags can only be found out by people playing it, again and again. An AI can run tests and read screenshots; it cannot feel the game.
4. **Performance.** Making a giant, detailed world run smoothly takes specialist engine work that large studios have refined for decades.
5. **Ownership.** No tool may copy someone else's game. A game in the same genre is fair; its names, characters, map and look are not. That is why Sunreach Bay is entirely original: its own city, story, characters and music.

### Where Sunreach Bay stands

On this scale the game is **a solid Level 3 with some Level 4 touches**:

- **Level 3:** a small city with traffic that stops at lights and pedestrians who use the crossings; a full wanted system with chases and roadblocks; twelve story missions plus races and taxi jobs; saving; radio and 3D sound; a pause map with GPS, a weapon wheel and a phone.
- **Level 4 touches:** a three-act story told in cutscenes, real character models with animation, and character voices (the browser's speech voices, not actors).
- **Still missing for Level 4:** a large map (the city is about 0.2 km², GTA V's is about 80 km²), motion-captured acting and recorded voices, more interiors to walk into (three small shops so far), boats and planes, and online play.

Level 5 is not the goal. The approach is to take one area at a time, starting with Downtown, and make it as good as a browser game can be: dense streets, living traffic, convincing sound and cinematic cutscenes. Then the same care spreads to the rest of the map. Several AI sessions share the work (story and systems, driving and streets, 3D models), and a person plays, tests and decides what feels right. That last part is the one no AI can do.

## Run it

Any static file server works. From this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

**Benchmark:** open http://localhost:8000/?bench to measure your own machine. It waits for the city to load, then
drives the same one-minute loop every time (Downtown, the Midtown edge, Old Mission and the beach road) with
traffic and people running, and shows the average and 1%-low frame rate, frame times, draw calls, triangles and
your GPU, with buttons to copy or download the results as JSON. Add `&q=low`, `&q=medium` or `&q=high` for a
quality level, `&hour=21` for night and `&weather=rain` or `&weather=fog`. Nothing is saved.

## Controls

| Key | Action |
| --- | --- |
| WASD | Move / drive |
| Shift | Run |
| Space | Jump / handbrake |
| E or F | Enter or leave a car, go into or out of Bullseye Arms, Bay Threads, a café, fish shop, mart or your safehouse, buy at a counter |
| 1 2 3 / Q | Pick or cycle weapons (once bought) |
| Right mouse | Aim |
| Left mouse | Punch / shoot |
| R | Change radio station (in a car) |
| V | Character voices on or off |
| Tab (hold) | Weapon wheel: point the mouse at a weapon and let go; time slows while it is open |
| M or P | Pause map: drag, scroll to zoom, click to set a waypoint (the GPS routes you there) |
| N | Phone: call contacts, read texts, see your stats |
| Enter | Retry a failed job while its card is up |
| T (hold) | Speed up time |
| Y | Change the weather (clear, rain, fog) |
| G | Graphics quality: Low, Medium, High (also on the start screen) |
| Space, Enter or click | Next line in a cutscene |

## The city

Sunreach Bay is about 600 m across. Downtown sits in the middle under Sunreach Tower. Old Mission and the shops surround it.
- **Palm Grove** (west): 24 family homes in ten styles, from Craftsman bungalows and Spanish houses to a Victorian and a ranch, with porches, front yards, driveways and cars at home.
- **Palmera Heights** (north): eight estates, each by a different architect: a Spanish casa, a glass pavilion, a Tuscan villa with a tower, stacked modern boxes, a streamlined 1930s house, Officer Hale's bunker, a columned mansion and a compound of timber pavilions. You can walk in through every gate and wade into every pool.
- **The Sunreach Hills** (beyond the freeway): 220 homes in fifteen styles, no two the same, each fitted to its own piece of slope.
- **Ironworks** (north-east): factories, smokestacks and tanks.
- **Port Sunreach** (east): warehouses and container yards.
- **Sunreach Docks** (south-east): walkable piers, gantry cranes, a moored cargo ship and a lighthouse.

The beach runs along the whole south shore, with a Ferris wheel on the sand. Streets have traffic lights on a shared cycle (traffic stops and queues on red; chasing police and racers run them), crosswalks, benches, bins, hydrants and bus stops. Downtown buildings have awnings and rooftop water tanks. Downtown and Midtown streets have named signs at every junction (Sunreach Ave, Tower St, Coral St …), worn asphalt with manholes, raised kerbs and cars parked neatly at the kerb; now and then a van double-parks with its hazards on and traffic pulls out round it. At night the lit shopfronts throw warm light across the pavement. Run a red light or speed past a police car and you get a wanted star.

## Story

Twelve missions in three acts. Act 1 (Rico's jobs): The Setup, Getaway Driver, Saltdogs, Harbor Run. Act 2 (Dee's jobs, after the crew learns Rico is working with the police): Loose Ends (tail Rico without being seen), Paper Trail (take his ledger from the guarded office), Cash Flow (wreck the armored van and steal the money) and Last Light (the showdown on the beach). Act 3 (Officer Hale wants Rico's place, and the ledger pages that name him): New Management (deliver Hale's van from the docks to Ironworks against the clock, then survive his double-cross), The Informant (chase Hale's bagman on foot from the Ferris wheel), Hill Money (raid Hale's villa in Palmera Heights) and Harbor Lights (the night fight at the docks and the ending). Mission givers wait at the yellow markers and every job opens with a short cutscene. A passed job shows your time, accuracy and damage taken; a failed one can be retried from its start. Between jobs the next giver texts you, and calling them on the phone marks the job on your map.

**Your safehouse** is the flat above Coral Laundry on Strand Blvd (H on the map). Go in by its green street door. Sleep in the bed to save the game and wake at 8 in the morning with full health; watch the TV for the SBN local news, whose headlines follow the jobs you have done; raid the fridge for a snack. The cash you earn piles up on the coffee table. You can't go home with the police after you.

**Bullseye Arms**, the gun shop (G on the map), is on Sunreach Ave among the Downtown towers: a black front with a red target sign and barred windows. Inside, Walt sells from behind a glass counter of pistols, with more guns on the pegboard behind him, ammo and armor on the side wall, and a window onto the firing range, where someone is always shooting. Press E at the counter to buy a pistol, an SMG, ammo or body armor. The door is shut to you while you are wanted.

**Bay Threads**, the clothes shop (C on the map), is round the corner on Lantern Ave. Stand at the mirror and press E: the camera turns to face you and you pick a colour for your jacket, shirt, trousers and shoes, seen on you as you choose (arrow keys or the ‹ › buttons, Enter to buy). You pay only for the pieces you change, and your outfit is saved with the game.

## Side activities

Stop a car inside a pink marker (S on the map) to start a street race against three rivals: Ironworks Sprint ($1,500) and Old Mission Circuit ($2,000), with best times saved. Stop at the blue taxi stand (T) to take fares: pick up whoever is waiting, deliver them before the timer runs out, and earn a tip for a fast, clean ride. The shift ends when you run out of time, leave the cab or attract the police.

## Layout

| Path | What it is |
| --- | --- |
| `index.html`, `css/game.css` | Page, HUD and menus |
| `js/main.js` | Start-up, input, player movement, camera, game loop |
| `js/world.js` | City layout, roads, buildings, sky, day/night, collisions |
| `js/curtainWall.js` | The towers' curtain wall, drawn at start-up: floors of glass bays with spandrel panels and aluminium mullions, panes that differ a little in tint, a normal map, and night lights where whole floors of offices come on together |
| `js/weathering.js` | `weathered()`: weathering for painted facades and the facade kit's plaster (duller paint than the chip, broad sun-fading, rain streaks down from the ledges, dirt at the foot of each wall); `mottled()`: broad lighter and darker patches on big flat ground (beach sand, dry fields, roofs). Both in world space, so no two walls or patches match |
| `js/foliage.js` | `leafy()`: a world-space leaf pattern for tree crowns, palms and hedges (clumps, dark gaps, sun-bleached tips, a bumpy normal); `lumpyCrown()`: smooth, lumpy tree crowns instead of faceted balls |
| `js/districts.js` | Outer districts (Ironworks, Port Sunreach, the docks; the homes of Palm Grove and Palmera Heights come from `js/palmGrove.js` and `js/villas.js`), Sunreach Tower, the Ferris wheel and street furniture |
| `js/palmGrove.js` | Palm Grove: which home stands on each of the 24 lots (style, colours, yard, who is parked there), the pavement with its driveway ramps, the lawns, and the lighter version of each block drawn from a distance |
| `js/houses.js`, `js/houseParts.js` | The ten home designs (Craftsman, Spanish, Mission, ranch, stucco box, Victorian, foursquare, Monterey, mid-century modern, apartments over a carport) and the parts they share: windows, doors, porches, steps, eaves, chimneys and clay-tile roofs |
| `js/villas.js`, `js/villaKit.js` | Palmera Heights: the eight estates, one function each, and the parts they share (glass walls, flat roofs, pools, gates, garden furniture) |
| `js/hillHomes.js` | The homes on the hills: fifteen styles, each home drawn up from its own random numbers and set on stilts or walls to suit the ground |
| `js/pools.js` | Swimming pools: water you can see the tiles through, with moving light on them by day and lamps at night |
| `js/houseKit.js`, `js/houseSurfaces.js` | What the homes are made of: the mesh builder, the surfaces (stucco, clapboard, shingle, brick, stone) with fading and chipped paint, and windows with curtains or blinds and rooms behind them, some lit after dark |
| `js/yards.js`, `js/yardPlants.js` | Front yards: drives, paths, fences, garages, bins, mailboxes and other belongings; hedges, roses, bougainvillea, citrus, cactus and cypress |
| `js/ferris.js` | The Ferris wheel: steel truss rims, braced A-frames, open gondolas and the night light show |
| `js/docks.js` | The quay: ship-to-shore gantry cranes, the container ship, and the slab-and-oil-stain concrete of the port |
| `js/palms.js` | Fan palms and feather palms: bark, leaf cards that let the sun through, wind |
| `js/trees.js` | Street and park trees: two evergreens and the violet jacaranda |
| `js/parks.js` | Park lawns: grass tufts, a gravel path between the trunks, bare earth under trees, shrubs |
| `js/cars.js` | Driving, traffic AI, police and race cars, crashes; procedural car bodies used for SUVs and as the fallback |
| `js/towerBase.js` | Lobbies at the foot of the glass towers: stone piers, tall lit lobby glazing, a metal fascia and an entrance canopy with downlights |
| `js/streets.js` | Kerbs and gutters on every block; in Downtown and Midtown worn asphalt (tyre tracks, cracks, patches), manholes, storm drains and street name signs |
| `js/oldMissionFacades.js` | The Old Mission block's upper floors (Poly Haven façade kit), pavement relief, props and parked showcase sedan; loads with `oldMission.js` on approach, `?noblock` turns the block off |
| `js/coast.js` | Mission Cove, the west beach: sea cliffs and rocks, a shore battery with cannons, island trees and ferns, a wooden fishing pier you can walk out on (lamps, crates, a moored pinnace), the bronze whale plaza, picnic tables and benches, two tall ships at anchor and channel buoys; pot plants and the fisherman's hat and compass inside the shops. Poly Haven models (CC0), placed by size, instanced, culled by distance; `?nocove` turns it off |
| `js/bus.js` | The Downtown bus loop: two city buses that stop at the shelters, where people get on and off |
| `js/streetDamage.js` | Lamp posts, hydrants (which then spray water), bins, meters, news boxes and mopeds that cars knock over |
| `js/skids.js` | Skid marks (one instanced mesh that fades in its shader) and tyre smoke |
| `js/weather.js` | Clear, rain and morning fog (Y, or `?weather=`): GPU rain streaks, wet glossy roads and puddles, less grip in the wet, fog, and headlight pools from traffic at night; in the rain people hurry and about four in ten put up umbrellas, and traffic eases off |
| `js/shops.js` | Walk-in shops: Marea Café and Mission Fish Co. in Old Mission and a 24 HR MART Downtown (E at the door); rooms with a shopkeeper and a counter to buy food for health |
| `js/streetEvents.js` | Small events on the finished streets outside missions: a bag snatch (knock the thief down for a reward) and a fender-bender at a red light |
| `js/taxiHail.js` | Taxi hails: someone steps to the kerb with an arm up, a taxi pulls over with its hazards on, they get in at the kerb-side door and it drives off |
| `js/pigeons.js` | Pigeons: flocks pecking on the pavements by benches and bus stops on the finished streets; they burst into the air when you walk or drive up and land together at another spot nearby (three instanced meshes) |
| `js/deliveries.js` | Deliveries: when a van or pickup double-parks, a courier carries two parcels from its kerb-side rear to the nearest shop door, then gets back in and it drives on |
| `js/hangouts.js` | Downtown hangouts staffed from the passing crowd: two hot-dog carts with a vendor and a moving queue, a busker with a guitar, an open case and a little audience, and after dark groups with drinks outside Tony's Pizza, Harbor Liquor and the 24 HR Mart |
| `js/bench.js` | The `?bench` benchmark drive |
| `js/vehicleModels.js` | Car models from the GLBs (supercar, sedan, taxi, SUV, pickup, courier van), the traffic mix, and damage looks: dents, cracked and blown-out glass, worn paint |
| `js/carFinish.js` | Car paint (flake, clear coat, dust), tinted glass, switching lamps, number plates, drivers, police livery colours |
| `js/handheldModels.js` | Pistol and SMG models in the player's hand |
| `js/people.js` | Pedestrians (crossing on the walk phase, sitting, waiting at bus stops, phones, chatting in pairs, phone calls) and the player body |
| `js/oldMission.js` | Old Mission's finished block (Cormorant Ave at Strand Blvd): Mission Fish Co. and its delivery door, Marea Café, the 1911 cannery ghost sign and plaque, salt and road wear, locals, its sounds. Loaded on approach |
| `js/localStretches.js` | Lighter passes on one Midtown stretch (Coral Laundry, Palma Market, Seabright Auto Repair) and Downtown (12 Loop transit maps, civic wayfinding, a loading bay). Built on approach |
| `js/boardwalk.js` | Boardwalk After Dark by the Ferris wheel: the Big Wave Burgers kiosk (food props from Kenney's Food Kit, CC0), deck, rail and string lights, a crowd borrowed from the pedestrian pool that shifts at dusk, and the Ferris wheel ride (E at the platform stairs) |
| `js/streetProps.js` | Detailed street props (palms, trees, lamps, benches, bins, hydrants, bus shelters, dumpsters, planters, meters, newspaper boxes, kiosks, mopeds) and the shop-street clutter pass |
| `js/characters.js` | Rigged 3D characters (Mixamo .glb/.fbx) and animation blending |
| `js/combat.js` | Weapons, shooting, gang members and police on foot |
| `js/police.js` | Wanted level, chases, roadblocks, busted / wasted |
| `js/missions.js` | Missions, mission givers and their cutscenes, cash pickups, the gun shop's list, respray |
| `js/activities.js` | Side activities: street races and taxi fares |
| `js/cutscene.js` | Letterboxed cutscenes: camera shots, subtitles, dialogue framing |
| `js/audio.js` | All sound, made live: 3D positional effects with city echo, engines, traffic, sirens, tyres, footsteps, ambience by district and time, cutscene score, radio, and character voices |
| `assets/voice/` | Optional recorded voice lines, listed in `lines.json` as `"Who|Line text": "file.mp3"`; without them the browser's speech voices read the lines |
| `js/hud.js`, `js/fx.js`, `js/save.js` | HUD, minimap with GPS route, mission results card, effects, saving |
| `js/safehouse.js` | The walk-in safehouse: street door, furnished flat, bed (save and sleep), TV news, fridge |
| `js/gunshop.js` | Bullseye Arms, the walk-in gun shop: shop front, counter, clerk, gun wall, range window |
| `js/clothes.js` | Bay Threads, the walk-in clothes shop: shop front, racks, mirror, recolouring the player's own garments, the outfit panel |
| `js/menus.js`, `js/gps.js`, `js/phone.js` | Pause map with waypoints, weapon wheel, road route finder, phone |
| `js/assets.js` | Optional texture and image slots in `assets/` |
| `js/quality.js`, `js/post.js` | Graphics quality levels; post-processing (ambient occlusion, bloom, colour grade, anti-aliasing) |
| `assets/characters/` | Character models: `player.glb`, `cop` and `cop-2` (police, picked at random), `swat` (police at 4+ stars), `gang` and `gang-2`, `ped-1` … `ped-12` (Rocketbox, MIT; see CREDITS.md). Rico and Dee use pedestrian models until they get their own |
| `assets/facade-wall*.jpg` | Building wall textures: painted plaster (ambientCG, CC0) with the window layout; sources in `assets/README.md` |
| `assets/vehicles/` | Car models (CC0, sources in its README) |
| `assets/props/old-mission/` | Old Mission Storefront Kit: café and laundromat bays (original; README inside) |
| `assets/coast/` | The coast set for Mission Cove: rocks, plants, pier and fort kits, lamp, ships, harbour props and beach furniture (Poly Haven, CC0; built by `tools/coast/build.mjs`, sizes in `manifest.json`, credits in its README) |
| `assets/props/` | Street props (`street-props.glb`, original) and CC0 pieces for Downtown: a utility cabinet and sash window frames (sources in its README) |
| `assets/props/kenney-food/` | Food props on the burger kiosk (Kenney Food Kit, CC0, source in its README) |
| `assets/animations/` | Shared animations (`idle`, `walk`, `run`, `jump`, `punch`, `fall`) |
| `tools/` | Asset preparation scripts |
| `tests/` | Browser checks in headless Chromium: story playthroughs (Act 2, Act 3), Act 1 and weapons, side activities, cars, driving feel, crashes and kerbs, driver and crowd reactions, the bus, traffic lights, pedestrians, Downtown and Midtown street detail (`homes-test.js`: the estates and the hill homes; `midtown-test.js`: double parking, traffic offences, night shop light), a matched before/after drive for imported art (`downtown-drive.js`, `compare-shots.js`), a city tour, graphics views, characters, weather (`weather-test.js`), umbrellas and wet-road traffic (`rain-streets-test.js`), taxi hails (`taxi-hail-test.js`), pigeons (`pigeons-test.js`), deliveries (`deliveries-test.js`), hangouts (`hangouts-test.js`), walk-in shops and street events (`shops-test.js`), crowd chats and calls (`crowd-life-test.js`), Mission Cove before and after plus a walk out along the pier (`cove-test.js`), Palm Grove's homes, front doors, driveways and parked cars (`palm-grove-test.js`), the benchmark (`bench-test.js`) |
| `docs/art-brief/` | The brief for the generated textures and images |

Any missing asset falls back to the built-in look, so the game always runs.

## Adding a Mixamo character

1. On mixamo.com, download the character as FBX, "With Skin", T-pose.
2. Download animations as FBX, "Without Skin", "In Place".
3. Convert them into one compact `.glb` with `tools/convert-mixamo/` (FBX → GLB in headless Chromium, then textures compressed with glTF-Transform). See the notes at the top of each script.
4. Save it as `assets/characters/<slot>.glb`.
