// level2.js: Level 2, dual-lane centrifuge challenge
(function () {
    const L = { W: 1280, H: 720 };
    const CFG = {
        cx: 640, cy: 360,
        tideInterval: 9, tideTransition: 1,   // fast tide: each gate window is 9 seconds
        laneCurrent: 40,                      // extra current, opposite in each lane (0 = off)
        wallBounce: 0.6, bounce: 0.6, hubRadius: 45,
        halfWidth: 24 * Math.PI / 180,        // half-width of each collector sector
        targets: { Cu: 3, Fe: 3, Au: 2 },     // needed in EACH lane
        lanes: {
            A: { label: 'LANE A', side: -1, color: '#4dd0e1', gate: 'EBB', arcStart: Math.PI / 2, arcSpan: Math.PI, sectors: { Cu: 237, Fe: 180, Au: 123 } },
            B: { label: 'LANE B', side: 1, color: '#f48fb1', gate: 'FLOOD', arcStart: -Math.PI / 2, arcSpan: Math.PI, sectors: { Au: -57, Fe: 0, Cu: 57 } },
            C: { label: 'LANE C', side: 0, color: '#ffd54f', gate: 'EBB', arcStart: Math.PI / 6, arcSpan: (2 * Math.PI) / 3, sectors: { Cu: 46, Fe: 75, Co: 105, Au: 134 } }
        },
        card: { w: 216, h: 208 }
    };
    const ORE = { Cu: '#e08a4b', Fe: '#9fc5e8', Au: '#ffd54f', Co: '#6c8cff' };
    const SECTORS_3 = {
        A: { Cu: 237, Fe: 180, Au: 123 },
        B: { Au: -57, Fe: 0, Cu: 57 }
    };
    const SECTORS_4 = {
        A: { Cu: 246, Fe: 202, Co: 158, Au: 114 },
        B: { Au: -66, Co: -22, Fe: 22, Cu: 66 }
    };
    const SECTORS_3LANES = {
        A: { Cu: 166, Fe: 195, Co: 225, Au: 254 },
        B: { Au: -74, Co: -45, Fe: -15, Cu: 14 },
        C: { Cu: 46, Fe: 75, Co: 105, Au: 134 }
    };
    const TRI_WALLS = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
    const KEYS = ['type', 'ore', 'oreType', 'kind', 'material', 'element', 'metal', 'species', 'symbol', 'name'];

    const S = {
        active: false, done: false, level: 2, cfg: null,
        laneList: ['A', 'B'],
        targets: { Cu: 3, Fe: 3, Au: 2 },
        sectors: SECTORS_3,
        halfWidth: CFG.halfWidth,
        time: 0, t0: 0, mistakes: 0, correctCount: 0, lastMistakeAt: -1000,
        lastTideState: null, lastTideFlipTime: -10,
        lastRetroDirs: [], lastRetroFlipTime: -10,
        comets: [], cometTimer: 6.5,
        debug: false,
        gates: {
            A: { state: 'OPEN', accepting: true, cycles: 0, timer: 7, dur: 7 },
            B: { state: 'CLOSED', accepting: false, cycles: 0, timer: 4, dur: 4 },
            C: { state: 'OPEN', accepting: true, cycles: 0, timer: 7, dur: 7 }
        },
        lane: {
            A: { Cu: 0, Fe: 0, Au: 0, Co: 0 },
            B: { Cu: 0, Fe: 0, Au: 0, Co: 0 },
            C: { Cu: 0, Fe: 0, Au: 0, Co: 0 }
        },
        flash: {
            A: { Cu: 0, Fe: 0, Au: 0, Co: 0 },
            B: { Cu: 0, Fe: 0, Au: 0, Co: 0 },
            C: { Cu: 0, Fe: 0, Au: 0, Co: 0 }
        }
    };
    // Replaces the shared stats while multi-lane mode is active so the HUD shows combined totals
    const shared = { counts: { Cu: 0, Fe: 0, Au: 0, Co: 0 }, get rejected() { return S.mistakes; } };
    const fx = [];
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const triLaneForAngle = a => {
        const w = wrap(a);
        if (w >= -Math.PI / 2 && w < Math.PI / 6) return 'B';
        if (w >= Math.PI / 6 && w < (5 * Math.PI) / 6) return 'C';
        return 'A';
    };
    const triArcStart = k => (k === 'B' ? -Math.PI / 2 : (k === 'C' ? Math.PI / 6 : (5 * Math.PI) / 6));
    const chamberOuterR = () => {
        const c = window.centSys && window.centSys.centrifuges && window.centSys.centrifuges[0];
        return c && c.config && typeof c.config.outerBoundaryRadius === 'number'
            ? c.config.outerBoundaryRadius
            : 290;
    };
    // Keep collector ring radius strictly reachable inside the centrifuge outer chamber wall
    const ringR = () => {
        const maxReachable = chamberOuterR() - 4;
        return window.collectorRing ? Math.min(window.collectorRing(), maxReachable) : maxReachable;
    };
    const usesWindowTimers = () => !!(S.cfg && S.cfg.gateOpenSec && S.cfg.gateClosedSec);
    const gateOpen = k => {
        if (usesWindowTimers()) return !!(S.gates[k] && S.gates[k].accepting);
        const t = window.tide;
        if (!t) return true;
        if (t.state !== CFG.lanes[k].gate) return false;
        const frac = S.cfg && S.cfg.gateOpenFraction != null ? S.cfg.gateOpenFraction : 1;
        if (frac >= 1) return true;
        const dur = t.currentInterval || t.interval || 1;
        const elapsed = dur - t.timer;
        return elapsed <= dur * frac;
    };
    const gateSecondsLeft = k => {
        if (usesWindowTimers()) return S.gates[k] && S.gates[k].accepting ? Math.max(0, S.gates[k].timer) : 0;
        const t = window.tide;
        if (!t || !gateOpen(k)) return 0;
        const frac = S.cfg && S.cfg.gateOpenFraction != null ? S.cfg.gateOpenFraction : 1;
        const dur = t.currentInterval || t.interval || 1;
        return Math.max(0, t.timer - dur * (1 - frac));
    };
    const laneDone = k => Object.keys(S.targets).every(o =>
        S.cfg && S.cfg.preciseSplit ? S.lane[k][o] === S.targets[o] : S.lane[k][o] >= S.targets[o]);
    const inSector = (deg, ang) => Math.abs(wrap(ang - deg * Math.PI / 180)) <= S.halfWidth;

    function nextGateDur(isOpen) {
        const base = isOpen ? S.cfg.gateOpenSec : S.cfg.gateClosedSec;
        const jit = S.cfg.gateJitter || 0;
        return Math.max(1.2, +(base + (jit ? (Math.random() * 2 - 1) * jit : 0)).toFixed(2));
    }

    function syncGates(resetCycles = false, dt = 0) {
        if (usesWindowTimers()) {
            const openDur = S.cfg.gateOpenSec;
            const closedDur = S.cfg.gateClosedSec;
            const cycle = openDur + closedDur;
            const n = S.laneList.length;
            S.laneList.forEach((k, idx) => {
                const g = S.gates[k];
                if (resetCycles) {
                    const phase = ((idx / n) * cycle) % cycle;
                    const isOpen = phase < openDur;
                    g.accepting = isOpen;
                    g.state = isOpen ? 'OPEN' : 'CLOSED';
                    g.timer = isOpen ? (openDur - phase) : (cycle - phase);
                    g.dur = isOpen ? openDur : closedDur;
                    g.cycles = 0;
                    return;
                }
                g.timer -= dt;
                if (g.timer <= 0) {
                    g.accepting = !g.accepting;
                    g.state = g.accepting ? 'OPEN' : 'CLOSED';
                    g.dur = nextGateDur(g.accepting);
                    g.timer = g.dur;
                    g.cycles++;
                    if (S.debug) {
                        console.log(`[Level${S.level} Gate] Lane ${k} -> ${g.state} (${g.dur}s) | cycle=${g.cycles}`);
                    }
                }
            });
            return;
        }
        S.laneList.forEach(k => {
            const open = gateOpen(k);
            const nextState = open ? 'OPEN' : 'CLOSED';
            const g = S.gates[k];
            if (resetCycles) {
                g.state = nextState;
                g.accepting = open;
                g.cycles = 0;
                return;
            }
            if (g.state !== nextState) {
                g.state = nextState;
                g.accepting = open;
                g.cycles++;
                if (S.debug) {
                    console.log(
                        `[Level${S.level} Gate] Lane ${k} -> ${g.state} | accepting=${g.accepting} | cycle=${g.cycles} | tide=${window.tide ? window.tide.state : 'N/A'}`
                    );
                }
            } else {
                g.accepting = open;
            }
        });
    }

    function toKind(v) {
        if (v && typeof v === 'object') v = v.symbol || v.name || v.id || v.type;
        if (typeof v !== 'string') return null;
        const s = v.toLowerCase();
        if (/^(cu|copper)/.test(s)) return 'Cu';
        if (/^(fe|iron)/.test(s)) return 'Fe';
        if (/^(au|gold)/.test(s)) return 'Au';
        if (/^(co|cobalt)/.test(s)) return 'Co';
        return null;
    }
    function kindOf(p) {
        if (p.__k2 !== undefined && p.__type2 === p.type) {
            p.__k = null;
            return p.__k2;
        }
        // Reset per-particle lane cache when a particle object is recycled with a new type
        if (p.__type2 !== undefined && p.__type2 !== p.type) {
            p.__lane = null;
            p.__m2 = false;
            p.__rej2 = 0;
            p.__wall = 0;
        }
        let k = null;
        for (const key of KEYS) { k = toKind(p[key]); if (k) break; }
        p.__k2 = k;
        p.__type2 = p.type;
        p.__k = null;
        return k;
    }

    // ---------- effects ----------
    function burst(x, y, color) {
        for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 90;
            fx.push({ t: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7, max: 0.7, color });
        }
        fx.push({ t: 'ring', x, y, life: 0.5, max: 0.5, color });
    }
    const puff = (x, y, color, text) => fx.push({ t: 'text', x, y, text, life: 0.9, max: 0.9, color });

    // ---------- start / stop ----------
    let box = null;
    function removeBox() { if (box) { box.remove(); box = null; } }
    function resetCounts() {
        ['A', 'B', 'C'].forEach(k => ['Cu', 'Fe', 'Au', 'Co'].forEach(o => { S.lane[k][o] = 0; S.flash[k][o] = 0; }));
        shared.counts.Cu = shared.counts.Fe = shared.counts.Au = shared.counts.Co = 0;
        S.mistakes = 0; S.correctCount = 0; S.time = 0; S.lastMistakeAt = -1000;
        S.lastTideState = window.tide ? window.tide.state : null;
        S.lastTideFlipTime = -10;
        S.lastRetroDirs = (window.retro && window.retro.arms) ? window.retro.arms.map(a => a.dir) : [];
        S.lastRetroFlipTime = -10;
        S.comets = []; S.cometTimer = 5.5;
        S.done = false; S.t0 = performance.now();
        if (window.resetMistakeCooldown) window.resetMistakeCooldown();
        if (window.resetMistakeTracking) window.resetMistakeTracking();
        if (window.oreSys && window.oreSys.particles) {
            window.oreSys.particles.forEach(p => { p.mistakeCounted = false; p.__counted = false; p.counted = false; p.__m2 = false; });
        }
        fx.length = 0; removeBox();
        syncGates(true);
    }
    function oldOverlay(show) {
        document.querySelectorAll('canvas').forEach(cv => {
            if (cv.style.zIndex === '53') cv.style.display = show ? '' : 'none';
        });
    }
    function activate(level = 2) {
        oldOverlay(false);
        window.__origStats = window.__origStats || window.collectorStats;
        window.collectorStats = shared;
        window.laneMode = true;
        const cfg = (window.LEVELS && window.LEVELS[level]) || null;
        S.level = level;
        S.cfg = cfg;
        S.laneList = (cfg && cfg.lanes === 3) ? ['A', 'B', 'C'] : ['A', 'B'];
        S.targets = cfg && cfg.targets ? cfg.targets : CFG.targets;
        const hasCo = S.targets.Co != null;
        if (S.laneList.length === 3) {
            S.sectors = SECTORS_3LANES;
            S.halfWidth = 11 * Math.PI / 180;
        } else {
            S.sectors = hasCo ? SECTORS_4 : SECTORS_3;
            S.halfWidth = hasCo ? (18 * Math.PI / 180) : CFG.halfWidth;
        }
        S.active = true;
        if (window.oreSys && window.oreSys.particles) {
            window.oreSys.particles.forEach(p => {
                p.__k = null;
                p.__lane = null;
                p.__m2 = false;
                p.counted = false;
                p.mistakeCounted = false;
                p.__rej2 = 0;
            });
        }
        const t = window.tide;
        if (t && cfg) {
            t.interval = cfg.tideInterval;
            t.transition = cfg.tideTransition;
            t.jitter = cfg.tideJitter || 0;
            t.strength = cfg.tideStrength;
            t.surgeInterval = cfg.tideSurgeInterval || 0;
            t.surgeDuration = cfg.tideSurgeDuration || 4;
            t.surgeMult = cfg.tideSurgeMult || 2;
            t.reset();
        } else if (t) {
            t.interval = CFG.tideInterval;
            t.transition = CFG.tideTransition;
            t.jitter = 0;
            t.surgeInterval = 0;
            t.reset();
        }
        resetCounts();
    }
    function deactivate() {
        oldOverlay(true);
        if (window.oreSys && window.oreSys.particles) window.oreSys.particles.forEach(p => { p.__k = undefined; });
        window.laneMode = false; S.active = false;
        if (window.__origStats) window.collectorStats = window.__origStats;
        removeBox(); fx.length = 0;
    }
    window.addEventListener('orrery:start', e => {
        const level = (e.detail && e.detail.level) || 1;
        const cfg = window.LEVELS && window.LEVELS[level];
        const isMultiLane = cfg ? cfg.lanes >= 2 : level >= 2;
        if (isMultiLane) setTimeout(() => activate(level), 300);   // after levels.js has configured the arms
        else deactivate();
    });
    window.addEventListener('keydown', e => {
        if (S.active && e.key.toLowerCase() === 'r') resetCounts();
        if (e.key === 'F2' && !e.repeat) {
            e.preventDefault();
            S.debug = !S.debug;
            console.log(
                '[Level2 Debug]',
                S.debug ? 'ON' : 'OFF',
                {
                    active: S.active,
                    ringR: ringR(),
                    tide: window.tide ? `${window.tide.state} (${window.tide.timer.toFixed(1)}s)` : 'N/A',
                    gates: JSON.parse(JSON.stringify(S.gates)),
                    laneCounts: JSON.parse(JSON.stringify(S.lane))
                }
            );
        }
    });

    // ---------- game logic ----------
    function bounceBack(P, V, dx, dy, r, R, rad) {
        const nx = dx / r, ny = dy / r;
        if (typeof V.vx === 'number' && typeof V.vy === 'number') {
            const vn = V.vx * nx + V.vy * ny;
            if (vn > 0) { V.vx -= (1 + CFG.bounce) * vn * nx; V.vy -= (1 + CFG.bounce) * vn * ny; }
            V.vx -= nx * 25; V.vy -= ny * 25;
        }
        const back = R - rad - 1;
        P.x = CFG.cx + nx * back; P.y = CFG.cy + ny * back;
    }

    function distToSeg(px, py, x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1;
        const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }

    function updateComets(dt, R) {
        if (!S.cfg || !S.cfg.hazardComets) { S.comets.length = 0; return; }
        S.cometTimer -= dt;
        if (S.cometTimer <= 0) {
            S.cometTimer = 6.5 + Math.random() * 2.5;
            const entry = Math.random() * Math.PI * 2;
            const targetR = 70 + Math.random() * 130;
            const targetA = entry + Math.PI * (0.75 + Math.random() * 0.5);
            const sx = CFG.cx + Math.cos(entry) * (R + 130);
            const sy = CFG.cy + Math.sin(entry) * (R + 130);
            const tx = CFG.cx + Math.cos(targetA) * targetR;
            const ty = CFG.cy + Math.sin(targetA) * targetR;
            const d = Math.hypot(tx - sx, ty - sy) || 1;
            const spd = 560;
            S.comets.push({
                x: sx, y: sy, sx, sy,
                vx: ((tx - sx) / d) * spd, vy: ((ty - sy) / d) * spd,
                warn: 1.0, active: true, hit: false
            });
        }
        const cent = window.centSys && window.centSys.centrifuges && window.centSys.centrifuges[0];
        for (let i = S.comets.length - 1; i >= 0; i--) {
            const cm = S.comets[i];
            if (cm.warn > 0) {
                cm.warn -= dt;
                continue;
            }
            cm.x += cm.vx * dt;
            cm.y += cm.vy * dt;
            if (!cm.hit && cent && cent.state && cent.state.pivotPositions) {
                const pivots = cent.state.pivotPositions;
                for (let ai = 0; ai < pivots.length; ai++) {
                    const pv = pivots[ai];
                    const d = distToSeg(cm.x, cm.y, CFG.cx, CFG.cy, pv.x, pv.y);
                    if (d < 22) {
                        cm.hit = true;
                        const defl = (Math.random() < 0.5 ? -1 : 1) * 0.52;
                        if (window.knockCentrifugeArm) window.knockCentrifugeArm(ai, defl, 1.5);
                        burst(cm.x, cm.y, '#4dd0e1');
                        puff(cm.x, cm.y - 12, '#ff5252', 'COMET HIT! -1.5s');
                        S.comets.splice(i, 1);
                        break;
                    }
                }
                if (cm.hit) continue;
            }
            if (Math.hypot(cm.x - CFG.cx, cm.y - CFG.cy) > R + 180) {
                S.comets.splice(i, 1);
            }
        }
    }

    function process(dt) {
        const sys = window.oreSys;
        if (!sys || !sys.particles) return;
        syncGates(false, dt);
        const R = ringR(), t = window.tide, list = sys.particles, now = performance.now();
        updateComets(dt, R);
        if (t) {
            if (S.lastTideState && t.state !== S.lastTideState) S.lastTideFlipTime = S.time;
            S.lastTideState = t.state;
        }
        if (window.retro && window.retro.arms) {
            window.retro.arms.forEach((a, idx) => {
                if (a.retrograde && S.lastRetroDirs[idx] !== undefined && a.dir !== S.lastRetroDirs[idx]) {
                    S.lastRetroFlipTime = S.time;
                }
                S.lastRetroDirs[idx] = a.dir;
            });
        }
        const triMode = S.laneList.length === 3;
        for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            if (p.collectionStatus && p.collectionStatus !== 'ORBITING') continue;
            kindOf(p);
            const P = p.position && typeof p.position.x === 'number' ? p.position : p;
            const V = p.velocity && typeof p.velocity.vx === 'number' ? p.velocity : p;
            if (typeof P.x !== 'number' || typeof P.y !== 'number') continue;
            const dx = P.x - CFG.cx, dy = P.y - CFG.cy, r = Math.hypot(dx, dy) || 1;
            const ang = Math.atan2(dy, dx);

            if (r < CFG.hubRadius) { p.__lane = null; continue; }          // sun area is neutral
            if (!p.__lane || !CFG.lanes[p.__lane]) p.__lane = triMode ? triLaneForAngle(ang) : (dx < 0 ? 'A' : 'B');
            if (triMode && S.laneList.indexOf(p.__lane) === -1) p.__lane = triLaneForAngle(ang);
            const lane = CFG.lanes[p.__lane];

            if (triMode) {
                const startA = triArcStart(p.__lane);
                const rel = Math.atan2(Math.sin(ang - startA), Math.cos(ang - startA));
                if (rel < 0 || rel > (2 * Math.PI) / 3) {
                    const useStart = Math.abs(rel) < Math.abs(rel - (2 * Math.PI) / 3);
                    const clampA = startA + (useStart ? 0.04 : (2 * Math.PI) / 3 - 0.04);
                    P.x = CFG.cx + Math.cos(clampA) * r;
                    P.y = CFG.cy + Math.sin(clampA) * r;
                    const wallA = startA + (useStart ? 0 : (2 * Math.PI) / 3);
                    const nwx = -Math.sin(wallA) * (useStart ? 1 : -1);
                    const nwy = Math.cos(wallA) * (useStart ? 1 : -1);
                    if (typeof V.vx === 'number') {
                        const vn = V.vx * nwx + V.vy * nwy;
                        if (vn < 0) {
                            V.vx -= (1 + CFG.wallBounce) * vn * nwx;
                            V.vy -= (1 + CFG.wallBounce) * vn * nwy;
                        }
                    }
                    if (now - (p.__wall || 0) > 300) {
                        p.__wall = now;
                        fx.push({ t: 'ring', x: P.x, y: P.y, life: 0.3, max: 0.3, color: '#f5d76e' });
                    }
                    continue;
                }
            } else if (dx * lane.side < 0) {                                // 2-lane vertical divider wall
                P.x = CFG.cx + lane.side * 3;
                if (typeof V.vx === 'number') V.vx = lane.side * Math.abs(V.vx) * CFG.wallBounce;
                if (now - (p.__wall || 0) > 300) {
                    p.__wall = now;
                    fx.push({ t: 'ring', x: P.x, y: P.y, life: 0.3, max: 0.3, color: '#f5d76e' });
                }
                continue;
            }

            if (t && CFG.laneCurrent && typeof V.vx === 'number') {         // counter-current per lane
                const sign = p.__lane === 'A' ? 1 : (p.__lane === 'B' ? -1 : 0.75);
                const a = CFG.laneCurrent * t.dir * sign * dt;
                V.vx += (-dy / r) * a; V.vy += (dx / r) * a;
            }

            const rad = p.radius || 4;
            if (r + rad < R) continue;
            const kind = kindOf(p);
            if (!kind) continue;
            const hx = CFG.cx + Math.cos(ang) * R, hy = CFG.cy + Math.sin(ang) * R;
            const vr = (typeof V.vx === 'number' && typeof V.vy === 'number') ? (V.vx * dx + V.vy * dy) / r : 1;
            const vt = (typeof V.vx === 'number' && typeof V.vy === 'number') ? Math.abs((-V.vx * dy + V.vy * dx) / r) : 0;
            let sec = null;
            const sectors = S.sectors[p.__lane];
            for (const k of Object.keys(sectors)) if (inSector(sectors[k], ang)) { sec = k; break; }
            const open = S.gates[p.__lane].accepting;

            // Dark ore (Fe) clump hazard: MUST NOT be collected; wrong catch = 1 mistake (same grace/cooldown rules)
            if (p.isHazard) {
                if (sec && open && vr > 0) {
                    if (window.addMistake && window.addMistake(p, 'dark_clump in ' + sec + ' Lane ' + p.__lane, { collector: sec })) {
                        fx.push({ t: 'ring', x: hx, y: hy, life: 0.45, max: 0.45, color: '#ff5252' });
                        puff(hx, hy, '#ff5252', 'DARK CLUMP!');
                    }
                    continue;
                }
                bounceBack(P, V, dx, dy, r, R, rad);
                continue;
            }

            if (sec === kind && open) {                                     // correct ore, gate open
                if (S.cfg && S.cfg.preciseSplit && S.lane[p.__lane][kind] >= S.targets[kind]) {
                    bounceBack(P, V, dx, dy, r, R, rad);
                    if (now - (p.__rej2 || 0) >= 400) {
                        p.__rej2 = now;
                        fx.push({ t: 'ring', x: hx, y: hy, life: 0.35, max: 0.35, color: '#4fc3f7' });
                        puff(hx, hy, '#4fc3f7', 'FULL');
                    }
                    continue;
                }
                list.splice(i, 1);
                if (sys.hoveredParticle === p) sys.hoveredParticle = null;
                S.lane[p.__lane][kind]++;
                shared.counts[kind]++;
                S.flash[p.__lane][kind] = 1;
                S.correctCount++;
                const recEvery = (S.cfg && (S.cfg.recoverEvery || S.cfg.mistakeRecoveryEvery)) || 4;
                if (S.correctCount % recEvery === 0 && S.mistakes > 0) {
                    S.mistakes = Math.max(0, S.mistakes - 1);
                    fx.push({ t: 'ring', x: hx, y: hy, life: 0.55, max: 0.55, color: '#81c784' });
                    puff(hx, hy - 18, '#81c784', '-1 mistake');
                }
                burst(hx, hy, ORE[kind]);
                puff(hx, hy, ORE[kind], '+1 ' + kind + ' ' + p.__lane);
                continue;
            }
            if (sec && open && sec !== kind) {
                const ds = window.difficulty && window.difficulty.state;
                const ready = !ds || (ds.active && !ds.over);
                const absorbOnly = !!(S.cfg && S.cfg.absorbWrongOnly);
                const angDiff = Math.abs(wrap(ang - sectors[sec] * Math.PI / 180));
                const enteringCollector = absorbOnly
                    ? (r + rad >= R + 1 && vr > 70 && vr >= vt * 0.35 && angDiff <= S.halfWidth * 0.65)
                    : (vr > 20 && vr >= vt * 0.2);
                if (ready && enteringCollector && window.addMistake && window.addMistake(p, sec + ' in Lane ' + p.__lane, { collector: sec })) {
                    fx.push({ t: 'ring', x: hx, y: hy, life: 0.35, max: 0.35, color: '#ef5350' });
                    continue;
                }
            }
            bounceBack(P, V, dx, dy, r, R, rad);                            // closed gate / outside sector / cooldown bounces back
            if (now - (p.__rej2 || 0) < 400) continue;
            p.__rej2 = now;
            if (sec && !open) {
                fx.push({ t: 'ring', x: hx, y: hy, life: 0.35, max: 0.35, color: '#ffb74d' });
                puff(hx, hy, '#ffb74d', 'CLOSED');
            } else if (sec && open && sec !== kind) {
                fx.push({ t: 'ring', x: hx, y: hy, life: 0.35, max: 0.35, color: '#ef5350' });
            }
        }
        if (!S.done && S.laneList.every(k => laneDone(k))) complete();
    }

    // ---------- completion ----------
    function go(n) {
        if (window.startLevel) return window.startLevel(n);
        window.gameLevel = n;
        ['keydown', 'keyup'].forEach(t =>
            document.body.dispatchEvent(new KeyboardEvent(t, { key: 'r', code: 'KeyR', bubbles: true })));
        window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level: n } }));
    }
    window.fillLaneTargets = function () {
        if (!S.active || S.done) return false;
        S.laneList.forEach(k => {
            Object.keys(S.targets).forEach(o => { S.lane[k][o] = S.targets[o]; });
        });
        Object.keys(S.targets).forEach(o => { shared.counts[o] = S.targets[o] * S.laneList.length; });
        complete();
        return true;
    };
    function complete() {
        S.done = true;
        const lv = S.level || 2;
        if (window.OrreryProgress) window.OrreryProgress.unlock(lv + 1);
        const secs = Math.round((performance.now() - S.t0) / 1000);
        const syms = Object.keys(S.targets);
        const fmtLane = ln => syms.map(s => `${s} ${ln[s]}`).join(' ');
        const laneStats = S.laneList.map(k => `Lane ${k}: ${fmtLane(S.lane[k])}`).join('<br>');
        const hasNext = lv < 5;
        box = document.createElement('div');
        box.id = 'lv-complete';
        box.innerHTML = `<div class="lv-box">
      <div class="lv-eyebrow">${S.cfg ? S.cfg.badge : 'MULTI-LANE CHALLENGE'}</div>
      <h2>LEVEL ${lv} CLEARED</h2>
      <p>${lv === 5 ? 'You completed the Orrery!' : 'All lanes are sorted. The orrery runs true.'}</p>
      <div class="lv-stats">${laneStats}<br>
      Mistakes ${S.mistakes} &nbsp; Time ${secs}s</div>
      ${hasNext ? `<button class="lv-main" data-a="next">Next Level (${lv + 1})</button>` : `<button class="lv-main" data-a="r1">Play Again (Lv 1)</button>`}
      <button data-a="replay">Replay Level ${lv}</button>
      <button data-a="menu">Main Menu</button></div>`;
        document.body.appendChild(box);
        const focusBtn = box.querySelector('button');
        if (focusBtn) focusBtn.focus();
        box.addEventListener('click', e => {
            const x = e.target.closest('[data-a]');
            if (!x) return;
            const act = x.dataset.a;
            removeBox();
            if (act === 'next') go(lv + 1);
            else if (act === 'replay') go(lv);
            else if (act === 'r1') go(1);
            else if (act === 'menu' && window.openMenu) window.openMenu();
        });
    }

    // ---------- drawing (overlay for lanes/fx + docked canvas for dual-lane card) ----------
    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:56;';
    document.body.appendChild(overlay);
    const c = overlay.getContext('2d');
    let canvas = null;
    const findCanvas = () => [...document.querySelectorAll('canvas')]
        .filter(x => x !== overlay && !x.classList.contains('hud-panel-canvas') && x.width > 500)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const cardCanvas = document.createElement('canvas');
    cardCanvas.className = 'hud-panel-canvas';
    cardCanvas.width = CFG.card.w * DPR;
    cardCanvas.height = CFG.card.h * DPR;
    const dc = cardCanvas.getContext('2d');
    let cardMounted = false;

    function plate(text, x, y, color, align) {
        c.save();
        c.font = 'bold 12px monospace';
        const w = c.measureText(text).width + 18;
        const x0 = align === 'right' ? x - w : x;
        c.fillStyle = 'rgba(10,12,30,0.88)'; c.strokeStyle = color; c.lineWidth = 2;
        c.beginPath(); c.roundRect(x0, y - 13, w, 24, 6); c.fill(); c.stroke();
        c.fillStyle = color; c.textAlign = 'left';
        c.fillText(text, x0 + 9, y + 4);
        c.restore();
    }

    function drawLanes(dt) {
        const R = ringR(), t = window.tide, cx = CFG.cx, cy = CFG.cy;
        const triMode = S.laneList.length === 3;
        const warnSec = (S.cfg && S.cfg.tideWarning != null) ? S.cfg.tideWarning : 1.5;
        const tideWarn = !!(t && S.cfg && S.cfg.tideWarning && t.timer <= warnSec);
        if (tideWarn) {
            const wp = 0.45 + 0.55 * Math.abs(Math.sin(S.time * 12));
            c.save();
            c.globalAlpha = 0.55 * wp;
            c.strokeStyle = '#ffeb3b';
            c.lineWidth = 4;
            c.beginPath(); c.arc(cx, cy, R + 25, 0, Math.PI * 2); c.stroke();
            c.fillStyle = '#ffeb3b';
            c.font = 'bold 12px monospace';
            c.textAlign = 'center';
            c.fillText('TIDE FLIP ' + Math.max(0, t.timer).toFixed(1) + 's', cx, Math.max(36, cy - R - 72));
            c.restore();
        }
        if (t && t.surgeActive) {
            const sp = 0.5 + 0.5 * Math.sin(S.time * 16);
            c.save();
            c.globalAlpha = 0.65 * sp;
            c.strokeStyle = '#4fc3f7';
            c.lineWidth = 5;
            c.beginPath(); c.arc(cx, cy, R + 33, 0, Math.PI * 2); c.stroke();
            c.fillStyle = '#80d8ff';
            c.font = 'bold 13px monospace';
            c.textAlign = 'center';
            c.fillText('TIDAL SURGE 2X! ' + Math.max(0, t.surgeRemaining).toFixed(1) + 's', cx, 26);
            c.restore();
        }
        const retroWarnSec = S.cfg && S.cfg.retroWarning;
        let minRetroTimer = Infinity;
        if (retroWarnSec && window.retro && window.retro.arms) {
            window.retro.arms.forEach(a => {
                if (a.retrograde && a.timer > 0 && a.timer <= retroWarnSec && a.timer < minRetroTimer) {
                    minRetroTimer = a.timer;
                }
            });
        }
        if (minRetroTimer < Infinity) {
            const rp = 0.45 + 0.55 * Math.abs(Math.sin(S.time * 14));
            c.save();
            c.globalAlpha = 0.6 * rp;
            c.strokeStyle = '#ff9800';
            c.lineWidth = 3.5;
            c.beginPath(); c.arc(cx, cy, R + 29, 0, Math.PI * 2); c.stroke();
            c.fillStyle = '#ffb74d';
            c.font = 'bold 12px monospace';
            c.textAlign = 'center';
            c.fillText('REVERSAL ' + Math.max(0, minRetroTimer).toFixed(1) + 's', cx, cy + R + 58);
            c.restore();
        }
        S.laneList.forEach(k => {
            const ln = CFG.lanes[k], open = gateOpen(k);
            const a0 = triMode ? triArcStart(k) : (ln.side < 0 ? Math.PI / 2 : -Math.PI / 2);
            const span = triMode ? (2 * Math.PI) / 3 : Math.PI;
            const warn = open && t && t.timer < warnSec ? 0.55 + 0.45 * Math.sin(S.time * 16) : 1;

            c.save();                                           // lane tint
            c.globalAlpha = open ? 0.11 : 0.04; c.fillStyle = ln.color;
            c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, a0, a0 + span); c.closePath(); c.fill();
            c.restore();

            c.save();                                           // lane band outside the ring
            c.globalAlpha = open ? 0.9 : 0.35; c.strokeStyle = ln.color; c.lineWidth = 3;
            c.beginPath(); c.arc(cx, cy, R + 20, a0, a0 + span); c.stroke();
            c.restore();

            const sectors = S.sectors[k];
            Object.keys(sectors).forEach(kind => {
                const cr = sectors[kind] * Math.PI / 180, f = S.flash[k][kind];
                S.flash[k][kind] = Math.max(0, f - dt * 1.8);
                c.save();
                c.strokeStyle = ORE[kind]; c.lineCap = 'round';
                c.globalAlpha = open ? 0.95 * warn : 0.28;
                c.lineWidth = 7 + 6 * f;
                c.shadowColor = ORE[kind]; c.shadowBlur = open ? 8 + 20 * f : 0;
                if (!open) c.setLineDash([4, 6]);
                c.beginPath(); c.arc(cx, cy, R + 9, cr - S.halfWidth, cr + S.halfWidth); c.stroke();
                c.restore();

                const lx = cx + Math.cos(cr) * (R + 38), ly = cy + Math.sin(cr) * (R + 38);
                const txt = kind + ' ' + Math.min(S.lane[k][kind], S.targets[kind]) + '/' + S.targets[kind];
                const ok = S.lane[k][kind] >= S.targets[kind];
                c.save();
                c.globalAlpha = open ? 1 : 0.55;
                c.translate(lx, ly); c.scale(1 + 0.2 * f, 1 + 0.2 * f);
                c.font = 'bold 11px monospace';
                const w = c.measureText(txt).width + 14;
                c.fillStyle = 'rgba(10,12,30,0.88)'; c.strokeStyle = ok ? '#81c784' : ORE[kind]; c.lineWidth = 2;
                c.beginPath(); c.roundRect(-w / 2, -10, w, 20, 5); c.fill(); c.stroke();
                c.fillStyle = ok ? '#81c784' : ORE[kind]; c.textAlign = 'center';
                c.fillText(txt, 0, 4);
                c.restore();
            });
        });

        c.save();                                             // divider walls
        c.strokeStyle = '#f5d76e'; c.lineWidth = 3; c.setLineDash([10, 7]);
        c.shadowColor = '#f5d76e'; c.shadowBlur = 10;
        c.beginPath();
        if (triMode) {
            TRI_WALLS.forEach(wa => {
                c.moveTo(cx + Math.cos(wa) * CFG.hubRadius, cy + Math.sin(wa) * CFG.hubRadius);
                c.lineTo(cx + Math.cos(wa) * (R + 8), cy + Math.sin(wa) * (R + 8));
            });
        } else {
            c.moveTo(cx, cy - R - 8); c.lineTo(cx, cy - CFG.hubRadius);
            c.moveTo(cx, cy + CFG.hubRadius); c.lineTo(cx, cy + R + 8);
        }
        c.stroke();
        c.restore();

        const py = Math.max(16, cy - R - 50);
        if (triMode) {
            const pos = {
                A: { x: cx - 18, y: py, align: 'right' },
                B: { x: cx + 18, y: py, align: 'left' },
                C: { x: cx - 52, y: cy + R + 60, align: 'left' }
            };
            S.laneList.forEach(k => {
                const ln = CFG.lanes[k], open = gateOpen(k), p = pos[k];
                plate(ln.label + ' ' + (open ? 'OPEN' : 'SHUT'), p.x, p.y, open ? ln.color : '#8d8466', p.align);
            });
        } else {
            ['A', 'B'].forEach(k => {
                const ln = CFG.lanes[k], open = gateOpen(k);
                plate(ln.label + '  ' + (open ? 'GATE OPEN' : 'CLOSED'), k === 'A' ? cx - 10 : cx + 10, py,
                    open ? ln.color : '#8d8466', k === 'A' ? 'right' : 'left');
            });
        }

        // Draw incoming & streaking fast comets (Level 5 hazard)
        if (S.comets && S.comets.length) {
            S.comets.forEach(cm => {
                c.save();
                if (cm.warn > 0) {
                    c.strokeStyle = 'rgba(255, 82, 82, 0.55)';
                    c.lineWidth = 2;
                    c.setLineDash([6, 6]);
                    c.beginPath();
                    c.moveTo(cm.sx, cm.sy);
                    c.lineTo(cm.sx + cm.vx * 1.1, cm.sy + cm.vy * 1.1);
                    c.stroke();
                } else {
                    const grad = c.createLinearGradient(cm.x, cm.y, cm.x - cm.vx * 0.08, cm.y - cm.vy * 0.08);
                    grad.addColorStop(0, '#ffffff');
                    grad.addColorStop(0.4, '#4dd0e1');
                    grad.addColorStop(1, 'rgba(255, 82, 82, 0)');
                    c.strokeStyle = grad; c.lineWidth = 6; c.lineCap = 'round';
                    c.beginPath(); c.moveTo(cm.x, cm.y); c.lineTo(cm.x - cm.vx * 0.08, cm.y - cm.vy * 0.08); c.stroke();
                    c.fillStyle = '#fff59d'; c.shadowColor = '#4dd0e1'; c.shadowBlur = 14;
                    c.beginPath(); c.arc(cm.x, cm.y, 7, 0, Math.PI * 2); c.fill();
                }
                c.restore();
            });
        }
    }

    function drawCard() {
        dc.setTransform(DPR, 0, 0, DPR, 0, 0);
        dc.clearRect(0, 0, CFG.card.w, CFG.card.h);
        if (!S.active || window.hudVisible === false) {
            cardCanvas.style.display = 'none';
            return;
        }
        cardCanvas.style.display = 'block';

        const { w, h } = CFG.card, syms = Object.keys(S.targets), is4 = syms.length >= 4;
        const triMode = S.laneList.length === 3;
        const title = S.cfg ? S.cfg.title.toUpperCase() : 'DUAL LANES';
        dc.save();
        dc.fillStyle = 'rgba(14,12,22,0.88)'; dc.strokeStyle = '#d4af37'; dc.lineWidth = 2;
        dc.beginPath(); dc.roundRect(1, 0, w - 2, h, 8); dc.fill(); dc.stroke();
        dc.strokeStyle = 'rgba(212,175,55,0.25)'; dc.lineWidth = 1;
        dc.beginPath(); dc.roundRect(5, 4, w - 10, h - 8, 5); dc.stroke();
        dc.fillStyle = (S.cfg && S.cfg.color) || '#d4af37'; dc.font = 'bold 9.5px serif'; dc.textAlign = 'left';
        dc.fillText(`LEVEL ${S.level} - ${title}`, 10, 15);

        if (triMode) {
            S.laneList.forEach((k, idx) => {
                const ln = CFG.lanes[k], open = gateOpen(k), y0 = 22 + idx * 49;
                dc.fillStyle = ln.color; dc.font = 'bold 9.5px monospace'; dc.textAlign = 'left';
                dc.fillText(ln.label + (laneDone(k) ? ' \u2713' : ''), 10, y0 + 9);
                dc.textAlign = 'right';
                dc.fillStyle = open ? '#81c784' : '#ffb74d';
                const left = open ? gateSecondsLeft(k).toFixed(1) + 's' : 'SHUT';
                dc.fillText(open ? 'OPEN ' + left : left, w - 10, y0 + 9);
                syms.forEach((o, i) => {
                    const col = i % 2, row = Math.floor(i / 2);
                    const rx = 10 + col * 99, ry = y0 + 22 + row * 14;
                    const need = S.targets[o], have = Math.min(S.lane[k][o], need), ok = S.lane[k][o] >= need;
                    dc.fillStyle = ok ? '#81c784' : ORE[o]; dc.textAlign = 'left'; dc.font = 'bold 8.5px monospace';
                    dc.fillText((ok ? '\u2713' : '\u2022') + o, rx, ry);
                    dc.fillStyle = 'rgba(255,255,255,0.15)'; dc.fillRect(rx + 25, ry - 6, 40, 4.5);
                    dc.fillStyle = ok ? '#81c784' : ORE[o]; dc.fillRect(rx + 25, ry - 6, 40 * have / need, 4.5);
                    dc.textAlign = 'right'; dc.fillStyle = '#e8dcb5';
                    dc.fillText(have + '/' + need, rx + 94, ry);
                });
                dc.strokeStyle = ln.color; dc.globalAlpha = 0.35;
                dc.beginPath(); dc.moveTo(10, y0 + 44); dc.lineTo(w - 10, y0 + 44); dc.stroke();
                dc.globalAlpha = 1;
            });
            dc.fillStyle = '#ff8a80'; dc.font = '8.5px monospace'; dc.textAlign = 'left';
            dc.fillText('Hazards: Dark Fe + Comets', 10, h - 22);
            dc.fillStyle = '#8d8466';
            dc.fillText('Exact split: excess bounces', 10, h - 9);
        } else {
            const rowStep = is4 ? 12 : 14;
            const laneSpan = 76;
            const laneY = 20;
            ['A', 'B'].forEach((k, idx) => {
                const ln = CFG.lanes[k], open = gateOpen(k), y0 = laneY + idx * laneSpan;
                dc.fillStyle = ln.color; dc.font = 'bold 10px monospace'; dc.textAlign = 'left';
                dc.fillText(ln.label + ' ' + (laneDone(k) ? '\u2713' : ''), 10, y0 + 10);
                dc.textAlign = 'right';
                dc.fillStyle = open ? '#81c784' : '#ffb74d';
                const left = open ? gateSecondsLeft(k).toFixed(1) + 's' : '';
                dc.fillText(open ? 'OPEN ' + left : 'CLOSED', w - 10, y0 + 10);
                syms.forEach((o, i) => {
                    const ry = y0 + (is4 ? 22 : 25) + i * rowStep, need = S.targets[o], have = Math.min(S.lane[k][o], need), ok = S.lane[k][o] >= need;
                    dc.fillStyle = ok ? '#81c784' : ORE[o]; dc.textAlign = 'left'; dc.font = 'bold 9.5px monospace';
                    dc.fillText((ok ? '\u2713 ' : '\u2022 ') + o, 10, ry);
                    dc.fillStyle = 'rgba(255,255,255,0.15)'; dc.fillRect(50, ry - 6.5, 114, 5.5);
                    dc.fillStyle = ok ? '#81c784' : ORE[o]; dc.fillRect(50, ry - 6.5, 114 * have / need, 5.5);
                    dc.textAlign = 'right'; dc.fillStyle = '#e8dcb5';
                    dc.fillText(have + '/' + need, w - 10, ry);
                });
                dc.strokeStyle = ln.color; dc.globalAlpha = 0.4;
                dc.beginPath(); dc.moveTo(10, y0 + (is4 ? 66 : 58)); dc.lineTo(w - 10, y0 + (is4 ? 66 : 58)); dc.stroke();
                dc.globalAlpha = 1;
            });
            const haz = S.cfg && S.cfg.hazardDarkClumps ? 'Hazard: Dark Fe clumps!' : (S.cfg && S.cfg.subtitle ? S.cfg.subtitle : 'F = feed more ore');
            dc.fillStyle = S.cfg && S.cfg.hazardDarkClumps ? '#ff8a80' : '#8d8466';
            dc.font = '8.5px monospace'; dc.textAlign = 'left';
            dc.fillText(haz.slice(0, 32), 10, h - 10);
        }
        dc.restore();
    }

    function drawFx(dt) {
        for (let i = fx.length - 1; i >= 0; i--) {
            const e = fx[i]; e.life -= dt;
            if (e.life <= 0) { fx.splice(i, 1); continue; }
            const a = e.life / e.max;
            c.save(); c.globalAlpha = a;
            if (e.t === 'spark') {
                e.x += e.vx * dt; e.y += e.vy * dt;
                c.fillStyle = e.color; c.beginPath(); c.arc(e.x, e.y, 2.5, 0, Math.PI * 2); c.fill();
            } else if (e.t === 'ring') {
                c.strokeStyle = e.color; c.lineWidth = 3;
                c.beginPath(); c.arc(e.x, e.y, (1 - a) * 30 + 4, 0, Math.PI * 2); c.stroke();
            } else if (e.t === 'text') {
                e.y -= 30 * dt;
                c.fillStyle = e.color; c.font = 'bold 14px monospace'; c.textAlign = 'center';
                c.fillText(e.text, e.x, e.y);
            }
            c.restore();
        }
    }

    function drawDebugPanel() {
        if (!S.debug || !S.active) return;
        const t = window.tide;
        const syms = Object.keys(S.targets);
        const fmtLane = k => syms.map(s => `${s}:${S.lane[k][s]}/${S.targets[s]}`).join(' ');
        const lines = [
            `[F2] LEVEL ${S.level} GATE DEBUG   ringR=${ringR()}   tide=${t ? t.state + ' ' + Math.max(0, t.timer).toFixed(1) + 's' : 'N/A'}`,
            ...S.laneList.map(k => `LANE ${k}: ${S.gates[k].state.padEnd(6)} | accepting=${String(S.gates[k].accepting).padEnd(5)} | cycles=${S.gates[k].cycles} | ${fmtLane(k)}`)
        ];
        const w = 520, h = 24 + lines.length * 16, x = 20, y = L.H - h - 20;
        c.save();
        c.fillStyle = 'rgba(6, 10, 22, 0.92)';
        c.strokeStyle = '#d4af37';
        c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(x, y, w, h, 6); c.fill(); c.stroke();
        c.font = 'bold 10.5px monospace';
        c.textAlign = 'left';
        lines.forEach((line, idx) => {
            const lk = idx > 0 ? S.laneList[idx - 1] : null;
            c.fillStyle = idx === 0 ? '#f5d76e'
                : (S.gates[lk].accepting ? CFG.lanes[lk].color : '#ffb74d');
            c.fillText(line, x + 10, y + 17 + idx * 16);
        });
        c.restore();
    }

    let last = performance.now();
    (function loop(now) {
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const paused = window.isOrreryPaused && window.isOrreryPaused();
        if (!paused) S.time += dt;
        if (!cardMounted) {
            const slot = document.getElementById('hud-slot-goals');
            if (slot) { slot.appendChild(cardCanvas); cardMounted = true; }
        }
        if (!canvas) canvas = findCanvas();
        if (canvas) {
            const r = canvas.getBoundingClientRect();
            Object.assign(overlay.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }
        c.clearRect(0, 0, L.W, L.H);
        drawCard();
        if (!S.active) return;
        if (!S.done && !paused) process(dt);
        drawLanes(paused ? 0 : dt);
        drawFx(paused ? 0 : dt);
        drawDebugPanel();
    })(last);

    window.level2Debug = {
        state: S,
        ringR,
        toggle: () => { S.debug = !S.debug; return S.debug; }
    };
})();