# Props

| File | What | Source and author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `street-props.glb` | Palms, trees, lamps, signals, benches, bins, shelters, dumpsters, planters, meters, newspaper boxes, kiosks, mopeds | Original to Sunreach Bay (`tools/props/build_props.py`) | Project licence | — |
| `utility-box.glb` | Street utility cabinet, Downtown pavements (`js/streetProps.js`, `dressStreets`) | Poly Haven **Utility Box 02** (`utility_box_02`), https://polyhaven.com/a/utility_box_02 | CC0 1.0 | Decimated from 6,268 to 1,879 triangles (meshoptimizer simplify, ratio 0.3), 1K textures (colour, normal, ARM) re-encoded as WebP q82; 288 KB. |
| `window-frame.glb` | Sash window frame on Downtown masonry walls (`js/world.js`, `windowFrames`) | Poly Haven **Modular Urban Apartments Facade** (`modular_urban_apartments_facade`), piece `window_centered_small_01`, https://polyhaven.com/a/modular_urban_apartments_facade | CC0 1.0 | One piece cut from the kit, its glass removed (the game's facade texture shows the glass and its night lights through the frame), decimated from 847 to 249 triangles (Blender, collapse 0.3), origin moved to the wall plane, the kit's 1K "objects" textures re-encoded as WebP q80; 244 KB. Built by `tools/props/build_window_frame.py`. |

Poly Haven was not reachable from the build machine. The files were taken unchanged from public GitHub mirrors of the
Poly Haven downloads (Utility Box 02: icarito/Odisea, `assets/models/Utility Box 02/1k`; the facade kit:
madki/hyde, `studio/assets/modular_urban_apartments_facade`, whose `.bin` matches the Git LFS checksum) and then
processed as above.

The facade kit has no balcony or fire-escape pieces (it is walls, windows, doors, cornices, crowns, dados and bases),
so only the window frame is used.
