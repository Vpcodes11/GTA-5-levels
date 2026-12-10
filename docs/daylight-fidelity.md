# Old Mission daylight fidelity benchmark

This review branch adds an opt-in comparison to the live game, not a new default graphics preset. It is a test of whether measured material scale and photographic daylight make a meaningful difference on the existing city geometry. It does not change map layout, collision, traffic, missions, saves or the regular graphics presets.

1. Run `python3 tools/graphics/fetch_daylight.py` from the repo (on Windows, `py tools/graphics/fetch_daylight.py`). It downloads ten pinned 1K files, approximately 7 MB, into `assets/daylight-fidelity/` and verifies their published sizes and checksums.
2. Serve the game using the existing instructions. Keep one tab as a control; add `?fidelity=1` (or `&fidelity=1`) to the other. The review assets only load in the opt-in tab when you approach Old Mission.
3. Start the same route at 13:00 in clear weather on both tabs: turn from Cormorant Ave onto Strand Blvd, then pull up facing the Marea Café corner. Compare both at gameplay distance with the same resolution, preset, weather and camera. Compare frame time on actual hardware before moving it beyond the benchmark.

### What changes
- Asphalt, trampled beach sand, and the beach promenade get matched colour, normal and roughness textures. The surface detail changes shape under the scene light rather than being painted on. The road's weather response keeps using the existing game logic.
- The clear midday window uses a measured HDR sky as the background. The game keeps its own direct sun and reflections, and restores the dynamic sky outside the midday window or whenever weather changes. There are no additional light sources or post-processing passes.
- The art is opt-in and falls back to the original renderer if any local files are missing. Do not judge the full city against a single shot: clean building silhouettes, location-specific architecture and animated characters still need separate work.

### Sources

Original files are from Poly Haven under its [CC0 license](https://polyhaven.com/license). This comparison uses the unmodified 1K releases.

- [Asphalt 04](https://polyhaven.com/a/asphalt_04), road colour, normal and roughness.
- [Aerial Beach 03](https://polyhaven.com/a/aerial_beach_03), Rob Tuytel, sand colour, normal and roughness.
- [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02), Charlotte Baglioni, promenade colour, normal and roughness.
- [Qwantani Noon (Pure Sky)](https://polyhaven.com/a/qwantani_noon_puresky), Greg Zaal and Jarod Guest, measured sky.
