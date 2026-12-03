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
    audio.volume = .85;
    audio.loop = false;

    function stop() {
      revision++;
      city = null;
      started = finished = pending = false;
      audio.pause();
      audio.removeAttribute("src");
      // Abort an outstanding play/load as well as resetting the playhead. An
      // old city's slow response must never start after Home or a city switch.
      audio.load();
      delete audio.dataset.city;
      onChange();
    }

    function prepare(name) {
      stop();
      const slug = recordings[name];
      if (!slug) return;
      city = name;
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

    return { prepare, play, stop, resume, refresh,
      get active() { return Boolean(city && started && !finished); },
    };
  };
})();
