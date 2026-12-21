# SkiSim · Whistler Blackcomb

[Full-frame analysis](VISION.md) covers 617 recordings and 10,176,824 frames. Open **Ride settings → Run footage** for feature timestamps and the earlier preview checks. All source media stays local.

A browser-based WebGL 2 simulator for two mountains in British Columbia. The app starts in Auto on Peak to Creek Lower. Open the trail name to select another run, the Mountain Star approach or a lift. Select the speaker to start audio. Click the circular map for seasonal satellite views.

## Plan a route

Open the trail name, choose **Plan a route**, and select runs in any order. Search and filter across both mountains. Choose **Map route** for a numbered satellite preview with connectors, lift rides and any gaps. Try Peak to Creek Lower and Upper in reverse order. **Ski route** starts at the upper section and continues downhill. Open the itinerary during playback to skip a leg, edit the selection or end the trip.

The planner uses directed trail sections, close junctions, terrain heights and lift terminals. Peak 2 Peak works in both directions. It combines overlapping sections of the same run, favors downhill links and penalizes repeated connections. It optimizes the initial order for up to 11 distinct descents and uses cheapest insertion for larger selections. It then recalculates connections with a penalty for travel over already used sections. The final route can still repeat terrain. Short walks and joins are instantaneous. A disconnected start requires a separate move or skip. These inferred connections are for simulation only and do not account for trail closures or current conditions.

**Ride settings → Other riders** switches between mixed traffic, skiers, snowboarders and an empty slope. Close riders have articulated limbs, helmets, goggles, gear and separate skiing and snowboarding motions. Distant riders use simpler models to preserve frame rate.

Both skiers and snowboarders have novice, intermediate, advanced and pro profiles. Green runs favor learners, blues favor intermediates, and black and double-black terrain attracts stronger riders. Parks have a separate mix. The proportions are simulation choices. Beginners brake more through turns, spread their arms for balance and use a snowplow or a board sideslip. More skilled riders link faster turns, lean further and react earlier when passing. Narrow terrain slows everyone. The mix is repeatable for each run and independent of the player's Auto pace.

## Detail and source limits

Each of the 864 mapped building façades gets a separate texture tile, batched into one atlas. Ten named buildings have custom finish and window settings. The other finishes are inferred from location, type and a deterministic variation per footprint. These are simulated materials. The 39 Mountain Star townhouse sections use a separate material that varies wood grain and room lighting by placement. Conifer crowns have six shapes, different snow loads and elevation-dependent distribution. Leafless trees use two branching structures with simpler versions in the distance.

The closest terrain mesh uses 25 cm spacing on desktop and about 33 cm on mobile, increasing to 50 cm, 1 m and then coarser spacings farther away. These are rendering intervals. The 1 m Squamish HRDEM now also covers the western valley around Creekside where returns exist. Western heights are stored as decimetre offsets to the regional terrain, with a blended overlap. The alpine runs still use the regional elevation model with local snow and terrain detail.

### Scan credits

- [Full body scan](https://www.artec3d.com/3d-models/full-body-scan) by [Artec Group Inc.](https://www.artec3d.com/). The downloaded PLY archive includes the [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) license. The scan was aligned to the floor, separated into body regions and retopologized by sampling cross sections. Torso and leg shapes were fitted to animated winter garments. Face geometry was simplified and its texture sampled into vertex colors.
- [Lee Perry-Smith head](https://github.com/keijiro/InfiniteScan) by Lee Perry-Smith of Infinite-Realities, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The [Three.js model and color map](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/LeePerrySmith) were trimmed, recolored from texture samples, simplified and fitted under the helmet and goggles.
- Both adaptations are in `public/rider-scan.bin`. The two face meshes share a pool of articulated close-up riders. Arms, helmets, packs, boots and equipment are modeled separately. Distant figures remain low detail. No scan represents an actual person identified on the mountain.

## Snow, movement and weather

Try **Ride settings → Snow surface → Hard ice**, then repeat the same descent in **Deep powder**. Ice reduces braking and edge hold. In Natural mode, the same patch pattern controls highlights and traction. Ski loading changes flex, lean and the grooves in the snow. Convex rolls can briefly lift the skis, and landings compress the legs. The snow deformation is local to the rendering mesh. Ski physics uses the underlying terrain and surface type.

Press **C** to watch pole plants, weight shifts and spray. **Mountain cycle** blends clear sky, warm light, cloud and flurries over three simulated minutes. Wind varies with elevation and weather. Lift wheel sounds follow modelled tower positions, including in reverse.

Seven estimated lines now follow paths constrained by mapped bowl boundaries, with costs for uphill travel, steep pitches, boundary proximity and dark satellite pixels. They cover Brownlie Basin, Secret Bowl, Showcase Bowl, Jersey Cream Bowl, Sapphire Bowl, Harmony Horseshoes and North Flute Bowl. These paths are simulation choices within skiable areas. The 5 m routing grid does not increase the resolution of the 10 m source imagery. Cliff fractures, window interiors and lodge signs are illustrative.

## Compare the terrain

Open **Ride settings → Run footage** for estimated widths, pitch and links to the sampled terrain views. The [individual review](CORRIDORS.md) lists all 297 routes, including routes with no matching footage. [Geography notes](GEOGRAPHY.md) explain how the model uses trail elevations, satellite imagery, mapped boundaries and footage.

## Play

| Control | Action |
| --- | --- |
| Arrow keys | Take control, steer, tuck or brake |
| A | Switch between manual and Auto. Rejoining snaps to the nearest point on the selected route. |
| C / M | Change camera / toggle sound |
| Space / R | Pause / restart |
| Drag | Look around. On a lift, use the arrows as well. Double-click to centre. |
| Progress bar | Jump to a location on the route |
| Settings | Adjust visibility, snow, Auto pace, playback rate or mobile mode |

Mobile mode uses touch controls, a smaller forest draw radius and a lower pixel ratio. After a fall the skier returns to a recent route checkpoint. Finishing offers nearby rides or runs. Transfers between selections are instant.

## Development and deployment

Use Node 22.12+ or Node 24. Run `npm ci` and `npm run dev`. The project uses Three.js and Vite. The app has no API tokens, database or runtime dependency on external terrain servers.

- `npm run build` creates the static site in `dist`. Import this repository into Vercel with the included Vite configuration.
- `npm run offline` creates a standalone SkiSim.html with all game assets embedded.
- `npx playwright install chromium` then `npm test` checks route geometry, lift clearance, desktop navigation, ski-out transitions, ride selection and emulated touch controls. Set CHROME_CHANNEL to chrome to use an installed Google Chrome.

## Coverage and accuracy

The [resort trail status list](https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx) was captured on 20 December 2026. The 296 rows give 295 distinct mountain/name combinations after collapsing a duplicated North Flute Bowl. The picker also offers a combined Peak to Creek and two Mountain Star access lines, for 298 choices plus 26 lift lines. The [winter map](https://www.whistlerblackcomb.com/the-mountain/about-the-mountain/trail-maps.aspx) provides additional context. This is a simulation with no live opening, avalanche, grooming or closure information. Do not use it for navigation.

- 209 routes use mapped lines, including joined segments and name matches. A line may only cover part of a published run.
- 58 estimated routes include split sections, paths inferred from mapped ski areas, and the Mountain Star access route.
- 30 entries use clearly labelled nearby substitutes where a reliable centreline was unavailable. These are stand-ins and need further mapping. Parks include illustrative snow ramps. The layout and dimensions are not surveyed.
- The audit in [public/audit.json](public/audit.json) samples each route about every five metres. It tests for bright snow in January or April within roughly five metres of the line, using an August image to help interpret shadows. Review intervals mark groups of four or more consecutive misses. Snow under a line cannot establish that it follows a specific trail. The imagery cannot resolve individual trees or narrow connectors reliably.
- Terrain follows a resampled elevation model. Trail widths, grooming, trees, roofs, facades, signs, tower locations, cabin shapes and cable heights are approximations. Village buildings use mapped footprints with a mixture of LiDAR fits and estimated heights. Auto aims at successive turn points and steers with the same edge and braking model as manual. It also corrects drift at the trail boundary and assists on flat or reversed grades. The model separates ski direction from travel, builds edge pressure over time and varies grip with terrain curvature. Hard turns can skid, and prolonged overload can cause a fall. Physics, crashes and recovery are simplified. Sound is synthesized with Web Audio.
- The local coordinate system is centred on 50.085° N, 122.943° W. X increases east and Z south, in metres. The central elevation raster spans 16 km and the horizon raster spans 60 km. Both store unsigned little-endian decimetres. Route metadata and points live in public/runs.json. The current build is configured for this resort.

## Visual model and field checks

The [visual sampling log](SAMPLES.md) lists six timeline preview frames for each of 597 recordings and seven additional playback checks. The remaining eight of the original 612 had already been checked in playback. Six mismatches were removed from the in-app list. **Ride settings → Run footage** shows the sample times, observation and source for each retained link.

All 297 routes now have terrain settings. The [route table](TERRAIN.md) lists surface classes and line quality. The [geography notes](GEOGRAPHY.md) describe the 10-metre corridor samples, 40-metre pace profiles, 689 fitted roofs, 39 townhome sections and limits on alpine cliff geometry.

See [field notes](REFERENCES.md) for timestamped video observations and the reference index. Open **Ride settings → Run footage** to compare a run with candidate videos online. All simulation assets work offline.

Desktop sunlight uses short height-field rays against terrain and estimated rooftops. This is a single shadow calculation, with separate projected tree and skier shadows and approximate sky reflections. Mobile omits the height rays. There is no general-purpose path tracing. Up to 65,000 track samples persist per descent and are redrawn in a moving 24 m square. Other skiers use moving collision circles with relative-motion checks. Hitting one knocks both skiers down for about two seconds. Turn off Other skiers in Ride settings to ski alone.

## Collisions and recovery

Both Auto and manual check the whole movement step against indexed building footprints, townhouse porches, trees, lift towers, signposts, modelled rails, boulders and rock banks. Auto plans a clearance line beside fixed hazards. Yellow Brick Road starts on clear ground a few metres past a building on its source line. The chase camera shortens its follow distance near obstacles. Solid impacts stop the player at contact. Rider impacts and loss of balance allow a short slide checked against solid obstacles before recovery at a route checkpoint. Lift rides are exempt.

Contact uses horizontal body radii and ground footprints. Skis and poles do not snag independently. Overhangs, jumps over obstacles, skier-to-skier momentum transfer and articulated ragdoll dynamics are not modelled. Simulated skiers and snowboarders make small passing adjustments and can knock each other down. They follow scripted lines and can disappear when a path is obstructed.

See the [Mountain Star video review](MOUNTAIN-STAR.md) for both directions. Select **Mountain Star · Ski-in** for the estimated return from Lower Cruiser. At the townhouses choose **Mountain Star** to continue outbound. The Mountain Star approach follows the driveway to Painted Cliff turnaround. The walking line crosses the pavement to the green Mountain Access arrow on the right-hand timber fence and continues to the hydrant before skiing to Lower Merlin’s. See the [driveway lights and crossing](https://www.youtube.com/watch?v=G3DauznGXa4&t=387s), [arrow and hydrant](https://www.youtube.com/watch?v=G3DauznGXa4&t=470s) and [second entrance view](https://www.youtube.com/watch?v=HBIdKSzf-Vk&t=11s). The turnaround stop uses its mapped position. The walking line, ski transition, sign artwork, shelter, portico, snowbanks and rail lengths are estimates. The homes use repeated variants on mapped plots. Architectural references informed the Roundhouse and Rendezvous entrances, the two PEAK 2 PEAK halls, and Horstman Hut. Buildings outside this group use a mixture of fitted and estimated geometry with individually generated materials.

The Magic Castle arch and Tree Fort walkway are representative structures beside estimated routes. Rock walls on Pakalolo, Quasar, Saudan Couloir, Lakeside Bowl, The Saddle, Secret Bowl and Sunset Boulevard are procedural. On traverses the model flattens part of the cross-slope around the mapped line. Snow pockets use the terrain shading channel and a procedural wind pattern. They do not predict current snow conditions.

## Data and references

- [Rock Face 03](https://polyhaven.com/a/rock_face_03) diffuse material from Poly Haven, CC0. The conifer and branch atlases are original generated textures. No YouTube frames are included in the application.

- Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). Natural Resources Canada [BC Squamish 2016 HRDEM](https://datacube.services.geo.ca/api/collections/hrdem-lidar/items/BC-Squamish_2016-1m) terrain and surface data provide local ground corrections and canopy estimates at Mountain Star, Whistler Village and Creekside. These are partial, historical patches. The wider area uses Mapzen.

- Map features and geographic database © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Includes runs and lifts via [OpenSkiMap](https://openskimap.org/) and roads, paths and building footprints from the OSM map API. The derived data are provided in public/.
- [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) accessed 20 December 2026. See [source attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) including Natural Resources Canada and USGS. Elevation tiles are resampled and blended.
- Contains modified Copernicus Sentinel data 2025–2026, Sentinel-2 L2A tiles 10UDA and 10UEA, acquired 22 August 2025, 17 January 2026 and 9 April 2026 via [Earth Search](https://earth-search.aws.element84.com/) and the Sentinel COGs public archive. True-colour images were cropped, reprojected and compressed.
- Snow material channels derived from [Snow 01](https://polyhaven.com/a/snow_01), [Snow 02](https://polyhaven.com/a/snow_02) and [Snow Field Aerial](https://polyhaven.com/a/snow_field_aerial) by Poly Haven, CC0. The red and green channels contain normal components and blue stores diffuse intensity.
- Visual references include the [Mountain Star site plan and photographs](https://whistlerskiinskiout.com/location-townhomes/mountainstar/), [Painted Cliff](https://whistlerskiinskiout.com/location-townhomes/painted-cliff/), [Lift Blog](https://liftblog.com/whistler-blackcomb-bc/) and [Tourism Whistler's trail guides](https://www.whistler.com/blog/post/whistler-green-ski-runs/). Reference photographs are not packaged in the app.
- [Three.js license](public/THREE-LICENSE.txt). Unofficial simulation, unaffiliated with the resort.

