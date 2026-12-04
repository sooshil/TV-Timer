# Sound credits

All three recordings are CC0 (public domain), so credit is optional; it's given anyway.

| File | Source | Author | Licence | Edit |
|---|---|---|---|---|
| `classic.m4a` | [Mechanical alarm clock, short ring](https://bigsoundbank.com/mechanical-alarm-clock-short-ring-s1373.html) (BigSoundBank #1373) | Joseph Sardin | CC0 | 0.08–2.80 s, 120 ms fade-out, peak −1 dBFS, mono AAC 64 kbps |
| `fanfare.m4a` | `jingles_STEEL02.ogg` from [Music Jingles](https://kenney.nl/assets/music-jingles) (steel drum, a rising run that holds its top note) | Kenney Vleugels (kenney.nl) | CC0 | whole 1.39 s, mixed to mono, peak −1 dBFS, mono AAC 64 kbps |
| `gentle.m4a` (Music box) | Single music-box notes [Music box, C #1](https://bigsoundbank.com/music-box-c-1-s1867.html) and its siblings, BigSoundBank #1865–#1879 | Joseph Sardin (BigSoundBank) | CC0 | An original 16-beat tune in E♭ major (0.3 s a beat) arranged from the notes, soft bass notes on each bar, 5.4 s loop with tails wrapped to the start, peak −1 dBFS, mono AAC 64 kbps |

Downloaded 2026-12-03. Re-encoded on macOS with `afconvert -f m4af -d aac -b 64000`
(the Kenney and music-box OGGs were decoded to WAV in a browser first, since `afconvert` has no Vorbis).

Each alarm keeps its generated version in `src/services/sounds.js` as a fallback.
