# TERRA ZERO — It Begins With You

**The Living World Update** · Start Small. Earn. Build. Transform.

Start with 20 credits, a trail motorcycle and a modest house in Elder Creek. Recycle waste, make deliveries for your neighbours, and invest your earnings in a farm and better vehicles. The eight-project campaign takes you from roadside cleanup to a powered future district. The world stays open for farming, fishing, driving and exploration afterward.

## Run locally

Use Node.js 22.12 or newer and a desktop browser with WebGL 2.

```sh
npm ci
npm run dev
```

Open the address Vite prints, choose **Start New Game**, and follow the gold objective. You can skip the opening or continue an existing campaign. Version 1 saves migrate locally and retain campaign progress, money, cargo and the original pickup. New campaigns start on the motorcycle.

See [Controls](CONTROLS.md) for keyboard and mouse commands.

## Make a living in Elder Creek

- **Work.** Pick up one piece of litter at a time and carry it to recycling. Visit Mira near home or at Meadow Common to take a delivery. Rae keeps her parcel at the grocer.
- **Invest.** Shops open from 06:00 to 21:00 in game time. Buy farm inputs, refuel, pay for vehicle service, or rent a pickup at Pine & Spoke Motors. The motorcycle carries small loads. Heavy campaign materials require a utility vehicle.
- **Grow.** Prepare the allotment with a hoe or tractor. Plant one of six crops, water it, fertilize if needed, and sell the harvest to the grocer. Breadth and yield depend on crop choice, season and soil moisture. Animal feed and produce offer a second source of farm income.
- **Explore.** Click the minimap to set a destination or a custom waypoint. The GPS prefers roads while driving and knows which bridges are open. Willow Footbridge is pedestrian-only. The Future Bridge opens a new development area.
- **Help.** Build reputation through deliveries, infrastructure work and storm repairs. Reputation unlocks vehicle listings and reduces farm-input prices. Find Willow at the common to adopt a dog.

Clock and seasons run while you play. Day and night each last five real minutes, and spring, summer, monsoon and winter each last five minutes on a separate clock. Speed up both clocks in Settings for a demonstration. Menus pause the simulation.

## Verify and build

```sh
npm ci
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Install Chromium with `npx playwright install chromium`, then run `npm run test:browser` while the preview server is running. Set `TERRA_CHROMIUM` to use an existing Chromium executable, `TERRA_TEST_URL` to use a different server, and `TERRA_SCREENSHOTS` to select the screenshots folder.

See [Development and verification](DEVELOPMENT.md) for the implementation checklist and test scope.

## Deploy to itch.io

1. Run `npm ci` and `npm run build`.
2. Zip the **contents** of `dist` so `index.html` is at the archive root. On Linux or macOS, use `(cd dist && zip -r ../terra-zero-2.0-itch.zip .)`.
3. Upload the ZIP as an HTML game on itch.io, mark it as playable in the browser, and enable fullscreen.
4. Check Start, keyboard focus and Continue in the embed. Saves belong to the browser origin.

The build uses relative asset URLs and needs no backend.

## Asset credits

The world, characters, vehicles, signs, textures and audio are procedural and generated from this repository. No external model, artwork, sound or font downloads are required. Three.js and Vite use the MIT license. Playwright uses Apache-2.0. License texts ship with their respective packages.

## Known limitations

Driving is arcade physics. The update includes fishing, drift scoring, delivery and pet rescue. It omits defensive combat, police chases, advanced traffic, detailed interiors, sports minigames and vehicle customization. The farm uses one managed allotment alongside campaign crops and has a simplified livestock loop. NPCs use local schedules and short waypoint movement. Visuals use procedural geometry with no voiced narration. Only software-rendered browser measurements are available, so ordinary laptop performance still needs hardware testing.

## Jury demonstration

1. Start a fresh campaign, point out the 20 credits and motorcycle, then recycle one piece of litter. Show the immediate financial change.
2. Open the full-screen map, pin the grocer, and show the route on the minimap. Deliver Mira’s parcel and show the reputation increase.
3. Prepare, plant and water the allotment. Use the demo clock to reach harvest and show the sale in Financial History.
4. Load a construction bundle into a rented pickup. Compare GPS access before and after the Future Bridge opens.
5. Show a winter night, the powered district and the Future Lens. Explain how infrastructure and farm sales helped fund the final development.
