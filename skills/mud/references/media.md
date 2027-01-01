# Media, links, AI agents

## Images, video, audio, PDF
- Image: Billboard, Link Href, Open as Iframe, Use 2D View, Hide Link Href Button, Is 360 Portal, Transparency Mode, Projection (flat/equirectangular).
- Video: Auto Play, Loop, proximity start, Invisible Background, Start Video Inside Scene (not in lobby), 360 projection.
- Audio: Auto Play, Loop, Controls, Don't Play Audio Twice (24 h reset), Start Audio Only Inside Scene, Enable Proximity.
- PDF: upload or URL; Use 2D View to scroll and zoom.
https://docs.mud.foundation/xr-creator/2d-elements
- Live streams use HLS.
https://docs.mud.foundation/Metaverse-docs/faqs
- YouTube is unreliable; use Vimeo or Dropbox.
https://docs.mud.foundation/troubleshooting

## Spatial audio
- Default: PannerNode, inverse distance. Override at project root (Override Audio Settings).
- Avatar and media: Distance Model (Linear/Inverse/Exponential), Rolloff Factor, Ref Distance, Max Distance; media also Volume, cone inner/outer angle, outer gain.
- Audio Zone: inOut (inside sources, listener outside) or outIn (reverse); overlaps apply the most restrictive.
https://docs.mud.foundation/xr-creator/advance-audio

## Frames and uploads in a Verse
- Media Frame: Media Type (image, video, PDF, 3D, all), Scale; content auto-fits. Snap Collider auto-attaches items.
https://docs.mud.foundation/xr-creator/snap-and-media-frames
- Visitor-placed objects vanish on leaving unless pinned.
https://docs.mud.foundation/troubleshooting
- Digital Art needs Title, Date, Artist Name, Use License; artworks get an info panel and AR QR code.
https://docs.mud.foundation/Metaverse-docs/artwork-&-galleries

## Portals
- Editor: Link element, paste URL; or set Link Href on an image or video (hover shows "Jump"; Hide Link Href Button removes it). In a Verse: paste URL (Ctrl/Cmd+V) for a screenshot portal, add a portal in settings (2D sidebar), or upload an object with URL under Advanced Options.
- Arriving in a new Verse repeats the enter screen.
https://docs.mud.foundation/xr-creator/connect-verses
https://docs.mud.foundation/Metaverse-docs/faqs
- Tour Portals must be enabled on both Verses.
- Settings also offer Leave Verse URL and redirect on entry.
https://docs.mud.foundation/Metaverse-docs/verse-settings

## AI agents (your own API key)
- Providers: Azure AI Completion (endpoint + key), OpenAI Completion (key + model), OpenAI Assistant (key + asst_ ID, file search).
- System prompt about 4000 characters (completion); assistant instructions up to 256,000.
- Voice: OpenAI (not listed for Azure), WebAPI, Silent.
- Memory is session-only unless a Persistable element is assigned.
- Enable Proximity/Radius, user enter/leave prompts, Observable (events: user-enter, user-leave, agent-talk-start/-talking/-end, agent-thinking).
https://docs.mud.foundation/xr-creator/AI-Agent
https://docs.mud.foundation/xr-creator/AI-agent-azure
https://docs.mud.foundation/xr-creator/AI-agent-openAI-completion
https://docs.mud.foundation/xr-creator/AI-agent-openAI-assistants
- CONTRADICTION: an older page says only OpenAI is supported.
https://docs.mud.foundation/Advance%20Documentation/AI-Agent
- Transcription agent adds a CC button and translated captions; Translation agent translates chat.
https://docs.mud.foundation/xr-creator/AI-agent-openAI-trancription
https://docs.mud.foundation/xr-creator/AI-agent-openAI-translation
- Summary agent: Chat, Private Chat, Agent Chat, Transcription (needs a Transcription Agent); output PDF, Markdown, Text.
https://docs.mud.foundation/xr-creator/AI-agent-openAI-summary

## AR
- Root > Presets > AR gives "Enter in AR"; desktop webcam shows AR without motion tracking.
https://docs.mud.foundation/xr-creator/AR-projects
- CONTRADICTION: older page says enable an "AR Project" runtime option instead.
https://docs.mud.foundation/Advance%20Documentation/AR-projects
