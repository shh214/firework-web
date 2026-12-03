# Fireworks Atlas

An interactive photographic atlas of Independence Day fireworks in the United States. Explore 2,965 Flickr photographs dated from 2004 to 2026, starting with a rotating globe of images. Select a photograph to see who took it, when it was taken, and how its colors break down. Select a city to explore its skyline, viewing spots, and waterways.

[Open the local preview](http://127.0.0.1:8427/us-fireworks-scroll-three/)

## Inside the atlas

- **The collection.** Rotate the globe and open individual photographs. The color view groups pixels from the fireworks into seven families, from deep red to silvery white.
- **Nine city stories.** Explore Boston, Nashville, New York City, Philadelphia, San Diego, San Francisco, Seattle, St. Louis, and Washington, DC. Each story pairs a skyline and local landmarks with a timeline of photographs and a city sound recording.
- **Waterways.** Follow the Charles River in Boston, the Hudson in New York, or Lake Union in Seattle. Each colored circle represents one photograph. Its position on the water is part of the composition. The map notes document the sites associated with each display.

## Data sources and credits

| Material | Source and interpretation |
| --- | --- |
| Fireworks photographs | The collection draws on the ten most represented city groups in the project's Flickr archive. Each photo record includes the original Flickr page, photographer, capture date, and camera model when available. Follow the original photo page for its license. [Photo records](us-fireworks-scroll-three/assets/photo-details.js) |
| City assignments | The source archive includes 264 Minneapolis photographs. The interface distributes those photographs in turn across its nine city groups. Use the original records for capture locations and geographic counts. [City grouping code](us-fireworks-scroll-three/city-layout.js) |
| Color measurements | The project counts classified firework pixels in seven color families for each photograph. The color charts use these measurements. [Pixel counts by photo ID](us-fireworks-scroll-three/assets/photo-color-pixels.js) |
| Maps and landmarks | The eight city maps that accompany the Boston story use OpenFreeMap tiles with OpenMapTiles and OpenStreetMap data. The map notes list event organizers, public agencies, and geographic references by city. The 27 landmark photographs have individual credits and licenses. [Map sources](us-fireworks-scroll-three/city-water-maps/README.md) · [Landmark photo credits](us-fireworks-scroll-three/assets/city-places/PHOTO-CREDITS.txt) |
| Sound | Each city has a one-minute excerpt from a recorded display. These clips provide city ambience across photo years. A separate explosion effect comes from Freesound contributor johnnyguitar01. [Recording sources and time ranges](us-fireworks-scroll-three/assets/audio/cities/recordings.json) · [Audio credits](us-fireworks-scroll-three/assets/audio/README.md) |

## Repository guide

| Directory | Contents |
| --- | --- |
| [us-fireworks-scroll-three/](us-fireworks-scroll-three/) | Main atlas page, scene navigation, charts, and photo viewer |
| [assets/](us-fireworks-scroll-three/assets/) | Photo records, color measurements, landmark images, and audio |
| [city-water-maps/](us-fireworks-scroll-three/city-water-maps/) | Waterway maps, circle layouts, and geographic sources |
| [us-fireworks-cloud/](us-fireworks-cloud/) and [us-fireworks-sphere/](us-fireworks-sphere/) | Photo IDs and coordinates for the opening globe |
| [us-fireworks-scroll/](us-fireworks-scroll/) | Shared city layout, styles, and animation library |
| [tools/](tools/) and [tests/](tests/) | Local preview server, audio preparation, and browser checks |

## Run the preview locally

The main page uses a prebuilt image containing the firework cutouts. This file is stored separately in the project archive. For a fresh clone, copy `fireworks-atlas.webp` from the archive's `us-fireworks-scroll-three/` directory into the same directory in the repository.

From the repository root, start the preview server with Node.js, then open the preview link above.

```sh
node tools/preview-sound-track.cjs 8427
```
