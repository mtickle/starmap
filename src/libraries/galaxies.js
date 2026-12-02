// libraries/galaxies.js

function getMacroHash(x, y, salt = 1) {
  let n = Math.sin(x * 14.15926 + y * 68.321 + salt) * 43758.5453;
  return n - Math.floor(n);
}

const GALAXY_ARCHETYPES = [
  {
    type: "Spiral",
    stability: "Stable",
    description: "Standard arms, heavy trade traffic, well-mapped.",
  },
  {
    type: "Barred Spiral",
    stability: "Active",
    description: "Dense galactic core with volatile star-formation rings.",
  },
  {
    type: "Elliptical",
    stability: "Ancient",
    description:
      "Older stellar populations, heavy metal content, quiet sectors.",
  },
  {
    type: "Irregular",
    chaotic: true,
    description: "Tidal disruption zones, frequent gravitational turbulence.",
  },
  {
    type: "Rogue Intergalactic",
    anomaly: true,
    description:
      "Drifting alone in the dark void. Zero stars, high radiation, ancient derelicts.",
  },
];

const MACRO_ANOMALIES = [
  {
    name: "Supermassive Singularity",
    type: "Black Hole",
    hazard: "Extreme Gravity Well",
    color: "#f43f5e",
  },
  {
    name: "The Great Attractor",
    type: "Gravitational Anomaly",
    hazard: "Space-Time Distortion",
    color: "#8b5cf6",
  },
  {
    name: "Primordial Quasar",
    type: "Active Galactic Nucleus",
    hazard: "High-Energy Radiation Flare",
    color: "#38bdf8",
  },
];

export function getGalaxyClusterForCoordinates(cx, cy) {
  const existenceRoll = getMacroHash(cx, cy, 1337);
  if (existenceRoll > 0.4) return null; // Sparse distribution of clusters across the deep void

  const typeRoll = getMacroHash(cx, cy, 202);
  const isRogue = getMacroHash(cx, cy, 303) < 0.12; // 12% chance for a rogue, unanchored galaxy

  const archetype = isRogue
    ? GALAXY_ARCHETYPES[4]
    : GALAXY_ARCHETYPES[Math.floor(typeRoll * (GALAXY_ARCHETYPES.length - 1))];

  // Check for macro anomalies lurking in the cluster
  const hasAnomaly = getMacroHash(cx, cy, 555) < 0.25;
  const anomaly = hasAnomaly
    ? MACRO_ANOMALIES[
        Math.floor(getMacroHash(cx, cy, 666) * MACRO_ANOMALIES.length)
      ]
    : null;

  return {
    id: `galaxy_${cx}_${cy}`,
    name: isRogue
      ? `Rogue Void-Drifter [${cx},${cy}]`
      : `Sector Prime-${Math.abs(cx * 7) + Math.abs(cy * 13)}`,
    archetype: archetype.type,
    description: archetype.description,
    isRogue,
    anomaly,
    coordinates: { x: cx, y: cy },
    worldX: cx * 1000,
    worldY: cy * 1000,
    color: isRogue ? "#a855f7" : anomaly ? anomaly.color : "#3b82f6",
  };
}
