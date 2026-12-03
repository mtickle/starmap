import StarSystemViewer from "@components/StarSystemViewer";
import { useDeterministicStarField } from "@hooks/useDeterministicStarField.js";
import { useMapHandlers } from "@utils/mouseUtils.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { getAsteroidBeltsInViewport } from "@/libraries/asteroids.js";
import NavigationFooter from "./NavigationFooter.jsx";
import NavigationHeader from "./NavigationHeader.jsx";
import WelcomeModal from "./WelcomeModal.jsx";

const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const getStarTooltip = (star) => {
  if (!star) return null;
  const totalMoons =
    star.fullData?.planets?.reduce(
      (sum, planet) => sum + (planet.moons?.length || 0),
      0
    ) || 0;

  return {
    name: star.name,
    type: star.type,
    color: star.color,
    faction: star.faction?.name || "Uncharted",
    coordinates: star.id,
    planetCount: star.fullData?.planets?.length || 0,
    moonCount: totalMoons,
    stationCount: star.fullData?.stations?.length || 0,
  };
};

// --- MACRO UNIVERSE GENERATOR ---
function getMacroHash(x, y, salt = 1) {
  let n = Math.sin(x * 14.15926 + y * 68.321 + salt) * 43758.5453;
  return n - Math.floor(n);
}

const GALAXY_ARCHETYPES = [
  {
    type: "Spiral",
    color: "#3b82f6",
    description: "Standard arms, heavy trade traffic.",
  },
  {
    type: "Barred Spiral",
    color: "#60a5fa",
    description: "Dense galactic core with active star formation.",
  },
  {
    type: "Elliptical",
    color: "#f59e0b",
    description: "Older stellar populations, heavy metal content.",
  },
  {
    type: "Irregular",
    color: "#ec4899",
    description: "Tidal disruption zones, gravitational turbulence.",
  },
  {
    type: "Rogue Intergalactic",
    color: "#a855f7",
    description: "Drifting alone in the dark void. High salvage risk.",
  },
];

const MACRO_ANOMALIES = [
  { name: "Supermassive Singularity", type: "Black Hole", color: "#f43f5e" },
  {
    name: "The Great Attractor",
    type: "Gravitational Anomaly",
    color: "#8b5cf6",
  },
  {
    name: "Primordial Quasar",
    type: "Active Galactic Nucleus",
    color: "#38bdf8",
  },
];

function getGalaxiesInViewport(minX, maxX, minY, maxY) {
  const galaxies = [];
  const STEP = 600;
  const startX = Math.floor(minX / STEP) * STEP;
  const endX = Math.ceil(maxX / STEP) * STEP;
  const startY = Math.floor(minY / STEP) * STEP;
  const endY = Math.ceil(maxY / STEP) * STEP;

  for (let wx = startX; wx <= endX; wx += STEP) {
    for (let wy = startY; wy <= endY; wy += STEP) {
      const existenceRoll = getMacroHash(wx, wy, 1337);
      if (existenceRoll > 0.5) continue;

      const offsetX = (getMacroHash(wx, wy, 888) - 0.5) * 350;
      const offsetY = (getMacroHash(wx, wy, 999) - 0.5) * 350;
      const worldX = wx + offsetX;
      const worldY = wy + offsetY;
      const seed = Math.abs(Math.round(worldX * 31 + worldY * 73)) + 1;

      const isRogue = getMacroHash(worldX, worldY, 303) < 0.15;
      const archetypeIdx = Math.floor(
        getMacroHash(worldX, worldY, 202) *
          (GALAXY_ARCHETYPES.length - (isRogue ? 0 : 1))
      );
      const archetype = isRogue
        ? GALAXY_ARCHETYPES[4]
        : GALAXY_ARCHETYPES[archetypeIdx];

      const hasAnomaly = getMacroHash(worldX, worldY, 555) < 0.22;
      const anomaly = hasAnomaly
        ? MACRO_ANOMALIES[
            Math.floor(
              getMacroHash(worldX, worldY, 666) * MACRO_ANOMALIES.length
            )
          ]
        : null;

      const nameNum = Math.floor(
        getMacroHash(worldX, worldY, 404) * 8999 + 1000
      );
      const name = isRogue
        ? `Rogue-Drifter [${Math.round(worldX)},${Math.round(worldY)}]`
        : `Cluster-${nameNum} ${archetype.type}`;

      galaxies.push({
        id: `galaxy_${Math.round(worldX)}_${Math.round(worldY)}`,
        name,
        seed,
        archetype: anomaly ? anomaly.type : archetype.type,
        description: anomaly
          ? `Hazard: ${anomaly.name}`
          : archetype.description,
        color: anomaly ? anomaly.color : archetype.color,
        isRogue,
        anomaly,
        worldX,
        worldY,
        radius: isRogue ? 16 : 24,
      });
    }
  }
  return galaxies;
}

const StarMap = () => {
  // --- STATE MANAGEMENT ---
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [scale, setScale] = useState(1);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // --- GALAXY & ANOMALY DATA ---
  const [viewMode, setViewMode] = useState("SECTOR"); // 'SECTOR' or 'UNIVERSE'
  const [currentGalaxy, setCurrentGalaxy] = useState({
    id: "galaxy_home",
    seed: 42,
    name: "Coreward Spiral Prime",
    worldX: 0,
    worldY: 0,
    color: "#3b82f6",
    archetype: "Spiral",
  });
  const [isWarping, setIsWarping] = useState(false);
  const [warpProgress, setWarpProgress] = useState(0);
  const [targetGalaxy, setTargetGalaxy] = useState(null);

  // --- FILTER STATE ---
  const [filters, setFilters] = useState({
    starClass: [],
    faction: [],
    hasCiv: false,
    hasBiosphere: false,
    hasRare: false,
  });

  const handleResetFilters = () => {
    setFilters({
      starClass: [],
      faction: [],
      hasCiv: false,
      hasBiosphere: false,
      hasRare: false,
    });
  };

  const rawStars = useDeterministicStarField({
    offsetX,
    offsetY,
    canvasWidth: canvasSize.width,
    canvasHeight: canvasSize.height,
    scale,
    galaxySeed: currentGalaxy.seed, // Pass galaxy seed to isolate star generation per galaxy
  });

  // --- FILTER PREDICATE LOGIC ---
  const stars = rawStars.filter((star) => {
    const fullData = star.fullData || {};
    const planets = fullData.planets || [];

    if (
      filters.starClass.length > 0 &&
      !filters.starClass.includes(star.type)
    ) {
      return false;
    }

    const starFactionName = star.faction?.name || "Independent";
    if (
      filters.faction.length > 0 &&
      !filters.faction.includes(starFactionName)
    ) {
      return false;
    }

    if (filters.hasCiv) {
      const hasSettlementsOrCiv = planets.some(
        (p) => p.settlements?.length > 0 || p.inhabitants || p.economy
      );
      if (!hasSettlementsOrCiv) return false;
    }

    if (filters.hasBiosphere) {
      const hasBio = planets.some(
        (p) => p.floraList?.length > 0 || p.faunaList?.length > 0
      );
      if (!hasBio) return false;
    }

    if (filters.hasRare) {
      const hasRareRes = planets.some((p) =>
        p.resourceList?.some((r) => r.rarity?.toLowerCase() === "rare")
      );
      if (!hasRareRes) return false;
    }

    return true;
  });

  // --- UI & INTERACTION STATE ---
  const [activeSystem, setActiveSystem] = useState(null);
  const [hoveredStar, setHoveredStar] = useState(null);
  const [hoveredBelt, setHoveredBelt] = useState(null);
  const [hoveredGalaxy, setHoveredGalaxy] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [showSystemMap, setShowSystemMap] = useState(false);

  // --- REFS ---
  const canvasRef = useRef(null);
  const animationFrameRef = useRef(null);
  const panAnimationRef = useRef(null);
  const backgroundStars = useRef([]);
  const NEBULA_CLOUDS = useRef([]);

  const WarpSequenceModal = ({ target, progress }) => {
    return (
      <div className="absolute inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center font-mono">
        <div className="w-[480px] bg-gray-950 border border-cyan-500/80 p-6 rounded-lg shadow-[0_0_50px_rgba(6,182,212,0.2)]">
          <div className="flex justify-between items-center border-b border-cyan-900/60 pb-3 mb-4">
            <div className="text-cyan-400 text-xs tracking-widest uppercase animate-pulse">
              [INTERSTELLAR FOLD-DRIVE ACTIVE]
            </div>
            <div className="text-cyan-600 text-xs">ERR_00.0</div>
          </div>

          <div className="space-y-3 mb-6 text-xs text-gray-300">
            <div className="flex justify-between">
              <span className="text-gray-500">Destination:</span>
              <span className="text-white font-bold">{target?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Classification:</span>
              <span className="text-cyan-300">
                {target?.archetype || "Standard Spiral"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">PRNG Seed Alignment:</span>
              <span className="text-amber-400">
                0x{Math.abs(target?.worldX || 0).toString(16)}...SYNCHRONIZED
              </span>
            </div>

            <div className="mt-4 pt-2">
              <div className="flex justify-between text-[10px] text-cyan-500 mb-1">
                <span>CALIBRATING JUMP VECTORS</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="w-full h-2 bg-gray-900 border border-cyan-900/60 rounded overflow-hidden">
                <div
                  className="h-full bg-cyan-500 shadow-[0_0_10px_#06b6d4] transition-all duration-100"
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            </div>

            <div className="bg-cyan-950/30 border border-cyan-900/40 p-2.5 rounded text-[10px] text-cyan-400/80 space-y-1">
              <div>&gt; Bypassing localized gravity wells...</div>
              <div>&gt; Re-mapping stellar coordinate hash tables...</div>
              {progress > 50 && (
                <div>
                  &gt; Stable subspace corridor opened. Welcome to the frontier.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --- EFFECT HOOKS ---
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const { width, height } = entry.contentRect;
        canvas.width = width;
        canvas.height = height;
        setCanvasSize({ width, height });

        const numBgStars = 200;
        const starsArray = Array.from({ length: numBgStars }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          radius: Math.random() * 1.5,
          opacity: 0.1 + Math.random() * 0.2,
        }));
        backgroundStars.current = starsArray;

        NEBULA_CLOUDS.current = [
          {
            x: width * 0.2,
            y: height * 0.3,
            radius: 150,
            color: "rgba(100, 100, 255, 0.03)",
          },
          {
            x: width * 0.7,
            y: height * 0.8,
            radius: 180,
            color: "rgba(255, 100, 100, 0.03)",
          },
        ];
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.unobserve(container);
      if (panAnimationRef.current)
        cancelAnimationFrame(panAnimationRef.current);
    };
  }, []);

  // --- MOUSE HANDLERS ---
  const mapHandlers = useMapHandlers({
    canvasRef,
    stars,
    isDragging,
    setIsDragging,
    dragStart,
    setDragStart,
    offsetX,
    setOffsetX,
    offsetY,
    setOffsetY,
    scale,
    setScale,
    setHoveredStar,
  });

  const handleInitiateWarp = (galaxy) => {
    setTargetGalaxy(galaxy);
    setIsWarping(true);
    setWarpProgress(0);

    const startTime = performance.now();
    const duration = 2200;

    const updateWarp = (currentTime) => {
      const elapsed = currentTime - startTime;
      const percent = Math.min((elapsed / duration) * 100, 100);
      setWarpProgress(percent);

      if (percent < 100) {
        requestAnimationFrame(updateWarp);
      } else {
        setCurrentGalaxy(galaxy);
        setViewMode("SECTOR");
        setOffsetX(0);
        setOffsetY(0);
        setScale(1);
        setIsWarping(false);
        setTargetGalaxy(null);

        // Mark galaxy as visited
        const visitedGalaxies = JSON.parse(
          localStorage.getItem("visitedGalaxies") || "[]"
        );
        if (!visitedGalaxies.includes(galaxy.id)) {
          visitedGalaxies.push(galaxy.id);
          localStorage.setItem(
            "visitedGalaxies",
            JSON.stringify(visitedGalaxies)
          );
        }
      }
    };

    requestAnimationFrame(updateWarp);
  };

  const handleClick = useCallback(
    (e) => {
      if (isDragging) return;

      const dragDistance = Math.sqrt(
        Math.pow(e.clientX - dragStart.rawX, 2) +
          Math.pow(e.clientY - dragStart.rawY, 2)
      );

      if (dragDistance > 5) return;

      const canvas = canvasRef.current;
      const rect = canvas.getBoundingClientRect();
      const width = canvas.width;
      const height = canvas.height;
      const mouseX = (e.clientX - rect.left - width / 2 - offsetX) / scale;
      const mouseY = (e.clientY - rect.top - height / 2 - offsetY) / scale;

      if (viewMode === "UNIVERSE") {
        const minX = (-width / 2 - offsetX) / scale - 50;
        const maxX = (width / 2 - offsetX) / scale + 50;
        const minY = (-height / 2 - offsetY) / scale - 50;
        const maxY = (height / 2 - offsetY) / scale + 50;

        const visibleGalaxies = getGalaxiesInViewport(minX, maxX, minY, maxY);
        const clickedGalaxy = visibleGalaxies.find((g) => {
          const dx = mouseX - g.worldX;
          const dy = mouseY - g.worldY;
          return Math.sqrt(dx * dx + dy * dy) < g.radius / scale + 10;
        });

        if (clickedGalaxy) {
          handleInitiateWarp(clickedGalaxy);
        }
        return;
      }

      const clickedStar = stars.find((star) => {
        const dx = mouseX - star.x;
        const dy = mouseY - star.y;
        return Math.sqrt(dx * dx + dy * dy) < star.size + 4 / scale;
      });

      if (clickedStar) {
        setActiveSystem(clickedStar.fullData);
        setShowSystemMap(true);

        const visitedKey = `visitedStars_${currentGalaxy.id}`;
        const visited = JSON.parse(localStorage.getItem(visitedKey) || "[]");
        if (!visited.includes(clickedStar.id)) {
          visited.push(clickedStar.id);
          localStorage.setItem(visitedKey, JSON.stringify(visited));
        }
      }
    },
    [
      isDragging,
      offsetX,
      offsetY,
      scale,
      stars,
      dragStart,
      viewMode,
      currentGalaxy,
    ]
  );

  // --- NAVIGATION LOGIC ---
  const animatePanTo = (targetX, targetY, duration = 1800) => {
    if (panAnimationRef.current) cancelAnimationFrame(panAnimationRef.current);

    const startTime = performance.now();
    const startX = offsetX;
    const startY = offsetY;

    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeInOutCubic(progress);

      setOffsetX(startX + (targetX - startX) * easedProgress);
      setOffsetY(startY + (targetY - startY) * easedProgress);

      if (progress < 1) {
        panAnimationRef.current = requestAnimationFrame(animate);
      }
    };

    panAnimationRef.current = requestAnimationFrame(animate);
  };

  const handleJumpToSystem = (systemId) => {
    const coordRegex = /X:(-?\d+)_Y:(-?\d+)/;
    const match = String(systemId).match(coordRegex);

    if (match) {
      const GRID_SPACING = 100;
      const gridX = parseInt(match[1], 10);
      const gridY = parseInt(match[2], 10);

      const targetOffsetX = gridX * -GRID_SPACING;
      const UI_VERTICAL_BIAS = 290;
      const targetOffsetY = gridY * -GRID_SPACING + UI_VERTICAL_BIAS;

      animatePanTo(targetOffsetX, targetOffsetY, 1800);

      setShowSystemMap(false);
      setActiveSystem(null);
    }
  };

  // --- UNIVERSE & ASTEROID HOVER DETECTION ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handlePointerMove = (e) => {
      if (isDragging) {
        setHoveredBelt(null);
        setHoveredGalaxy(null);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const width = canvas.width;
      const height = canvas.height;
      const mouseX = (e.clientX - rect.left - width / 2 - offsetX) / scale;
      const mouseY = (e.clientY - rect.top - height / 2 - offsetY) / scale;

      if (viewMode === "UNIVERSE") {
        const minX = (-width / 2 - offsetX) / scale - 50;
        const maxX = (width / 2 - offsetX) / scale + 50;
        const minY = (-height / 2 - offsetY) / scale - 50;
        const maxY = (height / 2 - offsetY) / scale + 50;

        const visibleGalaxies = getGalaxiesInViewport(minX, maxX, minY, maxY);
        const foundGalaxy = visibleGalaxies.find((g) => {
          const dx = mouseX - g.worldX;
          const dy = mouseY - g.worldY;
          return Math.sqrt(dx * dx + dy * dy) < g.radius / scale + 10;
        });

        if (foundGalaxy) {
          setHoveredGalaxy({
            ...foundGalaxy,
            clientX: e.clientX,
            clientY: e.clientY,
          });
        } else {
          setHoveredGalaxy(null);
        }
        setHoveredBelt(null);
      } else {
        const checkPadding = 30 / scale;
        const localBelts = getAsteroidBeltsInViewport(
          mouseX - checkPadding,
          mouseX + checkPadding,
          mouseY - checkPadding,
          mouseY + checkPadding
        );

        const foundBelt = localBelts.find((belt) => {
          const dx = mouseX - belt.worldX;
          const dy = mouseY - belt.worldY;
          return Math.sqrt(dx * dx + dy * dy) < 25 / scale;
        });

        if (foundBelt) {
          setHoveredBelt({
            ...foundBelt,
            clientX: e.clientX,
            clientY: e.clientY,
          });
        } else {
          setHoveredBelt(null);
        }
        setHoveredGalaxy(null);
      }
    };

    canvas.addEventListener("pointermove", handlePointerMove);
    return () => canvas.removeEventListener("pointermove", handlePointerMove);
  }, [offsetX, offsetY, scale, isDragging, viewMode]);

  // --- DRAWING LOGIC ---
  const drawScene = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;

    ctx.clearRect(0, 0, width, height);
    const backgroundGradient = ctx.createLinearGradient(0, 0, width, height);
    backgroundGradient.addColorStop(0, "#0a0a14");
    backgroundGradient.addColorStop(0.5, "#1a1a2e");
    backgroundGradient.addColorStop(1, "#0a0a14");
    ctx.fillStyle = backgroundGradient;
    ctx.fillRect(0, 0, width, height);

    backgroundStars.current.forEach((star, idx) => {
      const depthSpeed = idx % 2 === 0 ? 0.05 : 0.15;
      const px = (((star.x + offsetX * depthSpeed) % width) + width) % width;
      const py = (((star.y + offsetY * depthSpeed) % height) + height) % height;

      ctx.beginPath();
      ctx.arc(px, py, star.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${star.opacity})`;
      ctx.fill();
    });

    NEBULA_CLOUDS.current.forEach((cloud) => {
      const px = (((cloud.x + offsetX * 0.3) % width) + width) % width;
      const py = (((cloud.y + offsetY * 0.3) % height) + height) % height;

      ctx.beginPath();
      ctx.arc(px, py, cloud.radius, 0, Math.PI * 2);
      ctx.fillStyle = cloud.color;
      ctx.fill();
    });

    const minX = (-width / 2 - offsetX) / scale - 30;
    const maxX = (width / 2 - offsetX) / scale + 30;
    const minY = (-height / 2 - offsetY) / scale - 30;
    const maxY = (height / 2 - offsetY) / scale + 30;

    // --- RENDER UNIVERSE VIEW MODE ---
    if (viewMode === "UNIVERSE") {
      ctx.save();
      ctx.translate(width / 2 + offsetX, height / 2 + offsetY);
      ctx.scale(scale, scale);

      const visibleGalaxies = getGalaxiesInViewport(minX, maxX, minY, maxY);
      const visitedGalaxies = JSON.parse(
        localStorage.getItem("visitedGalaxies") || "[]"
      );

      ctx.strokeStyle = "rgba(6, 182, 212, 0.1)";
      ctx.lineWidth = 1 / scale;
      for (let i = 0; i < visibleGalaxies.length; i++) {
        for (let j = i + 1; j < visibleGalaxies.length; j++) {
          const g1 = visibleGalaxies[i];
          const g2 = visibleGalaxies[j];
          const dist = Math.hypot(g1.worldX - g2.worldX, g1.worldY - g2.worldY);
          if (dist < 900) {
            ctx.beginPath();
            ctx.moveTo(g1.worldX, g1.worldY);
            ctx.lineTo(g2.worldX, g2.worldY);
            ctx.stroke();
          }
        }
      }

      visibleGalaxies.forEach((galaxy) => {
        ctx.save();
        ctx.fillStyle = galaxy.color;
        ctx.strokeStyle = galaxy.color;

        ctx.setLineDash([4 / scale, 4 / scale]);
        ctx.beginPath();
        ctx.arc(
          galaxy.worldX,
          galaxy.worldY,
          galaxy.radius / scale,
          0,
          Math.PI * 2
        );
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(
          galaxy.worldX,
          galaxy.worldY,
          (galaxy.isRogue ? 5 : 8) / scale,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Visited green dot marker for galaxies
        if (visitedGalaxies.includes(galaxy.id)) {
          ctx.beginPath();
          ctx.arc(
            galaxy.worldX,
            galaxy.worldY + galaxy.radius / scale + 5 / scale,
            3 / scale,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = "#00FF00";
          ctx.fill();
        }

        ctx.fillStyle = "#FFFFFF";
        ctx.font = `bold ${13 / scale}px Courier New, monospace`;
        ctx.textAlign = "center";
        ctx.fillText(
          galaxy.name,
          galaxy.worldX,
          galaxy.worldY - (galaxy.radius + 8) / scale
        );

        if (galaxy.anomaly) {
          ctx.fillStyle = "#f43f5e";
          ctx.font = `${10 / scale}px Courier New, monospace`;
          ctx.fillText(
            `⚠ [ ${galaxy.anomaly.name.toUpperCase()} ]`,
            galaxy.worldX,
            galaxy.worldY + (galaxy.radius + 16) / scale
          );
        }

        ctx.restore();
      });

      ctx.restore();
      return;
    }

    // --- RENDER SECTOR VIEW MODE ---
    ctx.save();
    ctx.translate(width / 2 + offsetX, height / 2 + offsetY);
    ctx.scale(scale, scale);

    const visitedKey = `visitedStars_${currentGalaxy.id}`;
    const visited = JSON.parse(localStorage.getItem(visitedKey) || "[]");
    const homeKey = `homeSystem_${currentGalaxy.id}`;
    const home = JSON.parse(localStorage.getItem(homeKey) || "{}");

    const visibleBelts = getAsteroidBeltsInViewport(minX, maxX, minY, maxY);

    visibleBelts.forEach((belt) => {
      ctx.save();
      ctx.strokeStyle = belt.color;
      ctx.lineWidth = 1.5 / scale;

      if (scale > 0.25) {
        ctx.setLineDash([3 / scale, 3 / scale]);
        ctx.beginPath();
        ctx.arc(belt.worldX, belt.worldY, 14, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = belt.color;
      ctx.beginPath();
      ctx.arc(belt.worldX, belt.worldY, 4 / scale, 0, Math.PI * 2);
      ctx.fill();

      if (scale > 0.5) {
        ctx.fillStyle = belt.color;
        ctx.font = `bold ${12 / scale}px Courier New, monospace`;
        ctx.textAlign = "center";
        ctx.fillText(`${belt.name}`, belt.worldX, belt.worldY - 20 / scale);
      }
      ctx.restore();
    });

    stars.forEach((star) => {
      if (star.x < minX || star.x > maxX || star.y < minY || star.y > maxY) {
        return;
      }

      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fillStyle = star.color;

      if (scale > 0.5) {
        ctx.shadowBlur = 10;
        ctx.shadowColor = star.color;
      } else {
        ctx.shadowBlur = 0;
      }

      ctx.fill();
      ctx.shadowBlur = 0;

      if (scale > 0.5) {
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `${14 / scale}px Courier New, monospace`;
        ctx.textAlign = "center";
        ctx.fillText(star.name, star.x, star.y - star.size - 6 / scale);

        if (home.id === star.id) {
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size + 4 / scale, 0, Math.PI * 2);
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = 1 / scale;
          ctx.stroke();
        }
      }

      if (scale > 0.2 && visited.includes(star.id)) {
        ctx.beginPath();
        ctx.arc(
          star.x,
          star.y + star.size + 5 / scale,
          2 / scale,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = "#00FF00";
        ctx.fill();
      }
    });
    ctx.restore();
  }, [stars, offsetX, offsetY, scale, hoveredStar, viewMode, currentGalaxy]);

  // --- STABLE ANIMATION LOOP REF ---
  const drawSceneRef = useRef(drawScene);
  useEffect(() => {
    drawSceneRef.current = drawScene;
  }, [drawScene]);

  useEffect(() => {
    const animate = () => {
      if (drawSceneRef.current) {
        drawSceneRef.current();
      }
      animationFrameRef.current = requestAnimationFrame(animate);
    };
    animate();
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, []);

  // --- RENDER ---
  return (
    <div className="w-screen h-screen bg-black overflow-hidden relative font-mono text-white">
      <WelcomeModal />

      <canvas
        ref={canvasRef}
        className="w-full h-full block cursor-crosshair touch-none"
        {...mapHandlers}
        onClick={handleClick}
      />

      <NavigationHeader
        setOffsetX={setOffsetX}
        setOffsetY={setOffsetY}
        setScale={setScale}
        filters={filters}
        onFilterChange={setFilters}
        onResetFilters={handleResetFilters}
        viewMode={viewMode}
        onToggleUniverseView={() => {
          setViewMode((prev) => (prev === "UNIVERSE" ? "SECTOR" : "UNIVERSE"));
        }}
        onReturnHome={() => {
          // Home Galaxy button action: warp home or center home galaxy
          const homeBaseGalaxy = {
            id: "galaxy_home",
            seed: 42,
            name: "Coreward Spiral Prime",
            worldX: 0,
            worldY: 0,
            color: "#3b82f6",
            archetype: "Spiral",
          };
          if (currentGalaxy.id !== homeBaseGalaxy.id) {
            handleInitiateWarp(homeBaseGalaxy);
          } else {
            setOffsetX(0);
            setOffsetY(0);
            setScale(1);
            setViewMode("SECTOR");
          }
        }}
      />
      <NavigationFooter
        visibleStars={stars}
        currentFocusId={activeSystem?.id}
        onJumpToSystem={handleJumpToSystem}
      />

      {/* --- UNIVERSE GALAXY HOVER TOOLTIP --- */}
      {hoveredGalaxy && viewMode === "UNIVERSE" && (
        <div
          className="absolute z-40 pointer-events-none w-80 bg-gray-900/95 border border-cyan-600/60 p-4 rounded-lg shadow-xl shadow-black/80 backdrop-blur-md"
          style={{
            left: hoveredGalaxy.clientX + 15,
            top: hoveredGalaxy.clientY + 15,
          }}
        >
          <div className="border-b border-gray-800 pb-2 mb-2 flex items-center gap-2">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0"
              style={{
                backgroundColor: hoveredGalaxy.color,
                boxShadow: `0 0 10px ${hoveredGalaxy.color}`,
              }}
            ></span>
            <h3
              className="text-white font-bold text-lg leading-none tracking-wide truncate"
              title={hoveredGalaxy.name}
            >
              {hoveredGalaxy.name}
            </h3>
          </div>
          <div className="text-sm space-y-1.5 text-gray-300 font-sans">
            <div className="flex justify-between">
              <span className="text-gray-500">Classification:</span>
              <span className="font-mono text-cyan-300">
                {hoveredGalaxy.archetype}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Description:</span>
              <span className="font-mono text-gray-200 text-xs">
                {hoveredGalaxy.description}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* --- ASTEROID BELT HOVER TOOLTIP --- */}
      {hoveredBelt && viewMode === "SECTOR" && (
        <div
          className="absolute z-40 pointer-events-none w-80 bg-gray-900/95 border border-gray-700 p-4 rounded-lg shadow-xl shadow-black/80 backdrop-blur-md transition-opacity duration-150"
          style={{
            left: hoveredBelt.clientX + 15,
            top: hoveredBelt.clientY + 15,
          }}
        >
          <div className="border-b border-gray-700 pb-2.5 mb-3 flex items-center gap-2.5">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0"
              style={{
                backgroundColor: hoveredBelt.color,
                boxShadow: `0 0 10px ${hoveredBelt.color}`,
              }}
            ></span>
            <h3 className="text-white font-bold text-lg leading-none tracking-wide truncate">
              {hoveredBelt.name}
            </h3>
          </div>

          <div className="text-sm space-y-2 text-gray-300 font-sans">
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Type:</span>
              <span
                className="font-mono font-semibold"
                style={{ color: hoveredBelt.color }}
              >
                {hoveredBelt.classification}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-start">
              <span className="text-gray-500 font-medium">Yield:</span>
              <span className="font-mono text-gray-300 text-xs leading-tight">
                {hoveredBelt.primaryYield}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Density:</span>
              <span className="font-mono text-gray-200">
                {hoveredBelt.density} (~{hoveredBelt.asteroidCount})
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Hazard Level:</span>
              <span className="font-mono text-red-400 font-semibold">
                {"⚠".repeat(hoveredBelt.hazardRating)} (
                {hoveredBelt.hazardRating}/5)
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-center pt-2 border-t border-gray-800">
              <span className="text-gray-500 font-medium">Sector:</span>
              <span className="font-mono text-gray-400">
                X:{hoveredBelt.coordinates.x} Y:{hoveredBelt.coordinates.y}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* --- STAR HOVER TOOLTIP --- */}
      {hoveredStar && viewMode === "SECTOR" && (
        <div
          className="absolute z-40 pointer-events-none w-80 bg-gray-900/95 border border-gray-700 p-4 rounded-lg shadow-xl shadow-black/80 backdrop-blur-md transition-opacity duration-150"
          style={{
            left: hoveredStar.clientX + 15,
            top: hoveredStar.clientY + 15,
          }}
        >
          <div className="border-b border-gray-700 pb-2.5 mb-3 flex items-center gap-2.5">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0"
              style={{
                backgroundColor: hoveredStar.color,
                boxShadow: `0 0 10px ${hoveredStar.color}`,
              }}
            ></span>
            <h3 className="text-white font-bold text-lg leading-none tracking-wide truncate">
              {hoveredStar.name}
            </h3>
          </div>

          <div className="text-sm space-y-2 text-gray-300 font-sans">
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Stellar Class:</span>
              <span className="font-mono text-gray-200">
                {hoveredStar.type}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Sector:</span>
              <span className="font-mono text-gray-400">
                {hoveredStar.id.replace(/_/g, " ")}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Planets:</span>
              <span className="font-mono text-blue-400 font-semibold">
                {getStarTooltip(hoveredStar).planetCount}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Moons:</span>
              <span className="font-mono text-blue-400 font-semibold">
                {getStarTooltip(hoveredStar).moonCount}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-center">
              <span className="text-gray-500 font-medium">Stations:</span>
              <span className="font-mono text-blue-400 font-semibold">
                {getStarTooltip(hoveredStar).stationCount}
              </span>
            </div>
            <div className="grid grid-cols-[110px_1fr] items-start pt-2 border-t border-gray-800">
              <span className="text-gray-500 font-medium">Faction:</span>
              <span className="text-purple-400 font-medium leading-snug">
                {getStarTooltip(hoveredStar).faction}
              </span>
            </div>
          </div>
        </div>
      )}

      {showSystemMap && activeSystem && (
        <div className="absolute inset-0 z-50 bg-gray-900/95 backdrop-blur-sm overflow-hidden">
          <StarSystemViewer
            activeSystem={activeSystem}
            onClose={() => setShowSystemMap(false)}
          />
        </div>
      )}

      {isWarping && (
        <WarpSequenceModal target={targetGalaxy} progress={warpProgress} />
      )}
    </div>
  );
};

export default StarMap;
