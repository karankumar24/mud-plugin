# Contributing

Thanks for looking. This is a single-maintainer project: issues get read and answered, and pull requests get read carefully but may take a while.

## Before you write code

Open an issue first if the change is more than a fix. It saves you building something I then ask you to rebuild.

If a world came out wrong, say what you asked for and what you got. A picture helps. Leave out links to worlds that aren't yours.

## Running the tests

You need Node 20 or newer, and Chrome or Edge.

```
cd server && npm ci
npm run build && npm test
node test/live-window.mjs    # the MUD window in a hidden browser, a few minutes
```

The tests never open MUD. They use a stand-in that copies what was seen in the real editor, so a change that depends on MUD's page also has to be tried there, in a project of your own.

## The part that catches people out

People install `server/dist` as it is. Edit `server/src`, run `npm run build`, and commit both. CI fails when they differ.

Every fix comes with a test that fails without it.

## Style

Match what is already there. Comments say why, not what. Keep text that people read short and plain.

## Security

Do not open a public issue for a security problem. [SECURITY.md](SECURITY.md) says how to report it.
