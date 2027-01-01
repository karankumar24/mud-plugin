// The reference page of ready-made things, written from the recipes: node scripts/kits.mjs
import { build, catalogue, names } from './kits.mjs';
import { triangles } from './shapes.mjs';
export const counts = (kit, o) => { const p = build(kit, o).filter(x => x.type === 'primitive'); return { shapes: p.length, triangles: p.reduce((s, x) => s + triangles(x.settings.geometryType, x.settings.geometryParameters), 0) }; };
export const page = () => `# Ready-made things for make_world and editor_change

Written from the code by \`server/scripts/kits.mjs\`; do not edit by hand. Each becomes a group of ordinary MUD shapes, so MUD needs nothing special.

\`\`\`json
{"name": "Table 1", "make": "table", "at": [2, 0, 3], "settings": {"chairs": 4, "on_top": "candle"}}
{"name": "Trees", "make": "tree", "settings": {"kind": "birch"}, "repeat": {"scatter": 12, "area": {"x": [-9, 9], "z": [-9, 9]}, "clear": ["Path", {"at": [0, 0], "radius": 3}], "seed": 2}}
\`\`\`

- "at" is the spot on the ground under its middle. Signs and frames on a wall too: "height" says how high their middle hangs, and "at" is a spot 3 cm in front of the wall.
- At turn 0 it faces +z, like text and pictures: a chair's sitter, a sign's words, a counter's customers. turn [0, 90, 0] faces +x, [0, 180, 0] faces -z.
- Colours are like #aa8844. "colour" without a value means it suits the style.
- Later changes go by name. Move, turn, hide or remove the group like any object. To change options give only those: {"name": "Table 1", "settings": {"chairs": 2}}. The tool reads the other options back from the parts; if a part was changed by hand it says so, and then give "make" and all options again. A photo frame takes its picture the same way: {"name": "Her photo", "settings": {"src": "https://..."}}.
- "at" counts in the same metres on every wall: for a room in the middle of the world, width 8 and depth 6, a picture on the back wall is at [x, 0, -2.97] with turn 0, on the left wall at [-3.97, 0, z] with turn [0, 90, 0], on the right wall at [3.97, 0, z] with turn [0, -90, 0], inside the front wall at [x, 0, 2.97] with turn [0, 180, 0].
- "at" of a door or window is metres from the middle of its wall. Front and back: plus is towards +x. Left and right: plus is towards +z, the front.
- After making a room bigger or smaller, move what hangs on its walls or stands against them. The tool names these things; it does not move them.
- Give a room you look at from inside "roof": true. Without it people see the sky. preview_world with "cut" looks under the roof from above.
- A new name: {"name": "Banner", "rename": "Big banner"}. The parts of a ready-made thing follow.
- All parts are basic shapes, and people walk straight through those on MUD's automatic floor. make_floor with this file as "world" keeps people out of solid things and closed rooms. Stages are for looks: nobody can climb them.
- Parts are named after the thing: "Table 1 top", "Table 1 chair 2 seat".

## Copies
"repeat" works with "make" and with "type". The copies sit in a group of that name, called "Trees 1", "Trees 2" and so on. "turn" turns each copy. "at" is the middle.
- {"row": 5, "step": [1.5, 0]}: step is [x, z] or [x, y, z]. Without it they stand 0.5 m apart along x.
- {"grid": [4, 3], "step": [1.5, 2]}: across, deep.
- {"ring": 8, "radius": 3, "face": "in"}: face in, out or same. {"arc": 180, "from": 180} gives half a ring round the -z side.
- {"scatter": 20, "area": {"x": [-9, 9], "z": [-9, 9]}, "seed": 1}: natural-looking, never in rows, each turned and sized a little differently ("vary" 0.15, "turn": "same" to stop turning, "gap" in metres for more space). The same seed gives the same places. It stays 1.5 m clear of spawn points.
- Another number of copies: give the name and the new "repeat", {"name": "Pews", "repeat": {"row": 7}}. The thing, its options, turn, scale and spacing stay, and so does what was changed in one copy. A scatter needs its "area" again, and "clear" if it had one. From a row to a ring or a scatter, or back, the turn changes; the tool says so. One less: remove "Trees 2".
- All take "clear": names of objects, boxes, corner lists or {"at": [x, z], "radius": 2}.

## The list, with defaults
In brackets: shapes and triangles as it comes.

${names.map(k => { const c = counts(k); return `- **${k}** (${c.shapes}, ${c.triangles.toLocaleString('en')}): ${catalogue([k])[0].slice(k.length + 2)}`; }).join('\n')}
`;
