# Architecture Decision Records

Short records of the decisions that constrain everything downstream. Format: context,
decision, consequences, alternatives rejected. If a phase needs to overturn one, write a
superseding ADR in the same PR rather than quietly diverging.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-expo-react-native.md) | Expo (SDK 57) with a custom dev client | Accepted |
| [0002](0002-maplibre.md) | MapLibre React Native for map rendering | Accepted |
| [0003](0003-graphhopper.md) | Self-hosted GraphHopper as the routing engine | Accepted |
| [0004](0004-postgis-drizzle.md) | PostgreSQL + PostGIS with Drizzle ORM | Accepted |
| [0005](0005-geocoding.md) | Photon for geocoding, proxied through our API | Accepted |
| [0006](0006-tiles.md) | Self-hosted PMTiles vector tiles for production | Accepted |
| [0007](0007-auth-identities.md) | Multi-identity accounts with linkable sign-in methods | Accepted |
| [0008](0008-staged-hosting.md) | Staged hosting: one server now, AWS when revenue justifies | Accepted |
