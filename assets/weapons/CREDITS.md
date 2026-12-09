# Handheld credits

| File | Source | Author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `sunreach-pistol.glb` | 3D Low-Poly Guns Pack, "compact polymer pistol" (low-poly download), https://polyyai.itch.io/3d-low-poly-guns-pack | Polyy (polyy.ai); the author discloses AI-assisted graphics | CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/) | Turned so the muzzle points along +Z, scaled to 0.21 m long, grip moved to the old pistol's grip point so it sits in the hand; textures resized to 1024 px and re-encoded as WebP q82. 9,957 triangles, 515 KB (was 2.3 MB). |
| `sunreach-smg.glb` | Same pack, "compact submachine gun" (low-poly download) | Polyy (polyy.ai) | CC0 1.0 | Same fitting, scaled to 0.36 m long; WebP textures. 5,555 triangles, about 260 KB (was 2.0 MB). |

Fitted by `tools/weapons/fit_handheld.py` (Blender). The previous original models (made with
`tools/weapons/build_handhelds.py`) remain in the git history; `js/handheldModels.js` still falls back to its
built-in meshes when a file is missing.

old-revolver.glb is "Old Revolver" by Lucian Pavel, https://opengameart.org/content/old-revolver, CC0 (as listed by
the author). Converted from FBX to a static textured GLB without the detached display accessory (by whoever packed the
Sunreach alternate handheld set), then by `tools/weapons/convert_revolver.js`: turned barrel-forward along +z, scaled to
28 cm, grip lined up with the pistol's, textures (colour and normal) reduced to 512 px JPEG. 3,256 triangles, 237 KB.
Carried by gang members.

Not used from the same set: the over-under shotgun and service rifle (Polyy.AI, "3D Low-Poly Guns Pack 2", CC0). Their
flat toy-like colours do not match the game's realistic handhelds and city, and the game has no long-gun slot.
