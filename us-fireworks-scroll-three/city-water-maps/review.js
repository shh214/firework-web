"use strict";

const svgNamespace = "http://www.w3.org/2000/svg";
const order = ["seattle", "san-diego", "washington-dc", "new-york-city", "st-louis", "san-francisco", "nashville", "philadelphia"];
const cityNames = ["西雅图", "圣迭戈", "华盛顿特区", "纽约", "圣路易斯", "旧金山", "纳什维尔", "费城"];
const maps = window.FIREWORK_CITY_WATER_MAPS;
const circles = window.FIREWORK_CITY_WATER_CIRCLES;
const nav = document.querySelector(".city-nav");
const cities = document.getElementById("cities");

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function sceneFigure(city, scene, index) {
  const figure = element("figure");
  const caption = element("figcaption");
  const name = scene.site ? scene.name + " · " + scene.site : scene.name;
  caption.append(element("strong", name), element("span", "横向约 " + scene.widthKm + " km"));
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", scene.viewBox.join(" "));
  svg.setAttribute("class", "map");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", city.city + " " + scene.name + "底图和色圆填充范围");
  const image = document.createElementNS(svgNamespace, "image");
  image.setAttribute("href", scene.basemap ?? city.basemap);
  image.setAttribute("width", "1486");
  image.setAttribute("height", "858");
  const region = document.createElementNS(svgNamespace, "path");
  region.setAttribute("class", "water-region");
  region.setAttribute("d", scene.waterPath);
  const dots = document.createElementNS(svgNamespace, "g");
  dots.setAttribute("class", "water-circles");
  dots.setAttribute("opacity", circles.opacity);
  for (const [, x, y, radius, color] of circles.cities[city.slug][index]) {
    const dot = document.createElementNS(svgNamespace, "circle");
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
    dot.setAttribute("r", radius);
    dot.setAttribute("fill", color);
    dots.append(dot);
  }
  svg.append(image, region, dots);
  figure.append(caption, svg);
  return figure;
}

const rank = new Map(order.map((slug, index) => [slug, index]));
maps.sort((a, b) => (rank.get(a.slug) ?? order.length) - (rank.get(b.slug) ?? order.length));
for (const city of maps) {
  const name = cityNames[rank.get(city.slug)] ?? city.city;
  const navLink = element("a", name);
  navLink.href = "#" + city.slug;
  nav.append(navLink);
  const card = element("section", "", "city");
  card.id = city.slug;
  const figures = element("div", "", "maps");
  figures.append(...city.scenes.map((scene, index) => sceneFigure(city, scene, index)));
  const sources = element("div", "", "sources");
  for (const source of city.sources) {
    const link = element("a", source.label);
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener";
    sources.append(link);
  }
  card.append(element("h2", name), element("p", city.site, "site"), figures, element("p", city.note, "note"), sources);
  cities.append(card);
}

const modeButtons = [...document.querySelectorAll("[data-mode]")];
for (const button of modeButtons) {
  button.addEventListener("click", () => {
    document.documentElement.dataset.view = button.dataset.mode;
    for (const option of modeButtons) option.setAttribute("aria-pressed", String(option === button));
  });
}
