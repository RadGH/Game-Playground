// Eugene Drive — the mapped area and the local frame (shared by fetch.mjs, bake.mjs and the tests).
// Local metres: x east, z SOUTH (north is −z), y up; the origin is 5th Ave & Pearl St.
export const AREA = { south: 43.985, west: -123.375, north: 44.108, east: -123.015 };
export const ORIGIN = { lat: 44.05432, lon: -123.08969 };   // 5th Ave & Pearl St (the shared road vertex in the map data)
export const TERRAIN_ZOOM = 14;
export const R_EARTH = 6378137;
const D2R = Math.PI / 180;
export const M_LAT = R_EARTH * D2R;                          // metres per degree of latitude (spherical, fine at this size)
export const M_LON = R_EARTH * D2R * Math.cos(ORIGIN.lat * D2R);
export const toLocal = (lat, lon) => [(lon - ORIGIN.lon) * M_LON, -(lat - ORIGIN.lat) * M_LAT];
export const toLatLon = (x, z) => [ORIGIN.lat - z / M_LAT, ORIGIN.lon + x / M_LON];
