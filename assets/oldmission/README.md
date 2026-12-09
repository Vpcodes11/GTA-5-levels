# Old Mission showcase block (`js/oldMission.js`)

Art for one block of Old Mission (the beach block at (-132, 88)). Built from the Sunreach Bay bulk asset pack by
`tools/oldmission/build.mjs` (glTF-Transform + meshoptimizer + sharp): only the pieces used are kept, positions reset
so each piece sits at the origin, heavy props simplified, textures capped at 1024 px (JPEG), geometry quantized.

| File | Source | Author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `facade-kit.glb` | Poly Haven **Modular Urban Apartments Facade**, https://polyhaven.com/a/modular_urban_apartments_facade | Poly Haven contributors | CC0 1.0 | 12 of the 147 pieces (plaster walls with window and door openings, sash windows, doors, base, dado, crown); simplified to 45 %; 11,541 triangles, 2.7 MB |
| `shrubs.glb` | Poly Haven **Shrub 02**, https://polyhaven.com/a/shrub_02 | Poly Haven contributors | CC0 1.0 | three of the four variants, simplified to 30 % (5,400 triangles) |
| `trash-can.glb` | Poly Haven **Metal Trash Can** (rusted variant), https://polyhaven.com/a/metal_trash_can | Poly Haven contributors | CC0 1.0 | simplified to 35 % (2,993 triangles) |
| `buoy.glb` | Poly Haven **Ocean Buoy**, https://polyhaven.com/a/ocean_buoy | Poly Haven contributors | CC0 1.0 | simplified to 25 % (3,059 triangles) |
| `showcase-sedan.glb` | **Executive Sedan**, https://vinish.dev/free-3d-models/realistic-cars | Vinish (Vinish.Dev) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | geometry unchanged (107,398 triangles); textures re-encoded as JPEG, geometry quantized; 2.9 MB. Parked, not driveable. |
| `pavement-normal.jpg`, `pavement-rough.jpg` | Poly Haven **Concrete Pavement** (1K normal and roughness), https://polyhaven.com/a/concrete_pavement | Poly Haven contributors | CC0 1.0 | re-saved as JPEG (roughness reduced to 512 px) |

**Credit (CC BY 4.0):** "Executive Sedan" by Vinish (Vinish.Dev), https://vinish.dev/free-3d-models/realistic-cars,
licensed under CC BY 4.0; textures re-encoded and geometry quantized for the browser.
