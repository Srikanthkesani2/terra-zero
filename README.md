# TERRA ZERO 3.0 — Countryside Edition

#Still in development.......

**It Begins With You**

Start with 20 credits, a motorcycle and a modest house. Earn money through the neighbourhood cleanup, deliveries, or farming. Reinvest in tools and vehicles, restore the Future Bridge and build the community through the original eight-project campaign.

## Run locally

Use Node.js 22.12 or newer and a modern desktop browser with WebGL 2.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Version 1 and 2 saves retain progress and vehicles. Old planted fields acquire corresponding planted strips on load. **Settings** shows the game version and Git revision captured at build time.

## Work in Elder Creek

- **Ride and drive.** Walk to the open side of a vehicle, then press **V**. The controls become active when the rider or driver is seated. Stop before dismounting. Use a utility vehicle for heavy campaign cargo.
- **Farm by hand.** At the allotment, **F** uses the appropriate tool for the current stage. **E** opens seed choices and other local actions. Buy seed stock at Meadow Farm Supply, water or fertilize the crop, and sell its produce at Creekside Grocer.
- **Work with a tractor.** Press **B** to cycle the plough, seeder and harvester. Hold **F** while driving across the field to lower the current attachment. Its path determines which strips change. The seeder needs a filled hopper, and the harvester needs ripe crops.
- **Explore.** Click the minimap or press **M**. Search for a shop, landmark or bridge, then choose a destination to start GPS. Cedar Hollow and the raised Pine Ridge trail extend the existing valley. Willow Footbridge is pedestrian-only.
- **Help the community.** Deliver Mira’s parcel, assist after storms, adopt Willow, or ask at the community station about the missing market parcel. Reporting the runner is a peaceful way to recover it.

Default daytime, nighttime and each season last 300 active gameplay seconds. Settings offers 4× and 12× demo speeds. Menus and hidden tabs pause the clocks.

## Verify and deploy

```sh
npm ci
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Install Chromium with `npx playwright install chromium`. While the preview server is running, use `npm run test:browser` and `npm run test:immersion`. Set `TERRA_CHROMIUM` for an existing Chromium binary, `TERRA_TEST_URL` for another server and `TERRA_SCREENSHOTS` for a screenshot folder. The immersion suite also writes MP4 clips when `TERRA_RECORD=1` and FFmpeg are available.

For itch.io, zip the **contents** of `dist` so `index.html` is at the archive root, then upload it as an HTML game. Set the project to play in the browser and enable fullscreen. Asset URLs are relative so the same build also works in a subdirectory. Saves are local to the browser origin.

[Controls](CONTROLS.md) · [Implementation, tests and limitations](DEVELOPMENT.md) · [Asset credits and licenses](public/asset-credits.txt)

## Jury demo

1. At the starting house, approach the motorcycle from the side, mount and orbit the camera. Accelerate into a turn to show the rider leaning with it.
2. At the allotment, drive a tractor with its plough lowered. Walk over to the newly tilled strips, show the seed and watering interactions, then sell the harvest.
3. Use the map to find a shop, then show the blocked Future Bridge and cross it after restoration. Switch from daytime rain to a snowy night using the demo clock.
4. Show the rebuilt district, the Ripple Map and Future Lens. Connect the visible changes to the campaign’s cleanup, farm income and infrastructure work.
