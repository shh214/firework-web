window.createPhotoDetail = function (reducedMotion) {
  const dialog = document.getElementById("photo-detail");
  const picture = dialog.querySelector(".detail-picture");
  const img = picture.querySelector("img");
  const location = dialog.querySelector("h2");
  const time = dialog.querySelector("time");
  const author = dialog.querySelector(".detail-credit a");
  const camera = dialog.querySelector(".detail-camera");
  const legend = dialog.querySelector(".detail-color-key");
  const description = dialog.querySelector(".detail-description");
  const data = window.FIREWORK_PHOTO_DETAILS;
  const labels = {
    deep_red: "Red", brilliant_orange: "Orange", yellow: "Yellow", bright_green: "Green",
    blue: "Blue", lavender: "Lavender", silvery_white: "Silver-white",
  };
  let currentId;

  function showColors(counts) {
    const total = counts.reduce((sum, n) => sum + n, 0);
    legend.replaceChildren();
    if (!total) {
      legend.textContent = "Color composition unavailable";
      return;
    }
    const shares = data.families.map((name, i) => ({ name, count: counts[i] }))
      .filter(({ count }) => count > 0).sort((a, b) => b.count - a.count);
    for (const { name, count } of shares) {
      const percent = 100 * count / total;
      const label = document.createElement("span");
      label.textContent = labels[name] + " " + (percent < .1 ? "<0.1" : Number(percent.toFixed(1))) + "%";
      legend.append(label);
    }
  }

  function open(id, preview) {
    const record = data.byId[id];
    if (!record || dialog.open) return;
    currentId = id;
    dialog.style.setProperty("--photo-aspect", record.width / record.height);
    img.alt = "Fireworks in " + record.city + " photographed by " + record.author;
    img.src = preview;
    // Keep the local photograph visible while the larger archival image loads.
    const large = new Image();
    large.onload = () => { if (currentId === id && dialog.open) img.src = large.src; };
    large.src = record.large;
    location.textContent = record.city;
    const [day, clock] = record.taken.split(/[ T]/);
    time.dateTime = record.taken.replace(" ", "T");
    time.textContent = day + (clock ? "  " + clock.slice(0, 5) : "");
    author.href = record.source;
    author.textContent = record.author;
    camera.hidden = !record.camera;
    camera.textContent = record.camera ? "Camera: " + record.camera : "";
    const words = record.description.replace(/^"(.*)"$/s, "$1").replace(/^“(.*)”$/s, "$1");
    description.textContent = words ? `“${words}”` : "";
    description.hidden = !words;
    showColors(record.colors);
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function rest() { img.style.transform = ""; }
  picture.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || reducedMotion.matches) return;
    const rect = picture.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - .5;
    const y = (e.clientY - rect.top) / rect.height - .5;
    img.style.transform = `rotateX(${-5 * y}deg) rotateY(${5 * x}deg)`;
  });
  picture.addEventListener("pointerleave", rest);
  reducedMotion.addEventListener("change", rest);
  dialog.querySelector(".detail-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  for (const type of ["wheel", "touchstart", "touchmove", "keydown"]) {
    dialog.addEventListener(type, e => e.stopPropagation());
  }
  dialog.addEventListener("close", () => {
    currentId = undefined;
    rest();
    img.removeAttribute("src");
  });
  return { open, close() { if (dialog.open) dialog.close(); }, get visible() { return dialog.open; } };
};
