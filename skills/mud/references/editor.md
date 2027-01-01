# XR Creator Studio: editor

## Projects and export
- New project: Empty, Template, or Import (.xrproj). Project menu also has Duplicate, Make Template, Move to a Collection, Delete.
- .xrproj holds structure, assets, animations, scene data; importing never changes the original.
https://docs.mud.foundation/xrhub/Creator-creating-projects
https://docs.mud.foundation/xr-creator/export-import-projects
- Templates: "only admins can create templates right now" (the same page also mentions "necessary permissions"); everyone can use them.
https://docs.mud.foundation/xrhub/templates

## Objects
- Elements: Group, Ground Plane, Model, Primitive Mesh, Spawner, Behavior, AI Agent, Audio Zone, Persistable, Audio, Image, Link, PDF, Text, Video, lights (Ambient comes with the scene; the menu adds Directional, Hemisphere, Point, Spot), Box Collider, Media Frame, Nav Mesh, Snap Collider, Trigger Volume, Mirror, Particle Emitter, Skybox, Spawn Point, Waypoint, Water.
https://docs.mud.foundation/xr-creator/toolbar
- Rendering: Visible, Collidable, Cast Shadow, Receive Shadow. NavMesh: Walkable.
- Model: Model URL, Billboard, Enable Animation with Proximity, Proximity Radius, Add Model Sequence, Destroy on Finish, Loop Animation. Also Enable Material Color; Title, Author, URL.
https://docs.mud.foundation/xr-creator/add-3d-objects
- Spawner: Model URL, Apply Gravity.
- 3D Text has Billboard, Curve Radius, stroke, and Event Slug (live event countdown, speaker, topic).
https://docs.mud.foundation/xr-creator/3d-text-spawners
- Architecture Kit (400+ pieces, under Bundles) walls are single-sided; duplicate and rotate 180° for two sides. Corner gaps are for trim.
https://docs.mud.foundation/xr-creator/architecture-kit

## Assets
- Assets tab: per project; .glb, .jpg, .png, .mp4, .mp3 (2D page adds .gif, .pdf).
- Archive (XRHUB, shared everywhere): GLB, PNG, JPG, GIF, PDF, MP4, MP3; max 50 MB.
- Deleting an asset cannot be undone.
- Sources: Sketchfab, National Gallery of Art, The Met; bundles include Sound Pack.
https://docs.mud.foundation/xr-creator/resources-panel
- Optimize (asset properties) reduces polygons and textures; save as copy or overwrite.
https://docs.mud.foundation/xr-creator/add-3d-objects
- Archive GLB upload has Environment Preset (HDRI), Exposure, Environment Intensity, Environment Rotation, described as preview lighting for the asset, not Verse lighting.
https://docs.mud.foundation/archive/

## Version control
- Every save (Ctrl/Cmd+S) is a checkpoint on your own branch; publishing also makes one.
- Autosave is a toggle, for example every 10 minutes.
- Actions: Ready for Review, Comment, Checkout (keeps newer ones), Merge (also from deployments), Delete (permanent).
https://docs.mud.foundation/xr-creator/version-control
- Team: collaborators deploy to Development only; Owner/Admins also Production.
- Each collaborator has an isolated Development environment.
https://docs.mud.foundation/xr-creator/version-control-team
- Workspace roles: Viewer, Contributor (cannot delete workspace content), Admin. Storage counts against the owner.
https://docs.mud.foundation/xrhub/workspaces

## Shortcuts (editor)
- T move, R rotate, Y scale, G grab (Esc cancels), F focus, Z global/local, X pivot, C snap.
- Q/E rotate object; =/- grid height; Delete/Backspace remove.
- Ctrl/Cmd plus: D duplicate, G group, C/V copy/paste, Z undo, Shift+Z redo, S save, I import, E export, Alt+A select all, Alt+P publish, Alt+F full screen, Shift+P preview.
- Hold Ctrl/Cmd while dragging to turn snap off temporarily.
- Right mouse+WASD fly; middle drag pan; Shift/Alt while scrubbing numbers: faster/slower.
https://docs.mud.foundation/xr-creator/Creator-controls
- Default grid 0.5 m; snap is off by default.
https://docs.mud.foundation/xr-creator/grid
- View modes: Lit, Unlit, Wireframe, Normal. Play Mode runs scripts and media.
https://docs.mud.foundation/xr-creator/toolbar

## Exact steps, seen live (December 2026 and January 2027)
- XRHUB: pick the workspace at the top right first. Projects > New > Import takes an .xrproj (or .json, .mud) and opens it as a new project, already saved (done live, January 2027). Projects > New > Empty asks only for a name. A new scene holds Spawn_Point, Scene_Preview_Camera, Ambient_Light and Nav_Mesh.
- Add menu: Basic (Group, Ground Plane, Model, Primitive Mesh, Spawner), Logic (AI Agent, Audio Zone, Behaviour, Persistable), Media (Audio, Image, Link, PDF, Text, Video), Lights (Directional, Hemisphere, Point, Spot), Colliders (Box Collider, MediaFrame, Snap Collider, Trigger Volume), Environment (Mirror, Particle Emitter, Skybox, Spawn Point, Way Point, Water).
- Upload: Resources > Assets > Add > From Device, one file at a time. Close the Optimize window with Cancel. Drag the asset into the scene, then set Position to 0, 0, 0: a dragged model lands where it was dropped.
- Right-click an asset: Copy URL, Download, Move, Duplicate, Delete.
- New models: Visible and Collidable on, both shadows off, Networkable off.
- Custom floor: select Nav_Mesh > Nav Mesh Mode: Custom > click Custom Navmesh Url > paste > Return. Then publish.
- Spawn: rotation Y 90 faces +x, -90 faces -x (seen), so 0 faces +z and 180 faces -z.
- Publish: Launch > check the word Development > Publish > Health Check > Continue > Name > Publish. The thumbnail comes from Scene_Preview_Camera (Set From Viewport).
- Undo a change: Version Control > pick the restore point > Checkout. Each publish adds a "Publish Checkpoint".
- Visitors click Join Verse, then Enter. The microphone is optional.
- Click into a field before typing. Keys typed elsewhere are editor shortcuts, and one of them opens Publish.
- MUD signs people out between sessions. Opening the same Verse in two tabs can end one of them.
- A shared workspace may offer only Development. Ask its owner or admin for Production.
