// libraries/asteroids.js

function getCoordinateHash(x, y, salt = 1) {
  let n = Math.sin(x * 12.9898 + y * 78.233 + salt) * 43758.5453123;
  return n - Math.floor(n);
}

const BELT_PREFIXES = [
  "Acheron",
  "Vexth",
  "Kallisto",
  "Orion",
  "Tethys",
  "Nereid",
  "Solion",
  "Hesperus",
  "Sisyphus's Folly",
  "Kessler's Nightmare",
  "Widow's Peak",
  "Fool's Errand",
  "Pyrite's Spine",
  "Drifter's Remorse",
  "Gorgon's Grin",
  "Hollow Point",
  "Rust Bucket",
  "Bounty's Wake",
  "Charon's Tooth",
  "Hades' Scrapheap",
  "Stingray's Tail",
  "Leviathan's Rib",
  "Voidwalker's Folly",
  "Tears of Orion",
  "Broken Compass",
  "Specter's Drift",
  "Borealis Shard",
  "Cinder's Edge",
];

const BELT_TYPES = [
  {
    type: "Ice-Rich",
    yield: "Hydrogen, Water Ice, and ancient frozen vending machine snacks",
    color: "#38bdf8",
    density: "Sparse",
  },
  {
    type: "Silicate",
    yield: "Quartz, Silicon, and aggressive abrasive dust that ruins suits",
    color: "#94a3b8",
    density: "Moderate",
  },
  {
    type: "Ore-Rich",
    yield: "Iron, Titanium, Platinum, and heavy things that bend cargo cranes",
    color: "#f59e0b",
    density: "Dense",
  },
  {
    type: "Volatile Dust",
    yield: "Rare Isotopes, Noble Gases, and spicy nebulous vapors",
    color: "#ec4899",
    density: "Hazardous Cloud",
  },
  {
    type: "Metallic Scrap",
    yield:
      "Unidentified orbital debris, rusted hulls, and lost satellite parts",
    color: "#a855f7",
    density: "Cluttered",
  },
  {
    type: "Carbonaceous",
    yield: "Complex hydrocarbons, primordial sludge, and cosmic soot",
    color: "#10b981",
    density: "Compact",
  },
];

export function getAsteroidBeltsInViewport(minX, maxX, minY, maxY) {
  const belts = [];

  // Spaced out so they remain rare, special landmarks across the void
  const STEP = 280;
  const startX = Math.floor(minX / STEP) * STEP;
  const endX = Math.ceil(maxX / STEP) * STEP;
  const startY = Math.floor(minY / STEP) * STEP;
  const endY = Math.ceil(maxY / STEP) * STEP;

  for (let wx = startX; wx <= endX; wx += STEP) {
    for (let wy = startY; wy <= endY; wy += STEP) {
      const existenceRoll = getCoordinateHash(wx, wy, 777);

      // ~3.5% chance per region
      if (existenceRoll > 0.035) continue;

      // Random offset so they never look like a grid
      const offsetX = (getCoordinateHash(wx, wy, 888) - 0.5) * 220;
      const offsetY = (getCoordinateHash(wx, wy, 999) - 0.5) * 220;
      const worldX = wx + offsetX;
      const worldY = wy + offsetY;

      const nameRoll = getCoordinateHash(worldX, worldY, 101);
      const typeRoll = getCoordinateHash(worldX, worldY, 202);
      const sizeRoll = getCoordinateHash(worldX, worldY, 303);

      const prefix = BELT_PREFIXES[Math.floor(nameRoll * BELT_PREFIXES.length)];
      const suffixNum = Math.floor(
        getCoordinateHash(worldX, worldY, 404) * 899 + 100
      );
      const beltType = BELT_TYPES[Math.floor(typeRoll * BELT_TYPES.length)];

      belts.push({
        id: `belt_${Math.round(worldX)}_${Math.round(worldY)}`,
        name: `${prefix} ${suffixNum}`,
        coordinates: {
          x: Math.round(worldX / 100),
          y: Math.round(worldY / 100),
        },
        classification: beltType.type,
        primaryYield: beltType.yield,
        density: beltType.density,
        color: beltType.color,
        asteroidCount: Math.floor(sizeRoll * 700 + 100),
        hazardRating:
          Math.floor(getCoordinateHash(worldX, worldY, 505) * 5) + 1,
        worldX,
        worldY,
      });
    }
  }
  return belts;
}
