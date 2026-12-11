# The Living World Update

## Implemented

- [x] Full-screen, zoomable map with waypoint placement and a synchronized minimap.
- [x] A* navigation with collision-aware edges, road preference for vehicles, and bridge gates.
- [x] Expanded valley with three public crossings and the campaign's gated Future Bridge.
- [x] Spatial obstacle index, circle and compound vehicle footprints, sliding and recovery.
- [x] Motorcycle start, six vehicle models or variants, dealership, rentals, fuel and repair.
- [x] Revised skip-enabled opening, eight existing projects and heavy-cargo progression.
- [x] Independent five-minute half-day and season intervals, solar and lunar cycle, weather and automatic lamps.
- [x] Scheduled neighbours, grocery contract, storm repair, reputation and farm-input discounts.
- [x] Six crops with soil preparation, moisture, seasons, harvesting, sale and optional tractor work.
- [x] Basic livestock, dog adoption, fishing, discoveries and four-wheel drifting.
- [x] Financial history, garage, inventory, journal, development metrics and Future Lens.
- [x] Version 2 save migration and production build with relative asset paths.

## Architecture

| Code | Responsibility |
| --- | --- |
| `world/Layout.js` | Shared world coordinates, roads, crossings and landmarks |
| `world/Valley.js`, `world/Population.js` | Procedural models, scenery batches, lighting props and local routines |
| `world/WorldMap.js` | Interactive map, minimap and waypoint controls |
| `systems/CollisionSystem.js`, `systems/NavigationSystem.js` | Broad-phase grid, footprints, movement and collision-aware A* |
| `systems/CommunitySystem.js`, `systems/VehicleSystem.js` | Activities, agriculture, transactions, reputation and fleet |
| `systems/RippleEngine.js`, `systems/SeasonSystem.js` | World clock, seasonal clock, weather, simulation, end states and forecasting |
| `systems/MissionSystem.js`, `systems/SaveSystem.js` | Campaign interactions and versioned persistence |
| `systems/AudioSystem.js`, `main.js` | Sound synthesis, controls, gameplay loop and browser panels |

## Verification

All 11 Node tests passed. The Node suite covers the original campaign and endings, cloned forecasts, weather, collision math, bridge routing, independent clocks, earnings, seasonal crop growth and migration. The Chromium suite passed with zero console errors. It checks the map with a real click, keyboard movement, motorcycle operation, house and river barriers, the restored road bridge, drift scoring, shop rental, grocery delivery, farming UI, play to the ending through positioned checkpoints, pause, restart and save persistence. Harvest readiness is injected for the browser harvest interaction and covered by elapsed simulation in the system suite. Tests do not simulate a continuous manual campaign.

Renderer timing comes from the Chromium software-rendering session at a 1000×650 viewport. It measures requestAnimationFrame intervals, including software graphics and browser scheduling. The 3.5-second Low preset sample averaged **8.2 FPS**, with a median interval of **133.4 ms** and a 95th-percentile interval of **166.7 ms**. These are SwiftShader software-rendering measurements. Graphics presets trade render resolution and shadow quality for performance.
