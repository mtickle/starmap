// src/utils/asteroidGenerator.js

// Simple fast string/number hash for deterministic PRNG
function getCoordinateHash(x, y, salt = 1) {
  let n = Math.sin(x * 12.9898 + y * 78.233 + salt) * 43758.5453123;
  return n - Math.floor(n);
}

const BELT_PREFIXES = ["Acheron", "Vexth", "Kallisto", "Orion", "Tethys", "Nereid", "Solion", "Hesperus"];
const BELT_TYPES = [
  { type: "Ice-Rich", yield: "Hydrogen / Water Ice", color: "#38bdf8", density: "Sparse" },
  { type: "Silicate", yield: "Quartz / Silicon / Minerals", color: "#94a3b8", density: "Moderate" },
  { type: "Ore-Rich", yield: "Iron / Titanium / Platinum", color: "#f59e0b", density: "Dense" },
  { type: "Volatile Dust", yield: "Rare Isotopes / Gas", color: "#ec4899", density: "Hazardous Cloud" }
];

export function getAsteroidBeltForSector(x, y) {
  // 30% chance for an unpopulated sector to contain an asteroid belt
  const existenceRoll = getCoordinateHash(x, y, 999);
  if (existenceRoll > 0.30) return null;

  const nameRoll = getCoordinateHash(x, y, 101);
  const typeRoll = getCoordinateHash(x, y, 202);
  const sizeRoll = getCoordinateHash(x, y, 303);

  const prefix = BELT_PREFIXES[Math.floor(nameRoll * BELT_PREFIXES.length)];
  const suffixNum = Math.floor(getCoordinateHash(x, y, 404) * 899 + 100);
  const beltType = BELT_TYPES[Math.floor(typeRoll * BELT_TYPES.length)];

  return {
    id: `belt_${x}_${y}`,
    name: `${prefix}-${suffixNum} Belt`,
    coordinates: { x, y },
    classification: beltType.type,
    primaryYield: beltType.yield,
    density: beltType.density,
    color: beltType.color,
    asteroidCount: Math.floor(sizeRoll * 400 + 80),
    hazardRating: Math.floor(getCoordinateHash(x, y, 505) * 5) + 1, // 1 to 5 scale
    scanned: false
  };
}