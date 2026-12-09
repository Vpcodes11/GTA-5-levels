# Assets

Files the game loads from this folder. Anything missing falls back to the built-in look, so the game always runs.
Sub-folders have their own READMEs: `characters/CREDITS.md`, `vehicles/README.md`, `props/README.md`.

## Building walls (`facade-wall*.jpg`)

| File | Made from | Author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `facade-wall.jpg`, `facade-wall-normal.jpg` | ambientCG **PaintedPlaster017** (1K JPG: Color, NormalGL) | ambientCG (Lennart Demes), https://ambientcg.com/view?id=PaintedPlaster017 | CC0 1.0 | Tiled 2x2 over a 1024 px tile (16 m of wall), lightened to about 92% white so each building's paint colour still shows, window bays drawn on top in the same 4 x 4 layout as the built-in facade (stone surrounds, sills, two-pane glass); normal map flattened under the windows with bevelled surrounds. JPEG q82/85. |
| `facade-wall-2.jpg`, `facade-wall-2-normal.jpg` | ambientCG **PaintedPlaster006** (1K: Color, NormalGL) | ambientCG (Lennart Demes), https://ambientcg.com/view?id=PaintedPlaster006 | CC0 1.0 | Same as above. Weathered plaster, used on every third wall colour. |

Built by `tools/facade/build_facade.py`. The ambientCG site was not reachable from the build machine; the 1K maps
were taken unchanged from public mirrors of the ambientCG downloads on GitHub (Nerocraft4/BackroomsBaseProject for
017, ghgltggamers/Molten-AIM for 006). `js/assets.js` reads the dark window glass in the colour map to make the
night-time window lights and the glass finish, so those keep working with the new walls.

Cost: four 1024 x 1024 textures (about 0.5 MB on disk, about 16 MB of GPU memory with mipmaps), no extra triangles.

## Pavement and beach (`sidewalk.jpg`, `sand.jpg`)

| File | Made from | Author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `sidewalk.jpg` | Poly Haven **Concrete Pavement** (1K colour), https://polyhaven.com/a/concrete_pavement | Poly Haven contributors | CC0 1.0 | Re-saved as JPEG q80 (217 KB). Tiled every 4 m on the block pavements. |
| `sand.jpg` | Poly Haven **Aerial Beach 01** (1K colour), https://polyhaven.com/a/aerial_beach_01 | Poly Haven contributors | CC0 1.0 | Re-saved as JPEG q80 (100 KB); warmed in `js/assets.js` to the coast's sand colour. |

Both came from the Sunreach Bay bulk asset pack (1K surface sets). Their normal and roughness maps are not used yet.

## Damp sand (`sand-damp.jpg`)

| File | Made from | Author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `sand-damp.jpg` | Poly Haven **Damp Sand** (`damp_sand`, 2K colour map), https://polyhaven.com/a/damp_sand | Poly Haven | CC0 1.0 | Downsized to 512 px, darkened and browned, JPEG q80; 48 KB. Laid as a 12 m band down to the waterline that fades in from the dry sand (`js/assets.js`). Built by `tools/sand/build_sand.py` from a public GitHub copy of the Poly Haven download (shadow-kernel/Vortex-Engine-OpenWorld-Template). |

## Dusk reference

The dusk colours in `js/world.js` (sky, sunlight and fill between 17:30 and 19:00) were tuned by sampling Poly Haven's
**Evening Road 01 (Pure Sky)** HDRI (CC0, https://polyhaven.com/a/evening_road_01_puresky): its zenith and horizon
colours and the colour of its low sun. The HDRI itself is not shipped; the day/night cycle is unchanged.
