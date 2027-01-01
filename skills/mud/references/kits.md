# Ready-made things for make_world and editor_change

Written from the code by `server/scripts/kits.mjs`; do not edit by hand. Each becomes a group of ordinary MUD shapes, so MUD needs nothing special.

```json
{"name": "Table 1", "make": "table", "at": [2, 0, 3], "settings": {"chairs": 4, "on_top": "candle"}}
{"name": "Trees", "make": "tree", "settings": {"kind": "birch"}, "repeat": {"scatter": 12, "area": {"x": [-9, 9], "z": [-9, 9]}, "clear": ["Path", {"at": [0, 0], "radius": 3}], "seed": 2}}
```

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

- **chair** (8, 96): one seat. style wood|cafe|office|stool, color colour, legs colour
- **table** (3, 248): table, desk or party table, with its chairs if you like. shape round|rect|desk, width 0.9, depth 0 (= auto), height 0.74, color colour, cloth none, on_top none|candle|flowers, chairs 0, chair_style cafe|wood|office|stool, chair_color colour
- **bench** (11, 132): for a park, a gallery or a memorial. style park|gallery|stone, width 1.6, color colour
- **sofa** (13, 244): sofa, or an armchair with seats 1. seats 3, color colour, cushions colour
- **tree** (7, 836): five kinds. kind round|pine|birch|blossom|palm, height 4, color colour
- **bush** (4, 624): round garden bush. width 1.2, color colour, blooms none
- **hedge** (7, 824): clipped hedge along x. length 4, height 1, depth 0.6, color colour
- **flowers** (39, 1,748): flower bed. kind mixed|tulip|daisy, width 1.4, depth 0 (= auto), count 14, color #f08aa8, color_2 #ffffff, edge none, seed 1
- **plant** (9, 1,020): plant in a pot. kind leafy|tall, height 1.2, pot #b9673f, color colour
- **path** (1, 12): through the points you give, measured from "at". points [[0,0],[0,-6]], width 1.5, style plain|stones, curved false, color colour
- **fence** (6, 72): along x; "rope" is the kind that keeps people off an exhibit. style rail|picket|rope, length 4, height 1, color colour
- **lamp** (5, 504): looks lit; "light" adds a real light (MUD advises 3 lights at most). kind street|floor|hanging|lantern, height 0 (= auto), color #2f3338, shade colour, light false
- **sign** (7, 84): board whose size follows its words. title "Welcome", text "", read_from 4, width 0 (= auto), stand post|wall|hanging, height 0 (= auto), style dark|light|wood|whiteboard, board colour, color colour, accent colour
- **photo_frame** (6, 72): says "Picture goes here" until "src" is the picture's Copy URL; ratio is the photo's width divided by its height. src "", size 1.2, ratio 1.5, caption "", stand wall|easel, height 1.5, frame #3a2a1d, mat #f7f4ec
- **plinth** (3, 36): stand for an exhibit; put the exhibit at y = height. shape square|round, width 0.6, height 1, color #eeebe4, label ""
- **stage** (3, 36): platform; its front is +z. width 6, depth 3, height 0.4, color #6b4428, curtains none, curtain_height 3.4
- **counter** (6, 72): bar, shop or reception counter; customers stand at +z. width 3, depth 0.65, height 1.05, color #5b3a24, top #e6d3b3, items none|coffee|till|cakes
- **shelf** (31, 372): shelf unit against a wall. width 1.2, height 1.9, depth 0.32, shelves 4, filled books|goods|none, color #a9774a, seed 1
- **rug** (4, 640): flat, with a border. shape round|rect, width 2.5, depth 0 (= auto), color #a8432f, middle #d9a066
- **room** (24, 288): walls with openings; inside measures; front is +z. doors and windows: [{"wall":"front|back|left|right","at":metres from its middle,"width":1.2,"height":2.1,"bottom":0.9}]. width 8, depth 6, height 3, color #efe9dd, accent colour, trim #ffffff, floor wood|plain|none, floor_color colour, roof false, doors [{"wall":"front"}], windows []
- **balloons** (16, 1,688): a bunch on strings. count 5, height 2, colors ["#e8505b","#f9c74f","#4d9de0","#7bc86c","#b388eb"]
- **string_lights** (15, 720): hanging bulbs along x. length 6, height 2.8, sag 0.35, bulbs 0 (= auto), colors ["#ffe2a0"], posts false
- **stone** (3, 184): memorial stone with words. title "In loving memory", text "", shape arched|square, width 1.1, height 1.5, color #b7b4ab, ink #2f2c27, candles 0
