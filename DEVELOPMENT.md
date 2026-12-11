# Terra Zero 3.0

## Implemented

- [x] Clothed, skinned resident GLB with runtime joint posing and speed-driven gait.
- [x] Motorcycle GLB with steering, turning lean, audible ignition, lights, rolling wheels and kickstand.
- [x] Timed side approach, mount and dismount. Hand, seat and peg targets follow the chassis. Cars and tractors have seated, visible drivers.
- [x] Physical pickup, carrying, tool use and cargo transfers, with surface and impact sounds.
- [x] Individual tractor-worked strips, seed inventory and hopper, crop watering, harvest and market sale.
- [x] Raised terrain tiles, connected surface-textured roads, bridge ramps and an expanded valley.
- [x] Independent active-time clocks, weather effects, wet roads, spray, winter cover and light on the ground below street lamps.
- [x] 49 scheduled residents with a graphics-dependent local rendering budget, recognizable shop services and searchable GPS.
- [x] Additional animals and an animated glTF fox, home door and interior, benches, and a recoverable market-parcel encounter.
- [x] Existing campaign, economy, Ripple Engine, Future Lens, endings and save migration.

## Code and assets

- `world/CharacterRig.js`, `systems/PoseMath.js`, and `world/Motorcycle.js` share the inverse-kinematics targets between the character rig and articulated vehicle.
- `systems/GameplayClock.js` measures active elapsed time at frame, pause and visibility boundaries. Weather and shop schedules read the saved world clock, while the season is tracked separately.
- `systems/FieldSystem.js` resolves soil contacts against field cells under the tractor’s implement. The world consumes those cells to display cultivation, growth and harvest state.
- `world/Population.js` assigns daily work, home and shelter goals and shares navigation and collision with the player.
- `scripts/assets` contains the local asset generators. The resident builder takes the CC0 MakeHuman `makehuman/data/3dobjs/base.obj`, `makehuman/data/rigs/default.mhskel` and `makehuman/data/rigs/default_weights.mhw` from the revision pinned in the [asset credits](public/asset-credits.txt). The browser uses the committed GLBs and textures.

## Verification

Run `npm test` for campaign and migration coverage, field contacts, pose math, timing, collision and navigation. `npm run test:browser` drives the campaign through positioned checkpoints. `npm run test:immersion` tests the animated vehicle contacts, recorded farming, weather, and UI using browser input. Positioned checkpoints isolate the interaction under test. They leave interactive controls and animation active.

The 17 Node tests passed, as did the Chromium campaign regression and immersion suite. The immersion suite captured gameplay at the motorcycle, tractor and commercial district. The campaign suite exercised movement and vehicle collisions, vehicle entry and exit, the eight projects, the ending and forecasts.

Five-second Chromium samples at 1000 × 650 on Low with SwiftShader averaged **5.3 FPS** at the house and **6.0 FPS** at the market. Median frame intervals were **183.4 ms** and **166.6 ms**, respectively. Both samples had a 95th-percentile interval of **233.3 ms**. These measurements are from software rendering.

The optional `rig-qa` query parameter exposes a read-only frame sample for verification. Hand error measures the distance from each palm target to its grip. Foot error measures ankle targets against their peg or pedal position. The stationary bike deliberately plants one foot.

## Known limitations

- Country life uses stylized assets and arcade handling. The motorcycle, the human rig and the fox are GLBs. Other vehicles and most animals use original procedural meshes. Residents share a base rig with material and scale variants.
- Schedules cover work, errands, local movement, home and rain shelter. Most stores use exterior interaction points. Only the home has a furnished interior.
- The tractor changes strips in one assigned allotment and uses simplified attachments. Trailer articulation, horse riding, regional traffic and persistent tyre tracks are outside the release.
- The market incident is a short scripted encounter with a peaceful option. It uses compact combat and chase rules.
- A continuous manual campaign and ordinary laptop hardware testing remain open. Software-rendered performance is recorded separately from hardware targets.
