(() => {
  "use strict";

  const clamp = value => Math.min(1, Math.max(0, value));

  function createArea(rings, isEndCap, endPadding = 0) {
    const banks = rings.flat();
    const eastBank = Math.max(...banks.map(([x]) => x));
    const southBank = Math.max(...banks.map(([, y]) => y));
    const northBank = Math.min(...banks.map(([, y]) => y));
    const edges = rings.flatMap((ring, ringIndex) => ring.map(([x, y], i) => {
      const [endX, endY] = ring[(i + 1) % ring.length];
      const dx = endX - x, dy = endY - y;
      return { x, y, dx, dy, lengthSquared: dx * dx + dy * dy, endCap: ringIndex === 0 && isEndCap?.(i) };
    }).filter(edge => edge.lengthSquared > 0));

    function distanceToBank(x, y) {
      let inside = false, nearest = Infinity, nearestCap = Infinity;
      for (const edge of edges) {
        const offsetX = x - edge.x, offsetY = y - edge.y;
        if ((edge.y > y) !== (edge.y + edge.dy > y) && offsetX < edge.dx * offsetY / edge.dy) inside = !inside;
        const along = clamp((offsetX * edge.dx + offsetY * edge.dy) / edge.lengthSquared);
        const gapX = offsetX - along * edge.dx, gapY = offsetY - along * edge.dy;
        const squared = gapX * gapX + gapY * gapY;
        nearest = Math.min(nearest, squared);
        if (edge.endCap) nearestCap = Math.min(nearestCap, squared);
      }
      return inside ? Math.min(Math.sqrt(nearest), Math.sqrt(nearestCap) - endPadding) : -Math.sqrt(nearest);
    }

    const mask = new Path2D(rings.map(ring => "M" + ring.map(point => point.join(",")).join("L") + "Z").join(" "));
    return { mask, distanceToBank, eastBank, northBank, southBank };
  }

  function reachTargets(candidates, count, along = point => point.x) {
    const reaches = new Map();
    for (const point of candidates) {
      const reach = Math.floor(along(point) / 36);
      if (!reaches.has(reach)) reaches.set(reach, []);
      reaches.get(reach).push(point);
    }
    const groups = [...reaches.entries()].sort(([a], [b]) => a - b).map(([, points]) => points);
    // Give narrow stretches more dots than an even distribution by water area would.
    const totalWeight = groups.reduce((total, points) => total + Math.sqrt(points.length), 0);
    let assigned = 0, cumulative = 0;
    return groups.flatMap(points => {
      cumulative += Math.sqrt(points.length);
      const end = Math.round(count * cumulative / totalWeight);
      const size = end - assigned;
      assigned = end;
      const reachClearance = Math.max(...points.map(point => point.clearance));
      return Array.from({ length: size }, (_, i) => ({
        ...points[Math.floor((i + .5) * points.length / size)], reachClearance,
      }));
    });
  }

  function place(sources, targets, candidates, radiusScale, bankGap) {
    const ranked = sources.map((source, i) => ({ source, i })).sort((a, b) => b.source.radius - a.source.radius);
    const available = candidates.map(target => ({ ...target, neighbors: [] }));
    const circles = [];
    const circleGap = .35;
    for (const { source, i } of ranked) {
      const r = source.radius * radiusScale;
      const preferred = targets[i];
      let best = -1, bestScore = Infinity;
      available.forEach((candidate, index) => {
        if (candidate.clearance < r + bankGap) return;
        if (candidate.neighbors.some(neighbor => neighbor.radius + r + circleGap > neighbor.distance)) return;
        const score = (candidate.x - preferred.x) ** 2 + (candidate.y - preferred.y) ** 2;
        if (score < bestScore) {
          best = index;
          bestScore = score;
        }
      });
      if (best < 0) return null;
      const [target] = available.splice(best, 1);
      for (const candidate of available) {
        const distance = Math.hypot(target.x - candidate.x, target.y - candidate.y);
        if (distance < 2 * r + circleGap) candidate.neighbors.push({ radius: r, distance });
      }
      circles.push({ source, r, x: target.x, y: target.y });
    }
    return circles;
  }

  function keepByDensity(id, density) {
    let hash = 2166136261;
    for (const digit of id) hash = Math.imul(hash ^ digit.charCodeAt(0), 16777619);
    return (hash >>> 0) / 2 ** 32 < density;
  }

  window.FireworkWaterCircles = { createArea, reachTargets, place, keepByDensity };
})();
