(() => {
  "use strict";

  const total = window.FIREWORK_CLOUD.photos.length;
  const format = new Intl.NumberFormat("en-US");
  const openingLabel = format.format(total) + " photographs of fireworks";

  const chapters = {
    opening: [openingLabel, "from Independence Day celebrations\nacross 10 U.S. cities, 2004–2026", "Scroll down to begin"],
    sphere: ["", "", "Drag to turn. Select a photo to look closer."],
    matrix: ["Nine cities", "The collection, grouped by city.", "Select a photo, or scroll to explore color."],
    chemistry: ["Color", "Metals and metal compounds give fireworks their colors.", "Select a firework to see its colorant."],
    cities: ["Cities", "Photographs grouped by city and colored by their dominant firework color.", "Choose a city, or scroll for years."],
    years: ["Years", "Photographs by city and capture year.", "Choose a city to explore."],
    colors: ["Color by city", "Photographs arranged by dominant firework color.", "Choose a city to explore."],
    finale: ["Fireworks by the water", "Each outline traces a body of water near a city’s fireworks display.", "Scroll to return to the beginning."],
    photos: ["", "Select a photo for its date, photographer, and colors.", "Scroll or press Escape to return."],
  };

  const launchAreas = {
    Boston: {
      name: "Charles River",
      close: "Fireworks have been launched from barges on the Charles River off the Esplanade.",
      wide: "The Charles River separates Boston’s Back Bay from Cambridge."
    },
    Nashville: {
      name: "Nissan Stadium",
      close: "Fireworks have been launched from trailers outside Nissan Stadium on the east bank of the Cumberland River.",
      wide: "The Cumberland River runs between Nissan Stadium and downtown’s Riverfront Park."
    },
    "New York City": {
      name: "Hudson River",
      close: "Fireworks have been launched from barges on the Hudson River off Midtown Manhattan.",
      wide: "The Hudson River runs along Manhattan’s west side."
    },
    Philadelphia: {
      name: "Philadelphia Museum of Art",
      close: "The Parkway fireworks light up the sky over the Philadelphia Museum of Art.",
      wide: "The museum stands beside the Schuylkill River at the northwest end of the Benjamin Franklin Parkway."
    },
    "San Diego": {
      name: "Shelter Island",
      close: "A barge off Shelter Island is one of the launch sites for the Big Bay Boom.",
      wide: "Shelter Island lies near the entrance to San Diego Bay. Other launch barges are spaced farther along the bay."
    },
    "San Francisco": {
      name: "Pier 39",
      close: "Fourth of July fireworks have been launched from a barge off Pier 39.",
      wide: "Pier 39 extends into San Francisco Bay from Fisherman’s Wharf on the city’s northern waterfront."
    },
    Seattle: {
      name: "Lake Union",
      close: "Seafair launches its Fourth of July fireworks from a barge on Lake Union.",
      wide: "Lake Union lies north of downtown Seattle, with Gas Works Park on its northern shore."
    },
    "St. Louis": {
      name: "Gateway Arch riverfront",
      close: "Fireworks have been launched from barges on the Mississippi River beside the Gateway Arch.",
      wide: "The Gateway Arch stands on the west bank of the Mississippi, between Eads Bridge and Poplar Street Bridge."
    },
    "Washington, DC": {
      name: "Lincoln Memorial Reflecting Pool",
      close: "Fireworks have been launched from both sides of the Lincoln Memorial Reflecting Pool.",
      wide: "The Reflecting Pool lies on the National Mall between the Lincoln Memorial and the World War II Memorial."
    }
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

    let countAnimation;

    function showOpeningCount() {
      if (reducedMotion.matches) return;
      const count = document.createElement("span");
      count.className = "opening-count";
      count.setAttribute("aria-hidden", "true");
      count.textContent = "0";
      heading.setAttribute("aria-label", openingLabel);
      heading.replaceChildren(count, " photographs of fireworks");
      const value = { photos: 0 };
      countAnimation = gsap.timeline()
        .to(value, { photos: total, duration: .85, ease: "steps(18)",
          onUpdate() { count.textContent = format.format(Math.round(value.photos)); }
        }, 0)
        .fromTo(count, { y: -6 }, { y: 0, duration: .85, ease: "bounce.out" }, 0);
    }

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
      if (waterScene === 2) return [city + ":water:2", [city + " · Waterways",
        "The photographs trace the water’s shape, not their shooting locations.", "Hover for a photo."]];
      const area = launchAreas[city];
      if (area && waterScene === 3) return [city + ":water:3", [city + " · " + area.name,
        area.close, "Scroll for a wider view."]];
      if (area && waterScene === 4) return [city + ":water:4", [city + " · " + area.name + " in context",
        area.wide, "Scroll to explore viewing locations."]];
      return [city + ":firework", [city,
        "",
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
      countAnimation?.kill();
      heading.removeAttribute("aria-label");
      write(copy);
      if (key === "opening") showOpeningCount();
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
      const headingNodes = [...heading.childNodes];
      const current = [heading.textContent, description.textContent, hint.textContent];
      const copies = [...Object.values(chapters)];
      for (const city of Object.keys(launchAreas)) {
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
      heading.replaceChildren(...headingNodes);
      const top = narrow ? captionBottom + 22 : 0;
      document.documentElement.style.setProperty("--scene-content-top", Math.ceil(top) + "px");
      document.documentElement.style.setProperty("--scene-caption-space", Math.ceil(innerHeight - captionTop + 16) + "px");
      return Math.ceil(top);
    }

    return { update, resize, get bottom() { return captionBottom; }, get top() { return captionTop; } };
  };
})();
