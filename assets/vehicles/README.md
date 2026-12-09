# Vehicle assets

The Harbor Run supercar and civilian traffic sedan are original Innerscene
models released under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).

- [Generic mid-engine supercar](https://www.innerscene.com/tools/library/3d-parts/generic-mid-engine-supercar-73f252c5)
- [Graphite four-door sedan](https://www.innerscene.com/tools/library/3d-parts/graphite-four-door-sedan-eed96d12)

The GLBs are unchanged. The game builds wheel pivots and paint controls on
load. The police cruiser uses the sedan with original Sunreach Bay door
graphics and the game's animated light bar.

## SUV, pickup, courier van and hatchback

`sunreach-suv.glb`, `sunreach-pickup.glb`, `sunreach-van.glb` and `sunreach-hatch.glb` (a compact five-door, added to the traffic mix at 12%) have original bodies
made for Sunreach Bay with `tools/vehicles/build_vehicle.py` (Blender), including the
invented Coastline Couriers livery. Their tyres, rims and brakes come from
[CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept)
(© 2024 Darmstadt Graphics Group GmbH, model by Eric Chadwick, based on a CC0 model by
Unity Fan), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), rescaled
and re-finished, with the Khronos logos removed.

Taxis are the traffic sedan in cab yellow with a roof sign the game adds at load.

## Distant traffic stand-ins (`traffic-lod.glb`)

Low-poly cars drawn instead of the detailed models when traffic is more than about 70 m from the camera
(`js/cars.js`, `cullFar`). Made from the taxi, van and pickup of RGSDev's
[Free Low Poly Vehicles Pack](https://opengameart.org/content/free-low-poly-vehicles-pack) (Raphael Gonçalves),
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), as converted to GLB in the Sunreach Bay bulk asset
pack. `tools/vehicles/build_traffic_lod.js` turns them front-forward, sizes them like the game's cars, merges each
into a repaintable body mesh and one vertex-coloured mesh, and makes a sedan from the taxi without its roof sign.
About 1,400-1,700 triangles each (the detailed traffic sedan is 132,000), 552 KB for all four.
