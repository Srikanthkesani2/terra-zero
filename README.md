# TERRA ZERO — It Begins With You

Start at home in Elder Creek with a yellow pickup, basic tools, and 20 credits. Clean the neighbourhood, restore its water supply, and use what you grow and earn to build a community. The campaign ends with a world overview and an outcome based on the health of the systems you built. You can keep exploring and making deliveries afterward.

## Run locally

Use Node.js 22.12 or newer and a desktop browser with WebGL 2.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The game uses local browser storage for saves. Continue restores your world, current project, cargo, and the last saved position. Restarting requires confirmation.

## Play

| Control | Action |
| --- | --- |
| WASD or arrow keys | Walk, accelerate, brake/reverse, and steer |
| Shift | Sprint |
| Mouse drag / wheel | Orbit camera / zoom |
| Space | Jump on foot / handbrake in the pickup |
| E | Interact, carry, load, unload, harvest |
| F | Perform the current work step |
| V | Enter or exit the pickup |
| C / R | Switch camera / recover the pickup |
| J / M / I | Journal / map / inventory |
| Q / T | Ripple Map / Future Lens |
| Escape | Pause or close the current menu |

Follow the gold ring. Pick up one piece of litter at a time, then return it to the recycling station. For construction, buy the requested bundle at the depot, carry it to the truck, and load it. Park within eight metres of the next project, exit, unload beside the truck, and walk the bundle to the work marker. The depot can refuel or upgrade a nearby pickup. You can also carry scrap from the depot to recycling for extra credits.

The eight projects connect cleanup, a garden, a pump, a farm, a market, a bridge, renewable power, and the future district. Weather changes water availability, traction, and renewable energy output. The market only earns income while it has produce to sell. The Ripple Map shows the underlying conditions, and Future Lens simulates seven or thirty days with a copy of the current state. The final district can become a nature reserve or a commercial plaza.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/main.js` | Browser input, camera, movement, collision integration, HUD, and game loop |
| `src/world/Valley.js` | Procedural scenery, entities, construction phases, obstacle geometry, and batching |
| `src/systems/MissionSystem.js` | Ordered interactions, prerequisites, cargo, work and project rewards |
| `src/systems/RippleEngine.js` | Fixed-step world simulation, weather, forecasts, and ending calculations |
| `src/systems/SaveSystem.js` | Versioned browser persistence and settings |
| `src/systems/AudioSystem.js` | Web Audio synthesis and independent volume controls |

## Verify and build

```sh
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

While preview is running, use `npx playwright install chromium` and `npm run test:browser`. Set `TERRA_CHROMIUM` to use an existing Chromium executable and `TERRA_SCREENSHOTS` to choose the output folder. The browser suite drives the character and pickup with keyboard input and uses positioned save checkpoints for later project interactions. The simulation suite checks crop growth, mission costs and dependencies, all three endings, forecast isolation, weather effects, and save decoding.

## Deploy to itch.io

1. Run `npm ci` and `npm run build`.
2. Zip the **contents** of `dist` so `index.html` is at the archive root. On Linux or macOS, run `(cd dist && zip -r ../terra-zero-itch.zip .)`.
3. Create an HTML game on itch.io, upload the ZIP, and mark it as playable in the browser. Enable fullscreen and use a landscape embed.
4. Open the uploaded game and verify Start, keyboard focus, and Continue in the published embed.

The build uses relative asset URLs and needs no backend.

## Asset credits

World geometry, signage, terrain texture, interface, music, and effects are generated from this repository. No downloaded art, sound, or font files are included. Three.js and Vite are MIT-licensed, and Playwright is Apache-2.0 licensed. Their full license texts are included in the installed packages.

## Known limitations

The game uses arcade vehicle physics and compact procedural environments. It has no traffic simulation, tire tracks, voiced narration, or controller support. Saves are local to the browser origin. Performance depends on WebGL hardware and graphics settings. The automated browser run exercises later interactions at checkpoints. A manually timed end-to-end drive and testing on student laptops remain outstanding.

## Jury demo

1. Start at the sunrise overview, introduce the 20-credit starting balance, and recycle one object. Open the Ripple Map to show the pollution change.
2. Show a prepared garden or pump checkpoint. Carry a bundle to the yellow pickup, drive it to the work site, and complete the final work step on foot.
3. Cross the completed bridge, show the powered future district, and compare seven- and thirty-day outcomes in Future Lens.
4. Open the campaign outcome and connect the first cleanup to the water, farm, market, and infrastructure it helped unlock.
