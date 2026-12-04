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

  const actions = { drag: "drag", click: "click", select: "click", choose: "click",
    scroll: "scroll", hover: "hover", "press escape": "keyboard" };
  const iconPaths = {
    drag: ["M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4M17 8l4 4-4 4"],
    click: ["m4 3 15 10-7 1-3 7Z", "m13 15 4 6M15 2v3M20 6l2-1"],
    scroll: ["M10 2h4a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z", "M12 6v4"],
    hover: ["m4 3 15 10-7 1-3 7Z"],
    keyboard: ["M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z", "M17 12H7m3-3-3 3 3 3"],
  };

  window.createSceneGuide = (panel, reducedMotion) => {
    const heading = panel.querySelector("h2");
    const description = panel.querySelector(".scene-guide-description");
    const hint = panel.querySelector(".scene-guide-hint");
    let currentKey, fade, captionBottom = 0, captionTop = 0;

    function chapterFor({ chapter, city, waterScene, places, exploring }) {
      if (exploring) return ["photos", chapters.photos];
      if (!city) return [chapter, chapters[chapter]];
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

    function writeHint(text) {
      const fragment = document.createDocumentFragment();
      let start = 0;
      for (const match of text.matchAll(/\b(drag|click|select|choose|scroll|hover|press Escape)\b/gi)) {
        fragment.append(text.slice(start, match.index));
        const action = document.createElement("span");
        action.className = "scene-guide-action";
        action.dataset.action = actions[match[0].toLowerCase()];
        const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        icon.classList.add("scene-guide-icon");
        icon.setAttribute("viewBox", "0 0 24 24");
        icon.setAttribute("aria-hidden", "true");
        icon.setAttribute("focusable", "false");
        for (const d of iconPaths[action.dataset.action]) {
          const path = document.createElementNS(icon.namespaceURI, "path");
          path.setAttribute("d", d);
          icon.append(path);
        }
        action.append(icon, match[0]);
        fragment.append(action);
        start = match.index + match[0].length;
      }
      fragment.append(text.slice(start));
      hint.replaceChildren(fragment);
    }

    function write(copy) {
      heading.textContent = copy[0];
      description.textContent = copy[1];
      writeHint(copy[2]);
    }

    function update(state) {
      const [key, copy] = chapterFor(state);
      if (key === currentKey || !copy) return;
      // The replay is part of Places. Hand its caption straight to the year chart.
      const fromPlacesToYears = state.city && currentKey === state.city + ":places" && key === state.city + ":years";
      const animate = currentKey !== undefined && !fromPlacesToYears && !reducedMotion.matches;
      currentKey = key;
      fade?.kill();
      write(copy);
      panel.dataset.scene = key;
      if (animate) {
        fade = gsap.fromTo(panel, { opacity: .2 }, { opacity: 1, duration: .28, ease: "power1.out" });
      } else gsap.set(panel, { opacity: 1 });
    }

    function resize() {
      // Keep header/axis spacing independent of the lower caption's wrapping.
      // Measure the tallest caption so images also clear every scene's copy.
      const narrow = matchMedia("(max-width: 699px)").matches;
      const headerBottom = document.getElementById("site-header").getBoundingClientRect().bottom;
      const current = [heading.textContent, description.textContent, hint.textContent];
      const copies = [...Object.values(chapters)];
      for (const city of ["Washington, DC", "San Francisco", "Philadelphia"]) {
        for (const waterScene of [0, 1, 2, 3, 4, 5]) copies.push(chapterFor({ city, waterScene })[1]);
        copies.push(chapterFor({ city, places: true })[1]);
      }
      captionBottom = headerBottom + parseFloat(getComputedStyle(panel).getPropertyValue("--scene-header-gap"));
      captionTop = Infinity;
      for (const copy of copies) {
        write(copy);
        const bounds = panel.getBoundingClientRect();
        captionTop = Math.min(captionTop, Math.floor(bounds.top));
      }
      write(current);
      const top = narrow ? captionBottom + 22 : 0;
      document.documentElement.style.setProperty("--scene-content-top", Math.ceil(top) + "px");
      document.documentElement.style.setProperty("--scene-caption-space", Math.ceil(innerHeight - captionTop + 16) + "px");
      return Math.ceil(top);
    }

    return { update, resize, get bottom() { return captionBottom; }, get top() { return captionTop; } };
  };
})();
