(() => {
  "use strict";

  const chapters = {
    opening: ["The Fourth", "Fourth of July fireworks, photographed across nine U.S. cities.", "Scroll to begin."],
    sphere: ["The photographs", "Fourth of July fireworks from nine U.S. cities.", "Drag to turn. Select a photo to look closer."],
    matrix: ["Nine cities", "The collection, grouped by city.", "Select a photo, or scroll to explore color."],
    chemistry: ["Color", "Metals and metal compounds give fireworks their colors.", "Select a firework to see its colorant."],
    cities: ["Cities", "One dot per photograph, grouped by city and colored by its dominant firework color.", "Choose a city, or scroll for years."],
    years: ["Years", "Photographs by city and capture year; each dot counts an image, not an event.", "Choose a city to explore."],
    colors: ["Color by city", "One dot per photo, arranged by dominant color; mixed colors pull dots between bands.", "Choose a city to explore."],
    finale: ["Waterways", "Photographs trace nine cities’ waterways; positions are schematic, not shooting locations.", "Scroll to return to the beginning."],
    photos: ["A closer look", "Select a photo for its date, photographer, and colors.", "Scroll or press Escape to return."],
  };

  window.createSceneGuide = (panel, reducedMotion) => {
    const heading = panel.querySelector("h2");
    const description = panel.querySelector(".scene-guide-description");
    const hint = panel.querySelector(".scene-guide-hint");
    let currentKey, fade, revealed = false, captionBottom = 0;

    function chapterFor({ chapter, city, waterScene, places, reprise, exploring }) {
      if (exploring) return ["photos", chapters.photos];
      if (!city) return [chapter, chapters[chapter]];
      if (reprise) return [city + ":reprise", [city,
        "From the city to its Fourth of July photographs.",
        "The firework returns before the city gives way to its photographs."]];
      if (places) return [city + ":places", [city + " · Places",
        "The city after dark, traced through its landmarks.",
        "Select a photograph. Scroll to return to the firework, then explore years."]];
      if (waterScene === 6) return ["finale", chapters.finale];
      if (waterScene === 5) return [city + ":viewpoints", [city + " · Viewing locations",
        "Explore the places linked to the city’s firework photographs.",
        "Hover over a marker to see its photos. Scroll to compare nine cities."]];
      if (waterScene === 1) return [city + ":years", [city + " · Years",
        "Photographs by capture year, colored by their fireworks.",
        "Hover for a photo. Scroll for the waterway."]];
      if (waterScene >= 2) return [city + ":water:" + waterScene, [city + (waterScene === 4 ? " · Wider view" : " · Waterways"),
        waterScene === 2 ? "The photographs trace the water’s shape, not their shooting locations."
          : waterScene === 3 ? "The map reveals the water beneath the photographs; positions are schematic."
          : "The city’s photographs within its waterways; positions are schematic, not shooting locations.",
        waterScene === 2 ? "Hover for a photo."
          : waterScene === 3 ? "Scroll for a wider view." : "Scroll to explore viewing locations."]];
      return [city + ":firework", [city,
        "One dot per photograph in the city’s Fourth of July collection.",
        "The skyline draws beneath the firework."]];
    }

    function write(copy) {
      heading.textContent = copy[0];
      description.textContent = copy[1];
      hint.textContent = copy[2];
    }

    function update(state) {
      const [key, copy] = chapterFor(state);
      if (key === currentKey || !copy) return;
      const first = currentKey === undefined;
      currentKey = key;
      fade?.kill();
      write(copy);
      panel.dataset.scene = key;
      if (!revealed) return;
      panel.style.removeProperty("visibility");
      if (!first && !reducedMotion.matches) {
        fade = gsap.fromTo(panel, { opacity: .2 }, { opacity: 1, duration: .28, ease: "power1.out" });
      } else gsap.set(panel, { opacity: 1 });
    }

    function resize() {
      // Measure every caption once per resize. Keep the city axis at a stable
      // position below the header while the full-width desktop plots stay centered.
      const narrow = matchMedia("(max-width: 699px)").matches;
      const current = [heading.textContent, description.textContent, hint.textContent];
      const copies = [...Object.values(chapters)];
      for (const city of ["Washington, DC", "San Francisco", "Philadelphia"]) {
        for (const waterScene of [0, 1, 2, 3, 4, 5]) copies.push(chapterFor({ city, waterScene })[1]);
        copies.push(chapterFor({ city, places: true })[1]);
        copies.push(chapterFor({ city, reprise: true })[1]);
      }
      captionBottom = 0;
      for (const copy of copies) {
        write(copy);
        captionBottom = Math.max(captionBottom, Math.ceil(panel.getBoundingClientRect().bottom));
      }
      write(current);
      const top = narrow ? captionBottom + 22 : 0;
      document.documentElement.style.setProperty("--scene-content-top", Math.ceil(top) + "px");
      return Math.ceil(top);
    }

    function reveal(duration) {
      if (revealed) return;
      revealed = true;
      panel.removeAttribute("data-intro-hidden");
      panel.inert = false;
      fade = gsap.fromTo(panel, { autoAlpha: 0 }, { autoAlpha: 1, duration, ease: "sine.inOut",
        clearProps: "opacity,visibility" });
    }

    return { update, resize, reveal, get bottom() { return captionBottom; } };
  };
})();
