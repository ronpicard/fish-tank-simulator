# Pelagic

A saltwater aquarium for your screen, built with React and Three.js. Nineteen fish and four bottom creatures live over a coral reef, each at its own depth. Feed them, meet them, or leave the tank running.

[Open Pelagic](https://ronpicard.github.io/fish-tank-simulator/)

## Using the tank

- **Feed:** tap the water to drop food there, or press Feed.
- **Meet an animal:** tap it, or choose it from Animals. A card shows a fact and what it is doing right now, and a ring follows it.
- **Call the fish over:** press and hold on the glass. Bold fish come to look; shy ones hide.
- **Light:** Daylight, Golden hour, Moonlight, or a day-to-night cycle that runs by itself.
- **Settings:** pause, fullscreen, number of fish, water current and brightness. Choices are remembered on your device.
- **Keyboard:** **E** feeds, **Space** pauses, **M** mutes, **F** toggles fullscreen, **H** hides the controls and **Escape** closes a panel.

Controls fade while you watch and return with any touch, movement or key. On an upright screen the tank fills the whole display. On a wide screen it is a glass aquarium in a living room.

If your system asks for reduced motion, the tank starts paused with a Play button. Drawing stops while the tank is paused or the tab is hidden. If WebGL is unavailable, a still picture and a retry button appear.

Sound is a real aquarium filter, recorded by [DudeAwesome](https://freesound.org/people/DudeAwesome/sounds/386023/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Browsers allow sound only after a tap or key press, so it loads and starts then.

## Run locally

Requires Node.js 22.12+ (Node 24 LTS recommended).

```sh
npm ci
npm run dev
```

Before pushing:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Deploy to GitHub Pages

Repository: [ronpicard/fish-tank-simulator](https://github.com/ronpicard/fish-tank-simulator). Live site: [Pelagic](https://ronpicard.github.io/fish-tank-simulator/).

Every push to `main` runs `.github/workflows/deploy.yml`, which installs locked dependencies, checks lint and types, runs the tests, builds the app, and publishes `dist` to GitHub Pages. A failed test or build prevents publication. Local commits deploy once pushed to GitHub.

Link previews use Open Graph and large-image Twitter card metadata in `index.html`, with a screenshot of the aquarium (`public/assets/pelagic-preview.jpg`) as the preview image. The canonical page and image URLs are absolute GitHub Pages URLs; update them if the site moves to another domain or path. Crawlers can read this metadata without running JavaScript.

Pages uses **Settings → Pages → Build and deployment → Source → GitHub Actions**. To redeploy manually, open **Actions → Deploy aquarium to GitHub Pages → Run workflow**. The deployment URL also appears in the completed workflow and in **Settings → Pages**.

The app has no backend, credentials, API calls, or paid services. Vite uses relative asset paths, so the build works at both a domain root and a repository subdirectory without editing the configuration. If your default branch has a different name, update the workflow's `branches` entry.

The workflow follows the [official Vite GitHub Pages deployment guide](https://vite.dev/guide/static-deploy#github-pages). All required artwork and model code are included in the repository. The page makes no requests to other sites.

## How it works

| File in `src/aquarium/` | Role |
| --- | --- |
| `tank.ts` | The two tanks (wide and tall), their cameras, rocks and sand |
| `species.ts` | The animals: depths, temperament, card text |
| `simulation.ts` | Fish behavior and movement, with no graphics code |
| `bottomLife.ts` | Shrimp, snail, hermit crab and starfish |
| `reef.ts` | Drawing, picking, feeding and adapting to the device |
| `scenery.ts`, `shaders.ts` | Water, light, sand, plants and skin patterns |
| `animalModels.ts` and helpers | The 3D animals |

The simulation shares one set of world units between both tanks, so turning a phone carries every fish across. Each species keeps to its own band of water. Fish hover, explore, dart, shoal, hide among the rocks, rest at night, and go for food when they are hungry. Each reacts in its own time. The current pushes the fish and plants without changing the speed of time.

The wide tank is a photograph with animated water and light. A depth mask of its reef lets fish swim in front of the rocks and behind them. The tall tank draws its water, surface, sand and plants in shaders, around cut-outs of the same reef made by `scripts/cut-reef.py`.

Each animal's rigid parts are joined into one mesh to keep drawing cheap. Pixel density drops when a device cannot keep up and rises again when it can.

This is a visual simulation, not care advice. Some of these animals should not share a real tank.

The tests cover depth bands, rock clearance, shoaling, feeding, hiding, night rest, rotation between tanks, frame-rate independence, model geometry, screen framing and saved settings.

Artwork sources are in [ASSETS.md](ASSETS.md).

## License

Project code is licensed under the [MIT License](LICENSE), copyright © 2026 Ron Picard. Third-party dependencies and assets retain their own licenses; the aquarium recording is licensed under CC BY 4.0. See [ASSETS.md](ASSETS.md) for attribution and asset license details.
