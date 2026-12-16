// House Kit review page: Day / Dusk / Night (tools overhaul T5). Pure data: the page sets its sky, fill light, sun and
// the kit's night uniform (setNight: windows light up by each house's own schedule) from one row.
//   sky: background + haze colour · hemi: [sky colour, ground colour, strength] · sun: [colour, strength]
//   sunDir: where the sun sits per metre of the view's radius (day = the old fixed spot) · night / hour: setNight(material, night, hour)
export const LIGHTS = {
  day: { label: 'Day', sky: '#bcd3e2', hemi: ['#e8f0ff', '#6a5a40', 1.15], sun: ['#fff1d6', 2.1], sunDir: [0.7, 1.4, 0.9], night: 0, hour: 12 },
  dusk: { label: 'Dusk', sky: '#d9a184', hemi: ['#ffd0b0', '#4a3a3c', 0.72], sun: ['#ffae6a', 1.55], sunDir: [1.3, 0.42, 0.55], night: 0.55, hour: 19.5 },
  night: { label: 'Night', sky: '#18233a', hemi: ['#7d93c4', '#1c1a22', 0.42], sun: ['#a9bde8', 0.42], sunDir: [-0.6, 1.3, 0.7], night: 1, hour: 20.5 },
};
export const LIGHT_IDS = Object.keys(LIGHTS);
