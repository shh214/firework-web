# Local sound-track preview

Branch: `feat/sound-track`, based on `main` at `d0f940f`, including the merged soundtrack and city-year highlighting work. Main's page structure and navigation are preserved.

From the repository directory, run:

```sh
node tools/preview-sound-track.cjs
```

Open [the city selection preview](http://127.0.0.1:8013/us-fireworks-scroll-three/?scene=cities&preview=sound-track-burst-20), then click a city. To check the complete experience, open [the starting point](http://127.0.0.1:8013/us-fireworks-scroll-three/).

The preview serves the actual three-act page and its existing animation/gesture implementation. It requires no installation or build. The server binds only to this computer and supports MP3 byte-range requests. Pass another port as the last argument if needed.

- Each city has its own processed 60-second recording in `us-fireworks-scroll-three/assets/audio/cities/`.
- The recording starts with the city animation at 85% playback volume, fades to 40% as the Places scene appears, and keeps that scene level during its firework reprise. It fades to 20% during years, maps, viewing locations, and the city Waterways comparison. Each scene change takes 0.9 seconds; navigating back restores the corresponding scene level without restarting the recording. Direct Places and viewing-location links start at 40% and 20% respectively.
- Every visible explosion has its synchronized sound at 42% gain. During the cue, crowd audio drops to 12% over 80 ms so the explosion stands out, then returns to the current scene level over 0.6 seconds. The recording continues throughout, including the reprise.
- Music under the recording is reduced to 3%, and 2% during analysis.
- It continues while exploring that city. It stops on return to the city overview, the globe, or the opening, and is replaced when a different city is selected.
- The top-right sound control applies to all sound. Browser autoplay restrictions may require the first click or tap.
- The clips retain the original mixed field audio. They are not isolated crowd or dialogue tracks.

Source timestamps, onset limitations, loudness measurements, and hashes are in `assets/audio/cities/recordings.json` under the three-act page. The source videos and earlier MP3 exports have not been changed.

Browser checks (with Playwright available):

```sh
node tests/city-soundtrack.cjs
node tests/city-explosion-audio.cjs
node tests/boston-scenes.cjs
```

Set `CHROME_PATH` if using an installed Chrome executable. `FIREWORK_URL` overrides the soundtrack suite's preview address. `SOUNDTRACK_SCREENSHOT` optionally records the Boston places screen.
