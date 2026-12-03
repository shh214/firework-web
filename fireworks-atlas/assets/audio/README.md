# Website audio

- `mysterious-universe.mp3`: the original 60.081646-second MP3 supplied by Mingl. Copied without audio changes. Background playback volume is 12%.
- `opening-firework.wav`: adapted from **single firework.wav** by **johnnyguitar01**, recorded at the Cranleigh bonfire and firework display in 2016.
  - Source: https://freesound.org/people/johnnyguitar01/sounds/422079/
  - License: CC0 1.0 Universal — https://creativecommons.org/publicdomain/zero/1.0/
  - Source preview: https://cdn.freesound.org/previews/422/422079_4844309-hq.mp3
  - Adaptation: first 2.05 seconds of the stereo recording, peak normalized to 0.72 with a 1 ms attack and a 320 ms fade-out; exported as 44.1 kHz, 16-bit PCM WAV. Playback gain is 42%.

The firework is decoded into a Web Audio buffer during page load and triggered once within the accepted input event, immediately before the opening's forward tween starts. The audio context warms up alongside the background music; a normal audio element provides a fallback. Returning to the opening, muting, or hiding the tab stops it. Reduced-motion playback uses a shorter tail. Music defaults to enabled on each page load; browser autoplay restrictions can still require a click, tap, or keypress.

Every city firework transition reuses that recording at the end of its gather phase, exactly when expansion starts. San Diego, San Francisco, Seattle, New York City, and Philadelphia use Radial (playback rate 1.0); St. Louis, Washington, DC, Boston, and Nashville use Willow (0.92). The city determines its effect automatically, with no effect picker or URL override. Selecting another city cancels the previous cue. Returning from a map comparison waits until the firework scene is visible before gathering and bursting. The top-right note controls both the music and firework sounds.

## City recordings — local sound-track preview

`cities/` contains nine 60-second MP3s made from Mingl's supplied local YouTube downloads. `cities/recordings.json` records the source filenames, time ranges, measured loudness, and file hashes. These are city ambience, independent of the years of the displayed photographs.

The source selections retain the available crowd and conversation alongside fireworks. The mix uses an 80 Hz high-pass, a gentle speech-band lift, soft-knee peak compression, a two-pass target of -23 LUFS / -4 dBTP, and short edge fades. This makes quieter ambience more present relative to loud peaks; it does not isolate voices or remove fireworks and existing recorded music. The original full-length MP3s and unprocessed clips remain untouched outside this repository.

On a city selection, its recording loads and begins when the visible gathering animation starts. It continues through the same city's places, replay, years, and maps without restarting, and ends once after 60 seconds. There is no loop. The scene levels are 85% for the initial firework, 40% for Places and its firework reprise, and 20% for years, maps, viewing locations, and the city Waterways comparison. Each scene-level change fades over 0.9 seconds. Returning to an earlier scene smoothly restores its corresponding level without seeking or replaying the clip. Direct Places and viewing-location links start at 40% and 20% respectively, before the first playback frame.

The explosion cue plays at 42% gain for both the opening and city bursts, synchronized with the first expansion frame. To keep the explosion audible, the city recording temporarily fades to 12% over 80 ms while the cue plays, then returns to the current scene level over 0.6 seconds. Scene changes during the cue update the restoration target without overriding this temporary reduction. Both Web Audio and the HTML audio fallback use the same mix, and cancelled cues release the reduction. The recording is never paused or restarted just to make room for an explosion.

Music stays at 3% under the city recording, dropping to 2% in analysis scenes. The normal 12% music level outside a playing city clip retains its existing setting. These are runtime playback levels; the MP3 files have not been re-encoded.

Returning to the city overview, clicking the title to go home, or returning to the opening immediately pauses and unloads the city recording. Switching cities replaces it; stale animation callbacks and delayed downloads cannot revive an old selection. The sound button mutes all three layers and pauses/resumes the recording at its current position. Hiding the tab pauses it until the selected city becomes visible again. Normal music volume returns when the clip ends, fails, or the city is exited.

Rebuild with `python tools/prepare-city-recordings.py --ffmpeg PATH --selections PATH_TO_CLIP_TIMESTAMPS_JSON`. The supplied selection file points to the original local videos. The script refuses to overwrite existing output and verifies decoded duration and true peak. The processed preview files are included on the sound-track feature branch for review.
