# Data sources, OSM tagging and licensing

## 1. Why OpenStreetMap

No commercial provider models cycling infrastructure as richly as OSM: signed route
relations, surface, smoothness, lit, segregation, barriers and mounting/dismounting
requirements are all tagged. The routing thesis of this app is only expressible on OSM
data. The cost is variable coverage — see §5.

## 2. The tags that matter

### Signed cycle route networks — the véloroute layer

Signed routes are **relations** (`type=route`, `route=bicycle`) whose `network` tag sets
the tier. GraphHopper folds relation membership into the `bike_network` encoded value.

| `network` | `bike_network` | Examples |
| --- | --- | --- |
| `icn` | `INTERNATIONAL` | EuroVelo 1 *Atlantic Coast*, EuroVelo 6 *Rivers Route* |
| `ncn` | `NATIONAL` | FR *Véloroutes nationales* / *La Loire à Vélo*, NL LF-routes, UK NCN |
| `rcn` | `REGIONAL` | Regional véloroutes, DE *Radfernwege*, BE/NL node networks |
| `lcn` | `LOCAL` | Municipal networks |

The relation's `name`/`ref` (e.g. `EuroVelo 6`, `V43`) is what the app shows in
`RouteStats.namedRoutes`. GraphHopper does not surface relation names through
`bike_network`, so the API derives them from a separately built lookup — see Phase 1,
task "named-route index".

### Physical infrastructure

| Tagging | Meaning | Treatment |
| --- | --- | --- |
| `highway=cycleway` | Dedicated cycle track/path (*voie verte*, *piste cyclable*) | Top preference |
| `highway=path` + `bicycle=designated` | Designated shared path | High, gated on `surface` |
| `cycleway=track` / `cycleway:left|right=track` | Segregated track alongside a road | High |
| `cycleway=lane` / `:lane` | Painted lane | Medium |
| `cycleway=shared_lane`, `sharrow` | Marking only, no protection | Low — not "infrastructure" for the ratio |
| `bicycle_road=yes`, `highway=living_street` | Cycle street / low-speed zone | High |
| `highway=track` + `tracktype=grade1..5` | Farm/forest track | `gravel` profile only |
| `bicycle=no` / `access=private` | Prohibited | Excluded |
| `bicycle=dismount`, `highway=steps` | Must walk | Heavy penalty; `Instruction.dismount = true` |

### Ride quality modifiers

`surface`, `smoothness`, `lit`, `incline`, `mtb:scale`, `width`, `segregated`, `oneway:bicycle`,
`barrier=cycle_barrier` (chicanes — a real problem for trailers and cargo bikes; penalised in
`quiet` and `velo_first`).

**Note:** `bikeInfraRatio` counts cycleways, designated paths, tracks, lanes, cycle streets and
any edge on a signed network. It deliberately **excludes** `shared_lane`/sharrows: painted
chevrons in a traffic lane are not infrastructure, and counting them would make the app's
headline number dishonest.

## 3. Services

| Purpose | Service | Licence | Production posture |
| --- | --- | --- | --- |
| Base data | Geofabrik OSM extracts | ODbL 1.0 | Downloaded nightly/weekly into the routing build |
| Routing | GraphHopper (self-hosted) | Apache 2.0 | Self-hosted, per-region |
| Elevation | SRTM v3 / Skadi tiles via GraphHopper | Public domain (USGS) | Cached on the routing host |
| Geocoding | Photon | Apache 2.0 (data ODbL) | **Self-host before public launch**; the public komoot instance is dev-only |
| Geocoding fallback | Nominatim | ODbL | Strict 1 req/s, absolute fallback only |
| Tiles | Planetiler → PMTiles, built from the same extracts as the routing graph | ODbL | Self-hosted in every environment; rebuilt weekly |

**The tile rule.** No public tile endpoint is used at any stage, in any environment. CyclOSM
serves excellent cycling cartography, but from OSM France infrastructure under the OSMF
fair-use policy, which app-scale traffic would breach — we would be blocked without notice,
and rightly. Rather than police a dev-only exception, we build our own tiles from the first
development archive onward; the cartography CyclOSM demonstrates is reimplemented in our own
MapLibre styles. See [adr/0006-tiles.md](adr/0006-tiles.md).

## 4. Licensing and attribution — compliance checklist

OSM data is **ODbL 1.0**; using it in a Produced Work obliges attribution and, if we
publicly distribute a derived database, sharing that database alike.

Blocking requirements for release (verified in Phase 10):

- [ ] `© OpenStreetMap contributors` visible on any screen showing the map — either
      persistently in a corner or via an always-reachable ⓘ affordance one tap away.
- [ ] The same credit in an in-app "Data sources & licences" screen, with links to
      `openstreetmap.org/copyright` and the ODbL text.
- [ ] Elevation credited to NASA/USGS SRTM.
- [ ] Third-party OSS licences bundled in the app (generated, not hand-written).
- [ ] Exported GPX carries an ODbL attribution comment in its metadata.
- [ ] App store descriptions carry the OSM credit.
- [ ] Routing/tile derivatives we publish (PMTiles, GraphHopper graph caches) are either
      kept private or published with ODbL notice — decided in Phase 10.

We do **not** publish a derived database in v1; the graph and tiles stay internal, which
keeps the share-alike obligation dormant while the attribution obligation still applies.

## 5. Coverage reality

Cycling infrastructure tagging quality varies enormously. Rough tiers from field
experience with OSM:

| Tier | Regions | Consequence |
| --- | --- | --- |
| Excellent | NL, BE, DK, DE, FR, CH, AT | `velo_first` behaves as designed |
| Good | UK, IT, ES, PL, CZ, Nordics, urban US/CA | Good in cities, thinner between them |
| Patchy | Most of the rest | Network preference has little to bite on |

v1.0 ships France, Benelux, Germany, Switzerland and Austria — the *véloroute* heartland,
where the product thesis is strongest and the extracts are a manageable size. Phase 1's
region config makes adding a country a config change plus an import run, and the app
surfaces coverage honestly rather than silently producing bad routes outside it.
