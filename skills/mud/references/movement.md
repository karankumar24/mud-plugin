# Movement, physics, controls

## Nav mesh
- Built from Walkable objects on Regenerate or Publish; shown blue in editor.
- Basic shapes (Primitive Mesh) can hold neither Walkable nor Collidable; MUD drops them (seen). The automatic floor runs straight through them, so walls, tables, signs and trees made of shapes never stop anybody, and nobody climbs stairs or ramps made of shapes. What can hold them: Ground Plane (Walkable), Model and Kit Piece (both), Box Collider (Walkable). The automatic floor has also put floor on the roofs of Walkable models (seen). Safe choice: Walkable only on what people should stand on, and a floor from make_floor to keep them out of solid things.
- Parameters: Cell Size & Height, Agent Radius, Agent Height, Max Step Height, Max Slope, Minimum Region Area.
- If regeneration fails, set cell size to 0.1 m, raise it if too slow.
- Narrow path blocked: lower Agent Radius. Low door: lower Agent Height.
- Custom nav mesh: the docs say import a simplified model, mark it Walkable and unmark the originals (MUD then rebuilds the floor from it). Seen live and simpler: Nav_Mesh > Nav Mesh Mode: Custom with the file's URL, which uses the file exactly as it is.
- Collision mesh: Trimesh (detailed, heavier) or Heightfield (terrain only; bad for walls and multiple floors).
- Box Colliders can be Walkable. Seen: one of 6 x 2.5 m, 0.4 m high, cuts a hole in the automatic floor and gets no floor on top (default settings).
- A custom floor loads only from the address Copy URL gives, https://persistence.mud.foundation/files/<id>.glb (seen). https://persistence.mud.foundation/assets/<id> gives "Error loading custom navmesh".
https://docs.mud.foundation/xr-creator/physics-and-navigation
- Generate the NavMesh before publishing.
https://docs.mud.foundation/xr-creator/publish-project

- Collidable (object rendering property) is what stops things passing through; the Trimesh is built from collidable meshes (models and kit pieces; basic shapes cannot be collidable). Walkable only feeds the nav mesh. A Box Collider is an invisible blocker.
https://docs.mud.foundation/xr-creator/add-3d-objects
https://docs.mud.foundation/xr-creator/toolbar
- No page says walls or colliders stop teleport or flying; test it. Flying is on a visitor key (G, /fly) unless Verse permissions disallow it.

## Spawn and waypoints
- Spawn Point element sets entry; use several to avoid crowding; keep above the ground.
- Waypoint properties: Spawn Point, Can Be Occupied, Clickable, Disable Motion, Disable Teleporting (blocks right-click/controller teleport to it), Snap to Floor Plan, Maintain Initial Orientation, Sit Animation, Hover Box Position/Scale.
- Sit Animation: the docs mention a low and a medium one, for full-body avatars, but not the values a file holds. Our export shows only "none". Choose it in the editor.
https://docs.mud.foundation/xr-creator/spawn-waypoints

## Physics
- GLB in a Verse: Enable Physics, Mass, Gravity.
https://docs.mud.foundation/Metaverse-docs/object-properties

## Verse controls: desktop
- WASD/arrows move, Shift faster, Q/E or left drag turn, right click teleport, G or /fly fly.
- Tab menus, backtick or B hide UI, M mute, T chat, I inspect avatar, F focus.
- Long right-press: object menu. Held object: wheel = distance, Shift+wheel = scale.
https://docs.mud.foundation/Metaverse-docs/controls
- CONTRADICTION: other pages say Space opens menus (hover object + Space).
https://docs.mud.foundation/Metaverse-docs/create-join-verses
https://docs.mud.foundation/troubleshooting

## Touch, VR, gamepad
- Touch: on-screen joysticks, one-finger drag looks, pinch moves.
- Quest: left stick move, right stick turn, B/Y sprint, right trigger teleport, grip grab.
- Hand tracking: pinch selects; hold pinch at floor to teleport.
- Gamepad: left stick move, left trigger sprint, bumpers/right stick turn, A teleport, right trigger grab.
https://docs.mud.foundation/Metaverse-docs/controls
- Quest flying: press down on joystick. Flying must be allowed in Verse settings.
https://docs.mud.foundation/troubleshooting

## Visitor restrictions
- Visitor's own settings: Disable Movement, Disable Backwards Movement, Disable Strafing, Disable Teleporter, Movement Speed, rotation step, gyroscope.
https://docs.mud.foundation/Metaverse-docs/user-settings
- Hosts can disallow Flying Mode. /grow and /shrink change avatar size.
https://docs.mud.foundation/Metaverse-docs/metaverse-features
