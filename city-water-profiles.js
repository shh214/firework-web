(() => {
  "use strict";

  const mapWidth = 1486, mapHeight = 858;
  const mercatorY = latitude => -Math.asinh(Math.tan(latitude * Math.PI / 180));

  function projectedBounds([west, south, east, north]) {
    const top = mercatorY(north);
    return { left: west, top, width: east - west, height: mercatorY(south) - top };
  }

  function mapNodes(dots, [left, top, width]) {
    const scale = mapWidth / width;
    return dots.map(([id, x, y, r, color]) => ({
      source: { id }, x: (x - left) * scale, y: (y - top) * scale, r: r * scale, color, visible: true,
    }));
  }

  function waterMask(scene) {
    const [left, top, width] = scene.viewBox;
    const scale = mapWidth / width;
    const mask = new Path2D();
    mask.addPath(new Path2D(scene.waterPath), new DOMMatrix([scale, 0, 0, scale, -left * scale, -top * scale]));
    return mask;
  }

  window.createCityWaterProfile = city => {
    const [local, overview] = city.scenes;
    const [left, top, width, height] = local.viewBox;
    const nearBounds = projectedBounds(local.basemapBounds ?? city.wideBounds);
    const farBounds = projectedBounds(overview.basemapBounds ?? city.wideBounds);
    // Locate the local frame within the overview atlas, even when its SVG is a different map.
    const nearOrigin = [
      (nearBounds.left + left / mapWidth * nearBounds.width - farBounds.left) / farBounds.width * mapWidth,
      (nearBounds.top + top / mapHeight * nearBounds.height - farBounds.top) / farBounds.height * mapHeight,
    ];
    const nearScale = [width / mapWidth * nearBounds.width / farBounds.width,
      height / mapHeight * nearBounds.height / farBounds.height];
    const [localDots, wideDots] = window.FIREWORK_CITY_WATER_CIRCLES.cities[city.slug];
    const nearPoints = new Map(mapNodes(localDots, local.viewBox).map(node => [node.source.id, node]));
    const farPoints = mapNodes(wideDots, overview.viewBox);
    const [farX, farY, farWidth] = overview.viewBox;
    const fit = mapWidth / farWidth;
    const localPoints = farPoints.map(node => nearPoints.get(node.source.id) ?? {
      ...node,
      x: (node.x / fit + farX - nearOrigin[0]) / nearScale[0],
      y: (node.y / fit + farY - nearOrigin[1]) / nearScale[1],
      r: node.r / (nearScale[0] * fit), visible: false, overviewOnly: true,
    });
    return {
      localSrc: "city-water-maps/" + (local.basemap ?? city.basemap),
      overviewSrc: "city-water-maps/" + (overview.basemap ?? city.basemap),
      localAlt: city.city + " · " + (local.site ?? city.site),
      overviewAlt: city.city + " overview · " + (overview.site ?? city.site),
      localFrame: local.viewBox, overviewFrame: { x: farX, y: farY, width: farWidth },
      nearOrigin, nearScale,
      localMask: waterMask(local), overviewMask: waterMask(overview),
      localLayout: () => localPoints,
      overviewLayout: () => farPoints,
    };
  };
})();
