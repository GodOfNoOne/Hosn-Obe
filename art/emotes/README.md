# Card emote artwork

The current designs are original SVG playing-card characters in
`client/src/CardEmoteArtwork.tsx`, with motion in `client/src/emotes.css`.
They share a bright white card face, a slim cool gray edge, navy linework,
and real corner ranks and suits. The vector art stays sharp at any display size.

Each reaction animates its own parts directly:

- Laughing: two small laugh bounces, with a changing mouth opening.
- Angry: a short huff, a brow furrow, and steam that expands and fades.
- Crying: a quiet sob, a trembling mouth, and staggered falling tears.
- Good game: a gentle nod, an occasional blink, and mint/blue sparkles.

CSS interpolates the motion at the display's refresh rate. There are no generated
video frames, optical-flow morphs, palette reductions, or image export steps.
The picker shows the same artwork without motion. `prefers-reduced-motion`
disables all character animations. The existing 2.5-second reaction lifetime,
cooldown, mute control, and network events are unchanged.

Run `npm run dev:client` and open `/emote-preview.html` on the client dev server
to review all four designs, pause/replay motion, and inspect small previews
against a light background.
