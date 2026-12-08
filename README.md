# Sunreach Bay

An open-world crime game for the browser: a coastal city with traffic, pedestrians, police chases, missions, weapons, radio stations, a day/night cycle and save games. Built with Three.js (0.186, loaded through an import map) and plain JavaScript modules, with no build step.

## Run it

Any static file server works. From this folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Controls

| Key | Action |
| --- | --- |
| WASD | Move / drive |
| Shift | Run |
| Space | Jump / handbrake |
| E or F | Enter or leave a car, use the shop |
| 1 2 3 / Q | Pick or cycle weapons (once bought) |
| Right mouse | Aim |
| Left mouse | Punch / shoot |
| R | Change radio station (in a car) |
| T (hold) | Speed up time |
| G | Graphics quality: Low, Medium, High (also on the start screen) |

## Layout

| Path | What it is |
| --- | --- |
| `index.html`, `css/game.css` | Page, HUD and menus |
| `js/main.js` | Start-up, input, player movement, camera, game loop |
| `js/world.js` | City layout, roads, buildings, sky, day/night, collisions |
| `js/cars.js` | Driving, traffic AI, police and race cars, crashes |
| `js/people.js` | Pedestrians and the player body |
| `js/characters.js` | Rigged 3D characters (Mixamo .glb/.fbx) and animation blending |
| `js/combat.js` | Weapons, shooting, gang members and police on foot |
| `js/police.js` | Wanted level, chases, roadblocks, busted / wasted |
| `js/missions.js` | Missions, cash pickups, gun shop, respray |
| `js/hud.js`, `js/audio.js`, `js/fx.js`, `js/save.js` | HUD and map, sound and radio, effects, saving |
| `js/assets.js` | Optional texture and image slots in `assets/` |
| `js/quality.js`, `js/post.js` | Graphics quality levels; post-processing (ambient occlusion, bloom, colour grade, anti-aliasing) |
| `assets/characters/` | Character models (`player.glb`; add `cop`, `gang`, `ped-1` … `ped-6`) |
| `assets/animations/` | Shared animations (`idle`, `walk`, `run`, `jump`, `punch`, `fall`) |
| `tools/` | Asset preparation scripts |
| `docs/art-brief/` | The brief for the generated textures and images |

Any missing asset falls back to the built-in look, so the game always runs.

## Adding a Mixamo character

1. On mixamo.com, download the character as FBX, "With Skin", T-pose.
2. Download animations as FBX, "Without Skin", "In Place".
3. Convert them into one compact `.glb` with `tools/convert-mixamo/` (FBX → GLB in headless Chromium, then textures compressed with glTF-Transform). See the notes at the top of each script.
4. Save it as `assets/characters/<slot>.glb`.
