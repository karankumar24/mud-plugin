# Publishing and running Verses

## Launch
- Launch: Production (live, listed in Verses tab) or Development (test, not listed).
- Health check runs first. Name and Author required; Description, Tags, Category optional.
https://docs.mud.foundation/xr-creator/publish-project
- The viewport camera angle at publish becomes the thumbnail.
https://docs.mud.foundation/xr-creator/viewport-panel
- Republishing Production replaces the active version; Published Versions can switch back to a retained one.
- Create Instance: copy with its own URL (permission-dependent).
https://docs.mud.foundation/xrhub/verses

## Config Manager (root properties)
- Presets: AR, MR, VR, Minimal UI.
- Entry screen: Show Verse Name, Enable Join & VR, Enable AR, Enable Look Around, Enable Settings, Show "Powered by".
- Toggles: Avatar Networking (chat/voice), Avatars Visible, Allow Chat, Media Interaction, Emoji, Camera, Inspect Objects, Show Joysticks, Show Cursor, Shortcuts, Idle Mode; Asset Upload Capacity.
https://docs.mud.foundation/xr-creator/config-manager
- CONTRADICTION: there "Show 2D UI" is the main toolbar; elsewhere "Show UI" is, and 2D UI, Enable 2D Layout, Force 2D Layout are 2D-layout settings.
https://docs.mud.foundation/Advance%20Documentation/config-manager

## Verse settings and access
- Access: Shared Link (default) or Trustworthy (invite link only). Switching back may readmit revoked users.
- Mute Chat / Mute Voice: when on, only moderators can send messages / speak. Permissions: object creation, cameras, pinning, drawing/emojis, flying.
- Participant, mic, camera, screen-share limits depend on plan; stream quality Low/Standard/High; FOV adjustable.
https://docs.mud.foundation/Metaverse-docs/verse-settings
- Default 25 avatars; extras watch from lobby (text chat, no mic).
https://docs.mud.foundation/troubleshooting
- CONTRADICTION: FAQ says no hard capacity limit (recommends 50 or 25 max; lobby may slow past 100).
https://docs.mud.foundation/Metaverse-docs/faqs
- Activations linked to a Verse: 50 guests per presentation.
virtual-activation

## Moderation
- Promote: Participants > select > "Host" (user must be logged in). Kicked users may rejoin.
- Everyone panel: Mute Everyone, Stop All Cameras/Screen Shares, force 2D/3D, Kick Guests, download chat/transcripts.
- CONTRADICTION: history download is creator-only here, creator and hosts elsewhere.
https://docs.mud.foundation/Metaverse-docs/participants-&-permissions
https://docs.mud.foundation/Metaverse-docs/metaverse-features
- Chat: /scene <url>, /rename (moderators).
https://docs.mud.foundation/Metaverse-docs/metaverse-features

## Troubleshooting
- "Unable to connect": TLS ports 80/443, plus UDP and TCP 51610–65535.
- Quest chat/settings: exit VR and quit VR.
https://docs.mud.foundation/troubleshooting
- VR join: "Enter on VR" gives a code for verse.mud.foundation/link (page misspells the domain).
https://docs.mud.foundation/Metaverse-docs/create-join-verses

## XRHUB
- Verse menu has two separate switches: Publish (publicly available or not) and Make Public (discoverable by the community). Delete is permanent.
https://docs.mud.foundation/xrhub/verses
- A platform-wide Enable Public Access off-switch blocks anonymous viewing even of public Verses.
https://docs.mud.foundation/maas-management/global-settings
- Subdomain name.verse.mud.foundation (needs Public Profile on).
https://docs.mud.foundation/xrhub/custom-subdomain
- Instant Access: email-free temporary accounts by link and code; admins can view codes; revoking also removes access to their projects.
https://docs.mud.foundation/xrhub/instant-access
https://docs.mud.foundation/activations/
