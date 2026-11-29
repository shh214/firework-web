// Run with Node after updating regions.js. Uses the same packing as the Boston story.
const fs = require("node:fs");
const path = require("node:path");
const circleTapers = require("./circle-tapers.cjs");

global.window = {};
global.Path2D = class {};
require("../circle-layout.js");
require("../water-circles.js");
require("./regions.js");

const { createArea, reachTargets, place, keepByDensity } = window.FireworkWaterCircles;
const data = window.FIREWORK_CIRCLES;
const maps = window.FIREWORK_CITY_WATER_MAPS;

function ringArea(ring) {
  return ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return sum + x * nextY - y * nextX;
  }, 0) / 2;
}

function pointAxis(points) {
  const centerX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const centerY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  let xx = 0, yy = 0, xy = 0;
  for (const { x, y } of points) {
    const dx = x - centerX, dy = y - centerY;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  const angle = .5 * Math.atan2(2 * xy, xx - yy);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  return point => point.x * dx + point.y * dy;
}

function smoothDensity(progress) {
  const t = Math.min(1, Math.max(0, progress));
  return t * t * (3 - 2 * t);
}

function densityAtCuts(cuts, startX, startY, scale) {
  const edges = cuts.flatMap(({ depth, points }) => points.slice(1).map(([endX, endY], index) => {
    const [x, y] = points[index];
    const dx = (endX - x) * scale, dy = (endY - y) * scale;
    return { x: (x - startX) * scale, y: (y - startY) * scale, dx, dy, depth: depth * scale };
  }));
  return ({ x, y, r = 0 }) => {
    let progress = 1;
    for (const edge of edges) {
      const dx = x - edge.x, dy = y - edge.y;
      const projection = (dx * edge.dx + dy * edge.dy) / (edge.dx ** 2 + edge.dy ** 2);
      const along = Math.min(1, Math.max(0, projection));
      const distance = Math.hypot(dx - along * edge.dx, dy - along * edge.dy);
      progress = Math.min(progress, (distance - .45 * r) / edge.depth);
    }
    return smoothDensity(progress);
  };
}

function layout(scene, sources, local, cuts) {
  const [startX, startY, width] = scene.viewBox;
  const scale = 1486 / width;
  const rings = [...scene.waterPath.matchAll(/M([^Z]+)Z/g)].map(([, coordinates]) => coordinates
    .trim().split(/\s+/).map(pair => {
      const [x, y] = pair.split(",").map(Number);
      return [(x - startX) * scale, (y - startY) * scale];
    }));
  const area = createArea(rings);
  const waterArea = Math.abs(rings.reduce((sum, ring) => sum + ringArea(ring), 0));
  const west = Math.min(...rings[0].map(([x]) => x));
  const spacing = Math.max(.85, Math.min(6, Math.sqrt(waterArea / (sources.length * 8))));
  const candidates = [];
  let row = 0;
  for (let y = area.northBank; y < area.southBank; y += spacing * Math.sqrt(3) / 2) {
    let column = 0;
    for (let x = west + (row % 2) * spacing / 2; x < area.eastBank; x += spacing) {
      const phase = row * 2.399 + column++ * 4.147;
      const px = x + Math.sin(phase) * spacing * .24;
      const py = y + Math.cos(phase * 1.17) * spacing * .24;
      const clearance = area.distanceToBank(px, py);
      if (clearance >= .75) candidates.push({ x: px, y: py, clearance });
    }
    row++;
  }
  const along = pointAxis(candidates);
  const edgeDensity = cuts && densityAtCuts(cuts, startX, startY, scale);
  // Allocate every photograph in the overview while leaving fewer positions near cut edges.
  const packingCandidates = !local && edgeDensity ? candidates.filter(point =>
    keepByDensity(`${point.x.toFixed(1)},${point.y.toFixed(1)}`, edgeDensity(point) ** 2)) : candidates;
  const targets = reachTargets(packingCandidates, sources.length, along);
  targets.sort((a, b) => a.reachClearance - b.reachClearance || a.clearance - b.clearance);
  const sumAreas = sources.reduce((sum, source) => sum + Math.PI * source.radius ** 2, 0);
  let radiusScale = Math.sqrt(waterArea * (local ? .55 : .43) / sumAreas);
  let positions;
  for (let attempt = 0; attempt < 5 && !positions; attempt++) {
    positions = place(sources, targets, packingCandidates, radiusScale, .55);
    radiusScale *= .87;
  }
  if (!positions) throw new Error("The photos could not fit the " + scene.name + " water area.");

  const start = Math.min(...candidates.map(along)), end = Math.max(...candidates.map(along));
  const taper = (end - start) * .22;
  const round = value => Math.round(value * 1000) / 1000;
  return positions.filter(point => {
    if (!local) return true;
    const distance = Math.min(along(point) - start, end - along(point));
    const density = edgeDensity ? edgeDensity(point) : smoothDensity(distance / taper);
    return keepByDensity(point.source.id, density);
  }).map(({ source, x, y, r }) => [source.id, round(startX + x / scale), round(startY + y / scale), round(r / scale), data.palette[source.family]]);
}

const result = {};
for (const city of maps) {
  const index = data.cities.findIndex(([name]) => name === city.city);
  const sources = data.circles.filter(([, place]) => place === index)
    .map(([id, , , , radius, family]) => ({ id, radius, family }))
    .sort((a, b) => a.radius - b.radius);
  if (!sources.length) throw new Error("Missing photos for " + city.city);
  result[city.slug] = city.scenes.map((scene, index) =>
    layout(scene, sources, index === 0, circleTapers[city.slug]?.[index === 0 ? "local" : "overview"]));
  console.log(city.city, result[city.slug].map(dots => dots.length).join(" / "));
}
const circles = { opacity: data.alpha * .77, cities: result };
fs.writeFileSync(path.join(__dirname, "circles.js"), "window.FIREWORK_CITY_WATER_CIRCLES = " + JSON.stringify(circles) + ";\n");
