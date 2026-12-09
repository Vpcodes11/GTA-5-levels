# Character credits

cop.glb, cop-2.glb, cop-3.glb, swat.glb, gang.glb, gang-2.glb and ped-1.glb to ped-26.glb are avatars from the **Microsoft Rocketbox Avatar Library**
(https://github.com/microsoft/Microsoft-Rocketbox), © 2020 Microsoft, released under the **MIT License**.

| Slot | Rocketbox avatar |
| --- | --- |
| cop | Professions/Police_Male_03 |
| gang | Adults/Male_Adult_17 |
| ped-1 | Professions/Business_Male_01 |
| ped-2 | Adults/Female_Adult_01 |
| ped-3 | Adults/Male_Adult_08 |
| ped-4 | Adults/Female_Adult_03 |
| ped-5 | Adults/Male_Adult_10 |
| ped-6 | Professions/Business_Female_02 |
| ped-7 | Adults/Male_Adult_01 |
| ped-8 | Adults/Female_Adult_05 |
| ped-9 | Adults/Male_Adult_14 |
| ped-10 | Adults/Female_Adult_11 |
| ped-11 | Professions/Construction_Male_01 |
| ped-12 | Professions/Delivery_Male_01 |
| cop-2 (female officer) | Professions/Security_Female_01 |
| swat (cops at 4+ stars) | Professions/Police_Male_02 |
| gang-2 | Adults/Male_Adult_12 |
| ped-13 | Adults/Female_Adult_08 |
| ped-14 | Adults/Female_Adult_12 |
| ped-15 | Adults/Male_Adult_06 |
| ped-16 | Adults/Male_Adult_19 |
| ped-17 | Professions/Business_Female_04 |
| ped-18 | Professions/Construction_Female_01 |
| ped-19 | Adults/Female_Adult_04 |
| ped-20 | Adults/Female_Adult_15 |
| ped-21 | Adults/Male_Adult_04 |
| ped-22 | Adults/Male_Adult_20 |
| ped-23 | Professions/Sports_Female_01 (jogger) |
| ped-24 | Professions/Sports_Male_02 (jogger) |
| ped-25 | Professions/Business_Male_04 |
| ped-26 | Professions/Medical_Female_01 (scrubs) |
| cop-3 (second female officer) | Professions/Police_Female_01 |

ped-13 to ped-18 came converted already (FBX to GLB, Mixamo-style bone names, 1K textures, Rocketbox idle, walk
and run clips baked on); for the game their vertex-colour attributes were dropped (they would tint the skin) and
their textures re-encoded as WebP q80, about 1.1–1.5 MB each.

Animations: Rocketbox motion capture (same library and licence): `m_/f_idle_neutral_01`, `m_/f_walk_neutral_01`,
`m_/f_run_neutral_01`, retargeted onto each avatar by world-space bone rotation and baked in Blender.

Changes for Sunreach Bay: converted from FBX to glTF, main Biped bones renamed to Mixamo names (Hips, LeftArm,
RightHand, ...) so the game's aiming and gun-holding code finds them, specular maps dropped, textures resized to
1024 px and stored as WebP. Converter: tools/characters/convert_rocketbox.py.

player.glb is unchanged (Mixamo).

MIT License text: https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md
