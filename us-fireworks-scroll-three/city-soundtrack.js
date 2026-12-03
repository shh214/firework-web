(() => {
  "use strict";

  const recordings = Object.freeze({
    "San Diego": "san-diego",
    "St. Louis": "st-louis",
    "San Francisco": "san-francisco",
    "Washington, DC": "washington-dc",
    Seattle: "seattle",
    Boston: "boston",
    "New York City": "new-york-city",
    Nashville: "nashville",
    Philadelphia: "philadelphia",
  });

  window.createCitySoundtrack = function (audio, isMuted, onChange) {
    let city = null, started = false, finished = false, pending = false, revision = 0;
    const volumes = Object.freeze({ firework: .85, places: .4, analysis: .2 });
    let scene = "firework", burstDucked = false, volumeTween;
    audio.volume = volumes.firework;
    audio.loop = false;

    function updateVolume(duration) {
      const volume = burstDucked ? Math.min(volumes[scene], .12) : volumes[scene];
      volumeTween?.kill();
      if (!started) audio.volume = volume;
      else volumeTween = gsap.to(audio, { volume, duration, ease: "sine.inOut" });
    }

    function setScene(value) {
      if (!city || scene === value || typeof volumes[value] !== "number") return;
      scene = value;
      // A scene change must not cover the explosion. Releasing the cue will
      // restore this latest scene's level, without seeking or replaying.
      if (!burstDucked) updateVolume(.9);
      onChange();
    }

    function setBurstDucking(value) {
      value = Boolean(value);
      if (!city || burstDucked === value) return;
      burstDucked = value;
      updateVolume(value ? .08 : .6);
    }

    function stop() {
      revision++;
      city = null;
      started = finished = pending = false;
      audio.pause();
      volumeTween?.kill();
      volumeTween = null;
      scene = "firework";
      burstDucked = false;
      audio.volume = volumes.firework;
      audio.removeAttribute("src");
      // Abort an outstanding play/load as well as resetting the playhead. An
      // old city's slow response must never start after Home or a city switch.
      audio.load();
      delete audio.dataset.city;
      onChange();
    }

    function prepare(name, initialScene = "firework") {
      stop();
      const slug = recordings[name];
      if (!slug) return;
      city = name;
      setScene(initialScene);
      audio.dataset.city = name;
      audio.muted = isMuted();
      audio.src = `assets/audio/cities/${slug}.mp3`;
      audio.preload = "auto";
      audio.load();
    }

    function resume() {
      if (!city || !started || finished || isMuted() || document.hidden || pending || !audio.paused) return;
      const version = revision;
      pending = true;
      audio.play().then(() => {
        if (version !== revision) return;
        pending = false;
        onChange();
      }).catch(error => {
        if (version !== revision) return;
        pending = false;
        // A real interaction can retry a blocked autoplay, but cannot revive
        // an abandoned city. Missing files restore the normal music level.
        if (error.name !== "NotAllowedError" && error.name !== "AbortError") finished = true;
        onChange();
      });
    }

    function play(name) {
      // Only an explicitly prepared selection can start. A cancelled animation
      // callback cannot recreate a recording after the user returns home.
      if (name !== city || started) return;
      started = true;
      onChange();
      resume();
    }

    function refresh() {
      audio.muted = isMuted();
      if (isMuted() || document.hidden) {
        revision++;
        pending = false;
        audio.pause();
      } else resume();
      onChange();
    }

    audio.addEventListener("ended", () => { finished = true; onChange(); });
    audio.addEventListener("error", () => {
      if (city && audio.error) { finished = true; pending = false; onChange(); }
    });
    for (const event of ["playing", "pause"]) audio.addEventListener(event, onChange);

    return { prepare, play, stop, resume, refresh, setScene, setBurstDucking,
      get active() { return Boolean(city && started && !finished); },
      get analysis() { return scene === "analysis"; },
    };
  };
})();
