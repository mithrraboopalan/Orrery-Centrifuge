"use strict";

/**
 * Orrery Centrifuge — 2D HTML5 Canvas Game Scene
 *
 * Architecture:
 *  1. CONFIG               — Logical resolution, timing, palette, orbitals, centrifuges & ores
 *  2. MathUtils            — Deterministic helpers, clamping, interpolation, paths & segments
 *  3. SymbolRenderer       — Procedural Canvas vector planetary glyphs & brass gears
 *  4. InputManager         — Pointer (mapped to logical 1280x720) & keyboard state
 *  5. AstronomicalBackdrop — Deep cosmos, nebulae, constellations, celestial grid & stars
 *  6. EpicycleCentrifuge   — Modular epicycle-arm centrifuge with state & collectors
 *  7. OreParticleSystem    — Mixed copper, iron & gold ore particles with arm/wall physics
 *  8. OrrerySystem         — Brass gear trains, concentric rings, sun core & planets
 *  9. HudRenderer          — Brass instrument corner filigree, plaques & ore yield
 * 10. Game                 — Fixed-aspect HiDPI canvas scaling, RAF loop & state machine
 */

(function () {
  /* ========================================================================
     1. CONFIGURATION
     ======================================================================== */

  const CONFIG = Object.freeze({
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    MAX_DPR: 2,
    MAX_DELTA_SECONDS: 0.05,

    GAME_STATES: Object.freeze({
      RUNNING: "RUNNING",
      PAUSED: "PAUSED",
    }),

    CENTRIFUGE_STATUS: Object.freeze({
      ACTIVE: "ACTIVE",
      OVERDRIVE: "OVERDRIVE",
      STANDBY: "STANDBY",
      ARRESTED: "ARRESTED",
    }),

    DRIVE: Object.freeze({
      DEFAULT_SPEED: 1.0,
      MIN_SPEED: -2.5,
      MAX_SPEED: 3.0,
      STEP: 0.25,
      SMOOTHING: 6.0,
    }),

    // Modular centrifuge definitions — additional units can be appended or added at runtime
    CENTRIFUGES: Object.freeze([
      {
        id: "primary-centrifuge",
        label: "AETHER CORE I",
        x: 640,
        y: 360,
        hubRadius: 38,
        innerBoundaryRadius: 46,
        outerBoundaryRadius: 290,
        armCount: 3,
        primaryLength: 146,
        epicycleLength: 58,
        counterweightLength: 20,
        collectorRadius: 15,
        hubRotationSpeed: 0.42, // rad/s
        epicycleRotationSpeed: -1.35, // rad/s relative to primary arm
        initialHubAngle: -Math.PI * 0.5,
        armPhaseOffsets: [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3],
        epicyclePhaseOffsets: [0.3, 2.4, 4.5],
        collectorColors: ["#5ce1e6", "#ffcf5c", "#f28f6b"],
        collectorSymbols: ["terra", "sun", "mars"],
      },
    ]),

    ORE_COLLECTION_STATUS: Object.freeze({
      ORBITING: "ORBITING",
      COLLECTING: "COLLECTING",
      COLLECTED: "COLLECTED",
    }),

    ORE_TYPES: Object.freeze({
      copper: {
        id: "copper",
        label: "Copper",
        symbol: "Cu",
        shape: "diamond",
        minSize: 4.8,
        maxSize: 6.2,
        mass: 1.0,
        colorLight: "#ffb68a",
        colorMid: "#e37c4d",
        colorDark: "#7a3014",
        glow: "rgba(227, 124, 77, 0.35)",
        spawnWeight: 0.44,
      },
      iron: {
        id: "iron",
        label: "Iron",
        symbol: "Fe",
        shape: "hexagon",
        minSize: 6.0,
        maxSize: 7.6,
        mass: 1.38,
        colorLight: "#dce8f5",
        colorMid: "#8fa1b8",
        colorDark: "#384352",
        glow: "rgba(143, 161, 184, 0.3)",
        spawnWeight: 0.36,
      },
      gold: {
        id: "gold",
        label: "Gold",
        symbol: "Au",
        shape: "crystal",
        minSize: 4.2,
        maxSize: 5.4,
        mass: 1.65,
        colorLight: "#fff7cc",
        colorMid: "#ffd24d",
        colorDark: "#9e670b",
        glow: "rgba(255, 210, 77, 0.55)",
        spawnWeight: 0.2,
      },
      cobalt: {
        id: "cobalt",
        label: "Cobalt",
        symbol: "Co",
        shape: "star4",
        minSize: 4.4,
        maxSize: 5.6,
        mass: 1.22,
        colorLight: "#c4d2ff",
        colorMid: "#6c8cff",
        colorDark: "#24357a",
        glow: "rgba(108, 140, 255, 0.5)",
        spawnWeight: 0.22,
      },
    }),

    ORE_SIMULATION: Object.freeze({
      PARTICLE_COUNT: 48,
      MAX_SPEED: 300,
      SWIRL_ACCEL: 58,
      DRAG: 0.32,
      ARM_RESTITUTION: 0.78,
      WALL_RESTITUTION: 0.82,
      RESPAWN_DELAY_MIN: 1.4,
      RESPAWN_DELAY_MAX: 2.6,
    }),

    PALETTE: Object.freeze({
      voidDeep: "#03050b",
      voidMid: "#090f20",
      voidCore: "#111b3a",
      nebulaTeal: "rgba(30, 96, 128, 0.16)",
      nebulaViolet: "rgba(94, 52, 132, 0.14)",
      nebulaGold: "rgba(186, 132, 42, 0.09)",

      brassHighlight: "#fae7ac",
      brassBright: "#ddb454",
      brassMid: "#a67a28",
      brassShadow: "#5c3f11",
      brassDark: "#241705",
      brassLine: "rgba(221, 180, 84, 0.36)",
      brassFaint: "rgba(221, 180, 84, 0.12)",

      sunCore: "#fff8d6",
      sunAmber: "#ffbe3b",
      sunEdge: "#b86410",
      sunCorona: "rgba(255, 182, 56, 0.36)",

      starlight: "#eef3ff",
      textMuted: "rgba(234, 230, 217, 0.68)",
    }),

    // Kept strictly inside 1280x720 (outer chassis R = 320, innerR = 296 -> y: 40..680)
    ORBITALS: Object.freeze([
      {
        name: "Aurelia I",
        symbol: "mercury",
        radius: 78,
        bodyRadius: 7,
        baseSpeed: 1.42,
        startAngle: 0.45,
        colorLight: "#ebd0aa",
        colorDark: "#6a4522",
        ringTint: "rgba(221, 180, 84, 0.38)",
      },
      {
        name: "Vespera II",
        symbol: "venus",
        radius: 122,
        bodyRadius: 10,
        baseSpeed: 0.92,
        startAngle: 2.15,
        colorLight: "#f4d88c",
        colorDark: "#7b5314",
        ringTint: "rgba(221, 180, 84, 0.34)",
      },
      {
        name: "Caelum III",
        symbol: "terra",
        radius: 168,
        bodyRadius: 12,
        baseSpeed: 0.58,
        startAngle: 4.05,
        colorLight: "#8ed6f5",
        colorDark: "#1a4a6e",
        ringTint: "rgba(142, 214, 245, 0.30)",
        hasMoon: true,
      },
      {
        name: "Pyros IV",
        symbol: "mars",
        radius: 214,
        bodyRadius: 9,
        baseSpeed: 0.38,
        startAngle: 1.2,
        colorLight: "#e58c6a",
        colorDark: "#6b2515",
        ringTint: "rgba(221, 180, 84, 0.28)",
      },
      {
        name: "Chronos V",
        symbol: "saturn",
        radius: 260,
        bodyRadius: 14,
        baseSpeed: 0.22,
        startAngle: 5.25,
        colorLight: "#ead094",
        colorDark: "#694d20",
        ringTint: "rgba(221, 180, 84, 0.34)",
        hasPlanetaryRing: true,
      },
    ]),
  });

  /* ========================================================================
     2. MATH & PATH UTILITIES
     ======================================================================== */

  const MathUtils = {
    clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    },

    lerp(start, end, t) {
      return start + (end - start) * t;
    },

    distanceSq(x1, y1, x2, y2) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      return dx * dx + dy * dy;
    },

    closestPointOnSegment(px, py, ax, ay, bx, by) {
      const abx = bx - ax;
      const aby = by - ay;
      const lenSq = abx * abx + aby * aby;
      if (lenSq < 1e-6) {
        return { x: ax, y: ay, t: 0, abx, aby, lenSq };
      }
      const t = MathUtils.clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
      return {
        x: ax + abx * t,
        y: ay + aby * t,
        t,
        abx,
        aby,
        lenSq,
      };
    },

    roundedRectPath(ctx, x, y, width, height, radius) {
      const r = Math.min(radius, width * 0.5, height * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height - r);
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      ctx.lineTo(x + r, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    },

    normalizeAngleDiff(a, b) {
      let diff = (a - b) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return diff;
    },
  };

  /* ========================================================================
     2B. 2D SPRITE COLLISION PRIMITIVES (CIRCLE-CIRCLE & LINE-CIRCLE)
     ======================================================================== */

  const Collision2D = {
    /**
     * Circle-circle collision test with fast squared-distance early reject.
     * Normal (nx, ny) points from circle 2 toward circle 1.
     */
    circleCircle(x1, y1, r1, x2, y2, r2) {
      const dx = x1 - x2;
      const dy = y1 - y2;
      const minDist = r1 + r2;
      const distSq = dx * dx + dy * dy;

      if (distSq >= minDist * minDist) {
        return null;
      }

      const dist = Math.sqrt(distSq);
      let nx = 1;
      let ny = 0;
      if (dist > 1e-5) {
        nx = dx / dist;
        ny = dy / dist;
      }

      return {
        nx,
        ny,
        dist,
        overlap: minDist - dist,
      };
    },

    /**
     * Line-segment (capsule) vs circle collision with optional tapered half-width.
     * Normal (nx, ny) points from the line segment toward the circle center.
     */
    lineCircle(ax, ay, bx, by, halfWidthStart, halfWidthEnd, cx, cy, cr) {
      const seg = MathUtils.closestPointOnSegment(cx, cy, ax, ay, bx, by);
      const halfWidth = MathUtils.lerp(halfWidthStart, halfWidthEnd, seg.t);
      const minDist = halfWidth + cr;

      const dx = cx - seg.x;
      const dy = cy - seg.y;
      const distSq = dx * dx + dy * dy;

      if (distSq >= minDist * minDist) {
        return null;
      }

      const dist = Math.sqrt(distSq);
      let nx = 0;
      let ny = 0;
      if (dist > 1e-5) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        const segLen = Math.sqrt(seg.lenSq) || 1;
        nx = -seg.aby / segLen;
        ny = seg.abx / segLen;
      }

      return {
        closestX: seg.x,
        closestY: seg.y,
        t: seg.t,
        nx,
        ny,
        dist,
        overlap: minDist - dist,
      };
    },
  };

  /* ========================================================================
     3. PROCEDURAL VECTOR SYMBOLS & BRASS GEAR RENDERER
     ======================================================================== */

  const SymbolRenderer = {
    /**
     * Draws classical astronomical & planetary glyphs using pure Canvas paths.
     */
    drawPlanetarySymbol(ctx, symbol, x, y, size, color, lineWidth = 1.4) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const r = size * 0.36;

      switch (symbol) {
        case "sun": {
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1.4, size * 0.1), 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case "mercury": {
          // Central circle
          ctx.beginPath();
          ctx.arc(0, -r * 0.1, r * 0.85, 0, Math.PI * 2);
          ctx.stroke();
          // Upper crescent horns
          ctx.beginPath();
          ctx.arc(0, -r * 1.15, r * 0.65, 0.2, Math.PI - 0.2);
          ctx.stroke();
          // Lower cross
          ctx.beginPath();
          ctx.moveTo(0, r * 0.75);
          ctx.lineTo(0, r * 1.85);
          ctx.moveTo(-r * 0.65, r * 1.35);
          ctx.lineTo(r * 0.65, r * 1.35);
          ctx.stroke();
          break;
        }

        case "venus": {
          ctx.beginPath();
          ctx.arc(0, -r * 0.45, r * 0.9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, r * 0.45);
          ctx.lineTo(0, r * 1.75);
          ctx.moveTo(-r * 0.68, r * 1.15);
          ctx.lineTo(r * 0.68, r * 1.15);
          ctx.stroke();
          break;
        }

        case "terra": {
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
          ctx.moveTo(-r * 1.15, 0);
          ctx.lineTo(r * 1.15, 0);
          ctx.moveTo(0, -r * 1.15);
          ctx.lineTo(0, r * 1.15);
          ctx.stroke();
          break;
        }

        case "mars": {
          ctx.beginPath();
          ctx.arc(-r * 0.25, r * 0.25, r * 0.88, 0, Math.PI * 2);
          ctx.stroke();
          const ax = r * 1.15;
          const ay = -r * 1.15;
          ctx.beginPath();
          ctx.moveTo(r * 0.35, -r * 0.35);
          ctx.lineTo(ax, ay);
          ctx.moveTo(ax - r * 0.65, ay);
          ctx.lineTo(ax, ay);
          ctx.lineTo(ax, ay + r * 0.65);
          ctx.stroke();
          break;
        }

        case "jupiter": {
          ctx.beginPath();
          ctx.arc(-r * 0.35, -r * 0.55, r * 0.68, Math.PI * 1.1, Math.PI * 0.15);
          ctx.lineTo(-r * 0.85, r * 0.75);
          ctx.lineTo(r * 1.05, r * 0.75);
          ctx.moveTo(r * 0.45, -r * 0.25);
          ctx.lineTo(r * 0.45, r * 1.45);
          ctx.stroke();
          break;
        }

        case "saturn": {
          // Cross at top-left
          ctx.beginPath();
          ctx.moveTo(-r * 0.55, -r * 1.45);
          ctx.lineTo(-r * 0.55, r * 1.15);
          ctx.moveTo(-r * 1.1, -r * 0.9);
          ctx.lineTo(0, -r * 0.9);
          // Sweeping sickle curve
          ctx.moveTo(-r * 0.55, -r * 0.1);
          ctx.bezierCurveTo(r * 0.75, -r * 0.65, r * 1.05, r * 0.65, r * 0.15, r * 1.25);
          ctx.quadraticCurveTo(r * 0.65, r * 1.55, r * 1.05, r * 1.3);
          ctx.stroke();
          break;
        }

        case "crescent": {
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.1, Math.PI * 0.25, Math.PI * 1.75);
          ctx.quadraticCurveTo(-r * 0.1, 0, Math.cos(Math.PI * 0.25) * r * 1.1, Math.sin(Math.PI * 0.25) * r * 1.1);
          ctx.stroke();
          break;
        }

        default: {
          // 4-point astrolabe compass star
          const outer = r * 1.35;
          const inner = r * 0.32;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const rad = i % 2 === 0 ? outer : inner;
            const a = (i * Math.PI) / 4;
            if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.stroke();
          break;
        }
      }

      ctx.restore();
    },

    /**
     * Draws a detailed metallic brass gear wheel with cut-out spokes, rim bevel, and rivets.
     */
    drawBrassGear(ctx, opts) {
      const {
        x,
        y,
        outerR,
        innerR,
        rimInnerR = innerR * 0.76,
        hubR = innerR * 0.28,
        teeth = 16,
        spokes = 5,
        angle = 0,
        alpha = 1,
      } = opts;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;

      // 1. Gear tooth silhouette + inner rim cutout using evenodd fill
      const step = (Math.PI * 2) / teeth;
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.2;
        const a2 = a0 + step * 0.5;
        const a3 = a0 + step * 0.7;

        if (i === 0) {
          ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        } else {
          ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        }
        ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
        ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
        ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
      }
      ctx.closePath();

      // Inner cutout circle (counter-clockwise for solid ring + spokes below)
      if (spokes > 0 && rimInnerR > hubR + 2) {
        ctx.moveTo(rimInnerR, 0);
        ctx.arc(0, 0, rimInnerR, 0, Math.PI * 2, true);
      }

      const gearGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
      gearGrad.addColorStop(0, CONFIG.PALETTE.brassHighlight);
      gearGrad.addColorStop(0.35, CONFIG.PALETTE.brassBright);
      gearGrad.addColorStop(0.7, CONFIG.PALETTE.brassMid);
      gearGrad.addColorStop(1, CONFIG.PALETTE.brassDark);

      ctx.fillStyle = gearGrad;
      ctx.fill("evenodd");

      ctx.strokeStyle = "rgba(250, 231, 172, 0.55)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // 2. Decorative spokes bridging hub to rim
      if (spokes > 0 && rimInnerR > hubR + 2) {
        const spokeWidth = Math.max(3, outerR * 0.11);
        for (let i = 0; i < spokes; i++) {
          const sa = (i / spokes) * Math.PI * 2;
          ctx.save();
          ctx.rotate(sa);
          ctx.fillStyle = gearGrad;
          ctx.strokeStyle = "rgba(36, 23, 5, 0.85)";
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.rect(hubR * 0.75, -spokeWidth * 0.5, rimInnerR - hubR * 0.65, spokeWidth);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Central hub boss + axle pin
      ctx.beginPath();
      ctx.arc(0, 0, hubR, 0, Math.PI * 2);
      ctx.fillStyle = gearGrad;
      ctx.fill();
      ctx.strokeStyle = CONFIG.PALETTE.brassHighlight;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, hubR * 0.36), 0, Math.PI * 2);
      ctx.fillStyle = CONFIG.PALETTE.brassDark;
      ctx.fill();
      ctx.strokeStyle = "rgba(250, 231, 172, 0.5)";
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.restore();
    },

    drawRivet(ctx, x, y, radius = 2.6) {
      const grad = ctx.createRadialGradient(
        x - radius * 0.35,
        y - radius * 0.35,
        radius * 0.1,
        x,
        y,
        radius
      );
      grad.addColorStop(0, CONFIG.PALETTE.brassHighlight);
      grad.addColorStop(0.55, CONFIG.PALETTE.brassBright);
      grad.addColorStop(1, CONFIG.PALETTE.brassDark);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    },
  };

  /* ========================================================================
     4. INPUT MANAGER
     ======================================================================== */

  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.keysDown = new Set();
      this.keysPressed = new Set();

      this.pointer = {
        x: CONFIG.LOGICAL_WIDTH * 0.5,
        y: CONFIG.LOGICAL_HEIGHT * 0.5,
        inside: false,
        down: false,
        justClicked: false,
        wheelDelta: 0,
      };

      this._bindEvents();
    }

    _bindEvents() {
      window.addEventListener("keydown", (event) => {
        if (!this.keysDown.has(event.code)) {
          this.keysPressed.add(event.code);
        }
        this.keysDown.add(event.code);

        if (
          event.code === "Space" ||
          event.code === "ArrowUp" ||
          event.code === "ArrowDown"
        ) {
          event.preventDefault();
        }
      });

      window.addEventListener("keyup", (event) => {
        this.keysDown.delete(event.code);
      });

      window.addEventListener("blur", () => {
        this.keysDown.clear();
        this.pointer.down = false;
      });

      this.canvas.addEventListener("pointermove", (event) => {
        this._updatePointerCoords(event);
        this.pointer.inside = true;
      });

      this.canvas.addEventListener("pointerleave", () => {
        this.pointer.inside = false;
        this.pointer.down = false;
      });

      this.canvas.addEventListener("pointerdown", (event) => {
        this._updatePointerCoords(event);
        this.pointer.inside = true;
        this.pointer.down = true;
        this.pointer.justClicked = true;
      });

      window.addEventListener("pointerup", () => {
        this.pointer.down = false;
      });

      this.canvas.addEventListener(
        "wheel",
        (event) => {
          event.preventDefault();
          this.pointer.wheelDelta += Math.sign(event.deltaY);
        },
        { passive: false }
      );
    }

    _updatePointerCoords(event) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const normX = (event.clientX - rect.left) / rect.width;
      const normY = (event.clientY - rect.top) / rect.height;

      this.pointer.x = MathUtils.clamp(normX * CONFIG.LOGICAL_WIDTH, 0, CONFIG.LOGICAL_WIDTH);
      this.pointer.y = MathUtils.clamp(normY * CONFIG.LOGICAL_HEIGHT, 0, CONFIG.LOGICAL_HEIGHT);
    }

    wasKeyPressed(code) {
      return this.keysPressed.has(code);
    }

    endFrame() {
      this.keysPressed.clear();
      this.pointer.justClicked = false;
      this.pointer.wheelDelta = 0;
    }
  }

  /* ========================================================================
     5. ASTRONOMICAL BACKDROP (DEEP COSMOS, CONSTELLATIONS & STARS)
     ======================================================================== */

  class AstronomicalBackdrop {
    constructor(width, height, starCount = 210) {
      this.width = width;
      this.height = height;
      this.cx = width * 0.5;
      this.cy = height * 0.5;
      this.baseStarCount = starCount;
      this.extraStars = false;
      this.stars = this._generateStars(starCount * 2);
      this.constellations = this._buildConstellations();
    }

    _generateStars(count) {
      const stars = [];
      for (let i = 0; i < count; i++) {
        const layer = Math.random();
        stars.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          radius: 0.5 + layer * 1.5,
          baseAlpha: 0.22 + layer * 0.65,
          twinkleSpeed: 0.6 + Math.random() * 2.1,
          phase: Math.random() * Math.PI * 2,
          warm: Math.random() < 0.26,
          sparkle: layer > 0.9,
        });
      }
      return stars;
    }

    _buildConstellations() {
      // Faint astronomical constellation figures tucked into the cosmic corners/flanks
      return [
        {
          nodes: [
            [74, 154],
            [118, 128],
            [162, 168],
            [128, 224],
            [74, 154],
          ],
        },
        {
          nodes: [
            [1106, 134],
            [1158, 118],
            [1202, 156],
            [1174, 212],
            [1128, 192],
          ],
        },
        {
          nodes: [
            [86, 540],
            [134, 578],
            [184, 560],
            [210, 616],
          ],
        },
        {
          nodes: [
            [1092, 572],
            [1146, 548],
            [1198, 588],
            [1160, 636],
          ],
        },
      ];
    }

    update(dt) {
      for (let i = 0; i < this.stars.length; i++) {
        this.stars[i].phase += this.stars[i].twinkleSpeed * dt;
      }
    }

    render(ctx) {
      // 1. Deep astronomical void gradient
      const bgGrad = ctx.createRadialGradient(
        this.cx,
        this.cy,
        36,
        this.cx,
        this.cy,
        this.width * 0.68
      );
      bgGrad.addColorStop(0, CONFIG.PALETTE.voidCore);
      bgGrad.addColorStop(0.42, CONFIG.PALETTE.voidMid);
      bgGrad.addColorStop(1, CONFIG.PALETTE.voidDeep);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, this.width, this.height);

      // 2. Subtle cosmic nebulae
      this._drawNebulaBlob(ctx, this.width * 0.18, this.height * 0.24, 300, CONFIG.PALETTE.nebulaViolet);
      this._drawNebulaBlob(ctx, this.width * 0.82, this.height * 0.74, 320, CONFIG.PALETTE.nebulaTeal);
      this._drawNebulaBlob(ctx, this.cx, this.cy, 250, CONFIG.PALETTE.nebulaGold);

      // 3. Faint celestial coordinate grid (ecliptic arcs & 12 hour lines)
      this._drawCelestialGrid(ctx);

      // 4. Constellation hairlines & nodes
      this._drawConstellations(ctx);

      // 5. Twinkling starfield + 4-point diffraction spikes on bright stars
      const drawCount = this.extraStars ? this.stars.length : Math.min(this.baseStarCount, this.stars.length);
      for (let i = 0; i < drawCount; i++) {
        const star = this.stars[i];
        const pulse = 0.68 + 0.32 * Math.sin(star.phase);
        const alpha = star.baseAlpha * pulse;

        ctx.fillStyle = star.warm
          ? `rgba(250, 231, 172, ${alpha.toFixed(3)})`
          : `rgba(232, 240, 255, ${alpha.toFixed(3)})`;

        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();

        if (star.sparkle) {
          const spike = star.radius * 3.2 * pulse;
          ctx.strokeStyle = star.warm
            ? `rgba(250, 231, 172, ${(alpha * 0.45).toFixed(3)})`
            : `rgba(232, 240, 255, ${(alpha * 0.45).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(star.x - spike, star.y);
          ctx.lineTo(star.x + spike, star.y);
          ctx.moveTo(star.x, star.y - spike);
          ctx.lineTo(star.x, star.y + spike);
          ctx.stroke();
        }
      }
    }

    _drawCelestialGrid(ctx) {
      ctx.save();
      ctx.strokeStyle = "rgba(150, 178, 235, 0.055)";
      ctx.lineWidth = 1;

      // Concentric astronomical vault rings
      const gridRadii = [380, 480, 590];
      for (let i = 0; i < gridRadii.length; i++) {
        ctx.beginPath();
        ctx.arc(this.cx, this.cy, gridRadii[i], 0, Math.PI * 2);
        ctx.stroke();
      }

      // 12 radial celestial meridians
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(this.cx + Math.cos(a) * 324, this.cy + Math.sin(a) * 324);
        ctx.lineTo(this.cx + Math.cos(a) * 760, this.cy + Math.sin(a) * 760);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawConstellations(ctx) {
      ctx.save();
      for (let i = 0; i < this.constellations.length; i++) {
        const nodes = this.constellations[i].nodes;
        ctx.strokeStyle = "rgba(221, 180, 84, 0.14)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let j = 0; j < nodes.length; j++) {
          const [nx, ny] = nodes[j];
          if (j === 0) ctx.moveTo(nx, ny);
          else ctx.lineTo(nx, ny);
        }
        ctx.stroke();

        for (let j = 0; j < nodes.length; j++) {
          const [nx, ny] = nodes[j];
          ctx.fillStyle = "rgba(250, 231, 172, 0.55)";
          ctx.beginPath();
          ctx.arc(nx, ny, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _drawNebulaBlob(ctx, x, y, radius, color) {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, color);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ========================================================================
     6. MODULAR EPICYCLE-ARM CENTRIFUGE SYSTEM
     ======================================================================== */

  class EpicycleCentrifuge {
    constructor(config) {
      this.config = {
        id: config.id || `centrifuge-${Date.now()}`,
        label: config.label || "CENTRIFUGE",
        x: config.x ?? CONFIG.LOGICAL_WIDTH * 0.5,
        y: config.y ?? CONFIG.LOGICAL_HEIGHT * 0.5,
        hubRadius: config.hubRadius ?? 38,
        innerBoundaryRadius: config.innerBoundaryRadius ?? (config.hubRadius ?? 38) + 8,
        outerBoundaryRadius: config.outerBoundaryRadius ?? 290,
        armCount: config.armCount ?? 3,
        primaryLength: config.primaryLength ?? 146,
        epicycleLength: config.epicycleLength ?? 58,
        counterweightLength: config.counterweightLength ?? 20,
        collectorRadius: config.collectorRadius ?? 15,
        hubRotationSpeed: config.hubRotationSpeed ?? 0.42,
        epicycleRotationSpeed: config.epicycleRotationSpeed ?? -1.35,
        initialHubAngle: config.initialHubAngle ?? 0,
        armPhaseOffsets: config.armPhaseOffsets || null,
        epicyclePhaseOffsets: config.epicyclePhaseOffsets || null,
        collectorColors: config.collectorColors || ["#5ce1e6", "#ffcf5c", "#f28f6b"],
        collectorSymbols: config.collectorSymbols || ["terra", "sun", "mars"],
      };

      this.hoveredCollector = null;
      this.trails = [];

      // Explicit JavaScript state variables for arm angles, rotation speeds,
      // collector positions, and centrifuge status.
      this.state = {
        id: this.config.id,
        label: this.config.label,
        status: CONFIG.CENTRIFUGE_STATUS.ACTIVE,
        hubAngle: this.config.initialHubAngle,
        targetDrive: CONFIG.DRIVE.DEFAULT_SPEED,
        currentDrive: CONFIG.DRIVE.DEFAULT_SPEED,
        armAngles: [],
        epicycleAngles: [],
        rotationSpeeds: {
          hubBase: this.config.hubRotationSpeed,
          epicycleBase: this.config.epicycleRotationSpeed,
          hubEffective: this.config.hubRotationSpeed,
          epicycleEffective: this.config.epicycleRotationSpeed,
          arms: [],
        },
        pivotPositions: [],
        collectorPositions: [],
      };

      this._initArmsAndCollectors();
    }

    _initArmsAndCollectors() {
      const { armCount, initialHubAngle, armPhaseOffsets, epicyclePhaseOffsets } = this.config;

      this.state.armAngles = [];
      this.state.epicycleAngles = [];
      this.state.rotationSpeeds.arms = [];
      this.state.pivotPositions = [];
      this.state.collectorPositions = [];
      this.trails = [];

      for (let i = 0; i < armCount; i++) {
        const armOffset = armPhaseOffsets
          ? armPhaseOffsets[i % armPhaseOffsets.length]
          : (i / armCount) * Math.PI * 2;
        const epiOffset = epicyclePhaseOffsets
          ? epicyclePhaseOffsets[i % epicyclePhaseOffsets.length]
          : (i / armCount) * Math.PI * 2;

        this.state.armAngles.push(initialHubAngle + armOffset);
        this.state.epicycleAngles.push(epiOffset);
        this.state.rotationSpeeds.arms.push({
          primarySpeed: this.config.hubRotationSpeed,
          epicycleSpeed: this.config.epicycleRotationSpeed,
        });
        this.state.pivotPositions.push({
          armIndex: i,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          radius: 13.5,
          angle: 0,
          armStartX: 0,
          armStartY: 0,
        });
        this.state.collectorPositions.push({
          id: `${this.config.id}-C${i + 1}`,
          shortLabel: `C${i + 1}`,
          armIndex: i,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          radius: this.config.collectorRadius,
          cwX: 0,
          cwY: 0,
          cwVx: 0,
          cwVy: 0,
          cwRadius: 4.5,
          epiTipX: 0,
          epiTipY: 0,
          epicycleAngle: epiOffset,
          worldAngle: 0,
          color: this.config.collectorColors[i % this.config.collectorColors.length],
          symbol: this.config.collectorSymbols[i % this.config.collectorSymbols.length],
          capturePulse: 0,
          bumpPulse: 0,
          captureCooldown: 0,
        });
        this.trails.push([]);
      }

      this._recomputeKinematics();
    }

    setDrive(driveMultiplier) {
      this.state.targetDrive = MathUtils.clamp(
        Math.round(driveMultiplier * 100) / 100,
        CONFIG.DRIVE.MIN_SPEED,
        CONFIG.DRIVE.MAX_SPEED
      );
    }

    adjustDrive(delta) {
      this.setDrive(this.state.targetDrive + delta);
    }

    triggerCapturePulse(armIndex) {
      const collector = this.state.collectorPositions[armIndex];
      if (collector) {
        collector.capturePulse = 1.0;
        collector.captureCooldown = 0.2;
      }
    }

    triggerBumpPulse(armIndex) {
      const collector = this.state.collectorPositions[armIndex];
      if (collector) {
        collector.bumpPulse = 1.0;
      }
    }

    reset() {
      this.state.targetDrive = CONFIG.DRIVE.DEFAULT_SPEED;
      this.state.hubAngle = this.config.initialHubAngle;
      this.state.status = CONFIG.CENTRIFUGE_STATUS.ACTIVE;
      this._initArmsAndCollectors();
    }

    _resolveStatus(isPaused) {
      if (isPaused) return CONFIG.CENTRIFUGE_STATUS.ARRESTED;
      if (Math.abs(this.state.targetDrive) < 0.01) return CONFIG.CENTRIFUGE_STATUS.STANDBY;
      if (Math.abs(this.state.targetDrive) > 1.5) return CONFIG.CENTRIFUGE_STATUS.OVERDRIVE;
      return CONFIG.CENTRIFUGE_STATUS.ACTIVE;
    }

    _recomputeKinematics() {
      const {
        x: cx,
        y: cy,
        hubRadius,
        armCount,
        primaryLength,
        epicycleLength,
        counterweightLength,
        collectorRadius,
        armPhaseOffsets,
      } = this.config;
      const hubOmega = this.state.rotationSpeeds.hubEffective;
      const epiWorldOmega = hubOmega + this.state.rotationSpeeds.epicycleEffective;

      for (let i = 0; i < armCount; i++) {
        const armOffset = armPhaseOffsets
          ? armPhaseOffsets[i % armPhaseOffsets.length]
          : (i / armCount) * Math.PI * 2;
        const primaryAngle = this.state.hubAngle + armOffset;
        const epiLocalAngle = this.state.epicycleAngles[i];
        const worldEpiAngle = primaryAngle + epiLocalAngle;

        const cosP = Math.cos(primaryAngle);
        const sinP = Math.sin(primaryAngle);
        const cosE = Math.cos(worldEpiAngle);
        const sinE = Math.sin(worldEpiAngle);

        const px = cx + cosP * primaryLength;
        const py = cy + sinP * primaryLength;
        const pivotVx = -hubOmega * (py - cy);
        const pivotVy = hubOmega * (px - cx);

        const colX = px + cosE * epicycleLength;
        const colY = py + sinE * epicycleLength;
        const cwX = px - cosE * counterweightLength;
        const cwY = py - sinE * counterweightLength;

        this.state.armAngles[i] = primaryAngle;
        const pivot = this.state.pivotPositions[i];
        pivot.x = px;
        pivot.y = py;
        pivot.vx = pivotVx;
        pivot.vy = pivotVy;
        pivot.angle = primaryAngle;
        pivot.armStartX = cx + cosP * (hubRadius + 1);
        pivot.armStartY = cy + sinP * (hubRadius + 1);

        const collector = this.state.collectorPositions[i];
        collector.x = colX;
        collector.y = colY;
        collector.vx = pivotVx - epiWorldOmega * (colY - py);
        collector.vy = pivotVy + epiWorldOmega * (colX - px);
        collector.cwX = cwX;
        collector.cwY = cwY;
        collector.cwVx = pivotVx - epiWorldOmega * (cwY - py);
        collector.cwVy = pivotVy + epiWorldOmega * (cwX - px);
        collector.epiTipX = px + cosE * Math.max(4, epicycleLength - collectorRadius + 2);
        collector.epiTipY = py + sinE * Math.max(4, epicycleLength - collectorRadius + 2);
        collector.epicycleAngle = epiLocalAngle;
        collector.worldAngle = worldEpiAngle;
      }
    }

    update(dt, pointer, isPaused) {
      this.state.status = this._resolveStatus(isPaused);

      const effectiveTarget = isPaused ? 0 : this.state.targetDrive;
      const blend = 1 - Math.exp(-CONFIG.DRIVE.SMOOTHING * dt);
      this.state.currentDrive = MathUtils.lerp(this.state.currentDrive, effectiveTarget, blend);

      const drive = this.state.currentDrive;
      const hubSpeed = this.config.hubRotationSpeed * drive;
      const epiSpeed = this.config.epicycleRotationSpeed * drive;

      this.state.rotationSpeeds.hubEffective = hubSpeed;
      this.state.rotationSpeeds.epicycleEffective = epiSpeed;

      if (Math.abs(drive) > 0.0004) {
        this.state.hubAngle += hubSpeed * dt;
        for (let i = 0; i < this.config.armCount; i++) {
          this.state.epicycleAngles[i] += epiSpeed * dt;
          this.state.rotationSpeeds.arms[i].primarySpeed = hubSpeed;
          this.state.rotationSpeeds.arms[i].epicycleSpeed = epiSpeed;
        }
      } else {
        for (let i = 0; i < this.config.armCount; i++) {
          this.state.rotationSpeeds.arms[i].primarySpeed = 0;
          this.state.rotationSpeeds.arms[i].epicycleSpeed = 0;
        }
      }

      this._recomputeKinematics();

      this.hoveredCollector = null;
      for (let i = 0; i < this.config.armCount; i++) {
        const collector = this.state.collectorPositions[i];
        if (collector.capturePulse > 0) {
          collector.capturePulse = Math.max(0, collector.capturePulse - dt * 2.8);
        }
        if (collector.bumpPulse > 0) {
          collector.bumpPulse = Math.max(0, collector.bumpPulse - dt * 4.2);
        }
        if (collector.captureCooldown > 0 && !isPaused) {
          collector.captureCooldown = Math.max(0, collector.captureCooldown - dt);
        }

        // Record short motion trail when moving
        if (Math.abs(drive) > 0.01) {
          const trail = this.trails[i];
          const last = trail[trail.length - 1];
          if (!last || MathUtils.distanceSq(last.x, last.y, collector.x, collector.y) > 9) {
            trail.push({ x: collector.x, y: collector.y });
            if (trail.length > 26) trail.shift();
          }
        }

        if (pointer.inside) {
          const hitR = collector.radius + 8;
          if (MathUtils.distanceSq(pointer.x, pointer.y, collector.x, collector.y) <= hitR * hitR) {
            this.hoveredCollector = collector;
          }
        }
      }
    }

    render(ctx) {
      ctx.save();

      this._drawEpicycleGuideRings(ctx);
      this._drawCollectorTrails(ctx);
      this._drawCentralRotorRing(ctx);

      for (let i = 0; i < this.config.armCount; i++) {
        this._drawPrimaryArm(ctx, i);
      }

      for (let i = 0; i < this.config.armCount; i++) {
        this._drawEpicycleArmAndCounterweight(ctx, i);
        this._drawPivotPoint(ctx, i);
        this._drawCircularCollector(ctx, i);
      }

      ctx.restore();
    }

    renderTooltip(ctx) {
      if (!this.hoveredCollector) return;
      const col = this.hoveredCollector;
      const boxW = 192;
      const boxH = 56;
      const bx = MathUtils.clamp(col.x + 22, 16, CONFIG.LOGICAL_WIDTH - boxW - 16);
      const by = MathUtils.clamp(col.y - boxH - 14, 16, CONFIG.LOGICAL_HEIGHT - boxH - 16);

      ctx.save();
      ctx.fillStyle = "rgba(6, 10, 22, 0.94)";
      ctx.strokeStyle = CONFIG.PALETTE.brassBright;
      ctx.lineWidth = 1.2;
      MathUtils.roundedRectPath(ctx, bx, by, boxW, boxH, 5);
      ctx.fill();
      ctx.stroke();

      SymbolRenderer.drawPlanetarySymbol(
        ctx,
        col.symbol,
        bx + 19,
        by + 28,
        16,
        col.color,
        1.4
      );

      ctx.fillStyle = CONFIG.PALETTE.brassHighlight;
      ctx.font = '600 11.5px Georgia, "Times New Roman", serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`COLLECTOR ${col.shortLabel} · ${this.state.status}`, bx + 36, by + 8);

      const armDeg = (((this.state.armAngles[col.armIndex] * 180) / Math.PI) % 360 + 360) % 360;
      const epiDeg = (((col.epicycleAngle * 180) / Math.PI) % 360 + 360) % 360;
      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '10.5px "Courier New", monospace';
      ctx.fillText(`POS (${Math.round(col.x)}, ${Math.round(col.y)})`, bx + 36, by + 24);
      ctx.fillText(`ARM ${armDeg.toFixed(0)}° · EPI ${epiDeg.toFixed(0)}°`, bx + 36, by + 38);
      ctx.restore();
    }

    _drawCentralRotorRing(ctx) {
      const { x: cx, y: cy, hubRadius } = this.config;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.state.hubAngle);

      // Open brass rotor collar around central solar furnace
      const ringGrad = ctx.createLinearGradient(-hubRadius, -hubRadius, hubRadius, hubRadius);
      ringGrad.addColorStop(0, CONFIG.PALETTE.brassHighlight);
      ringGrad.addColorStop(0.5, CONFIG.PALETTE.brassMid);
      ringGrad.addColorStop(1, CONFIG.PALETTE.brassDark);

      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, hubRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Inner and outer bevel rims on the rotor collar
      ctx.strokeStyle = "rgba(250, 231, 172, 0.72)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, hubRadius + 3.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(36, 23, 5, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, hubRadius - 3.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    _drawEpicycleGuideRings(ctx) {
      const { epicycleLength } = this.config;
      ctx.save();
      ctx.strokeStyle = "rgba(221, 180, 84, 0.16)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);

      for (let i = 0; i < this.state.pivotPositions.length; i++) {
        const pivot = this.state.pivotPositions[i];
        ctx.beginPath();
        ctx.arc(pivot.x, pivot.y, epicycleLength, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawCollectorTrails(ctx) {
      for (let i = 0; i < this.trails.length; i++) {
        const trail = this.trails[i];
        if (trail.length < 2) continue;
        const collector = this.state.collectorPositions[i];

        ctx.save();
        for (let j = 1; j < trail.length; j++) {
          const alpha = (j / trail.length) * 0.36;
          ctx.strokeStyle = collector.color;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(trail[j - 1].x, trail[j - 1].y);
          ctx.lineTo(trail[j].x, trail[j].y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    _drawPrimaryArm(ctx, armIndex) {
      const { x: cx, y: cy, hubRadius, primaryLength } = this.config;
      const angle = this.state.armAngles[armIndex];
      const startR = hubRadius + 1;
      const endR = primaryLength;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      // Tapered brass truss beam from rotor collar to pivot point
      const halfRoot = 6.5;
      const halfTip = 4.2;

      const beamGrad = ctx.createLinearGradient(0, -halfRoot, 0, halfRoot);
      beamGrad.addColorStop(0, CONFIG.PALETTE.brassHighlight);
      beamGrad.addColorStop(0.45, CONFIG.PALETTE.brassBright);
      beamGrad.addColorStop(1, CONFIG.PALETTE.brassShadow);

      ctx.fillStyle = beamGrad;
      ctx.strokeStyle = "rgba(36, 23, 5, 0.9)";
      ctx.lineWidth = 1.1;

      ctx.beginPath();
      ctx.moveTo(startR, -halfRoot);
      ctx.lineTo(endR, -halfTip);
      ctx.lineTo(endR, halfTip);
      ctx.lineTo(startR, halfRoot);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Engraved central slot along the primary arm
      ctx.strokeStyle = "rgba(18, 12, 4, 0.78)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startR + 14, 0);
      ctx.lineTo(endR - 14, 0);
      ctx.stroke();

      // Root socket collar & rivets
      SymbolRenderer.drawRivet(ctx, startR + 5, 0, 2.5);
      SymbolRenderer.drawRivet(ctx, (startR + endR) * 0.5, 0, 1.8);

      ctx.restore();
    }

    _drawEpicycleArmAndCounterweight(ctx, armIndex) {
      const { epicycleLength, counterweightLength, collectorRadius } = this.config;
      const pivot = this.state.pivotPositions[armIndex];
      const collector = this.state.collectorPositions[armIndex];

      ctx.save();
      ctx.translate(pivot.x, pivot.y);
      ctx.rotate(collector.worldAngle);

      // Counterweight extension behind the pivot
      const cwGrad = ctx.createLinearGradient(0, -3.5, 0, 3.5);
      cwGrad.addColorStop(0, CONFIG.PALETTE.brassHighlight);
      cwGrad.addColorStop(0.5, CONFIG.PALETTE.brassMid);
      cwGrad.addColorStop(1, CONFIG.PALETTE.brassDark);

      ctx.fillStyle = cwGrad;
      ctx.strokeStyle = "rgba(36, 23, 5, 0.9)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-counterweightLength, -2.5);
      ctx.lineTo(epicycleLength - collectorRadius + 2, -3.2);
      ctx.lineTo(epicycleLength - collectorRadius + 2, 3.2);
      ctx.lineTo(-counterweightLength, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Small spherical brass counterweight bob
      ctx.fillStyle = cwGrad;
      ctx.beginPath();
      ctx.arc(-counterweightLength, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = CONFIG.PALETTE.brassHighlight;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.restore();
    }

    _drawPivotPoint(ctx, armIndex) {
      const pivot = this.state.pivotPositions[armIndex];
      const collector = this.state.collectorPositions[armIndex];

      // Miniature brass gear spinning at the epicycle pivot
      SymbolRenderer.drawBrassGear(ctx, {
        x: pivot.x,
        y: pivot.y,
        outerR: 13.5,
        innerR: 10.5,
        hubR: 4.5,
        teeth: 10,
        spokes: 0,
        angle: collector.worldAngle * 2.0,
        alpha: 0.92,
      });

      // Raised brass pivot bearing cap & pin
      ctx.save();
      ctx.fillStyle = CONFIG.PALETTE.brassDark;
      ctx.strokeStyle = CONFIG.PALETTE.brassHighlight;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      SymbolRenderer.drawRivet(ctx, pivot.x, pivot.y, 2.6);
      ctx.restore();
    }

    _drawCircularCollector(ctx, armIndex) {
      const collector = this.state.collectorPositions[armIndex];
      const isHovered = this.hoveredCollector === collector;
      const isOverdrive = this.state.status === CONFIG.CENTRIFUGE_STATUS.OVERDRIVE;
      const r = collector.radius;

      ctx.save();
      ctx.translate(collector.x, collector.y);

      // Soft ambient containment aura + capture pulse ring
      const auraR = r * (isOverdrive || isHovered ? 2.1 : 1.7);
      const auraGrad = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, auraR);
      auraGrad.addColorStop(0, collector.color);
      auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha = isOverdrive || isHovered ? 0.38 : 0.22;
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (collector.capturePulse > 0) {
        const pulseR = r + (1 - collector.capturePulse) * 18;
        ctx.strokeStyle = collector.color;
        ctx.globalAlpha = collector.capturePulse * 0.85;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Outer antique brass collector bezel
      const rimGrad = ctx.createLinearGradient(-r, -r, r, r);
      rimGrad.addColorStop(0, CONFIG.PALETTE.brassHighlight);
      rimGrad.addColorStop(0.5, CONFIG.PALETTE.brassBright);
      rimGrad.addColorStop(1, CONFIG.PALETTE.brassShadow);

      ctx.fillStyle = "rgba(8, 12, 24, 0.92)";
      ctx.strokeStyle = isHovered || collector.bumpPulse > 0.1 ? "#ffffff" : rimGrad;
      ctx.lineWidth = isHovered ? 3.2 : 2.8 + collector.bumpPulse * 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner glowing containment core
      const coreGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 1, 0, 0, r - 3);
      coreGrad.addColorStop(0, "#ffffff");
      coreGrad.addColorStop(0.35, collector.color);
      coreGrad.addColorStop(1, "rgba(8, 14, 28, 0.95)");

      ctx.globalAlpha = this.state.status === CONFIG.CENTRIFUGE_STATUS.ARRESTED ? 0.45 : 0.85;
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r - 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Collector planetary/alchemical symbol etched inside lens
      SymbolRenderer.drawPlanetarySymbol(
        ctx,
        collector.symbol,
        0,
        0,
        r * 0.95,
        "rgba(255, 250, 230, 0.88)",
        1.2
      );

      // 4 miniature brass rivets on the collector bezel
      for (let k = 0; k < 4; k++) {
        const ra = collector.worldAngle + (k * Math.PI) / 2;
        SymbolRenderer.drawRivet(ctx, Math.cos(ra) * r, Math.sin(ra) * r, 1.7);
      }

      ctx.restore();
    }
  }

  class CentrifugeSystem {
    constructor(centrifugeSpecs = []) {
      this.centrifuges = [];
      for (let i = 0; i < centrifugeSpecs.length; i++) {
        this.addCentrifuge(centrifugeSpecs[i]);
      }
    }

    addCentrifuge(spec) {
      const unit = new EpicycleCentrifuge(spec);
      this.centrifuges.push(unit);
      return unit;
    }

    getPrimary() {
      return this.centrifuges[0] || null;
    }

    getById(id) {
      return this.centrifuges.find((unit) => unit.state.id === id) || null;
    }

    adjustAllDrives(delta) {
      for (let i = 0; i < this.centrifuges.length; i++) {
        this.centrifuges[i].adjustDrive(delta);
      }
    }

    resetAll() {
      for (let i = 0; i < this.centrifuges.length; i++) {
        this.centrifuges[i].reset();
      }
    }

    hasHoveredCollector() {
      return this.centrifuges.some((unit) => unit.hoveredCollector !== null);
    }

    update(dt, pointer, isPaused) {
      for (let i = 0; i < this.centrifuges.length; i++) {
        this.centrifuges[i].update(dt, pointer, isPaused);
      }
    }

    render(ctx, suppressTooltips = false) {
      for (let i = 0; i < this.centrifuges.length; i++) {
        this.centrifuges[i].render(ctx);
      }
      if (!suppressTooltips) {
        for (let i = 0; i < this.centrifuges.length; i++) {
          this.centrifuges[i].renderTooltip(ctx);
        }
      }
    }
  }

  /* ========================================================================
     7. MIXED ORE PARTICLE SYSTEM (COPPER, IRON & GOLD)
     ======================================================================== */

  class OreParticleSystem {
    constructor(centrifugeSystem) {
      this.centrifugeSystem = centrifugeSystem;
      this.particles = [];
      this.sparks = [];
      this.hoveredParticle = null;
      this.nextId = 1;
      this.collectedTotals = {
        copper: 0,
        iron: 0,
        gold: 0,
        cobalt: 0,
      };
      this.allowedTypes = ["copper", "iron", "gold"];
      this.spawnRate = 0;
      this.spawnCap = CONFIG.ORE_SIMULATION.PARTICLE_COUNT;
      this.hazardDarkClumps = false;
      this._spawnAcc = 0;

      this._seedInitialParticles();
    }

    _pickOreType() {
      const allowed = this.allowedTypes && this.allowedTypes.length ? this.allowedTypes : ["copper", "iron", "gold"];
      const types = Object.values(CONFIG.ORE_TYPES).filter((t) => allowed.indexOf(t.id) !== -1);
      const list = types.length ? types : [CONFIG.ORE_TYPES.copper];
      let totalWeight = 0;
      for (let i = 0; i < list.length; i++) totalWeight += list[i].spawnWeight;
      const roll = Math.random() * (totalWeight || 1);
      let cumulative = 0;
      for (let i = 0; i < list.length; i++) {
        cumulative += list[i].spawnWeight;
        if (roll <= cumulative) return list[i];
      }
      return list[0];
    }

    setLevelConfig({ oreTypes, oreSpawnRate, oreCap, hazardDarkClumps, extraStars } = {}) {
      this.allowedTypes = Array.isArray(oreTypes) && oreTypes.length ? oreTypes.slice() : ["copper", "iron", "gold"];
      this.spawnRate = Math.max(0, Number(oreSpawnRate) || 0);
      this.spawnCap = Math.max(6, Math.round(oreCap || CONFIG.ORE_SIMULATION.PARTICLE_COUNT));
      this.hazardDarkClumps = !!hazardDarkClumps;
      this._spawnAcc = 0;
      if (window.OrreryBackdrop) {
        window.OrreryBackdrop.extraStars = !!extraStars;
      }

      // Ensure existing particles match allowed types for this level and respect cap
      if (this.particles.length > this.spawnCap) {
        this.particles.length = this.spawnCap;
      }
      for (let i = 0; i < this.particles.length; i++) {
        if (!this.hazardDarkClumps && this.particles[i].isHazard) {
          this.particles[i].isHazard = false;
          delete this.particles[i].hazardType;
        }
        if (this.allowedTypes.indexOf(this.particles[i].type) === -1) {
          this._recycleParticle(this.particles[i]);
        }
      }
      const targetSeed = Math.min(this.spawnCap, CONFIG.ORE_SIMULATION.PARTICLE_COUNT);
      while (this.particles.length < targetSeed) {
        this.particles.push(this._createParticle());
      }
      // Seed 2 initial dark ore (Fe) clumps immediately when hazardDarkClumps is enabled
      if (this.hazardDarkClumps && this.particles.filter((p) => p.isHazard).length < 2) {
        for (let h = 0; h < 2 && this.particles.length > 0; h++) {
          const clump = this._createParticle(CONFIG.ORE_TYPES.iron);
          clump.isHazard = true;
          clump.hazardType = "darkClump";
          clump.radius = Math.min(9.2, clump.radius * 1.18);
          clump.mass = 1.5;
          if (this.particles.length < this.spawnCap) this.particles.push(clump);
          else this.particles[h] = clump;
        }
      }
    }

    _createParticle(typeSpec = this._pickOreType(), spawnAngle = Math.random() * Math.PI * 2) {
      const primary = this.centrifugeSystem.getPrimary();
      const cx = primary ? primary.config.x : CONFIG.LOGICAL_WIDTH * 0.5;
      const cy = primary ? primary.config.y : CONFIG.LOGICAL_HEIGHT * 0.5;
      const rMin = (primary ? primary.config.innerBoundaryRadius : 46) + 12;
      const rMax = (primary ? primary.config.outerBoundaryRadius : 290) - 12;

      // Area-uniform radial sampling inside the circular chamber
      const r = Math.sqrt(MathUtils.lerp(rMin * rMin, rMax * rMax, Math.random()));
      const x = cx + Math.cos(spawnAngle) * r;
      const y = cy + Math.sin(spawnAngle) * r;

      let size = MathUtils.lerp(typeSpec.minSize, typeSpec.maxSize, Math.random());
      let mass = typeSpec.mass;
      let isHazard = false;
      if (this.hazardDarkClumps && typeSpec.id === "iron" && Math.random() < 0.28) {
        const activeClumps = this.particles.filter((p) => p.isHazard).length;
        if (activeClumps < 3) {
          isHazard = true;
          size = Math.min(9.2, size * 1.18);
          mass = 1.5;
        }
      }
      const drive = primary ? primary.state.currentDrive : 1.0;
      const baseTangentSpeed = (28 + Math.random() * 44) * (drive === 0 ? 1 : Math.sign(drive));
      const tx = -Math.sin(spawnAngle);
      const ty = Math.cos(spawnAngle);

      return {
        id: this.nextId++,
        type: typeSpec.id,
        shape: typeSpec.shape,
        isHazard,
        hazardType: isHazard ? "darkClump" : null,
        position: { x, y },
        velocity: {
          vx: tx * baseTangentSpeed + (Math.random() - 0.5) * 18,
          vy: ty * baseTangentSpeed + (Math.random() - 0.5) * 18,
        },
        radius: size,
        mass,
        rotation: Math.random() * Math.PI * 2,
        spinSpeed: (Math.random() - 0.5) * 3.2,
        collected: false,
        collectionStatus: CONFIG.ORE_COLLECTION_STATUS.ORBITING,
        collectedBy: null,
        targetCentrifuge: null,
        targetCollector: null,
        collectProgress: 0,
        respawnTimer: 0,
        flashTimer: 0,
      };
    }

    _seedInitialParticles() {
      this.particles = [];
      const count = Math.min(this.spawnCap || CONFIG.ORE_SIMULATION.PARTICLE_COUNT, CONFIG.ORE_SIMULATION.PARTICLE_COUNT);
      for (let i = 0; i < count; i++) {
        this.particles.push(this._createParticle());
      }
    }

    reset() {
      this.collectedTotals.copper = 0;
      this.collectedTotals.iron = 0;
      this.collectedTotals.gold = 0;
      this.collectedTotals.cobalt = 0;
      this.sparks = [];
      this.hoveredParticle = null;
      this._spawnAcc = 0;
      this._seedInitialParticles();
    }

    /**
     * Injects a fresh burst of mixed ore particles near the outer feed rim.
     */
    spawnBurst(count = 6) {
      const primary = this.centrifugeSystem.getPrimary();
      const cx = primary ? primary.config.x : CONFIG.LOGICAL_WIDTH * 0.5;
      const cy = primary ? primary.config.y : CONFIG.LOGICAL_HEIGHT * 0.5;
      const rSpawn = (primary ? primary.config.outerBoundaryRadius : 290) - 18;

      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const particle = this._createParticle(this._pickOreType(), angle);
        particle.position.x = cx + Math.cos(angle) * rSpawn;
        particle.position.y = cy + Math.sin(angle) * rSpawn;
        particle.velocity.vx = -Math.cos(angle) * (40 + Math.random() * 35) - Math.sin(angle) * 45;
        particle.velocity.vy = -Math.sin(angle) * (40 + Math.random() * 35) + Math.cos(angle) * 45;
        particle.flashTimer = 0.2;
        this.particles.push(particle);
      }

      // Keep total particle pool bounded cleanly
      const maxPool = CONFIG.ORE_SIMULATION.PARTICLE_COUNT + 24;
      if (this.particles.length > maxPool) {
        this.particles.splice(0, this.particles.length - maxPool);
      }
    }

    _recycleParticle(particle) {
      const fresh = this._createParticle(this._pickOreType());
      particle.type = fresh.type;
      particle.shape = fresh.shape;
      particle.position.x = fresh.position.x;
      particle.position.y = fresh.position.y;
      particle.velocity.vx = fresh.velocity.vx;
      particle.velocity.vy = fresh.velocity.vy;
      particle.radius = fresh.radius;
      particle.mass = fresh.mass;
      particle.rotation = fresh.rotation;
      particle.spinSpeed = fresh.spinSpeed;
      particle.isHazard = fresh.isHazard;
      particle.hazardType = fresh.hazardType;
      particle.collected = false;
      particle.collectionStatus = CONFIG.ORE_COLLECTION_STATUS.ORBITING;
      particle.collectedBy = null;
      particle.targetCentrifuge = null;
      particle.targetCollector = null;
      particle.collectProgress = 0;
      particle.respawnTimer = 0;
      particle.flashTimer = 0.25;
      delete particle.__k;
      delete particle.__kType;
      delete particle.__k2;
      delete particle.__type2;
      delete particle.__lane;
      delete particle.__m2;
      delete particle.counted;
      delete particle.mistakeCounted;
      delete particle.__rej2;
      delete particle.__wall;
    }

    _emitSpark(x, y, color = CONFIG.PALETTE.brassHighlight) {
      if (this.sparks.length >= 24) {
        this.sparks.shift();
      }
      this.sparks.push({
        x,
        y,
        color,
        life: 1.0,
      });
    }

    _applySolidImpulse(particle, hit, contactX, contactY, surfVx, surfVy, restitution) {
      particle.position.x += hit.nx * hit.overlap;
      particle.position.y += hit.ny * hit.overlap;

      const relVx = particle.velocity.vx - surfVx;
      const relVy = particle.velocity.vy - surfVy;
      const relVn = relVx * hit.nx + relVy * hit.ny;

      if (relVn < 0) {
        const impulse = -(1 + restitution) * relVn;
        particle.velocity.vx += impulse * hit.nx + (surfVx - particle.velocity.vx) * 0.14;
        particle.velocity.vy += impulse * hit.ny + (surfVy - particle.velocity.vy) * 0.14;
        particle.spinSpeed += (Math.random() - 0.5) * 4.0;
        particle.flashTimer = 0.15;

        if (-relVn > 42) {
          this._emitSpark(contactX, contactY, CONFIG.PALETTE.brassHighlight);
        }
        return true;
      }
      return false;
    }

    _resolveCentrifugeStructures(particle, cent, isPaused) {
      const cx = cent.config.x;
      const cy = cent.config.y;
      const hubOmega = cent.state.rotationSpeeds.hubEffective;
      const epiWorldOmega = hubOmega + cent.state.rotationSpeeds.epicycleEffective;

      for (let a = 0; a < cent.config.armCount; a++) {
        const pivot = cent.state.pivotPositions[a];
        const col = cent.state.collectorPositions[a];

        // 1. Line-Circle: Primary tapered brass arm beam
        const armHit = Collision2D.lineCircle(
          pivot.armStartX,
          pivot.armStartY,
          pivot.x,
          pivot.y,
          6.5,
          4.2,
          particle.position.x,
          particle.position.y,
          particle.radius
        );
        if (armHit) {
          const armVx = -hubOmega * (armHit.closestY - cy);
          const armVy = hubOmega * (armHit.closestX - cx);
          this._applySolidImpulse(
            particle,
            armHit,
            armHit.closestX,
            armHit.closestY,
            armVx,
            armVy,
            CONFIG.ORE_SIMULATION.ARM_RESTITUTION
          );
        }

        // 2. Line-Circle: Secondary epicycle arm + counterweight shaft
        const epiHit = Collision2D.lineCircle(
          col.cwX,
          col.cwY,
          col.epiTipX,
          col.epiTipY,
          2.6,
          3.2,
          particle.position.x,
          particle.position.y,
          particle.radius
        );
        if (epiHit) {
          const epiVx = pivot.vx - epiWorldOmega * (epiHit.closestY - pivot.y);
          const epiVy = pivot.vy + epiWorldOmega * (epiHit.closestX - pivot.x);
          this._applySolidImpulse(
            particle,
            epiHit,
            epiHit.closestX,
            epiHit.closestY,
            epiVx,
            epiVy,
            CONFIG.ORE_SIMULATION.ARM_RESTITUTION
          );
        }

        // 3. Circle-Circle: Spinning brass pivot bearing gear
        const pivotHit = Collision2D.circleCircle(
          particle.position.x,
          particle.position.y,
          particle.radius,
          pivot.x,
          pivot.y,
          pivot.radius
        );
        if (pivotHit) {
          const gearRimSpeed = epiWorldOmega * 2.0 * pivot.radius * 0.25;
          const surfVx = pivot.vx - pivotHit.ny * gearRimSpeed;
          const surfVy = pivot.vy + pivotHit.nx * gearRimSpeed;
          this._applySolidImpulse(
            particle,
            pivotHit,
            pivot.x + pivotHit.nx * pivot.radius,
            pivot.y + pivotHit.ny * pivot.radius,
            surfVx,
            surfVy,
            CONFIG.ORE_SIMULATION.ARM_RESTITUTION
          );
        }

        // 4. Circle-Circle: Spherical brass counterweight bob
        const cwHit = Collision2D.circleCircle(
          particle.position.x,
          particle.position.y,
          particle.radius,
          col.cwX,
          col.cwY,
          col.cwRadius
        );
        if (cwHit) {
          this._applySolidImpulse(
            particle,
            cwHit,
            col.cwX + cwHit.nx * col.cwRadius,
            col.cwY + cwHit.ny * col.cwRadius,
            col.cwVx,
            col.cwVy,
            CONFIG.ORE_SIMULATION.ARM_RESTITUTION
          );
        }

        // 5. Circle-Circle: Circular collector ring (enter aperture or bounce off solid bezel)
        const collectorOuterR = col.radius + 1.5;
        const colHit = Collision2D.circleCircle(
          particle.position.x,
          particle.position.y,
          particle.radius,
          col.x,
          col.y,
          collectorOuterR
        );
        if (colHit) {
          const contactAngle = Math.atan2(colHit.ny, colHit.nx);
          const rearYokeAngle = col.worldAngle + Math.PI;
          const hitRearYoke =
            Math.abs(MathUtils.normalizeAngleDiff(contactAngle, rearYokeAngle)) < 0.55;
          const canCapture =
            !isPaused &&
            Math.abs(cent.state.currentDrive) > 0.05 &&
            col.captureCooldown <= 0 &&
            !hitRearYoke;

          if (canCapture) {
            particle.collectionStatus = CONFIG.ORE_COLLECTION_STATUS.COLLECTING;
            particle.collectedBy = col.id;
            particle.targetCentrifuge = cent;
            particle.targetCollector = col;
            particle.collectProgress = 0;
            col.captureCooldown = 0.22;
            return;
          }

          // Bounce off solid brass collector bezel / rear arm yoke
          const bounced = this._applySolidImpulse(
            particle,
            colHit,
            col.x + colHit.nx * collectorOuterR,
            col.y + colHit.ny * collectorOuterR,
            col.vx,
            col.vy,
            CONFIG.ORE_SIMULATION.ARM_RESTITUTION
          );
          if (bounced) {
            cent.triggerBumpPulse(a);
          }
        }
      }
    }

    _resolveParticleCollisions() {
      const count = this.particles.length;
      for (let i = 0; i < count; i++) {
        const a = this.particles[i];
        if (a.collectionStatus !== CONFIG.ORE_COLLECTION_STATUS.ORBITING) continue;

        for (let j = i + 1; j < count; j++) {
          const b = this.particles[j];
          if (b.collectionStatus !== CONFIG.ORE_COLLECTION_STATUS.ORBITING) continue;

          const hit = Collision2D.circleCircle(
            a.position.x,
            a.position.y,
            a.radius,
            b.position.x,
            b.position.y,
            b.radius
          );
          if (!hit) continue;

          const invMa = 1 / a.mass;
          const invMb = 1 / b.mass;
          const totalInvM = invMa + invMb;

          // Positional separation weighted by inverse mass
          const sepA = hit.overlap * (invMa / totalInvM);
          const sepB = hit.overlap * (invMb / totalInvM);
          a.position.x += hit.nx * sepA;
          a.position.y += hit.ny * sepA;
          b.position.x -= hit.nx * sepB;
          b.position.y -= hit.ny * sepB;

          const relVx = a.velocity.vx - b.velocity.vx;
          const relVy = a.velocity.vy - b.velocity.vy;
          const relVn = relVx * hit.nx + relVy * hit.ny;

          if (relVn < 0) {
            const restitution = 0.84;
            const jImpulse = (-(1 + restitution) * relVn) / totalInvM;
            a.velocity.vx += jImpulse * invMa * hit.nx;
            a.velocity.vy += jImpulse * invMa * hit.ny;
            b.velocity.vx -= jImpulse * invMb * hit.nx;
            b.velocity.vy -= jImpulse * invMb * hit.ny;
          }
        }
      }
    }

    _resolveCircularBoundaries(particle, centrifuge) {
      const cx = centrifuge.config.x;
      const cy = centrifuge.config.y;
      const innerR = centrifuge.config.innerBoundaryRadius;
      const outerR = centrifuge.config.outerBoundaryRadius;

      const dx = particle.position.x - cx;
      const dy = particle.position.y - cy;
      let dist = Math.hypot(dx, dy);

      let rx = 1;
      let ry = 0;
      if (dist > 1e-4) {
        rx = dx / dist;
        ry = dy / dist;
      }

      // Inner circular hub collar boundary
      const minCenterDist = innerR + particle.radius;
      if (dist < minCenterDist) {
        particle.position.x = cx + rx * minCenterDist;
        particle.position.y = cy + ry * minCenterDist;

        const vn = particle.velocity.vx * rx + particle.velocity.vy * ry;
        if (vn < 0) {
          particle.velocity.vx -= (1 + CONFIG.ORE_SIMULATION.WALL_RESTITUTION) * vn * rx;
          particle.velocity.vy -= (1 + CONFIG.ORE_SIMULATION.WALL_RESTITUTION) * vn * ry;
          particle.flashTimer = 0.12;
        }
        return;
      }

      // Outer circular chamber boundary
      const maxCenterDist = outerR - particle.radius;
      if (dist > maxCenterDist) {
        particle.position.x = cx + rx * maxCenterDist;
        particle.position.y = cy + ry * maxCenterDist;

        const vn = particle.velocity.vx * rx + particle.velocity.vy * ry;
        if (vn > 0) {
          particle.velocity.vx -= (1 + CONFIG.ORE_SIMULATION.WALL_RESTITUTION) * vn * rx;
          particle.velocity.vy -= (1 + CONFIG.ORE_SIMULATION.WALL_RESTITUTION) * vn * ry;
          particle.flashTimer = 0.12;
        }
      }
    }

    update(dt, pointer, isPaused) {
      const centrifuges = this.centrifugeSystem.centrifuges;
      const primary = this.centrifugeSystem.getPrimary();
      this.hoveredParticle = null;

      // Timed per-level ore injection up to configured oreCap
      if (!isPaused && this.spawnRate > 0) {
        this._spawnAcc += this.spawnRate * dt;
        while (this._spawnAcc >= 1) {
          this._spawnAcc -= 1;
          if (this.particles.length < this.spawnCap) {
            const p = this._createParticle(this._pickOreType());
            p.flashTimer = 0.2;
            this.particles.push(p);
          }
        }
      }

      // Decay collision impact sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        this.sparks[i].life -= dt * 4.5;
        if (this.sparks[i].life <= 0) {
          this.sparks.splice(i, 1);
        }
      }

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.flashTimer > 0) {
          p.flashTimer = Math.max(0, p.flashTimer - dt);
        }

        // 1. Collected particles wait briefly then replenish the chamber
        if (p.collectionStatus === CONFIG.ORE_COLLECTION_STATUS.COLLECTED) {
          if (!isPaused) {
            p.respawnTimer -= dt;
            if (p.respawnTimer <= 0) {
              this._recycleParticle(p);
            }
          }
          continue;
        }

        // 2. Collecting particles spiral inward into their capturing collector dish
        if (p.collectionStatus === CONFIG.ORE_COLLECTION_STATUS.COLLECTING) {
          const col = p.targetCollector;
          if (!col) {
            this._recycleParticle(p);
            continue;
          }
          p.collectProgress = Math.min(1, p.collectProgress + dt * 4.2);
          p.position.x = MathUtils.lerp(p.position.x, col.x, Math.min(1, dt * 18));
          p.position.y = MathUtils.lerp(p.position.y, col.y, Math.min(1, dt * 18));
          p.rotation += p.spinSpeed * dt * 2.2;

          if (p.collectProgress >= 1) {
            p.collectionStatus = CONFIG.ORE_COLLECTION_STATUS.COLLECTED;
            p.collected = true;
            this.collectedTotals[p.type] = (this.collectedTotals[p.type] || 0) + 1;
            if (p.targetCentrifuge) {
              p.targetCentrifuge.triggerCapturePulse(col.armIndex);
            }
            p.respawnTimer = MathUtils.lerp(
              CONFIG.ORE_SIMULATION.RESPAWN_DELAY_MIN,
              CONFIG.ORE_SIMULATION.RESPAWN_DELAY_MAX,
              Math.random()
            );
          }
          continue;
        }

        // 3. Active orbiting forces driven by centrifuge swirl
        if (primary) {
          const cx = primary.config.x;
          const cy = primary.config.y;
          const drive = primary.state.currentDrive;
          const dx = p.position.x - cx;
          const dy = p.position.y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const rx = dx / dist;
          const ry = dy / dist;
          const tx = -ry;
          const ty = rx;

          if (Math.abs(drive) > 0.005) {
            const swirlForce = (CONFIG.ORE_SIMULATION.SWIRL_ACCEL * drive) / p.mass;
            const centrifugalForce = drive * drive * p.mass * 9.5;
            p.velocity.vx += (tx * swirlForce + rx * centrifugalForce) * dt;
            p.velocity.vy += (ty * swirlForce + ry * centrifugalForce) * dt;
          }

          const dragRate = Math.abs(drive) > 0.02 ? CONFIG.ORE_SIMULATION.DRAG : 2.6;
          const damp = Math.exp(-dragRate * dt);
          p.velocity.vx *= damp;
          p.velocity.vy *= damp;
          if (Math.abs(drive) <= 0.02) {
            p.spinSpeed *= damp;
          }
        }

        // Clamp velocity and integrate position
        const speed = Math.hypot(p.velocity.vx, p.velocity.vy);
        if (speed > CONFIG.ORE_SIMULATION.MAX_SPEED) {
          const s = CONFIG.ORE_SIMULATION.MAX_SPEED / speed;
          p.velocity.vx *= s;
          p.velocity.vy *= s;
        }

        if (!isPaused || speed > 0.4) {
          p.position.x += p.velocity.vx * dt;
          p.position.y += p.velocity.vy * dt;
          p.rotation += p.spinSpeed * dt;
        }

        // 4. Sprite collisions with rotating arms, pivot gears, counterweights, collectors & walls
        for (let c = 0; c < centrifuges.length; c++) {
          const cent = centrifuges[c];
          this._resolveCentrifugeStructures(p, cent, isPaused);
          if (p.collectionStatus !== CONFIG.ORE_COLLECTION_STATUS.ORBITING) break;
          this._resolveCircularBoundaries(p, cent);
        }
      }

      // 5. Particle-particle circle collisions & final boundary clamp for stability
      this._resolveParticleCollisions();

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.collectionStatus !== CONFIG.ORE_COLLECTION_STATUS.ORBITING) continue;

        for (let c = 0; c < centrifuges.length; c++) {
          this._resolveCircularBoundaries(p, centrifuges[c]);
        }

        if (pointer.inside) {
          const hitR = p.radius + 7;
          if (
            MathUtils.distanceSq(pointer.x, pointer.y, p.position.x, p.position.y) <=
            hitR * hitR
          ) {
            this.hoveredParticle = p;
          }
        }
      }
    }

    render(ctx) {
      ctx.save();

      this._drawChamberBoundaries(ctx);

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.collectionStatus === CONFIG.ORE_COLLECTION_STATUS.COLLECTED) continue;
        this._drawOreParticle(ctx, p);
      }

      for (let i = 0; i < this.sparks.length; i++) {
        const s = this.sparks[i];
        ctx.fillStyle = s.color;
        ctx.globalAlpha = Math.max(0, s.life * 0.8);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.2 + s.life * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    renderTooltip(ctx) {
      if (!this.hoveredParticle) return;
      const p = this.hoveredParticle;
      const spec = CONFIG.ORE_TYPES[p.type];
      const boxW = 186;
      const boxH = 54;
      const bx = MathUtils.clamp(p.position.x + 18, 16, CONFIG.LOGICAL_WIDTH - boxW - 16);
      const by = MathUtils.clamp(p.position.y - boxH - 12, 16, CONFIG.LOGICAL_HEIGHT - boxH - 16);

      ctx.save();
      ctx.fillStyle = "rgba(6, 10, 22, 0.94)";
      ctx.strokeStyle = spec.colorMid;
      ctx.lineWidth = 1.2;
      MathUtils.roundedRectPath(ctx, bx, by, boxW, boxH, 5);
      ctx.fill();
      ctx.stroke();

      // Draw mini ore shape preview inside tooltip
      ctx.save();
      ctx.translate(bx + 18, by + 27);
      this._drawShapePath(ctx, p.shape, 7);
      ctx.fillStyle = spec.colorMid;
      ctx.fill();
      ctx.strokeStyle = spec.colorLight;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = spec.colorLight;
      ctx.font = '600 11.5px Georgia, "Times New Roman", serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`${spec.label.toUpperCase()} ORE (${spec.symbol})`, bx + 34, by + 8);

      const speed = Math.hypot(p.velocity.vx, p.velocity.vy);
      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '10.5px "Courier New", monospace';
      ctx.fillText(`STATUS: ${p.collectionStatus}`, bx + 34, by + 24);
      ctx.fillText(`VEL: ${speed.toFixed(0)} px/s · M:${p.mass.toFixed(1)}`, bx + 34, by + 37);
      ctx.restore();
    }

    _drawChamberBoundaries(ctx) {
      const centrifuges = this.centrifugeSystem.centrifuges;
      ctx.save();
      for (let i = 0; i < centrifuges.length; i++) {
        const c = centrifuges[i].config;

        // Inner circular containment collar
        ctx.strokeStyle = "rgba(221, 180, 84, 0.24)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.innerBoundaryRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Outer circular chamber wall rim (just inside outer astrolabe ring)
        ctx.strokeStyle = "rgba(250, 231, 172, 0.28)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.outerBoundaryRadius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawOreParticle(ctx, p) {
      const spec = CONFIG.ORE_TYPES[p.type];
      const isHovered = this.hoveredParticle === p;
      const scale =
        p.collectionStatus === CONFIG.ORE_COLLECTION_STATUS.COLLECTING
          ? Math.max(0.2, 1 - p.collectProgress * 0.75)
          : 1;
      const r = p.radius * scale;

      ctx.save();
      ctx.translate(p.position.x, p.position.y);
      ctx.rotate(p.rotation);

      // Subtle luminescence / impact glint
      if (p.isHazard) {
        const glowR = r * 2.5;
        const grad = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, glowR);
        grad.addColorStop(0, "rgba(239, 83, 80, 0.55)");
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === "gold" || p.flashTimer > 0 || isHovered) {
        const glowR = r * (p.flashTimer > 0 || isHovered ? 2.5 : 2.0);
        const grad = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, glowR);
        grad.addColorStop(0, p.flashTimer > 0 ? "rgba(255, 250, 220, 0.65)" : spec.glow);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distinct geometric silhouette by ore type
      this._drawShapePath(ctx, p.shape, r);

      const oreGrad = ctx.createLinearGradient(-r, -r, r, r);
      if (p.isHazard) {
        oreGrad.addColorStop(0, "#4e5664");
        oreGrad.addColorStop(0.55, "#232834");
        oreGrad.addColorStop(1, "#0d0f15");
      } else {
        oreGrad.addColorStop(0, spec.colorLight);
        oreGrad.addColorStop(0.55, spec.colorMid);
        oreGrad.addColorStop(1, spec.colorDark);
      }

      ctx.fillStyle = oreGrad;
      ctx.fill();

      ctx.strokeStyle = p.isHazard ? "#ff5252" : (isHovered ? "#ffffff" : "rgba(255, 245, 220, 0.72)");
      ctx.lineWidth = p.isHazard ? 1.6 : (isHovered ? 1.5 : 0.9);
      ctx.stroke();

      if (p.isHazard) {
        ctx.strokeStyle = "#ff8a80";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, -r * 0.45);
        ctx.lineTo(r * 0.45, r * 0.45);
        ctx.moveTo(r * 0.45, -r * 0.45);
        ctx.lineTo(-r * 0.45, r * 0.45);
        ctx.stroke();
      } else {
        // Inner facet highlight line for metallic crystal depth
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, -r * 0.2);
        ctx.lineTo(0, -r * 0.55);
        ctx.lineTo(r * 0.35, -r * 0.1);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawShapePath(ctx, shape, r) {
      ctx.beginPath();
      if (shape === "diamond") {
        // Faceted copper lozenge
        ctx.moveTo(0, -r * 1.25);
        ctx.lineTo(r * 0.92, 0);
        ctx.lineTo(0, r * 1.25);
        ctx.lineTo(-r * 0.92, 0);
      } else if (shape === "hexagon") {
        // Heavy angular iron hex nugget
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const jitter = i % 2 === 0 ? 1.04 : 0.9;
          const px = Math.cos(a) * r * jitter;
          const py = Math.sin(a) * r * jitter;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      } else if (shape === "star4") {
        // 4-point cobalt facet star
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? r * 1.3 : r * 0.48;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      } else {
        // Luminous 6-point gold crystal shard
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const rad = i % 2 === 0 ? r * 1.32 : r * 0.56;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      }
      ctx.closePath();
    }
  }

  /* ========================================================================
     8. ANCIENT BRASS ORRERY MECHANISM & CELESTIAL BODIES
     ======================================================================== */

  class OrrerySystem {
    constructor(centerX, centerY) {
      this.cx = centerX;
      this.cy = centerY;
      this.epochSeconds = 0;
      this.gearRotation = 0;
      this.astrolabeRotation = 0;

      this.targetDrive = CONFIG.DRIVE.DEFAULT_SPEED;
      this.currentDrive = CONFIG.DRIVE.DEFAULT_SPEED;

      this.sunRadius = 26;
      this.outerChassisRadius = 320;
      this.hoveredBody = null;

      this.bodies = CONFIG.ORBITALS.map((spec) => ({
        ...spec,
        angle: spec.startAngle,
        moonAngle: spec.startAngle * 1.7,
        x: centerX + Math.cos(spec.startAngle) * spec.radius,
        y: centerY + Math.sin(spec.startAngle) * spec.radius,
      }));

      // 12 classical celestial symbols arranged around the outer brass zodiacal ring
      this.zodiacRingSymbols = [
        "sun",
        "mercury",
        "venus",
        "terra",
        "mars",
        "jupiter",
        "saturn",
        "crescent",
        "compass",
        "venus",
        "mars",
        "jupiter",
      ];
    }

    adjustDrive(delta) {
      this.targetDrive = MathUtils.clamp(
        Math.round((this.targetDrive + delta) * 100) / 100,
        CONFIG.DRIVE.MIN_SPEED,
        CONFIG.DRIVE.MAX_SPEED
      );
    }

    reset() {
      this.targetDrive = CONFIG.DRIVE.DEFAULT_SPEED;
      this.epochSeconds = 0;
      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        body.angle = body.startAngle;
        body.moonAngle = body.startAngle * 1.7;
        body.x = this.cx + Math.cos(body.angle) * body.radius;
        body.y = this.cy + Math.sin(body.angle) * body.radius;
      }
    }

    isPointOnSun(x, y) {
      return MathUtils.distanceSq(x, y, this.cx, this.cy) <= (this.sunRadius + 14) ** 2;
    }

    update(dt, pointer, isPaused) {
      const effectiveTarget = isPaused ? 0 : this.targetDrive;
      const blend = 1 - Math.exp(-CONFIG.DRIVE.SMOOTHING * dt);
      this.currentDrive = MathUtils.lerp(this.currentDrive, effectiveTarget, blend);

      if (Math.abs(this.currentDrive) > 0.0005) {
        this.epochSeconds += dt * this.currentDrive;
        this.gearRotation += dt * 0.55 * this.currentDrive;
        this.astrolabeRotation -= dt * 0.06 * this.currentDrive;
      }

      this.hoveredBody = null;

      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        body.angle += body.baseSpeed * this.currentDrive * dt;
        if (body.hasMoon) {
          body.moonAngle += 3.1 * this.currentDrive * dt;
        }

        body.x = this.cx + Math.cos(body.angle) * body.radius;
        body.y = this.cy + Math.sin(body.angle) * body.radius;

        if (pointer.inside) {
          const hitRadius = body.bodyRadius + 12;
          if (MathUtils.distanceSq(pointer.x, pointer.y, body.x, body.y) <= hitRadius * hitRadius) {
            this.hoveredBody = body;
          }
        }
      }
    }

    render(ctx, suppressTooltip = false) {
      ctx.save();

      this._drawFlankingGearTrains(ctx);
      this._drawChassisStruts(ctx);
      this._drawOuterAstrolabeRing(ctx);
      this._drawInnerGearwork(ctx);
      this._drawOrbitTracks(ctx);
      this._drawMechanicalArms(ctx);
      this._drawSun(ctx);
      this._drawBodies(ctx);

      if (this.hoveredBody && !suppressTooltip) {
        this._drawBodyTooltip(ctx, this.hoveredBody);
      }

      ctx.restore();
    }

    _drawFlankingGearTrains(ctx) {
      // Symmetrical antique brass gear trains flanking the central chassis (within x: 220..1060)
      const sides = [-1, 1];
      for (let s = 0; s < sides.length; s++) {
        const dir = sides[s];

        // Primary drive gear tangent to the outer chassis rim (366 - 46 = 320)
        const g1x = this.cx + dir * 366;
        const g1y = this.cy;
        // Secondary upper idler gear (distance ~72.8 matches pitch radii 42 + 30.5)
        const g2x = this.cx + dir * 410;
        const g2y = this.cy - 58;
        // Lower escapement balance wheel (distance ~68.8 matches pitch radii 42 + 27)
        const g3x = this.cx + dir * 406;
        const g3y = this.cy + 56;

        // Brass mounting bridge frame behind the flanking gears
        ctx.save();
        ctx.strokeStyle = "rgba(221, 180, 84, 0.38)";
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(this.cx + dir * 316, this.cy);
        ctx.lineTo(g1x, g1y);
        ctx.lineTo(g2x, g2y);
        ctx.moveTo(g1x, g1y);
        ctx.lineTo(g3x, g3y);
        ctx.stroke();

        ctx.strokeStyle = "rgba(36, 23, 5, 0.85)";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        // Meshing gears (ratio-matched angular velocities)
        SymbolRenderer.drawBrassGear(ctx, {
          x: g1x,
          y: g1y,
          outerR: 46,
          innerR: 38,
          teeth: 20,
          spokes: 6,
          angle: this.gearRotation * dir,
          alpha: 0.78,
        });

        SymbolRenderer.drawBrassGear(ctx, {
          x: g2x,
          y: g2y,
          outerR: 34,
          innerR: 27,
          teeth: 14,
          spokes: 5,
          angle: -this.gearRotation * (20 / 14) * dir + 0.12,
          alpha: 0.70,
        });

        SymbolRenderer.drawBrassGear(ctx, {
          x: g3x,
          y: g3y,
          outerR: 30,
          innerR: 24,
          teeth: 12,
          spokes: 4,
          angle: -this.gearRotation * (20 / 12) * dir + 0.25,
          alpha: 0.70,
        });

        // Brass axle rivets on flanking bridge
        SymbolRenderer.drawRivet(ctx, this.cx + dir * 318, this.cy, 3.2);
      }
    }

    _drawChassisStruts(ctx) {
      // Four diagonal antique brass structural arms anchoring the concentric rings
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const theta = Math.PI * 0.25 + (i * Math.PI) / 2;
        const rStart = 58;
        const rEnd = this.outerChassisRadius - 12;

        const x1 = this.cx + Math.cos(theta) * rStart;
        const y1 = this.cy + Math.sin(theta) * rStart;
        const x2 = this.cx + Math.cos(theta) * rEnd;
        const y2 = this.cy + Math.sin(theta) * rEnd;

        const strutGrad = ctx.createLinearGradient(x1, y1, x2, y2);
        strutGrad.addColorStop(0, "rgba(166, 122, 40, 0.25)");
        strutGrad.addColorStop(0.5, "rgba(221, 180, 84, 0.16)");
        strutGrad.addColorStop(1, "rgba(250, 231, 172, 0.34)");

        ctx.strokeStyle = strutGrad;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Fine center groove
        ctx.strokeStyle = "rgba(36, 23, 5, 0.65)";
        ctx.lineWidth = 1;
        ctx.stroke();

        SymbolRenderer.drawRivet(ctx, x2, y2, 3);
      }
      ctx.restore();
    }

    _drawOuterAstrolabeRing(ctx) {
      const outerR = this.outerChassisRadius;
      const innerR = outerR - 24;
      const midR = (outerR + innerR) * 0.5;

      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.rotate(this.astrolabeRotation);

      // Dark metallic inlaid band between brass rims
      ctx.beginPath();
      ctx.arc(0, 0, midR, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(18, 14, 10, 0.72)";
      ctx.lineWidth = outerR - innerR;
      ctx.stroke();

      // Polished outer and inner brass rims
      ctx.strokeStyle = "rgba(250, 231, 172, 0.58)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(221, 180, 84, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.stroke();

      // 72 degree tick marks around the brass bezel
      for (let i = 0; i < 72; i++) {
        const theta = (i / 72) * Math.PI * 2;
        const isMajor = i % 6 === 0;
        const r1 = isMajor ? innerR - 4 : innerR + 1;
        const r2 = isMajor ? innerR + 7 : innerR + 5;

        ctx.strokeStyle = isMajor
          ? "rgba(250, 231, 172, 0.65)"
          : "rgba(221, 180, 84, 0.28)";
        ctx.lineWidth = isMajor ? 1.6 : 1;

        ctx.beginPath();
        ctx.moveTo(Math.cos(theta) * r1, Math.sin(theta) * r1);
        ctx.lineTo(Math.cos(theta) * r2, Math.sin(theta) * r2);
        ctx.stroke();
      }

      // 12 engraved golden planetary/celestial symbol medallions around the outer ring
      for (let i = 0; i < 12; i++) {
        const theta = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
        const mx = Math.cos(theta) * (midR + 1);
        const my = Math.sin(theta) * (midR + 1);

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(theta + Math.PI * 0.5);

        ctx.fillStyle = "rgba(10, 14, 28, 0.88)";
        ctx.strokeStyle = "rgba(221, 180, 84, 0.6)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        SymbolRenderer.drawPlanetarySymbol(
          ctx,
          this.zodiacRingSymbols[i],
          0,
          0,
          11,
          CONFIG.PALETTE.brassHighlight,
          1.2
        );
        ctx.restore();
      }

      ctx.restore();
    }

    _drawInnerGearwork(ctx) {
      // Multi-layered central brass gear train + rotating reticle beneath the sun
      SymbolRenderer.drawBrassGear(ctx, {
        x: this.cx,
        y: this.cy,
        outerR: 58,
        innerR: 48,
        teeth: 22,
        spokes: 6,
        angle: this.gearRotation * 0.6,
        alpha: 0.50,
      });

      SymbolRenderer.drawBrassGear(ctx, {
        x: this.cx,
        y: this.cy,
        outerR: 44,
        innerR: 36,
        teeth: 16,
        spokes: 5,
        angle: -this.gearRotation * 1.1,
        alpha: 0.66,
      });

      // Delicate rotating astrolabe crosshair ring around the sun
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.rotate(-this.gearRotation * 0.35);
      ctx.strokeStyle = "rgba(250, 231, 172, 0.28)";
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawOrbitTracks(ctx) {
      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        const isHovered = this.hoveredBody === body;

        // Primary orbital ring
        ctx.strokeStyle = isHovered ? CONFIG.PALETTE.brassHighlight : body.ringTint;
        ctx.lineWidth = isHovered ? 2 : 1.15;
        ctx.beginPath();
        ctx.arc(this.cx, this.cy, body.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle inner brass Vernier track arc that rotates slowly
        ctx.save();
        ctx.translate(this.cx, this.cy);
        ctx.rotate(this.astrolabeRotation * (i % 2 === 0 ? 1.4 : -1.2));
        ctx.strokeStyle = "rgba(221, 180, 84, 0.14)";
        ctx.lineWidth = 1;
        ctx.setLineDash([12, 22]);
        ctx.beginPath();
        ctx.arc(0, 0, body.radius - 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawMechanicalArms(ctx) {
      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        const dx = Math.cos(body.angle);
        const dy = Math.sin(body.angle);

        // Delicate celestial guide line linking central spindle to each planet
        const armGrad = ctx.createLinearGradient(this.cx, this.cy, body.x, body.y);
        armGrad.addColorStop(0, "rgba(221, 180, 84, 0.04)");
        armGrad.addColorStop(0.6, "rgba(221, 180, 84, 0.12)");
        armGrad.addColorStop(1, "rgba(250, 231, 172, 0.24)");

        ctx.strokeStyle = armGrad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.cx + dx * 42, this.cy + dy * 42);
        ctx.lineTo(body.x, body.y);
        ctx.stroke();
      }
    }

    _drawSun(ctx) {
      // Animated subtle solar rays behind corona
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.rotate(this.gearRotation * 0.25);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rInner = this.sunRadius + 4;
        const rOuter = i % 2 === 0 ? this.sunRadius + 22 : this.sunRadius + 14;
        ctx.strokeStyle = "rgba(255, 204, 92, 0.35)";
        ctx.lineWidth = i % 2 === 0 ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rInner, Math.sin(a) * rInner);
        ctx.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
        ctx.stroke();
      }
      ctx.restore();

      // Radiant solar corona glow
      const corona = ctx.createRadialGradient(
        this.cx,
        this.cy,
        this.sunRadius * 0.35,
        this.cx,
        this.cy,
        this.sunRadius * 3.1
      );
      corona.addColorStop(0, CONFIG.PALETTE.sunCorona);
      corona.addColorStop(0.55, "rgba(221, 180, 84, 0.12)");
      corona.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.sunRadius * 3.1, 0, Math.PI * 2);
      ctx.fill();

      // Sun sphere
      const sunGrad = ctx.createRadialGradient(
        this.cx - 7,
        this.cy - 7,
        3,
        this.cx,
        this.cy,
        this.sunRadius
      );
      sunGrad.addColorStop(0, CONFIG.PALETTE.sunCore);
      sunGrad.addColorStop(0.55, CONFIG.PALETTE.sunAmber);
      sunGrad.addColorStop(1, CONFIG.PALETTE.sunEdge);

      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.sunRadius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle engraved solar glyph inside the sun core
      SymbolRenderer.drawPlanetarySymbol(
        ctx,
        "sun",
        this.cx,
        this.cy,
        16,
        "rgba(120, 56, 6, 0.45)",
        1.2
      );

      // Riveted brass containment bezel around sun
      ctx.strokeStyle = CONFIG.PALETTE.brassHighlight;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.sunRadius + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    _drawBodies(ctx) {
      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        const isHovered = this.hoveredBody === body;

        // Golden orbital wake arc behind the planet
        const trailSpan = MathUtils.clamp(0.45 * Math.abs(this.currentDrive), 0.12, 0.78);
        const dir = this.currentDrive >= 0 ? -1 : 1;
        ctx.strokeStyle = isHovered
          ? "rgba(250, 231, 172, 0.78)"
          : "rgba(221, 180, 84, 0.42)";
        ctx.lineWidth = isHovered ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.arc(
          this.cx,
          this.cy,
          body.radius,
          body.angle,
          body.angle + trailSpan * dir,
          dir < 0
        );
        ctx.stroke();

        // Planetary ring (Chronos V)
        if (body.hasPlanetaryRing) {
          ctx.save();
          ctx.translate(body.x, body.y);
          ctx.rotate(body.angle + 0.45);
          ctx.strokeStyle = "rgba(250, 231, 172, 0.72)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, body.bodyRadius * 1.95, body.bodyRadius * 0.62, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Planet sphere shaded toward central sun
        const sunDirX = (this.cx - body.x) / body.radius;
        const sunDirY = (this.cy - body.y) / body.radius;
        const highlightX = body.x + sunDirX * body.bodyRadius * 0.42;
        const highlightY = body.y + sunDirY * body.bodyRadius * 0.42;

        const planetGrad = ctx.createRadialGradient(
          highlightX,
          highlightY,
          body.bodyRadius * 0.12,
          body.x,
          body.y,
          body.bodyRadius
        );
        planetGrad.addColorStop(0, body.colorLight);
        planetGrad.addColorStop(1, body.colorDark);

        ctx.fillStyle = planetGrad;
        ctx.beginPath();
        ctx.arc(body.x, body.y, body.bodyRadius, 0, Math.PI * 2);
        ctx.fill();

        // Ornate brass gimbal collar around each planet
        ctx.strokeStyle = isHovered ? CONFIG.PALETTE.brassHighlight : CONFIG.PALETTE.brassBright;
        ctx.lineWidth = isHovered ? 2.2 : 1.35;
        ctx.beginPath();
        ctx.arc(body.x, body.y, body.bodyRadius + 2.5, 0, Math.PI * 2);
        ctx.stroke();

        // Small tangent planetary symbol marker next to the gimbal
        const badgeDist = body.bodyRadius + 13;
        const bx = body.x + Math.cos(body.angle) * badgeDist;
        const by = body.y + Math.sin(body.angle) * badgeDist;
        SymbolRenderer.drawPlanetarySymbol(
          ctx,
          body.symbol,
          bx,
          by,
          10,
          isHovered ? CONFIG.PALETTE.brassHighlight : "rgba(250, 231, 172, 0.62)",
          1.15
        );

        // Orbiting moonlet (Caelum III)
        if (body.hasMoon) {
          const moonOrbitR = body.bodyRadius + 13;
          const mx = body.x + Math.cos(body.moonAngle) * moonOrbitR;
          const my = body.y + Math.sin(body.moonAngle) * moonOrbitR;

          ctx.strokeStyle = "rgba(221, 180, 84, 0.24)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(body.x, body.y, moonOrbitR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = "#e0eaf5";
          ctx.beginPath();
          ctx.arc(mx, my, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawBodyTooltip(ctx, body) {
      const boxW = 168;
      const boxH = 48;
      const rawX = body.x + 20;
      const rawY = body.y - boxH - 14;
      const bx = MathUtils.clamp(rawX, 16, CONFIG.LOGICAL_WIDTH - boxW - 16);
      const by = MathUtils.clamp(rawY, 16, CONFIG.LOGICAL_HEIGHT - boxH - 16);

      ctx.save();
      ctx.fillStyle = "rgba(6, 10, 22, 0.92)";
      ctx.strokeStyle = CONFIG.PALETTE.brassBright;
      ctx.lineWidth = 1.2;
      MathUtils.roundedRectPath(ctx, bx, by, boxW, boxH, 5);
      ctx.fill();
      ctx.stroke();

      // Planetary symbol emblem inside tooltip
      SymbolRenderer.drawPlanetarySymbol(
        ctx,
        body.symbol,
        bx + 18,
        by + 24,
        16,
        CONFIG.PALETTE.brassHighlight,
        1.4
      );

      ctx.fillStyle = CONFIG.PALETTE.brassHighlight;
      ctx.font = '600 12px Georgia, "Times New Roman", serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(body.name.toUpperCase(), bx + 34, by + 8);

      const deg = (((body.angle * 180) / Math.PI) % 360 + 360) % 360;
      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '11px "Courier New", monospace';
      ctx.fillText(`R:${body.radius}  ${deg.toFixed(0)}°`, bx + 34, by + 26);
      ctx.restore();
    }
  }

  /* ========================================================================
     9. HUD & BRASS FILIGREE RENDERER
     ======================================================================== */

  class HudRenderer {
    render(ctx, gameState, orrery, centrifuges, oreSystem) {
      const w = CONFIG.LOGICAL_WIDTH;
      const h = CONFIG.LOGICAL_HEIGHT;

      ctx.save();
      this._drawCornerFiligree(ctx, w, h);
      if (window.hudVisible !== false) {
        this._drawTelemetryPlate(ctx, w, gameState, orrery, centrifuges);
        this._drawControlsHint(ctx, w, h, gameState);
      }
      ctx.restore();
    }

    _drawCornerFiligree(ctx, w, h) {
      const pad = 18;
      const len = 32;
      ctx.strokeStyle = "rgba(221, 180, 84, 0.48)";
      ctx.lineWidth = 1.5;

      const corners = [
        [pad, pad, 1, 1],
        [w - pad, pad, -1, 1],
        [pad, h - pad, 1, -1],
        [w - pad, h - pad, -1, -1],
      ];

      for (let i = 0; i < corners.length; i++) {
        const [x, y, sx, sy] = corners[i];
        ctx.beginPath();
        ctx.moveTo(x, y + len * sy);
        ctx.lineTo(x, y);
        ctx.lineTo(x + len * sx, y);
        ctx.stroke();

        // Small brass corner arc & rivet
        ctx.beginPath();
        ctx.arc(x + 8 * sx, y + 8 * sy, 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(250, 231, 172, 0.35)";
        ctx.stroke();
        ctx.strokeStyle = "rgba(221, 180, 84, 0.48)";

        SymbolRenderer.drawRivet(ctx, x + 8 * sx, y + 8 * sy, 2);
      }
    }

    _drawTitlePlate(ctx) {
      // Positioned cleanly in top-left corner away from central orrery & left gears
      ctx.fillStyle = "rgba(7, 11, 24, 0.72)";
      ctx.strokeStyle = "rgba(221, 180, 84, 0.34)";
      ctx.lineWidth = 1;
      MathUtils.roundedRectPath(ctx, 32, 24, 248, 52, 4);
      ctx.fill();
      ctx.stroke();

      SymbolRenderer.drawPlanetarySymbol(
        ctx,
        "compass",
        52,
        50,
        18,
        CONFIG.PALETTE.brassHighlight,
        1.3
      );

      ctx.textAlign = "left";
      ctx.textBaseline = "top";

      ctx.fillStyle = CONFIG.PALETTE.brassHighlight;
      ctx.font = '600 16px Georgia, "Times New Roman", serif';
      ctx.fillText("ORRERY CENTRIFUGE", 70, 32);

      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '10.5px "Courier New", monospace';
      ctx.fillText("ASTRONOMICAL MECHANISM", 70, 54);
    }

    _drawOreAssayPlate(ctx, oreSystem) {
      // Compact ore collection readout tucked neatly under top-left title plate
      ctx.fillStyle = "rgba(7, 11, 24, 0.72)";
      ctx.strokeStyle = "rgba(221, 180, 84, 0.30)";
      ctx.lineWidth = 1;
      MathUtils.roundedRectPath(ctx, 32, 84, 248, 34, 4);
      ctx.fill();
      ctx.stroke();

      const items = [
        { spec: CONFIG.ORE_TYPES.copper, x: 48 },
        { spec: CONFIG.ORE_TYPES.iron, x: 126 },
        { spec: CONFIG.ORE_TYPES.gold, x: 204 },
      ];

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = '600 11px "Courier New", monospace';

      for (let i = 0; i < items.length; i++) {
        const { spec, x } = items[i];
        const count = oreSystem.collectedTotals[spec.id] || 0;

        ctx.save();
        ctx.translate(x, 101);
        oreSystem._drawShapePath(ctx, spec.shape, 5.2);
        ctx.fillStyle = spec.colorMid;
        ctx.fill();
        ctx.strokeStyle = spec.colorLight;
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = spec.colorLight;
        ctx.fillText(`${spec.symbol}:${count}`, x + 11, 102);
      }
    }

    _drawTelemetryPlate(ctx, w, gameState, orrery, centrifuges) {
      // Positioned cleanly in top-right corner away from central orrery & right gears
      const boxW = 266;
      const boxX = w - boxW - 32;
      const primary = centrifuges.getPrimary();
      const statusText = primary ? primary.state.status : gameState;
      const collectorCount = centrifuges.centrifuges.reduce(
        (sum, unit) => sum + unit.state.collectorPositions.length,
        0
      );

      ctx.fillStyle = "rgba(7, 11, 24, 0.72)";
      ctx.strokeStyle = "rgba(221, 180, 84, 0.34)";
      ctx.lineWidth = 1;
      MathUtils.roundedRectPath(ctx, boxX, 24, boxW, 56, 4);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "right";
      ctx.textBaseline = "top";

      const isArrested = statusText === CONFIG.CENTRIFUGE_STATUS.ARRESTED;
      const isOverdrive = statusText === CONFIG.CENTRIFUGE_STATUS.OVERDRIVE;
      ctx.fillStyle = isArrested
        ? "#f08c6c"
        : isOverdrive
          ? "#5ce1e6"
          : CONFIG.PALETTE.brassHighlight;
      ctx.font = '600 12px "Courier New", monospace';
      ctx.fillText(`DRIVE ${orrery.targetDrive.toFixed(2)}x · ${statusText}`, w - 46, 33);

      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '10.5px "Courier New", monospace';
      ctx.fillText(
        `UNITS ${centrifuges.centrifuges.length} · COLLECTORS ${collectorCount} · ${orrery.epochSeconds.toFixed(1)}s`,
        w - 46,
        54
      );
    }

    _drawControlsHint(ctx, w, h, gameState) {
      // Positioned below the outer brass ring (y = 680) with clear margin
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(234, 230, 217, 0.56)";
      ctx.font = '10.5px "Courier New", monospace';

      const pauseVerb = gameState === CONFIG.GAME_STATES.PAUSED ? "Resume" : "Pause";
      ctx.fillText(
        `P / Space = ${pauseVerb}  ·  Esc = Pause menu  ·  Back = Menu  ·  W/S = Drive  ·  F = Feed  ·  R = Reset`,
        w * 0.5,
        h - 14
      );
    }
  }

  /* ========================================================================
     10. GAME ENGINE & LIFECYCLE
     ======================================================================== */

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");

      this.state = CONFIG.GAME_STATES.RUNNING;
      this.dpr = 1;
      this.lastTimestamp = 0;
      this.rafId = null;

      this.input = new InputManager(canvas);
      this.backdrop = new AstronomicalBackdrop(CONFIG.LOGICAL_WIDTH, CONFIG.LOGICAL_HEIGHT);
      window.OrreryBackdrop = this.backdrop;
      this.orrery = new OrrerySystem(CONFIG.LOGICAL_WIDTH * 0.5, CONFIG.LOGICAL_HEIGHT * 0.5);
      this.centrifuges = new CentrifugeSystem(CONFIG.CENTRIFUGES);
      window.centSys = this.centrifuges;
      this.ores = new OreParticleSystem(this.centrifuges);
      window.oreSys = this.ores;
      this.hud = new HudRenderer();

      this._resizeHandler = () => this.resizeCanvas();
      this._loop = (timestamp) => this.frame(timestamp);
    }

    /**
     * Modular extension hook for adding additional epicycle centrifuges at runtime.
     */
    addCentrifuge(config) {
      return this.centrifuges.addCentrifuge(config);
    }

    init() {
      this.resizeCanvas();

      if (typeof ResizeObserver === "function" && this.canvas.parentElement) {
        this.resizeObserver = new ResizeObserver(this._resizeHandler);
        this.resizeObserver.observe(this.canvas.parentElement);
      }
      window.addEventListener("resize", this._resizeHandler);

      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this._loop);
    }

    resizeCanvas() {
      const parent = this.canvas.parentElement;
      const cssWidth = parent ? parent.clientWidth : CONFIG.LOGICAL_WIDTH;
      const cssHeight = parent ? parent.clientHeight : CONFIG.LOGICAL_HEIGHT;

      this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);

      const targetWidth = Math.max(1, Math.round(cssWidth * this.dpr));
      const targetHeight = Math.max(1, Math.round(cssHeight * this.dpr));

      if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
        this.canvas.width = targetWidth;
        this.canvas.height = targetHeight;
      }
    }

    togglePause() {
      if (window.OrreryPause && typeof window.OrreryPause.toggle === "function") {
        window.OrreryPause.toggle();
        return;
      }
      this.state =
        this.state === CONFIG.GAME_STATES.RUNNING
          ? CONFIG.GAME_STATES.PAUSED
          : CONFIG.GAME_STATES.RUNNING;
    }

    restart() {
      this.orrery.reset();
      this.centrifuges.resetAll();
      this.ores.reset();
      this.state = CONFIG.GAME_STATES.RUNNING;
    }

    handleInput() {
      if (this.input.wasKeyPressed("Space") || this.input.wasKeyPressed("KeyP")) {
        this.togglePause();
      }

      if (
        this.input.pointer.justClicked &&
        this.orrery.isPointOnSun(this.input.pointer.x, this.input.pointer.y)
      ) {
        this.togglePause();
      }

      const isPaused =
        this.state === CONFIG.GAME_STATES.PAUSED ||
        (window.isOrreryPaused && window.isOrreryPaused());

      if (!isPaused) {
        if (this.input.wasKeyPressed("ArrowUp") || this.input.wasKeyPressed("KeyW")) {
          this.orrery.adjustDrive(CONFIG.DRIVE.STEP);
          this.centrifuges.adjustAllDrives(CONFIG.DRIVE.STEP);
        }

        if (this.input.wasKeyPressed("ArrowDown") || this.input.wasKeyPressed("KeyS")) {
          this.orrery.adjustDrive(-CONFIG.DRIVE.STEP);
          this.centrifuges.adjustAllDrives(-CONFIG.DRIVE.STEP);
        }

        if (this.input.pointer.wheelDelta !== 0) {
          const delta = -this.input.pointer.wheelDelta * CONFIG.DRIVE.STEP;
          this.orrery.adjustDrive(delta);
          this.centrifuges.adjustAllDrives(delta);
        }

        if (this.input.wasKeyPressed("KeyF")) {
          this.ores.spawnBurst(8);
        }
      }

      if (this.input.wasKeyPressed("KeyR")) {
        if (typeof window.restartCurrentLevel === "function") {
          window.restartCurrentLevel();
        } else {
          this.restart();
        }
      }
    }

    update(dt) {
      this.handleInput();
      const isPaused =
        this.state === CONFIG.GAME_STATES.PAUSED ||
        (window.isOrreryPaused && window.isOrreryPaused());

      if (!isPaused) {
        this.backdrop.update(dt);
        this.orrery.update(dt, this.input.pointer, false);

        // Substep centrifuge kinematics & collision solver to prevent arm tunneling
        const substeps = 2;
        const subDt = dt / substeps;
        for (let s = 0; s < substeps; s++) {
          this.centrifuges.update(subDt, this.input.pointer, false);
          this.ores.update(subDt, this.input.pointer, false);
        }
      }

      this.input.endFrame();
    }

    render() {
      const scaleX = this.canvas.width / CONFIG.LOGICAL_WIDTH;
      const scaleY = this.canvas.height / CONFIG.LOGICAL_HEIGHT;
      const collectorHovered = this.centrifuges.hasHoveredCollector();
      const oreHovered = this.ores.hoveredParticle !== null;

      this.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      this.backdrop.render(this.ctx);
      this.orrery.render(this.ctx, collectorHovered || oreHovered);
      this.ores.render(this.ctx);
      this.centrifuges.render(this.ctx);
      if (!collectorHovered) {
        this.ores.renderTooltip(this.ctx);
      }
      this.hud.render(this.ctx, this.state, this.orrery, this.centrifuges, this.ores);
    }

    frame(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = MathUtils.clamp(rawDt, 0, CONFIG.MAX_DELTA_SECONDS);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(this._loop);
    }
  }

  /* ========================================================================
     9. BOOTSTRAP
     ======================================================================== */

  function bootstrap() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) {
      console.error("Orrery Centrifuge: #gameCanvas element not found.");
      return;
    }

    const game = new Game(canvas);
    game.init();

    window.OrreryGame = game;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})();
