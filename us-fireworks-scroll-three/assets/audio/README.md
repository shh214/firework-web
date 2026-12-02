# Website audio

- `mysterious-universe.mp3`: the original 60.081646-second MP3 supplied by Mingl. Copied without audio changes. Background playback volume is 12%.
- `opening-firework.wav`: adapted from **single firework.wav** by **johnnyguitar01**, recorded at the Cranleigh bonfire and firework display in 2016.
  - Source: https://freesound.org/people/johnnyguitar01/sounds/422079/
  - License: CC0 1.0 Universal — https://creativecommons.org/publicdomain/zero/1.0/
  - Source preview: https://cdn.freesound.org/previews/422/422079_4844309-hq.mp3
  - Adaptation: first 2.05 seconds of the stereo recording, peak normalized to 0.72 with a 1 ms attack and a 320 ms fade-out; exported as 44.1 kHz, 16-bit PCM WAV. Playback gain is 42%.

The firework is decoded into a Web Audio buffer during page load and triggered once within the accepted input event, immediately before the opening's forward tween starts. The audio context warms up alongside the background music; a normal audio element provides a fallback. Returning to the opening, muting, or hiding the tab stops it. Reduced-motion playback uses a shorter tail. Music defaults to enabled on each page load; browser autoplay restrictions can still require a click, tap, or keypress.

Every city firework transition reuses that recording at the end of its gather phase, exactly when expansion starts. San Diego, San Francisco, Seattle, New York City, and Philadelphia use Radial (playback rate 1.0); St. Louis, Washington, DC, Boston, and Nashville use Willow (0.92). The city determines its effect automatically, with no effect picker or URL override. Selecting another city cancels the previous cue. Returning from a map comparison waits until the firework scene is visible before gathering and bursting. The top-right note controls both the music and firework sounds.
