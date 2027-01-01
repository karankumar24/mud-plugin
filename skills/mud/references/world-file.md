# Objects for make_world

Read from a real MUD export on 1 January 2027 (project file version 9). Each setting is shown with MUD's own default; give only what differs. Unknown names are refused with the right list.

Furniture, trees, signs, rooms and copies are in [kits.md](kits.md): use "make" instead of a type.

Every object also takes: name, at [x, y, z] in metres, turn [x, y, z] in degrees, scale, parent, visible. Where it fits: cast_shadow, receive_shadow, walkable (ground_plane, model, box_collider) and collidable (model).

- **spawn_point** (Spawn Point): no settings of its own
- **preview_camera** (Scene Preview Camera): no settings of its own
- **ambient_light** (Ambient Light): color "#ffffff", intensity 1
- **nav_mesh** (Nav Mesh): autoCellSize true, cellSize 0.166, cellHeight 0.1, agentHeight 1.7, agentRadius 0.5, agentMaxClimb 0.3, agentMaxSlope 45, regionMinSize 4, maxTriangles 1000, forceTrimesh false, navMeshMode "automatic", navMeshSrc (web address)
- **model** (Model): src (web address), attribution {}, networkable false, enableMaterialColor false, materialColor "#ffffff", emissiveColor "#ffffff"
- **directional_light** (Directional Light): color "#ffffff", intensity 3, castShadow true, shadowMapResolution [512,512], shadowBias 0, shadowRadius 1
- **text** (Text): text "Text", anchorX "center", anchorY "middle", color "#ffffff", curveRadius 0, depthOffset 0, direction "auto", fillOpacity 1, fontSize 1, letterSpacing 0, clipRectMin [0,0], clipRectMax [0,0], lineHeight 1, outlineBlur 0, outlineColor "#ffffff", outlineOffsetX 0, outlineOffsetY 0, outlineOpacity 1, outlineWidth 0, overflowWrap "normal", strokeColor "#ffffff", strokeOpacity 1, strokeWidth 0, textAlign "left", textIndent 0, whiteSpace "normal", maxWidth 9999
- **ground_plane** (Ground Plane): color "#5de336"
- **primitive** (Primitive Mesh): color "#00ff00", geometryType "Box", geometryParameters {"width":2,"height":2,"depth":2,"widthSegments":1,"heightSegments":1,"depthSegments":1}, networkable false
- **spawner** (Spawner): src (web address), applyGravity false
- **ai_agent** (AI Agent): inputType "text-audio", apiKey "", encrypted false, enableOnProximity false, proximityRadius 3, aiName "AI Agent ", userPrompts false, welcomeText "", welcomeTextUrl "", linkedModel [], emitEvents false, voiceSpeechStrategy "OpenAI", leaveColliderText "", provider "OpenAI Assistant", persistable "", assistant ""
- **audio_zone** (Audio Zone): enabled true, inOut true, outIn true, overrideAudioSettings false, audioType "PannerNode", gain 0.5, distanceModel "inverse", rolloffFactor 1, refDistance 1, maxDistance 10000, coneInnerAngle 360, coneOuterAngle 0, coneOuterGain 0
- **behaviour** (Behaviour): code (a script), executionIndex 0, slotRegistry []
- **persistable** (Persistable): networkable false
- **image** (Image): src (web address), controls false, alphaMode "blend", alphaCutoff 0.5, projection "flat", openAs2D false, networkable true, assetCategory null, assetDimensions {"label":"","width":null,"height":null,"depth":null}
- **link** (Link): href (web address), networkable true
- **pdf** (PDF): src (web address), openAs2D false, networkable true
- **video** (Video): src (web address), controls false, controlsVolume true, controlsFullscreen true, controlsPlayPause true, controlsSeek true, controlsTime true, autoPlay true, loop true, projection "flat", proximityRadius 3, isInvisibleBackground false, openAs2D false, audioOnlyInsideScene false, networkable true, overrideAudioSettings false, audioType "PannerNode", gain 0.5, distanceModel "inverse", rolloffFactor 5, refDistance 5, maxDistance 10000, coneInnerAngle 360, coneOuterAngle 0, coneOuterGain 0.9
- **hemisphere_light** (Hemisphere Light): skyColor "#ffffff", groundColor "#ffffff", intensity 1
- **point_light** (Point Light): color "#ffffff", intensity 1, range 0, castShadow true, shadowMapResolution [512,512], shadowBias 0, shadowRadius 1
- **spot_light** (Spot Light): color "#ffffff", intensity 1, range 0, innerConeAngle 2.615901373506474e-16, outerConeAngle 0.7853981633974483, castShadow true, shadowMapResolution [512,512], shadowBias 0, shadowRadius 1
- **box_collider** (Box Collider): no settings of its own
- **media_frame** (MediaFrame): mediaType "all-2d"
- **snap_collider** (Snap Collider): no settings of its own
- **trigger_volume** (Trigger Volume): target null, enterComponent null, enterProperty null, enterValue null, leaveComponent null, leaveProperty null, leaveValue null
- **mirror** (Mirror): color "#7f7f7f"
- **particles** (Particle Emitter): src (web address), startColor "#ffffff", middleColor "#ffffff", endColor "#ffffff", startOpacity 1, middleOpacity 1, endOpacity 1, colorCurve "linear", sizeCurve "linear", startSize 0.25, endSize 0.25, sizeRandomness 0, ageRandomness 10, lifetime 5, lifetimeRandomness 5, particleCount 100, startVelocity {"x":0,"y":0,"z":0.5}, endVelocity {"x":0,"y":0,"z":0.5}, velocityCurve "linear", angularVelocity 0
- **skybox** (Skybox): turbidity 2.85, rayleigh 1, luminance 1, mieCoefficient 0.025, mieDirectionalG 1, inclination 10, azimuth 0.25, distance 8000
- **waypoint** (Way Point): canBeSpawnPoint false, canBeOccupied false, canBeClicked false, willDisableMotion false, willDisableTeleporting false, snapToNavMesh false, willMaintainInitialOrientation false, hoverBoxPosition {"x":0,"y":0.5,"z":0}, hoverBoxScale {"x":1,"y":1,"z":1}, sitAnimation "none"
- **water** (Water): opacity 1, color "#0054df", tideHeight 0.01, tideScale {"x":1,"y":1}, tideSpeed {"x":0.5,"y":0.5}, waveHeight 0.1, waveScale {"x":1,"y":20}, waveSpeed {"x":0.05,"y":6}, ripplesSpeed 0.25, ripplesScale 1
- **group** (Group): no settings of its own
- **audio** (Audio): src (web address), controls false, controlsVolume true, controlsPlayPause true, controlsSeek true, controlsTime true, autoPlay true, loop true, enableOnProximity false, audioOnlyInsideScene false, proximityRadius 3, linkedModel [], disposeAnimation [], networkable true, overrideAudioSettings false, audioType "PannerNode", gain 0.5, distanceModel "inverse", rolloffFactor 5, refDistance 5, maxDistance 10000, coneInnerAngle 360, coneOuterAngle 0, coneOuterGain 0.9

## What the settings mean
- **spawn_point**, **waypoint**: turn y 90 looks towards +x and -90 towards -x (seen live), so 0 looks towards +z and 180 towards -z.
- **preview_camera**: the other way round, like every camera: turn 0 looks towards -z. MUD's own stands at [0, 5, 10] and looks down 27 degrees at the middle.
- **primitive**, **image**, **text** and the rest can be neither walkable nor collidable: people walk straight through them on MUD's automatic floor. A floor from make_floor keeps people out (movement.md). There is no transparency for primitives: glass has to be a small .glb.
- **text**: MUD's font has no Arabic letters and shows empty boxes (seen). For such words make a PNG, upload it, and show it in a photo_frame (kits.md); set "ratio" to its width divided by its height.
- **ground_plane** is the easy visible ground; Nav_Mesh alone shows nothing. It is already very large: leave its scale alone.
- **water** is about 10 m wide at scale 1 (not measured in MUD), so scale [6, 1, 4] is 60 x 40 m. "at" is its middle: put it so far away that its edge lies in front of the start, not over it.
- **image**: at scale 1 its longest side is 1 m and its shape is kept (measured: 800 x 400 is 1 x 0.5 m, 300 x 600 is 0.5 x 1 m). It faces +z, is centred on its position, and from behind it shows mirrored. **video** is not measured; expect the same and look.
- **directional_light**: shines along its own +z. Turns go in x, y, z order, so its height is -cos(y) x sin(x): [-50, 135, 0] comes from above, [-50, 35, 0] and [50, 145, 0] from below the ground, and the floor stays dark (all three seen live). `make_world` gives a new one [-50, 135, 0] and warns about the rest. Intensity 3 is good daylight.
- **model**: src is the asset's Copy URL. New models are walkable and collidable, as in MUD.
- **nav_mesh**: navMeshSrc is the Copy URL of a floor from make_floor (https://persistence.mud.foundation/files/<id>.glb; an address with /assets/ does not load); that switches the mode to custom.
- **primitive**: geometryType and its geometryParameters, all imported and seen in the editor: Box (width, height, depth), Sphere (radius), Cylinder (radiusTop, radiusBottom, height), Cone (radius, height), Plane (width, height; faces +z), Octahedron (radius), Ring (innerRadius, outerRadius), Torus (radius, tube), TorusKnot (radius, tube, p, q). Give only what differs. Leave the segments out: small round shapes then get fewer by themselves. The centre sits at the position, so a 3 m column on the ground stands at y 1.5. The editor's panel shows a small Torus or TorusKnot radius as 1 although it draws it right; change their size with scale.
- **names**: on import MUD turns spaces into _ and drops dots and hyphens ("Wall back" is then "Wall_back"). `make_world` still finds an object by its old name.
- **text**: fontSize is in metres. It faces +z: turn it to face the reader.
- **spot_light** angles are in radians. range 0 means no limit.
- **waypoint**: canBeSpawnPoint makes it an entrance, willDisableTeleporting stops teleporting, snapToNavMesh keeps people on the floor. The values of sitAnimation are not documented; only "none" is known.
- **trigger_volume**: target is the id of another object, so set it in the editor.
- **ai_agent**: the person types the API key into MUD. It is never written to a file.
- **audio**, **video**: autoPlay and loop start on. Many browsers stay silent until the visitor clicks.
