(() => {
  "use strict";

  const audio = document.getElementById("background-music");
  const effect = document.getElementById("opening-firework-sound");
  const cityAudio = document.getElementById("city-soundtrack");
  const button = document.getElementById("music-toggle");
  const detail = document.getElementById("photo-detail");
  const header = document.getElementById("site-header");
  const musicVolume = .12;
  let muted = false, burstTimeline, burstSequence = 0;
  let soundContext, burstBuffer, burstSource, burstGain;
  let musicTween, musicDestination;
  audio.volume = musicVolume;
  audio.muted = effect.muted = false;
  const citySoundtrack = window.createCitySoundtrack(cityAudio, () => muted, () => {
    if (!burstSource && effect.paused) restoreMusic();
    syncButton();
  });
  const musicTarget = () => citySoundtrack.active ? (citySoundtrack.analysis ? .02 : .03) : musicVolume;

  function restoreMusic(duration = .4) {
    const volume = musicTarget();
    if (musicDestination === volume && (musicTween?.isActive() || Math.abs(audio.volume - volume) < .0001)) return;
    musicDestination = volume;
    musicTween?.kill();
    musicTween = gsap.to(audio, { volume, duration, ease: "sine.inOut" });
  }

  // Decode once while the opening scene loads. A ready buffer avoids media
  // seeking/decoder startup on every scroll-triggered explosion.
  try {
    soundContext = new AudioContext({ latencyHint: "interactive" });
    fetch(effect.src).then(response => {
      if (!response.ok) throw new Error("Firework sound unavailable");
      return response.arrayBuffer();
    }).then(bytes => soundContext.decodeAudioData(bytes))
      .then(buffer => { burstBuffer = buffer; }).catch(() => {});
  } catch {
    // The audio element remains available when Web Audio is unsupported.
  }

  function warmSound() {
    if (soundContext?.state === "suspended") soundContext.resume().catch(() => {});
  }

  function syncButton() {
    const playing = !muted && ((!audio.paused && !audio.error) || (!cityAudio.paused && !cityAudio.error));
    button.dataset.playing = String(playing);
    button.dataset.muted = String(muted);
    button.setAttribute("aria-pressed", String(!muted));
    button.title = muted ? "Unmute music, fireworks, and city recordings"
      : playing ? "Mute music, fireworks, and city recordings" : "Enable music, fireworks, and city recordings";
  }

  function stopBurst() {
    burstSequence++;
    burstTimeline?.kill();
    burstTimeline = null;
    if (burstSource) {
      burstSource.stop();
      burstSource.disconnect();
      burstSource = null;
    }
    burstGain?.disconnect();
    burstGain = null;
    effect.pause();
    if (effect.currentTime !== 0) effect.currentTime = 0;
    citySoundtrack.setBurstDucking(false);
    restoreMusic();
  }

  function playBurst(reducedMotion, style = "radial") {
    stopBurst();
    if (muted || document.hidden || effect.error) return;
    const sequence = burstSequence, startedAt = performance.now();
    const rate = style === "willow" ? .92 : 1;
    const length = reducedMotion ? .55 : Math.min(2.25, 2.05 / rate);
    const fade = reducedMotion ? .2 : .35;
    const cueVolume = .42;
    musicTween?.kill();
    warmSound();
    citySoundtrack.setBurstDucking(true);
    if (burstBuffer && soundContext?.state === "running") {
      const source = soundContext.createBufferSource();
      const gain = soundContext.createGain();
      source.buffer = burstBuffer;
      source.playbackRate.value = rate;
      source.connect(gain).connect(soundContext.destination);
      const now = soundContext.currentTime;
      gain.gain.setValueAtTime(cueVolume, now);
      gain.gain.setValueAtTime(cueVolume, now + length - fade);
      gain.gain.linearRampToValueAtTime(0, now + length);
      burstSource = source;
      burstGain = gain;
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (burstSource === source) {
          burstSource = null;
          burstGain = null;
          citySoundtrack.setBurstDucking(false);
          restoreMusic();
        }
      };
      audio.volume = Math.min(.04, musicTarget());
      source.start(now, 0, Math.min(burstBuffer.duration, length * rate));
      burstTimeline = gsap.timeline();
      burstTimeline.call(() => restoreMusic(), [], length - .3);
      return;
    }
    effect.volume = cueVolume;
    effect.playbackRate = rate;
    audio.volume = Math.min(.04, musicTarget());
    // The opening calls this within its accepted input; city bursts call it at
    // the end of gathering, after the click has warmed the audio context.
    // Allow a short media startup, but discard playback that misses the burst.
    effect.play().then(() => {
      if (sequence !== burstSequence) return;
      if (muted || performance.now() - startedAt > length * 1000) {
        stopBurst();
        return;
      }
      const remaining = Math.max(.05, length - effect.currentTime / rate);
      burstTimeline = gsap.timeline({ onComplete: () => {
        effect.pause();
        effect.currentTime = 0;
        burstTimeline = null;
        citySoundtrack.setBurstDucking(false);
        restoreMusic();
      } });
      burstTimeline.to(effect, { volume: 0, duration: Math.min(fade, remaining), ease: "sine.in" }, Math.max(0, remaining - fade))
        .call(() => restoreMusic(), [], Math.max(0, remaining - .3));
    }).catch(() => { if (sequence === burstSequence) stopBurst(); });
  }
  window.fireworkAudio = { playBurst, stopBurst,
    prepareCity: citySoundtrack.prepare, playCity: citySoundtrack.play, stopCity: citySoundtrack.stop,
    setCityScene: citySoundtrack.setScene };

  let starting = false;
  async function startMusic() {
    warmSound();
    if (audio.muted || audio.error || starting || !audio.paused) return;
    starting = true;
    try {
      await audio.play();
    } catch {
      // Autoplay may be blocked. Retry within a real click, tap, or keypress.
    } finally {
      starting = false;
      syncButton();
    }
  }

  function onInteraction(event) {
    if (!event.isTrusted || event.repeat || event.ctrlKey || event.metaKey || event.altKey
      || button.contains(event.target)) return;
    startMusic();
    citySoundtrack.resume();
  }

  button.addEventListener("click", event => {
    event.stopPropagation();
    // If autoplay was blocked, the first click enables sound instead of muting it.
    muted = !muted && (!audio.paused || !effect.paused || !cityAudio.paused || Boolean(burstSource));
    audio.muted = effect.muted = muted;
    if (muted) stopBurst();
    citySoundtrack.refresh();
    syncButton();
    if (!muted) startMusic();
  });

  for (const event of ["play", "pause", "volumechange", "error"]) {
    audio.addEventListener(event, syncButton);
  }
  document.addEventListener("pointerup", onInteraction, true);
  document.addEventListener("keydown", onInteraction, true);
  document.addEventListener("wheel", onInteraction, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopBurst();
    citySoundtrack.refresh();
  });
  window.addEventListener("pagehide", () => { citySoundtrack.stop(); stopBurst(); });

  // A modal makes the rest of the document inert. Keep this same control usable
  // inside the photo dialog without interrupting the persistent audio element.
  function placeButton() {
    const host = detail.open ? detail : document.body;
    if (header.parentElement !== host) host.append(header);
    if (button.parentElement !== host) host.append(button);
  }
  new MutationObserver(placeButton).observe(detail, { attributes: true, attributeFilter: ["open"] });
  placeButton();
  button.hidden = false;
  syncButton();
  startMusic();
})();
