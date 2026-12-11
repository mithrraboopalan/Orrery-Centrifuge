"use strict";

/**
 * Orrery Centrifuge — 2D HTML5 Canvas Game Foundation
 *
 * Architecture:
 *  1. CONFIG         — Logical resolution, timing limits, palette, orbital specs
 *  2. MathUtils      — Deterministic helpers, clamping, linear interpolation
 *  3. InputManager   — Pointer (mapped to logical 1280x720) & keyboard state
 *  4. Starfield      — Multi-layered procedural cosmic background & nebula glow
 *  5. OrrerySystem   — Brass gearwork, orbital rings, celestial bodies & telemetry
 *  6. HudRenderer    — Brass corner filigree, status readout & subtle controls
 *  7. Game           — Fixed-aspect HiDPI canvas scaling, RAF loop & state machine
 */

(function () {
  /* ========================================================================
     1. CONFIGURATION
     ======================================================================== */

  const CONFIG = Object.freeze({
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    MAX_DPR: 2,
    MAX_DELTA_SECONDS: 0.05, // Prevents physics jumps after tab switches

    GAME_STATES: Object.freeze({
      RUNNING: "RUNNING",
      PAUSED: "PAUSED",
    }),

    DRIVE: Object.freeze({
      DEFAULT_SPEED: 1.0,
      MIN_SPEED: -2.5,
      MAX_SPEED: 3.0,
      STEP: 0.25,
      SMOOTHING: 6.0,
    }),

    PALETTE: Object.freeze({
      voidDeep: "#04060d",
      voidMid: "#0a1022",
      nebulaTeal: "rgba(32, 92, 120, 0.16)",
      nebulaViolet: "rgba(92, 54, 124, 0.14)",

      brassHighlight: "#f6e3a4",
      brassBright: "#d8b153",
      brassMid: "#a67c2e",
      brassShadow: "#5b4012",
      brassDark: "#241806",
      brassLine: "rgba(216, 177, 83, 0.28)",
      brassFaint: "rgba(216, 177, 83, 0.10)",

      sunCore: "#fff5cc",
      sunAmber: "#ffb833",
      sunCorona: "rgba(255, 176, 52, 0.34)",

      starlight: "#eef2ff",
      textMuted: "rgba(234, 230, 217, 0.65)",
    }),

    ORBITALS: Object.freeze([
      {
        name: "Aurelia I",
        radius: 92,
        bodyRadius: 7,
        baseSpeed: 1.35,
        startAngle: 0.4,
        colorLight: "#e8c49a",
        colorDark: "#6a4320",
        ringTint: "rgba(216, 177, 83, 0.35)",
      },
      {
        name: "Vespera II",
        radius: 142,
        bodyRadius: 10,
        baseSpeed: 0.88,
        startAngle: 2.1,
        colorLight: "#f0d38c",
        colorDark: "#7b5314",
        ringTint: "rgba(216, 177, 83, 0.32)",
      },
      {
        name: "Caelum III",
        radius: 198,
        bodyRadius: 12,
        baseSpeed: 0.56,
        startAngle: 4.0,
        colorLight: "#8fd4f2",
        colorDark: "#1c4a6b",
        ringTint: "rgba(143, 212, 242, 0.28)",
        hasMoon: true,
      },
      {
        name: "Pyros IV",
        radius: 256,
        bodyRadius: 9,
        baseSpeed: 0.37,
        startAngle: 1.15,
        colorLight: "#e28d6b",
        colorDark: "#6b2616",
        ringTint: "rgba(216, 177, 83, 0.26)",
      },
      {
        name: "Chronos V",
        radius: 314,
        bodyRadius: 16,
        baseSpeed: 0.22,
        startAngle: 5.2,
        colorLight: "#e5ca8f",
        colorDark: "#6b5023",
        ringTint: "rgba(216, 177, 83, 0.30)",
        hasPlanetaryRing: true,
      },
    ]),
  });

  /* ========================================================================
     2. MATH & DRAWING UTILITIES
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
  };

  /* ========================================================================
     3. INPUT MANAGER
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

    isKeyDown(code) {
      return this.keysDown.has(code);
    }

    endFrame() {
      this.keysPressed.clear();
      this.pointer.justClicked = false;
      this.pointer.wheelDelta = 0;
    }
  }

  /* ========================================================================
     4. STARFIELD & COSMIC BACKDROP
     ======================================================================== */

  class Starfield {
    constructor(width, height, count = 170) {
      this.width = width;
      this.height = height;
      this.stars = this._generateStars(count);
    }

    _generateStars(count) {
      const stars = [];
      for (let i = 0; i < count; i++) {
        const layer = Math.random();
        stars.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          radius: 0.55 + layer * 1.45,
          baseAlpha: 0.25 + layer * 0.6,
          twinkleSpeed: 0.7 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          warm: Math.random() < 0.22,
        });
      }
      return stars;
    }

    update(dt) {
      for (let i = 0; i < this.stars.length; i++) {
        const star = this.stars[i];
        star.phase += star.twinkleSpeed * dt;
      }
    }

    render(ctx) {
      const cx = this.width * 0.5;
      const cy = this.height * 0.5;

      // Deep cosmic base gradient
      const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, this.width * 0.68);
      bgGrad.addColorStop(0, "#101833");
      bgGrad.addColorStop(0.5, CONFIG.PALETTE.voidMid);
      bgGrad.addColorStop(1, CONFIG.PALETTE.voidDeep);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, this.width, this.height);

      // Subtle off-center nebula clouds
      this._drawNebulaBlob(ctx, this.width * 0.22, this.height * 0.28, 300, CONFIG.PALETTE.nebulaViolet);
      this._drawNebulaBlob(ctx, this.width * 0.78, this.height * 0.72, 340, CONFIG.PALETTE.nebulaTeal);

      // Twinkling stars
      for (let i = 0; i < this.stars.length; i++) {
        const star = this.stars[i];
        const pulse = 0.7 + 0.3 * Math.sin(star.phase);
        const alpha = star.baseAlpha * pulse;

        ctx.fillStyle = star.warm
          ? `rgba(246, 227, 164, ${alpha.toFixed(3)})`
          : `rgba(230, 238, 255, ${alpha.toFixed(3)})`;

        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }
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
     5. ORRERY MECHANISM & CELESTIAL BODIES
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

      this.sunRadius = 30;
      this.hoveredBody = null;

      this.bodies = CONFIG.ORBITALS.map((spec) => ({
        ...spec,
        angle: spec.startAngle,
        moonAngle: spec.startAngle * 1.7,
        x: centerX + Math.cos(spec.startAngle) * spec.radius,
        y: centerY + Math.sin(spec.startAngle) * spec.radius,
      }));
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
      return MathUtils.distanceSq(x, y, this.cx, this.cy) <= (this.sunRadius + 12) ** 2;
    }

    update(dt, pointer, isPaused) {
      const effectiveTarget = isPaused ? 0 : this.targetDrive;
      const blend = 1 - Math.exp(-CONFIG.DRIVE.SMOOTHING * dt);
      this.currentDrive = MathUtils.lerp(this.currentDrive, effectiveTarget, blend);

      if (Math.abs(this.currentDrive) > 0.0005) {
        this.epochSeconds += dt * this.currentDrive;
        this.gearRotation += dt * 0.45 * this.currentDrive;
        this.astrolabeRotation -= dt * 0.08 * this.currentDrive;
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
          const hitRadius = body.bodyRadius + 10;
          if (MathUtils.distanceSq(pointer.x, pointer.y, body.x, body.y) <= hitRadius * hitRadius) {
            this.hoveredBody = body;
          }
        }
      }
    }

    render(ctx) {
      ctx.save();

      this._drawAstrolabeRing(ctx);
      this._drawInnerGearwork(ctx);
      this._drawOrbitTracks(ctx);
      this._drawMechanicalArms(ctx);
      this._drawSun(ctx);
      this._drawBodies(ctx);

      if (this.hoveredBody) {
        this._drawBodyTooltip(ctx, this.hoveredBody);
      }

      ctx.restore();
    }

    _drawAstrolabeRing(ctx) {
      const outerRadius = 338;
      const innerRadius = 324;

      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.rotate(this.astrolabeRotation);

      // Outer engraved brass rings
      ctx.strokeStyle = CONFIG.PALETTE.brassLine;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = CONFIG.PALETTE.brassFaint;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, innerRadius, 0, Math.PI * 2);
      ctx.stroke();

      // 72 degree tick marks (every 5 degrees)
      for (let i = 0; i < 72; i++) {
        const theta = (i / 72) * Math.PI * 2;
        const isMajor = i % 6 === 0;
        const r1 = isMajor ? innerRadius - 4 : innerRadius + 2;
        const r2 = outerRadius;

        ctx.strokeStyle = isMajor
          ? "rgba(246, 227, 164, 0.45)"
          : "rgba(216, 177, 83, 0.22)";
        ctx.lineWidth = isMajor ? 1.5 : 1;

        ctx.beginPath();
        ctx.moveTo(Math.cos(theta) * r1, Math.sin(theta) * r1);
        ctx.lineTo(Math.cos(theta) * r2, Math.sin(theta) * r2);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawInnerGearwork(ctx) {
      // Decorative rotating brass spur gears beneath the sun hub
      this._drawBrassGear(ctx, this.cx, this.cy, 58, 46, 18, this.gearRotation, 0.45);
      this._drawBrassGear(ctx, this.cx, this.cy, 44, 34, 12, -this.gearRotation * 1.4, 0.58);
    }

    _drawBrassGear(ctx, x, y, outerR, innerR, teeth, angle, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;

      const step = (Math.PI * 2) / teeth;
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.22;
        const a2 = a0 + step * 0.48;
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

      const gearGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
      gearGrad.addColorStop(0, CONFIG.PALETTE.brassHighlight);
      gearGrad.addColorStop(0.5, CONFIG.PALETTE.brassMid);
      gearGrad.addColorStop(1, CONFIG.PALETTE.brassDark);

      ctx.fillStyle = gearGrad;
      ctx.fill();
      ctx.strokeStyle = CONFIG.PALETTE.brassBright;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Cutout hub ring
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.68, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(246, 227, 164, 0.4)";
      ctx.stroke();

      ctx.restore();
    }

    _drawOrbitTracks(ctx) {
      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        const isHovered = this.hoveredBody === body;

        ctx.strokeStyle = isHovered ? CONFIG.PALETTE.brassBright : body.ringTint;
        ctx.lineWidth = isHovered ? 1.75 : 1;

        ctx.beginPath();
        ctx.arc(this.cx, this.cy, body.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    _drawMechanicalArms(ctx) {
      // Slender brass clockwork arms linking the central spindle to each planet
      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        const armGrad = ctx.createLinearGradient(this.cx, this.cy, body.x, body.y);
        armGrad.addColorStop(0, "rgba(216, 177, 83, 0.08)");
        armGrad.addColorStop(0.6, "rgba(216, 177, 83, 0.24)");
        armGrad.addColorStop(1, "rgba(246, 227, 164, 0.45)");

        ctx.strokeStyle = armGrad;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(this.cx, this.cy);
        ctx.lineTo(body.x, body.y);
        ctx.stroke();
      }
    }

    _drawSun(ctx) {
      // Outer solar corona glow
      const corona = ctx.createRadialGradient(
        this.cx,
        this.cy,
        this.sunRadius * 0.4,
        this.cx,
        this.cy,
        this.sunRadius * 3.1
      );
      corona.addColorStop(0, CONFIG.PALETTE.sunCorona);
      corona.addColorStop(0.55, "rgba(216, 177, 83, 0.12)");
      corona.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.sunRadius * 3.1, 0, Math.PI * 2);
      ctx.fill();

      // Sun sphere
      const sunGrad = ctx.createRadialGradient(
        this.cx - 8,
        this.cy - 8,
        4,
        this.cx,
        this.cy,
        this.sunRadius
      );
      sunGrad.addColorStop(0, CONFIG.PALETTE.sunCore);
      sunGrad.addColorStop(0.55, CONFIG.PALETTE.sunAmber);
      sunGrad.addColorStop(1, "#a65c12");

      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.sunRadius, 0, Math.PI * 2);
      ctx.fill();

      // Brass containment collar around sun
      ctx.strokeStyle = CONFIG.PALETTE.brassHighlight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.sunRadius + 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    _drawBodies(ctx) {
      for (let i = 0; i < this.bodies.length; i++) {
        const body = this.bodies[i];
        const isHovered = this.hoveredBody === body;

        // Subtle brass orbital trail arc behind the planet
        const trailSpan = MathUtils.clamp(0.42 * Math.abs(this.currentDrive), 0.1, 0.75);
        const dir = this.currentDrive >= 0 ? -1 : 1;
        ctx.strokeStyle = isHovered
          ? "rgba(246, 227, 164, 0.7)"
          : "rgba(216, 177, 83, 0.35)";
        ctx.lineWidth = isHovered ? 2.5 : 1.75;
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
          ctx.rotate(body.angle + 0.5);
          ctx.strokeStyle = "rgba(246, 227, 164, 0.65)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, body.bodyRadius * 1.9, body.bodyRadius * 0.62, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Planet body shaded toward the central sun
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

        // Brass mounting bezel around each planet
        ctx.strokeStyle = isHovered ? CONFIG.PALETTE.brassHighlight : CONFIG.PALETTE.brassBright;
        ctx.lineWidth = isHovered ? 2 : 1.25;
        ctx.beginPath();
        ctx.arc(body.x, body.y, body.bodyRadius + 1.5, 0, Math.PI * 2);
        ctx.stroke();

        // Moonlet (Caelum III)
        if (body.hasMoon) {
          const moonOrbitR = body.bodyRadius + 11;
          const mx = body.x + Math.cos(body.moonAngle) * moonOrbitR;
          const my = body.y + Math.sin(body.moonAngle) * moonOrbitR;

          ctx.strokeStyle = "rgba(216, 177, 83, 0.22)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(body.x, body.y, moonOrbitR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = "#dce6f2";
          ctx.beginPath();
          ctx.arc(mx, my, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawBodyTooltip(ctx, body) {
      const boxW = 148;
      const boxH = 44;
      const offsetX = body.x + 18 + boxW > CONFIG.LOGICAL_WIDTH ? -(boxW + 18) : 18;
      const offsetY = body.y - boxH - 12 < 12 ? 16 : -(boxH + 12);
      const bx = body.x + offsetX;
      const by = body.y + offsetY;

      ctx.save();
      ctx.fillStyle = "rgba(8, 12, 24, 0.9)";
      ctx.strokeStyle = CONFIG.PALETTE.brassBright;
      ctx.lineWidth = 1;
      MathUtils.roundedRectPath(ctx, bx, by, boxW, boxH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = CONFIG.PALETTE.brassHighlight;
      ctx.font = '600 12px Georgia, "Times New Roman", serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(body.name.toUpperCase(), bx + 10, by + 7);

      const deg = (((body.angle * 180) / Math.PI) % 360 + 360) % 360;
      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '11px "Courier New", monospace';
      ctx.fillText(`R:${body.radius}  ${deg.toFixed(0)}°`, bx + 10, by + 24);
      ctx.restore();
    }
  }

  /* ========================================================================
     6. HUD & BRASS FILIGREE RENDERER
     ======================================================================== */

  class HudRenderer {
    render(ctx, gameState, orrery) {
      const w = CONFIG.LOGICAL_WIDTH;
      const h = CONFIG.LOGICAL_HEIGHT;

      ctx.save();
      this._drawCornerBrackets(ctx, w, h);
      this._drawTitlePlate(ctx);
      this._drawTelemetry(ctx, w, gameState, orrery);
      this._drawControlsHint(ctx, w, h, gameState);
      ctx.restore();
    }

    _drawCornerBrackets(ctx, w, h) {
      const pad = 20;
      const len = 28;
      ctx.strokeStyle = "rgba(216, 177, 83, 0.45)";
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
      }
    }

    _drawTitlePlate(ctx) {
      ctx.textAlign = "left";
      ctx.textBaseline = "top";

      ctx.fillStyle = CONFIG.PALETTE.brassHighlight;
      ctx.font = '600 18px Georgia, "Times New Roman", serif';
      ctx.fillText("ORRERY CENTRIFUGE", 34, 30);

      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '11px "Courier New", monospace';
      ctx.fillText("CELESTIAL MECHANICS // STAGE I", 34, 54);
    }

    _drawTelemetry(ctx, w, gameState, orrery) {
      ctx.textAlign = "right";
      ctx.textBaseline = "top";

      const isPaused = gameState === CONFIG.GAME_STATES.PAUSED;
      const statusText = isPaused ? "ARRESTED" : "IN MOTION";
      ctx.fillStyle = isPaused ? "#f08c6c" : CONFIG.PALETTE.brassHighlight;
      ctx.font = '600 12px "Courier New", monospace';
      ctx.fillText(`DRIVE: ${orrery.targetDrive.toFixed(2)}x  [${statusText}]`, w - 34, 32);

      ctx.fillStyle = CONFIG.PALETTE.textMuted;
      ctx.font = '11px "Courier New", monospace';
      ctx.fillText(`EPOCH: ${orrery.epochSeconds.toFixed(1)}s`, w - 34, 50);
    }

    _drawControlsHint(ctx, w, h, gameState) {
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(234, 230, 217, 0.45)";
      ctx.font = '11px "Courier New", monospace';

      const pauseVerb = gameState === CONFIG.GAME_STATES.PAUSED ? "Resume" : "Pause";
      ctx.fillText(
        `[Space / Click Sun] ${pauseVerb}   ·   [W / S or Wheel] Centrifuge Drive   ·   [R] Reset Epoch`,
        w * 0.5,
        h - 22
      );
    }
  }

  /* ========================================================================
     7. GAME ENGINE & LIFECYCLE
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
      this.starfield = new Starfield(CONFIG.LOGICAL_WIDTH, CONFIG.LOGICAL_HEIGHT);
      this.orrery = new OrrerySystem(CONFIG.LOGICAL_WIDTH * 0.5, CONFIG.LOGICAL_HEIGHT * 0.5);
      this.hud = new HudRenderer();

      this._resizeHandler = () => this.resizeCanvas();
      this._loop = (timestamp) => this.frame(timestamp);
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
      this.state =
        this.state === CONFIG.GAME_STATES.RUNNING
          ? CONFIG.GAME_STATES.PAUSED
          : CONFIG.GAME_STATES.RUNNING;
    }

    handleInput() {
      if (this.input.wasKeyPressed("Space")) {
        this.togglePause();
      }

      if (
        this.input.pointer.justClicked &&
        this.orrery.isPointOnSun(this.input.pointer.x, this.input.pointer.y)
      ) {
        this.togglePause();
      }

      if (this.input.wasKeyPressed("ArrowUp") || this.input.wasKeyPressed("KeyW")) {
        this.orrery.adjustDrive(CONFIG.DRIVE.STEP);
      }

      if (this.input.wasKeyPressed("ArrowDown") || this.input.wasKeyPressed("KeyS")) {
        this.orrery.adjustDrive(-CONFIG.DRIVE.STEP);
      }

      if (this.input.pointer.wheelDelta !== 0) {
        this.orrery.adjustDrive(-this.input.pointer.wheelDelta * CONFIG.DRIVE.STEP);
      }

      if (this.input.wasKeyPressed("KeyR")) {
        this.orrery.reset();
        this.state = CONFIG.GAME_STATES.RUNNING;
      }
    }

    update(dt) {
      this.handleInput();
      this.starfield.update(dt);
      this.orrery.update(
        dt,
        this.input.pointer,
        this.state === CONFIG.GAME_STATES.PAUSED
      );
      this.input.endFrame();
    }

    render() {
      const scaleX = this.canvas.width / CONFIG.LOGICAL_WIDTH;
      const scaleY = this.canvas.height / CONFIG.LOGICAL_HEIGHT;

      this.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      this.starfield.render(this.ctx);
      this.orrery.render(this.ctx);
      this.hud.render(this.ctx, this.state, this.orrery);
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
     8. BOOTSTRAP
     ======================================================================== */

  function bootstrap() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) {
      console.error("Orrery Centrifuge: #gameCanvas element not found.");
      return;
    }

    const game = new Game(canvas);
    game.init();

    // Expose read-only hook for debugging or future extensions
    window.OrreryGame = game;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})();
