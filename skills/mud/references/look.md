# Look and performance

## Lights and shadows
- Types: Ambient, Hemisphere, Directional, Spot, Point.
- Shadow settings: Cast Shadows, Shadowmap Resolution, Shadow Bias, Shadow Radius (larger = softer).
- Mobile: ambient, hemisphere, point still work; advanced shadows reduced or off.
https://docs.mud.foundation/xr-creator/lighting-and-shadows
- A cast shadow needs Cast Shadow on the caster and Receive Shadow on the surface.
https://docs.mud.foundation/xr-creator/add-3d-objects
- Visitor graphics settings can turn off real-time shadows; Material Quality Low/Medium/High; post-processing is marked experimental (bloom is a separate toggle); AA default 4x MSAA.
https://docs.mud.foundation/Metaverse-docs/user-settings

### A night that can still be seen
Looked right in our preview; not tested in MUD.
- background "#0d1226", ambient_light intensity 1.2 and color "#8a90c0", directional_light intensity 1.6 and color "#8fa4ff".
- One warm point_light where people gather: color "#ffb060", intensity 12, range 14.
- Signs in style "light": dark ones disappear. Lamps and string_lights look lit without a light of their own.

## Sky and fog
- Skybox: Azimuth, Elevation, Mie Coefficient, Mie Directional G, Turbidity, Rayleigh.
- No custom skybox upload. Workaround: 360° equirectangular .jpg/.png image, Projection = 360-equirectangular, scaled around the scene.
https://docs.mud.foundation/xr-creator/skyboxes
- Fog is set in the root properties (Fog Type): Linear (min/max distance) or Exponential (density, very small values), plus color.
- Particle Emitter: Particle Count, Image/URL, Lifetime, Age and Lifetime Randomness, Size Curve, start/end size, Color Curve with start/middle/end color and opacity, start/end and angular velocity.
https://docs.mud.foundation/xr-creator/fog-and-particles
- AR scenes: no skybox or 360 background, so the camera feed shows.
https://docs.mud.foundation/xr-creator/AR-projects

## Materials and meshes
- Primitives: Box, Sphere, Cylinder, Cone, Plane, Octahedron, Ring, Torus, Torus Knot; set Color, radii, Height, segments.
https://docs.mud.foundation/xr-creator/primitive-mesh
- Models: Enable Material Color changes material/emissive color (only on certain models).
https://docs.mud.foundation/xr-creator/add-3d-objects
- Images have Transparency Mode; videos have Invisible Background (chroma key).
https://docs.mud.foundation/xr-creator/2d-elements
- Mirror and Water are built-in elements.
https://docs.mud.foundation/xr-creator/toolbar

## Limits and optimisation
- Project must be 128 MB or less to publish; no single file may exceed it.
https://docs.mud.foundation/xr-creator/add-3d-objects
- CONTRADICTION: Archive uploads cap at 50 MB; troubleshooting says broken-link files should be under 150 MB.
https://docs.mud.foundation/archive/
https://docs.mud.foundation/troubleshooting
- Aim for tens of thousands of triangles, not hundreds of thousands (Blender Decimate).
- Shrink textures (via .gltf); turn GIFs into video; PNG to JPEG where possible.
- Check: Run > Health Check; FPS meter in Verse settings; type /vrstats in VR chat for triangles, textures, FPS.
https://docs.mud.foundation/xr-creator/projects-optimization
- Append ?disablebatching to a Verse URL if images do not show on older systems.
https://docs.mud.foundation/troubleshooting
