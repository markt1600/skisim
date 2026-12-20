# Terrain and building geometry

## Buildings

The [2016 Squamish HRDEM survey](https://datacube.services.geo.ca/api/collections/hrdem-lidar/items/BC-Squamish_2016-1m) provides one-metre terrain and surface grids. Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). Building polygons are from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Measurements describe a historical surface. New construction, overhanging trees and footprint offsets remain sources of error.

* 689 of 876 footprints have individually fitted roof meshes, including 62 named structures. The 57,535 triangles interpolate filtered elevation samples. The process rejects sparse measurements and implausible height distributions, clips outliers and uses relative heights to match the ground in the simulation. It cannot recover every dormer, roof edge or storey.
* A separate 39 townhouse sections in 11 building groups along the Mountain Star approach have individual ridge and depth estimates. These are model sections, not a count of legal units. Depth and vertical scale are constrained to keep the route usable.
* Woodrun Lodge, The Aspens, Coast Blackcomb Suites, First Tracks Lodge, The Legends, Greystone Lodge and Glacier Lodge have separate facade treatments. Balcony dimensions, rail materials, colours and window spacing are visual approximations. See [Woodrun exterior references](https://www.whistlerplatinum.com/whistler-vacation-rentals/amenities/ski-in-ski-out) and [earlier photo checks](REFERENCES.md). A footprint mask excludes procedural tree trunks around all buildings.

## Terrain

The [route table](TERRAIN.md) distinguishes mapped lines, estimated paths and substitutes. The original 149 choices without a named preset comprised Mountain Star and 148 other routes. Mountain Star now has its own access class alongside its existing walk and ski-out geometry. The other 148 have [profiles](profiles.js) keyed by mountain and name. This distinguishes the two Expressway trails.

Each record contains a terrain class, width statistic, median longitudinal grade, lateral forest score and interleaved Auto pace and surface relief multipliers in hundredths. The model interpolates the latter two every 40 metres. [The generator](research/profiles.py) uses route shape, elevation, side slopes, vegetation, width, difficulty and explicit run-family rules. These are modelling choices. A substitute still describes its stand-in line. Terrain class does not certify grooming, gradient or trail access.

## Cliffs

The [provincial LiDAR index](https://services6.arcgis.com/ubm4tcTYICKBpist/arcgis/rest/services/LiDAR_BC_S3_Public/FeatureServer) and available HRDEM coverage did not provide usable alpine rock-face scans. The [municipal contour dataset](https://www.arcgis.com/home/item.html?id=651c2b27aa074dada01a55e34c0645c4) could not be retrieved. The alpine model still uses the resampled 10-metre grid from [Mapzen](https://registry.opendata.aws/terrain-tiles/). Grid spacing does not establish underlying source accuracy.

The simulator checks uphill relief on each side of mapped routes every eight metres. It adds exposed banks where a cross-section rises over 9.6 metres in 16 metres for several consecutive samples above 1,550 metres. The faces stop at sharp turns or where the bank recedes. The ground shader projects rock detail onto vertical planes. Small ledges, rock fractures, narrow gates and snow lips remain estimates. Route outcrops use a ground-level collision line along the inner rock face. It approximates the mesh and does not resolve overhangs.

[Pakalolo rock gate](https://www.youtube.com/watch?v=H7yVrSIiB9Y&t=22s), [the entrance from Secret Bowl](https://www.youtube.com/watch?v=kP0yGCcicfA&t=6s) and [Quasar footage](https://www.youtube.com/watch?v=oQbIoz5rSk8&t=206s) support short paired walls. [Lakeside Bowl](https://www.youtube.com/watch?v=wDVbBvAdBSw&t=122s) shows more open terrain. The former long preset wall was removed. Clip time does not establish geographic position.

## Rebuilding

Run the Python research scripts from the repository root. The profile generator uses NumPy, Pillow and SciPy. For roof fitting, also install Shapely and Triangle. Supply ground and surface arrays in the survey directory, named by patch with dtm.npy or dsm.npy appended. Arrays are north-up, one metre per pixel, in the simulator's local x and z coordinates. Star is centred at (-50, -3260) with 1121 pixels per side, Creek at (-3260, -770) with 1041, Village at (-848, -3490) with 1241, and West at (-3450, -1100) with 2041. The arrays and original videos are excluded from the production site.

## The Saddle

The mapped centreline is unchanged. The original 25 m half-width was constant because the broad snowfield offered no tree boundary. The current 10 m samples estimate the groomed corridor, distinct from the total skiable area. Full width falls from 18 m at the approach to 12 m near the roll at 40 m, then grows to 24 m at 170 m and 36 m at 400 m. The model reduces cross-slope at the entrance and adds offset rock shoulders. The open runout remains accessible.

Visual checks include [Andy M at 1:46](https://www.youtube.com/watch?v=whV06wp6D34&t=106s) through 2:26 and [Leigh McClurg at 0:30](https://www.youtube.com/watch?v=wGVIZjwsNIU&t=30s). Snow depth and grooming vary. The widths, bank and outcrop geometry are estimates without survey control.
