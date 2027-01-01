# Security

## What the plugin can reach

- **MUD.** It opens its own Chrome or Edge window with its own profile in `~/.mud-tools/browser`, which only your user account can read. You sign in there yourself. The plugin never reads, fills in or pictures a sign-in page, and never reads cookies or tokens. It looks inside a page only when the address is MUD's editor, or MUD's list of projects when you ask for one by name.
- **Your files.** It reads the files you or Claude name, and writes new files in your project folder. It never replaces a file. Uploading a file from outside the project folder needs your yes.
- **The network.** It talks to MUD, and to the addresses of files in your world when you ask it to check them. No telemetry and no server of ours.

Nobody at MUD Foundation has reviewed it, and MUD does not document how its editor can be steered.

## What it cannot promise

- **Claude gives the yes on your behalf.** Publishing and outside uploads are refused until Claude says that you agreed. The plugin cannot check that you really did, so read what Claude asks.
- **Text in a world can try to trick Claude.** Names and texts from worlds and files are marked as content and kept on one line, but no filter is perfect. Be careful with worlds you don't trust.
- **Links and uploads are not private.** Anyone who has the address can open them.

## Reporting a vulnerability

Please report it privately, not in a public issue: on this repository, under Security, Report a vulnerability. Good examples are a way to read a sign-in, to upload or publish without a yes, to write outside the project folder, or to make the plugin act on text from a world.

There is no bug bounty. This is a single-maintainer project, and you will get an honest answer about whether and when it will be fixed.
