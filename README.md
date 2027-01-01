<div align="center">

<img src="docs/banner.png" alt="MUD plugin" width="720">

# Describe a world, then walk into it.

**A Claude Code plugin that builds 3D and VR worlds in [MUD](https://docs.mud.foundation/), live in the editor while you watch.**

<a href=".github/workflows/test.yml"><img src="https://img.shields.io/badge/tested_on-macOS_%7C_Windows_%7C_Linux-555555?style=flat-square" alt="Tested on macOS, Windows and Linux"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT license"></a>

</div>

---

MUD hosts 3D rooms that people open from a link, in a browser or a headset. Building one usually means learning its editor. Here you describe it, and Claude does the building.

## What it does

- **Opens your project by name,** or starts a new one.
- **Builds in the real editor.** Claude places things, looks at the result, and fixes or undoes its own steps.
- **Changes only what you ask for.** The rest of the world stays as it was.
- **Sets what visitors may do,** such as chat, voice and emojis.
- **Keeps closed rooms closed.** MUD lets people teleport through walls. The plugin makes a floor that stops them.
- **Tests it like a guest.** Claude opens your link signed out, walks around and reports what's broken.

## Install

Needs Node 20 or newer, Chrome or Edge, and a free MUD account. In Claude Code:

```
/plugin marketplace add karankumar24/mud-plugin
```

```
/plugin install mud@mud-plugin
```

Then start a new session and ask Claude to open your MUD world. Sign in once, and describe what you want.

## Your account and files

- **You sign in yourself.** Claude never sees your password, and the sign-in stays on your computer.
- **Claude asks first** before it makes a link, or uploads a file from outside your project folder.
- **Links aren't private.** Anyone who has one can open it. The same goes for uploaded files.
- **MUD autosaves,** Claude's changes included. You can turn that off in MUD.

## Limits

- Worlds have one flat floor, so nobody can climb stairs.
- Someone in a headset can still lean through a wall.
- A MUD update could break live building. Claude can then make a file for you to import.
- Not tested yet: starting a new project on the real site, Claude Desktop, headsets and phones.

## Development

```bash
cd server && npm ci
npm run build && npm test
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the details, and [SECURITY.md](SECURITY.md) says how to report a problem privately. `server/vendor` is a trimmed playwright-core (Apache-2.0).

---

An independent project, not affiliated with MUD Foundation. MIT licensed. See [LICENSE](LICENSE).
