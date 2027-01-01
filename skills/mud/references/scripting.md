# MUD XR scripting API: compact reference

Source: docs.mud.foundation. Types and names as written on the pages. "default" only where a page gives one.

## Attaching a script and life-cycle

- Create Element > Behavior, then drag it under the target object. Selecting it opens the Code Editor. (Advance Documentation/getting-started)
- Test with the Play icon (Play Mode; also called Preview). A terminal shows script output. (xr-creator/behaviours)

Documented skeleton, verbatim from xr-creator/behaviours and Advance Documentation/lifecycle-hooks:

```js
#pragma lifecycle(startup, update, dispose)

function startup() {
}

function update(delta, time) {
}

function dispose() {
}
```

- `startup` runs once; `update` every frame (`delta` = seconds since last frame, `time` = total elapsed); `dispose` on removal.
- Other function names need an alias: `#pragma lifecycle(startup=start, update=updateLoop, dispose=cleanup)`.
- Only the three hooks run on their own; other code outside them is not executed automatically (behaviours page).
- CONTRADICTION: getting-started names the hooks `start`, `update`, `destroy`. Use the pragma form.
- The lifecycle-hooks examples call `object.setPosition()`, but no `object` global is documented; use `self` (the Behaviour itself, e.g. `self.position.set(0,1,0)`).
- Messages: `subscribe(sender)` then `observe(event)` (Global Functions). No page shows how `observe` is declared with the pragma.

## Language and preprocessor

- Sandboxed JavaScript subset; GLSL also allowed. (getting-started)
- `#define`, `#ifdef`, `#ifndef`, `#elif`, `#else`, `#endif`. (Advance Documentation/condtional-compilation)
- Share between Behaviours: `#pragma export(a, b)` at the bottom, `#pragma import(a, b)` at the top; the export must compile first or it errors. (sharing-data)
- Load a library: `#pragma import(moment = "https://...js")`. (dynamic-import)
- `executionIndex`: default 0, then hierarchy order; lower runs first. (execution-behaviours)
- New elements: `const x = new ModelElement(); scene.add(x);` (element pages)
- Input is reached through `Input.keyboard`, `Input.mouse`, `Input.touch`, `Input.xr`, `Input.gyroscope`, `Input.accelerometer`; call `start()` first, e.g. `Input.keyboard.start()`. (input pages)

## Stopping delayed() (functions page, read 2027-01-02)
- `delayed()` gives back a function without arguments. Calling it before the time is up stops the call: `next = delayed(tick, 1000);` and later `next();`. The docs show no `next.cancel()`.
- A function that schedules itself again runs on after the object is gone, so stop it in `dispose`. Keep `let next;` at the top of the script, and write `if (next) next();` there.

## Common mistakes check_script finds
- `self.position = ...` does not work (the same for rotation, quaternion, scale): in three.js they can only be changed. Use `.set(x, y, z)` or `.copy(other)`.
- `await store.get(...)` in an `async` function; without `await` it is not the value yet.
- What `update` or `dispose` needs from `startup` is declared with `let` at the top of the script.
- Every new element needs `scene.add(x)` or `parent.add(x)`.

## AccelerometerInput
Device accelerometer. (accelerometer_input_docs)
- Methods: `start()`, `stop()`, `isSupported(): boolean`, `acceleration(): THREE.Vector3`, `accelerationIncludingGravity(): THREE.Vector3`, `orientationRate(): DeviceOrientation`
- Events: none documented

## AIAgentElement
Configurable AI agent. (ai_agent_element_docs)
- Properties: `aiName: string`, `provider: AIProvider` ("openai-assistant" | "openai-completion" | "azure-ai" | "ollama"), `apiKey: string`, `systemPrompt: string`, `model: string`, `memory: Persistable | string`
- Methods: none; Events: none documented

## AmbientLightElement
Even light, no shadows. (ambient_light_element_docs)
- Properties: `color: THREE.Color | string`, `intensity: number`

## AudioElement
Sound clip source. (audio_element_docs)
- Properties: `src: string`, `controls: boolean`, `autoPlay: boolean`, `loop: boolean`, `enableOnProximity: boolean`, `proximityRadius: number`, `networkable: boolean`
- Methods: `play(): void`, `pause(): void`, `stop(): void`; Events: none documented

## AudioZoneElement
Spatial audio area with cones and attenuation. (audio_zone_element_docs)
- Properties: `inOut: boolean`, `outIn: boolean`, `distanceModel: string` ("linear" | "inverse" | "exponential"), `refDistance: number`, `maxDistance: number`, `coneInnerAngle: number`, `coneOuterAngle: number`, `coneOuterGain: number`
- Units: cone angles in degrees
- Events: `inOut` / `outIn` switch transition events on leave / enter; event names not given

## BoxColliderElement
Box collision shape. (box_collider_element_docs)
- Properties: `walkable: boolean`

## Canvas
Static helpers for HTMLCanvasElement. (canvas_class_docs)
- Methods: `static create(width: number, height: number): HTMLCanvasElement`, `static destroy(canvas: HTMLCanvasElement): void`, `static get2DContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null`, `static getWebGLContext(canvas: HTMLCanvasElement): WebGLRenderingContext | null`, `static toBlob(canvas: HTMLCanvasElement, imageFormat?: string, quality?: number): Promise<Blob>`
- Events: none documented

## BatteryStatus
Object returned by `Device.batteryStatus()`. (device_battery_docs)
- Properties: `level: number` (0.0 to 1.0), `charging: boolean`, `chargingTime: number` (seconds), `dischargingTime: number` (seconds)

## Device
Static device information. (device_battery_docs)
- Methods: `static operatingSystem(): string`, `static isMobile(): boolean`, `static batteryStatus(): Promise<BatteryStatus | null>`

## DirectionalLightElement
Parallel-ray light, sun-like. (directional_light_element_docs)
- Properties: `color: THREE.Color | string`, `intensity: number`, `shadowMapResolution: number`, `shadowBias: number`, `shadowRadius: number`

## Global Functions
Utilities and observers. (functions)
- Methods: `cast<T>(object: any, classType: T): T`, `spawn(obj: THREE.Object3D, options?: SpawnOptions): THREE.Object3D` (clones; options: position, rotation, scale, visible, delay, parent), `destroy(obj: THREE.Object3D, options?: DestroyOptions): void`, `delayed(action: Function, interval: number, ...args: any): CancellationHandler`, `throttled(action: Function, interval: number): ThrottledFunction`, `emit(sender: string, data: any): void`, `subscribe(sender: string): void`, `unsubscribe(sender: string): void`, `startAnimationSession(model: ModelElement): Promise<boolean>`
- Events: `observe(event: any)` hook receives emitted data

## Globals and Constants
Constants, helpers and scene globals. (globals)
- Constants: `SCRIPTING_RUNTIME_REV`, `M_PI`, `MAX_INT`, `MIN_INT`, `DEBUG`, `EDITOR`, `IS_MOBILE`, `PLATFORM_WINDOWS`, `PLATFORM_MACOS`, `PLATFORM_LINUX`, `PLATFORM_ANDROID`, `PLATFORM_IOS`
- Functions: `DEG_TO_RAD(x: number): number`, `RAD_TO_DEG(x: number): number`, `ASSERT(x: any): void`, `SURL(url: string): string`
- Variables: `self`, `scene: THREE.Scene`, `camera`, `audioListener`
- Events: none

## GroundPlaneElement
Ground surface. (ground_plane_element_docs)
- Properties: `color: THREE.Color | string`, `walkable: boolean`

## GroupElement
Alias of `THREE.Group`. (group_element_docs)
- Properties and methods: none listed

## GyroscopeInput
Device gyroscope. (gyroscope_input_docs)
- Methods: `start()`, `stop()`, `isSupported(): boolean`, `orientation(): DeviceOrientation`
- Events: none documented

## Haptics
Static vibration. (haptics_docs)
- Methods: `static isSupported(): boolean`, `static vibrate(pattern: number | number[]): void`, `static cancel(): void`
- Events: none documented

## RequestOptions and HttpRequest
HTTP requests. (http_request_docs)
- RequestOptions properties: `headers?`, `json?: object`, `retry?: number`, `timeout?: number` (ms), `body?` (FormData, URLSearchParams, and others)
- HttpRequest methods: `static get|post|put|patch|head|delete(url: string, options?: RequestOptions): ResponsePromise`
- Events: none documented

## HemisphereLightElement
Sky and ground fill light. (hemisphere_light_element_docs)
- Properties: `skyColor: THREE.Color | string`, `groundColor: THREE.Color | string`, `intensity: number` (1 = normal)

## ImageElement
Image display. (image_element_docs)
- Properties: `src: string`, `controls: boolean`, `billboard: boolean`, `href: string`, `hideHref: boolean`, `alphaMode: ImageAlphaMode` ("opaque" | "blend" | "mask"), `projection: string` ("flat" | "spherical" | "equirectangular"), `alphaCutoff: number` (0 to 1), `networkable: boolean`
- Methods and events: none documented

## KeyboardInput
Keyboard state. (keyboard_input_docs)
- Methods: `start()`, `stop()`, `pressedKeys(): string[]`, `isKeyPressed(key: string): boolean`, `isKeyReleased(key: string): boolean`, `isKeyPressedFor(key: string, durationInSeconds: number): boolean`
- Events: none documented

## LinkElement
Hyperlink element. (link_element_docs)
- Properties: `href: string`, `networkable: boolean`

## Logger
Static logging; on by default. `disable()` also silences editor logs. (logger_class_docs)
- Methods: `static enable()`, `static disable()`, `static log(...data: any): void`, `static info(...data: any): void`, `static warn(...data: any): void`, `static error(...data: any): void`
- Events: none documented

## MediaFrameElement
Media frame. (media_frame_element_docs)
- Properties: `mediaType: MediaFrameType` ("all" | "2d" | "3d" | "video" | "image" | "pdf"), `networkable: boolean`

## MirrorElement
Mirror surface. (mirror_element_docs)
- Properties: `color: THREE.Color | string`

## ModelElement
3D model. (model_element_docs)
- Properties: `src: string`, `billboard: boolean`, `networkable: boolean`, `walkable: boolean`, `animationMixer: THREE.AnimationMixer` (call `await startAnimationSession(model)` first; example uses `model.animations[1]`)
- Methods: none listed (see `startAnimationSession` in Global Functions)

## MouseInput
Mouse state and raycast. (mouse_input_docs)
- Methods: `start()`, `stop()`, `isButtonPressed(button: MouseButton): boolean`, `isButtonReleased(button: MouseButton): boolean`, `position(): THREE.Vector2`, `wheelDelta(): number`, `raycast(camera: THREE.Camera): RaycastOutput`
- Events: none documented

## ObjectPool
Reuse of created objects. (object_pool_docs)
- Constructor: `constructor(createFn: CreateFunction, initialSize?: number)`; `initialSize` default 10
- Methods: `acquire(): any`, `release(object: any): void`, `size(): number`, `resize(newSize: number): void`, `shuffle(): void`
- Events: none documented

## PDFElement
PDF display. (pdf_element_docs)
- Properties: `src: string`, `networkable: boolean`

## Persistable
Stored data tied to a named scene object. (persistable_class_docs)
- Static: `static use(name: string): Persistable`
- Methods: `inspect(): Promise<any>`, `get(key: string, defaultValue?: any): Promise<any>`, `set(key: string, value: any): Promise<any>`, `delete(key: string): Promise<any>`, `clear(): Promise<boolean>`, `inc(key: string, value: number): Promise<any>`, `mult(key: string, value: number): Promise<any>`, `arrPush(key: string, item: any): Promise<any>`, `arrInsertAt(key: string, index: number, item: any): Promise<any>`, `arrPull(key: string, value: any): Promise<any>`, `arrPullAt(key: string, index: number): Promise<any>`, `lock(timeoutInMilliseconds: number): Promise<boolean>`, `unlock(): Promise<boolean>`, `ttl(timestampInMilliseconds: number): Promise<boolean>`, `drop(): Promise<boolean>`
- Events: none documented

## PointLightElement
Point light. (point_light_element_docs)
- Properties: `color: THREE.Color | string`, `intensity: number` (default 1), `range: number`, `shadowMapResolution: number`, `shadowBias: number`, `shadowRadius: number`

## PrimitiveMeshElement
Primitive shape. (primitive_mesh_element_docs)
- Properties: `color: THREE.Color | string`, `geometryType: GeometryType`, `geometryParameters: THREE.BufferGeometry`, `networkable: boolean`

## Random
Random values. (random_class_docs)
- Methods: `static integer(min: number, max: number): number` (inclusive), `static float(min: number, max: number, precision?: number): number` (max exclusive; precision default 2), `static bit(): number`, `static color(hex?: boolean): string | THREE.Color`, `static vector3(min: number, max: number, float?: boolean): THREE.Vector3`, `static vector2(min: number, max: number, float?: boolean): THREE.Vector2`
- Events: none documented

## Singleton
Shared single instances. (singleton_class_docs)
- Methods: `create(key: string, createFn: CreateFunction): any`
- Static: `static get shared(): Singleton`
- Events: none documented

## SpawnPointElement
Spawn location. (spawnpointelement_docs)
- Properties and methods: none listed

## SpotLightElement
Cone light. (spot_light_element_docs)
- Properties: `color: THREE.Color | string`, `intensity: number`, `range: number`, `innerConeAngle: number`, `outerConeAngle: number` (both angles in radians), `shadowMapResolution: number`, `shadowBias: number`, `shadowRadius: number`

## TextElement
Text display. (text_element_docs)
- Properties: `text: string`, `fontSize: number`, `color: THREE.Color | string`, `maxWidth: number`, `letterSpacing: number`, `lineHeight: number`, `textAlign: TextAlign`, `anchorX: TextAnchorX`, `anchorY: TextAnchorY`, `overflowWrap: TextOverflow`, `textIndent: number`, `curveRadius: number`, `whiteSpace: TextWhitespace`, `strokeWidth: number`, `strokeColor: THREE.Color | string`, `strokeOpacity: number`, `outlineWidth: number`, `outlineColor: THREE.Color | string`, `outlineBlur: number`
- Methods and events: none documented

## TouchInput
Touch state and raycast. (touch_input_docs)
- Methods: `start()`, `stop()`, `count(): number`, `touches(touchIndex?: number): TouchEventX | TouchEventX[]`, `raycast(camera: THREE.Camera, touchIndex?: number): RaycastOutput`, `isSupported(): boolean`
- Events: none documented

## VideoElement
Video display. (video_element_docs)
- Properties: `src: string`, `controls: boolean`, `autoPlay: boolean`, `loop: boolean`, `projection: string`, `enableOnProximity: boolean`, `proximityRadius: number`, `isInvisibleBackground: boolean`, `billboard: boolean`, `href: string`, `networkable: boolean`
- Methods: `play(): void`, `pause(): void`, `stop(): void`; Events: none documented

## WaterElement
Water surface. (water_element_docs)
- Properties: `color: THREE.Color | string`, `opacity: number`, `tideHeight: number`, `tideScale: number`, `tideSpeed: number`, `waveHeight: number`, `waveScale: number`, `waveSpeed: number`, `ripplesSpeed: number`, `ripplesScale: number`

## WayPointElement
Navigation point. (waypoint_element_docs)
- Properties: `canBeSpawnPoint: boolean`, `canBeOccupied: boolean`, `canBeClicked: boolean`, `willDisableMotion: boolean`, `willDisableTeleporting: boolean`, `snapToNavMesh: boolean`, `willMaintainInitialOrientation: boolean`, `hoverBoxPosition: THREE.Vector3`, `hoverBoxScale: THREE.Vector3`, `sitAnimation: string`

## WebBrowser
Current page URL and navigation; `navigateToURL` opens a new tab. (web_browser_docs)
- Methods: `static url(): string`, `static hostname(): string`, `static queryParams(): any`, `static navigateToURL(url: string): void`
- Events: none documented

## XRInput
XR controllers. (xr_input_docs)
- Methods: `start()`, `stop()`, `count(): number`, `controller(index: number): THREE.Group | null`, `controllerGrip(index: number): THREE.Group | null`, `axes(index: number): number[]`, `isButtonPressed(index: number, buttonIndex: number): boolean`, `isButtonReleased(index: number, buttonIndex: number): boolean`, `isButtonPressedFor(index: number, buttonIndex: number, durationInSeconds: number): boolean`, `position(index?: number): THREE.Vector3 | null`, `orientation(index?: number): THREE.Quaternion | null`, `raycast(index?: number): RaycastOutput`, `handedness(index?: number): string`, `haptics(index: number, value?: number, duration?: number): void`
- Events: none documented

## Notes on contradictions and gaps
- No API page for Trigger Volume, Nav Mesh, Particle Emitter, Skybox, Snap Collider or Spawner.
- `observe` has no signature or declaration example.
- Defaults stated: ObjectPool `initialSize` 10, Random.float `precision` 2, PointLight `intensity` 1, Logger enabled, Behaviour `executionIndex` 0.
- Some API pages offer a sample .xrproj download (MouseInput, HttpRequest); not opened.
- No code was run.
