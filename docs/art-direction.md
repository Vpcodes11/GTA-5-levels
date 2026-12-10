# Sunreach Bay art direction

**Visual brief:** A working coastal city with tourist money moving in. Aim for believable scale, material and land use from the actual gameplay camera. Use GTA V as a reference for street-level readability, not as an asset, map or branding source.

## The route that sets the bar

Drive south on Cormorant Ave and turn west onto Strand Blvd in Old Mission. The route should read in three stages: the working fish shop, a warmer and better-kept café at the turn, and the public path against the sand, with open water ahead. Keep the old cannery sign in sight as the taller landmark. The café is the main accent, so the things around it can be quieter instead of all competing for attention.

- **Architecture:** Give the road-facing base of a building the most depth. Place glass behind reveals and put sills where water would run off them. A storefront can have shutters or a blank service wall; the whole city does not need a glass shop window every few metres. Check the returned façade after turning the corner.
- **Surfaces:** Keep older limestone and stucco warm and subdued, with faded green paint at the café. Use matte weathered asphalt and lightly mottled concrete; salt and runoff belong near exposed edges and drains. Reuse materials across adjoining surfaces before reaching for a new atlas.
- **Light:** Aim for a readable noon image first. At dusk, let individual rooms and shop signs turn on while the rest of the wall remains darker. Reserve bright color for a few useful signs and storefronts.
- **Street edge:** Make the transition from street to sidewalk to sand intentional. Put seating, amenities or barriers along edges, not down the walking line. Preserve all existing crossings, collision bounds and mission routes.

## Carry the rules over, not the palette

| District | What people should recognize at driving speed |
| --- | --- |
| Old Mission | Weathered pale masonry, darker green joinery, corner café and cannery lettering, sand-side path. |
| Midtown | Smaller independent shops, apartment doors and practical service entrances; use varied shop bays and darker utility finishes. |
| Downtown | Larger office entries, glass set against concrete, tidy transit stops and loading doors; fewer signs, sized for a wider street. |

## Sign-off for an art change

Compare the same camera and route at noon and dusk, without HUD, on the same graphics preset. Review the shot while moving, not only in a still. The focal point should read before fine textures; paths and entrances should still make sense with the minimap off. Measure draw calls and frame time at the turn before widening the rollout. Log the source, author and license for imported assets. Where the cloud uses software rendering, keep asset checks separate from real-GPU sign-off.

The Strand corner uses shared, instanced geometry, no additional dynamic lighting and no new downloads. It is a local test, not a change to the beach or shop systems.
