# Clips — ORGANIC-CLIPS-001 (approved by Marc Dec 18, 2026; not yet filed in canon)

Free vertical posts (TikTok, Instagram Reels, YouTube Shorts) made from each
Episode 1 opening. Approved by Marc, Dec 18, 2026. Marc posts them himself;
nothing here posts, uploads to a platform, or spends.

**Version B (voice only)** until the music licence is known: Belle's intro
file + the story's voice-line files at their original times. No sting, no
music (CANON-07 rule 35: no licence record for the Kie/Suno music).

## Steps
1. `tools/fetch.py <media>`: downloads each episode's existing audio pieces
   and cover (read only). Media stays outside git.
2. `tools/timeline.py <slug> <media>/<slug> <script.txt> <announcement.txt>`:
   finds Belle and the story inside the final mix (`tools/locate.py`,
   waveform match), maps every script line to its voice file, times each
   word by forced alignment (PocketSphinx, free, runs locally), and cuts at
   the first sentence end after 60 s of story. Caption words are the
   script's own words.
3. `tools/render.py`: builds the 1080×1920 video (cover, hook line, burned-in
   captions, end card with the /p/ link), one file per platform.

Script text comes from the live database (read only) and is not stored here.
Finished videos go to the Google Drive folder "Endless Tales — posts".

## Tools (free)
ffmpeg/ffprobe (libass), Python 3 + numpy, scipy, pocketsphinx, espeak-ng
(pronunciations for words the aligner lacks), Inter font (OFL).
