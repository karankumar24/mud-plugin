# What MUD's docs do not say

Gathered 1 January 2027. SEEN = watched on the live platform. CODE = read in the public Hubs or Spoke source, which MUD appears to be built on; check before relying on it.

## Teleport
- It tests only the nav mesh, at every height, so walls, cloth and closed doors do not matter. SEEN
- The button must be held for about a second. At 0.8 s the landing mark shows but nobody moves, which looks like protection. SEEN
- A level aim lands about 7 m away. The furthest seen was 11.4 m, aiming about 15 degrees up; steeper aims never land. SEEN. The limit is 12 m x the square root of the visitor's size. CODE, and it fits what was seen
- /grow goes 1.5, 3, 5, 7.5, 12.5 times normal. SEEN. It needs no permission. CODE. Enlarged visitors must aim level or down to land
- It can land on a piece of floor that is not connected to the one you stand on. SEEN

## Walking
- 3.2 m/s, Shift doubles it. Visitors follow the floor and never test walls. SEEN, CODE
- Walking cannot cross to a separate piece of floor. CODE
- Only one nav mesh loads, and only its first mesh part. Corners are rounded to 1 cm. CODE
- With no nav mesh there is no teleport, and walking is free in every direction. CODE
- In a headset, real steps are not limited by the floor. CODE

## Spawns and waypoints
- A waypoint that does not snap to the floor puts people exactly where it stands, even off the floor, and lets them fly until they come near it. CODE
- Any named waypoint can be reached by adding #name to the link, so do not place one in a closed room. CODE
- Disable Teleporting stops every teleport and lasts after the visitor walks on. SEEN by switching the page's own flag. It ends at another waypoint without it. CODE. Only a Way Point has the switch, not a Spawn Point. SEEN
- A spawn's turn can face the opposite way to what you expect. Check it on the live link. SEEN

## Flying
- G or /fly goes through everything and needs the flying permission. Owners have it. New worlds had it off for visitors. SEEN

## Models
- Emissive glow works. SEEN. Draco and KTX2 are supported and Meshopt has no decoder in the Hubs client, but files go through the editor first, which may not read them. CODE, so test in Development
- Lights inside a .glb may be dropped on the way through the editor. CODE

## Editor
- A yellow mark on a large model only says how many polygons it has (seen at 13,230 and 14,800). SEEN
- A project file (.xrproj) is JSON in an LZ4 frame, version 9. Export includes unsaved changes. Import asks first, replaces the open scene, and also takes .spoke and .mud files. SEEN. Files written by `make_world` import cleanly: a room with a sign, a light and a script came in through Projects > New > Import, was saved and opened again; all nine shapes and a picture came in through Project > Import project and looked right (January 2027). SEEN. Publishing such a world has not been tried.
- Nav_Mesh defaults: agent height 1.7, radius 0.5, step 0.3, slope 45, smallest area 4 m2. SEEN
- The 1000 in Collision Geo Triangle Threshold is triangles per cubic metre, not a count. CODE
- The hidden file input takes uploads when page tools cannot use the button. Newest assets come first; hover to check the name. SEEN
- Each publish makes a restore point and keeps the same Development link. SEEN

## Not known
- How a custom floor behaves in a headset or on a phone, and whether importing into a published project keeps its link (it should: the link belongs to the project). GUESS
