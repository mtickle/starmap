import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// Sample explorable sectors mapped to galactic coordinates (Radius, Angle in radians, Vertical offset)
const EXPLORABLE_BEACONS = [
  { id: "X:0_Y:0_Z:0", name: "Solion (Orion Spur)", radius: 26.6, angle: 0.4, yOffset: 0.15, color: "#3b82f6" },
  { id: "X:-8_Y:-8_Z:0", name: "Vexth System", radius: 28.2, angle: 0.48, yOffset: -0.2, color: "#f97316" },
  { id: "X:14_Y:-12_Z:0", name: "Carina Outpost", radius: 23.4, angle: 1.85, yOffset: 0.3, color: "#a855f7" },
  { id: "X:-22_Y:15_Z:0", name: "Perseus Frontier", radius: 35.9, angle: 3.9, yOffset: -0.1, color: "#10b981" },
];

const GalacticMap = ({ onSelectSector, onDiveProgress }) => {
  const mountRef = useRef(null);
  const [hoveredBeacon, setHoveredBeacon] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. SCENE, CAMERA & RENDERER
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#030408");
    scene.fog = new THREE.FogExp2("#030408", 0.0045);

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    // Edge-on framing: low elevation (Y = 9) looking across the galactic disk
    camera.position.set(0, 9, 82);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 12;
    controls.maxDistance = 160;
    controls.maxPolarAngle = Math.PI * 0.85;


    //Background?
    // --- DISTANT BACKGROUND STARFIELD (Same as Sector Map style) ---
    const bgStarCount = 5000;
    const bgGeometry = new THREE.BufferGeometry();
    const bgPositions = new Float32Array(bgStarCount * 3);
    const bgColors = new Float32Array(bgStarCount * 3);

    for (let i = 0; i < bgStarCount; i++) {
      // Distribute points on a massive sphere around the entire scene
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 400 + Math.random() * 200; // Far away background layer

      bgPositions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
      bgPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      bgPositions[i * 3 + 2] = r * Math.cos(phi);

      // Subtle white/blueish tint variations for realism
      const shade = 0.5 + Math.random() * 0.5;
      bgColors[i * 3]     = shade;
      bgColors[i * 3 + 1] = shade;
      bgColors[i * 3 + 2] = shade + (Math.random() * 0.2);
    }

    bgGeometry.setAttribute('position', new THREE.BufferAttribute(bgPositions, 3));
    bgGeometry.setAttribute('color', new THREE.BufferAttribute(bgColors, 3));

const bgMaterial = new THREE.PointsMaterial({
      size: 3.0,             // Make them large enough to see at a distance
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      fog: false,            // <--- CRITICAL: Prevents scene fog from erasing the stars
    });

    const backgroundStars = new THREE.Points(bgGeometry, bgMaterial);
    scene.add(backgroundStars);


    // 2. PROCEDURAL SPIRAL GALAXY PARTICLE SYSTEM (GPU-DRIVEN ORBITS)
    const STAR_COUNT = 85000;
    const geometry = new THREE.BufferGeometry();

    const initialAngles = new Float32Array(STAR_COUNT);
    const radii = new Float32Array(STAR_COUNT);
    const yOffsets = new Float32Array(STAR_COUNT);
    const sizes = new Float32Array(STAR_COUNT);
    const colors = new Float32Array(STAR_COUNT * 3);

    const colorCore = new THREE.Color("#ffddaa");
    const colorArmBlue = new THREE.Color("#88bbff");
    const colorArmWarm = new THREE.Color("#ffd28a");
    const colorHalo = new THREE.Color("#6b7280");

    const ARMS = 4;
    const ARM_WINDING = 3.6;

    for (let i = 0; i < STAR_COUNT; i++) {
      // Exponential radial distribution (denser near core)
      const r = Math.pow(Math.random(), 1.6) * 52;
      radii[i] = r;

      // Spiral arm angle + Gaussian scatter
let angle;
      // 35% chance a star is an "interarm" background star (pure random noise)
      if (Math.random() < 0.10 && r > 5) {
        angle = Math.random() * Math.PI * 2;
      } else {
        const armIndex = i % ARMS;
        const baseArmAngle = (armIndex / ARMS) * Math.PI * 2;
        const spiralTwist = Math.log(r + 1.5) * ARM_WINDING;
        
        // Increased scatter factor to make arms bleed outward
        const scatter = (Math.random() - 0.5) * 2.2; 
        angle = baseArmAngle + spiralTwist + scatter;
      }
      if (r < 11) {
        angle = (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.9;
      }
      initialAngles[i] = angle;

      // Disk thickness tapers from the central bulge out to the thin disk
      const bulgeThickness = Math.exp(-r * 0.18) * 7;
      const diskThickness = 2;
      const thickness = bulgeThickness + diskThickness;
      // Box-Muller-like vertical concentration
      const vSpread = (Math.random() + Math.random() + Math.random() - 1.5) * thickness;
      yOffsets[i] = vSpread;

      // Star size & spectral color based on galactic region
      const mixedColor = new THREE.Color();
      if (r < 10) {
        mixedColor.lerpColors(colorCore, colorArmWarm, r / 10);
        sizes[i] = 0.25 + Math.random() * 0.35;
      } else if (Math.abs(vSpread) > 1.4) {
        mixedColor.copy(colorHalo);
        sizes[i] = 0.15 + Math.random() * 0.2;
      } else {
        mixedColor.lerpColors(colorArmBlue, colorArmWarm, Math.random() * 0.65);
        sizes[i] = 0.18 + Math.random() * 0.42;
      }

      colors[i * 3] = mixedColor.r;
      colors[i * 3 + 1] = mixedColor.g;
      colors[i * 3 + 2] = mixedColor.b;
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(STAR_COUNT * 3), 3));
    geometry.setAttribute("aRadius", new THREE.BufferAttribute(radii, 1));
    geometry.setAttribute("aAngle", new THREE.BufferAttribute(initialAngles, 1));
    geometry.setAttribute("aYOffset", new THREE.BufferAttribute(yOffsets, 1));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const galaxyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute float aRadius;
        attribute float aAngle;
        attribute float aYOffset;
        attribute float aSize;
        varying vec3 vColor;
        uniform float uTime;
        uniform float uPixelRatio;

        void main() {
          vColor = color;
          // Differential rotation: inner stars orbit faster, outer disk follows flat rotation curve
          float angularVel = 1.6 / (aRadius + 3.5);
          float currentAngle = aAngle - uTime * angularVel;

          // Subtle central bar stretch
          float barFactor = smoothstep(12.0, 0.0, aRadius);
          float x = cos(currentAngle) * aRadius * (1.0 + barFactor * 0.35);
          float z = sin(currentAngle) * aRadius * (1.0 - barFactor * 0.2);

          vec4 mvPosition = modelViewMatrix * vec4(x, aYOffset, z, 1.0);
          gl_PointSize = aSize * uPixelRatio * (180.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          // Soft circular star glow
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          float alpha = smoothstep(0.5, 0.05, dist);
          gl_FragColor = vec4(vColor, alpha * 0.85);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    });

    const galaxyPoints = new THREE.Points(geometry, galaxyMaterial);
    scene.add(galaxyPoints);

    // 3. SAGITTARIUS A* CORE GLOW SPRITE
    const coreCanvas = document.createElement("canvas");
    coreCanvas.width = 128;
    coreCanvas.height = 128;
    const ctx = coreCanvas.getContext("2d");
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, "rgba(255, 250, 235, 1)");
    grad.addColorStop(0.25, "rgba(255, 210, 140, 0.65)");
    grad.addColorStop(0.6, "rgba(255, 160, 80, 0.15)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const coreTexture = new THREE.CanvasTexture(coreCanvas);
    const coreSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: coreTexture,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      })
    );
    coreSprite.scale.set(16, 10, 1);
    scene.add(coreSprite);

    // 4. INTERACTIVE EXPLORABLE BEACON NODES
    const beaconMeshes = [];
    const beaconGroup = new THREE.Group();
    scene.add(beaconGroup);

    EXPLORABLE_BEACONS.forEach((b) => {
      const geo = new THREE.SphereGeometry(0.42, 16, 16);
      const mat = new THREE.MeshBasicMaterial({ color: b.color });
      const mesh = new THREE.Mesh(geo, mat);

      // Outer pulse ring
      const ringGeo = new THREE.RingGeometry(0.6, 0.85, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: b.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      mesh.add(ring);

      mesh.userData = { ...b, ring };
      beaconGroup.add(mesh);
      beaconMeshes.push(mesh);
    });

    // 5. RAYCASTING & INTERACTION
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handlePointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(beaconMeshes, false);

      if (hits.length > 0) {
        const hitData = hits[0].object.userData;
        setHoveredBeacon(hitData);
        setTooltipPos({ x: e.clientX, y: e.clientY });
        renderer.domElement.style.cursor = "pointer";
      } else {
        setHoveredBeacon(null);
        renderer.domElement.style.cursor = "grab";
      }
    };

    const handleClick = () => {
      if (hoveredBeacon && onSelectSector) {
        onSelectSector(hoveredBeacon);
      }
    };

    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("click", handleClick);

    // 6. ANIMATION LOOP
    const clock = new THREE.Clock();
    let animId;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      galaxyMaterial.uniforms.uTime.value = elapsed;

      // Sync explorable beacons with the exact same differential orbital velocity as the shader
      beaconMeshes.forEach((mesh) => {
        const { radius, angle, yOffset, ring } = mesh.userData;
        const angularVel = 1.6 / (radius + 3.5);
        const currentAngle = angle - elapsed * angularVel;

        mesh.position.set(
          Math.cos(currentAngle) * radius,
          yOffset,
          Math.sin(currentAngle) * radius
        );
        ring.lookAt(camera.position);
      });

      // Emit zoom-threshold progress if diving close to the disk
      if (onDiveProgress) {
        const dist = camera.position.distanceTo(controls.target);
        if (dist <= 25) {
          const progress = Math.min(1, Math.max(0, (25 - dist) / 10));
          onDiveProgress(progress);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    // 7. RESIZE HANDLER & CLEANUP
    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", handleResize);

return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("click", handleClick);
      controls.dispose();

      // --- DISPOSE ALL ASSETS TO PREVENT MEMORY LEAKS ---
      geometry.dispose();
      galaxyMaterial.dispose();
      
      bgGeometry.dispose();
      bgMaterial.dispose();

      coreTexture.dispose();
      coreSprite.material.dispose();

      beaconMeshes.forEach(mesh => {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.userData.ring.geometry.dispose();
        mesh.userData.ring.material.dispose();
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onSelectSector, onDiveProgress]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <div ref={mountRef} className="w-full h-full" />

      {/* Subtle Edge-On HUD Overlay */}
      <div className="absolute top-4 left-4 pointer-events-none font-mono text-xs text-gray-400 bg-gray-950/80 border border-gray-800 px-3 py-2 rounded">
        <div className="text-white font-bold tracking-widest uppercase">Milky Way — SBbc Barred Spiral</div>
        <div className="text-[11px] text-gray-500 mt-0.5">85,000 Procedural Stars • Drag to Orbit • Scroll to Dive</div>
      </div>

      {/* Hover Tooltip for Explorable Sector Beacons */}
      {hoveredBeacon && (
        <div
          className="fixed z-50 pointer-events-none font-mono text-xs bg-gray-950/95 border border-purple-700/70 text-white px-3 py-2 rounded shadow-xl"
          style={{ left: tooltipPos.x + 14, top: tooltipPos.y + 14 }}
        >
          <div className="font-bold tracking-wider uppercase text-purple-300">{hoveredBeacon.name}</div>
          <div className="text-[10px] text-gray-400 mt-0.5">Sector ID: {hoveredBeacon.id}</div>
          <div className="text-[10px] text-emerald-400 mt-1 uppercase tracking-widest">Click to Enter Sector →</div>
        </div>
      )}
    </div>
  );
};

export default GalacticMap;