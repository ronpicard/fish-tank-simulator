# Artwork

These original project assets were made with the built-in image generation tool, with one generation per asset and no variants or retries:

- `public/assets/home-tank.png`: photographic domestic glass aquarium and cabinet, 1672 × 941.
- `public/assets/home-fish.png`: transparent 3 × 3 atlas of nine distinct small fish, 1254 × 1254. Rows contain clownfish/cardinalfish/gramma, firefish/wrasse/goby, and chromis/mandarin/blenny.
- `public/assets/home-creatures.png`: transparent 2 × 2 atlas of cleaner shrimp, cerith snail, hermit crab, and starfish, 1254 × 1254.

Exact prompts are saved in `public/assets/home-generation-prompts.json`. The built-in tool returned the sizes above rather than the requested 2048 output sizes. The fish and creature atlases and the PNG photograph remain at their original addresses; the app no longer loads them.

Three files are derived from these assets:

- `public/assets/home-tank.webp`: the tank photograph, re-encoded. It is the wide tank's background and the still picture shown without WebGL.
- `public/assets/reef-cutout.webp`: the rocks and corals cut out of the photograph by `scripts/cut-reef.py`. It builds the tall tank and hides fish that swim behind the reef.
- `public/assets/pelagic-preview.jpg`: a screenshot of the app for link previews.

The tall tank's water, surface, sand, plants and light are drawn by shaders in `src/aquarium/scenery.ts`.

The live animals are original procedural 3D models built with Three.js in `src/aquarium/animalGeometry.ts`, `src/aquarium/animalModels.ts`, `src/aquarium/modelParts.ts`, and `src/aquarium/cuttlefishModel.ts`. Bodies, shells, starfish arms, eyes, gills, legs, and antennae use solid meshes. Curved fin membranes and fin rays move independently. The lionfish and betta have distinct fin shapes and procedural pigments; the cuttlefish has a solid mantle, eight arms, and rippling side fins. Starfish arm-tip deformation is coordinated with its raised surface detail. Species markings and fine scale variation are generated in the material shader. No externally hosted models, animal textures, or additional model downloads are required.

The first version's open-ocean artwork and prompts are preserved in `artwork/previous-reef/`, outside the published assets.

Lucide supplies interface icons under the ISC license. The Manrope typeface, by The Manrope Project Authors, is bundled from `@fontsource-variable/manrope` under the SIL Open Font License 1.1.

## Aquarium recording

`public/assets/aquarium-filter.mp3` is adapted from **Fish Tank Aquarium Water Filter Natural Sounds** by **DudeAwesome**, published March 28, 2017 on [Freesound](https://freesound.org/people/DudeAwesome/sounds/386023/), under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

The source is Freesound's [public high-quality MP3 preview](https://cdn.freesound.org/previews/386/386023_6885640-hq.mp3). The app bundles a 60-second stereo excerpt at 44.1 kHz / 160 kbps, with no external audio requests at playback time. Attribution, source, license, and modification details are also embedded in the MP3 metadata; the Settings panel links to the creator's recording and license.

Changes: take seconds 30–93; remove sub-bass below 45 Hz; reduce treble above 4 kHz by 3 dB; raise the level by 3 dB. Join the final three seconds to the first three with an equal-power crossfade, and place that blend after the middle 57 seconds to produce a continuous 60-second loop. Playback uses a 55% gain with smooth mute/unmute fades. The synthesized pump and bubble tones have been removed.
