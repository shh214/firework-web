(() => {
  "use strict";

  window.createCityPhotoPreview = (surface, className, drawThumbnail) => {
    const template = document.getElementById("city-photo-preview");
    const photo = template.content.firstElementChild.cloneNode(true);
    photo.classList.add(className);
    surface.append(photo);
    const image = photo.querySelector("img");
    const thumbnail = drawThumbnail && document.createElement("canvas");
    const caption = photo.querySelector("figcaption");
    let photoId;

    function hide() {
      if (photoId === undefined) return;
      photoId = undefined;
      photo.hidden = true;
      image.removeAttribute("src");
    }

    function showLoadedPhoto() {
      if (photoId !== undefined && image.currentSrc === image.src &&
          image.complete && image.naturalWidth > 0) {
        if (thumbnail?.parentNode) thumbnail.replaceWith(image);
        photo.hidden = false;
      }
    }

    function show(id, x, y, radius, axisHeight) {
      const bottom = y - radius - 8;
      const belowAxis = bottom - axisHeight - 32;
      const photoHeight = belowAxis >= 32 ? belowAxis : bottom - 32;
      if (photoHeight <= 0) {
        hide();
        return;
      }
      photo.style.setProperty("--photo-x", x + "px");
      photo.style.setProperty("--photo-y", bottom + "px");
      photo.style.setProperty("--photo-height", photoHeight + "px");
      if (id === photoId) return;
      photoId = id;
      if (thumbnail) {
        drawThumbnail(thumbnail, id);
        if (image.parentNode) image.replaceWith(thumbnail);
        photo.hidden = false;
      } else {
        photo.hidden = true;
      }
      const [city, year] = window.FIREWORK_PHOTO_CAPTIONS[id] ?? [];
      image.alt = city ? "Fireworks photograph from " + city : "Fireworks photograph";
      caption.textContent = Number.isInteger(year) ? year : "Year unknown";
      image.src = "assets/original-photos/" + id + ".jpg";
      showLoadedPhoto();
    }

    image.addEventListener("load", showLoadedPhoto);
    return { show, hide };
  };
})();
