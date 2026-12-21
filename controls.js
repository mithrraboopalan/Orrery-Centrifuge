// controls.js: select and steer centrifuge arms with mouse and keyboard
(function () {
    const L = { W: 1280, H: 720 };      // game size in logical units
    const CFG = {
        cx: 640, cy: 360,                 // sun / pivot position
        angleOffset: 0,                   // use -Math.PI/2 if angle 0 points UP in your game
        maxOffset: 1.0,                   // max manual turn each way (radians, about 57 degrees)
        turnRate: 1.6,                    // rad/s with A/D or arrow keys
        fineFactor: 0.35,                 // hold Shift for fine control
        dragRate: 3.0,                    // rad/s when dragging with the mouse
        hitDistance: 30,                  // click tolerance
        innerRadius: 40,                  // ignore the sun area when picking (sun click still pauses)
        defaultLength: 120
    };
    const ANGLE_KEYS = ['angle', 'rotation', 'theta', 'phase', 'armAngle', 'currentAngle'];
    const LEN_KEYS = ['armLength', 'length', 'reach', 'armRadius'];

    const S = { sel: -1, offsets: [], knockTimers: [], drag: false, mouse: { x: 0, y: 0 }, keys: {}, atLimit: false, logged: new Set() };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const arms = () => {
        const list = (window.centSys && window.centSys.centrifuges) || [];
        const out = [];
        for (let ci = 0; ci < list.length; ci++) {
            const c = list[ci];
            if (c && c.state && Array.isArray(c.state.armAngles)) {
                for (let ai = 0; ai < c.state.armAngles.length; ai++) {
                    out.push({ cent: c, armIndex: ai, state: c.state, config: c.config });
                }
            } else if (c) {
                out.push(c);
            }
        }
        return out;
    };

    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:52;';
    document.body.appendChild(overlay);
    const ctx = overlay.getContext('2d');
    let canvas = null;

    function findCanvas() {
        return document.getElementById('gameCanvas') || [...document.querySelectorAll('canvas')]
            .filter(c => c !== overlay && !c.classList.contains('hud-panel-canvas') && c.id !== 'om-bg' && c.width > 500)
            .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;
    }

    function geom(c, i) {
        if (c && c.state && Array.isArray(c.state.armAngles)) {
            const idx = c.armIndex || 0;
            const ak = 'state.armAngles[' + idx + ']';
            const hasLen = c.config && typeof c.config.primaryLength === 'number' && c.config.primaryLength > 40;
            const lk = hasLen ? 'config.primaryLength' : undefined;
            if (!S.logged.has(i)) {
                S.logged.add(i);
                console.log('controls: arm', i, 'angle key:', ak, 'length key:', lk, Object.keys(c.cent || c));
            }
            return {
                ak,
                angle: typeof c.state.armAngles[idx] === 'number' ? c.state.armAngles[idx] : null,
                len: hasLen ? Math.min(c.config.primaryLength, 260) : CFG.defaultLength
            };
        }
        const ak = ANGLE_KEYS.find(k => typeof c[k] === 'number');
        const lk = LEN_KEYS.find(k => typeof c[k] === 'number' && c[k] > 40);
        if (!S.logged.has(i)) {
            S.logged.add(i);
            console.log('controls: arm', i, 'angle key:', ak, 'length key:', lk, Object.keys(c));
        }
        return { ak, angle: ak ? c[ak] : null, len: lk ? Math.min(c[lk], 260) : CFG.defaultLength };
    }

    function distToSeg(px, py, x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1;
        const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }

    function toLogical(ev) {
        const r = canvas.getBoundingClientRect();
        return { x: (ev.clientX - r.left) * L.W / r.width, y: (ev.clientY - r.top) * L.H / r.height };
    }

    function pickArm(p) {
        let best = -1, bestD = CFG.hitDistance;
        arms().forEach((c, i) => {
            const g = geom(c, i);
            if (g.angle == null) return;
            const a = g.angle + CFG.angleOffset, ca = Math.cos(a), sa = Math.sin(a);
            const d = distToSeg(p.x, p.y, CFG.cx + ca * CFG.innerRadius, CFG.cy + sa * CFG.innerRadius,
                CFG.cx + ca * g.len, CFG.cy + sa * g.len);
            if (d < bestD) { bestD = d; best = i; }
        });
        return best;
    }

    // ---------- input ----------
    window.addEventListener('mousedown', ev => {
        if (window.isOrreryPaused && window.isOrreryPaused()) return;
        if (!canvas || ev.target !== canvas || ev.button !== 0) return;
        S.mouse = toLogical(ev);
        const hit = pickArm(S.mouse);
        if (hit >= 0) { S.sel = hit; S.drag = true; }
    });
    window.addEventListener('mousemove', ev => {
        if (!canvas) return;
        S.mouse = toLogical(ev);
        if (ev.target === canvas && !S.drag && !(window.isOrreryPaused && window.isOrreryPaused())) {
            canvas.style.cursor = pickArm(S.mouse) >= 0 ? 'pointer' : '';
        }
    });
    window.addEventListener('mouseup', () => { S.drag = false; });

    window.addEventListener('keydown', e => {
        if (window.isOrreryPaused && window.isOrreryPaused()) return;
        S.keys[e.key.toLowerCase()] = true; S.keys.shift = e.shiftKey;
        if (['1', '2', '3', '4', '5', '6'].includes(e.key) && arms()[+e.key - 1]) S.sel = +e.key - 1;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.preventDefault();
    });
    window.addEventListener('keyup', e => { S.keys[e.key.toLowerCase()] = false; S.keys.shift = e.shiftKey; });

    // ---------- update ----------
    function update(dt) {
        const list = arms();
        while (S.offsets.length < list.length) S.offsets.push(0);
        while (S.knockTimers.length < list.length) S.knockTimers.push(0);
        for (let k = 0; k < S.knockTimers.length; k++) {
            if (S.knockTimers[k] > 0) S.knockTimers[k] = Math.max(0, S.knockTimers[k] - dt);
        }
        S.atLimit = false;
        const i = S.sel, c = list[i];
        if (!c || S.knockTimers[i] > 0) return;
        const g = geom(c, i);
        if (g.angle == null) return;
        const old = S.offsets[i];
        let next = old;
        const input = ((S.keys.d || S.keys.arrowright) ? 1 : 0) - ((S.keys.a || S.keys.arrowleft) ? 1 : 0);
        if (input) {
            next = old + input * CFG.turnRate * (S.keys.shift ? CFG.fineFactor : 1) * dt;
        } else if (S.drag) {
            const base = g.angle - old;
            const target = Math.atan2(S.mouse.y - CFG.cy, S.mouse.x - CFG.cx) - CFG.angleOffset;
            const want = clamp(wrap(target - base), -CFG.maxOffset, CFG.maxOffset);
            const step = CFG.dragRate * dt;
            next = old + clamp(want - old, -step, step);
        }
        const limited = clamp(next, -CFG.maxOffset, CFG.maxOffset);
        S.atLimit = limited !== next || Math.abs(limited) >= CFG.maxOffset - 1e-6;
        next = limited;
        if (next !== old) {
            const delta = next - old;
            if (c.cent) {
                const cfg = c.config;
                if (cfg && !Array.isArray(cfg.armPhaseOffsets)) {
                    const n = cfg.armCount || c.state.armAngles.length;
                    cfg.armPhaseOffsets = Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2);
                }
                if (cfg && cfg.armPhaseOffsets) {
                    cfg.armPhaseOffsets[c.armIndex] += delta;
                }
                c.state.armAngles[c.armIndex] += delta;
                if (typeof c.cent._recomputeKinematics === 'function') {
                    c.cent._recomputeKinematics();
                }
            } else {
                c[g.ak] += delta;
            }
            S.offsets[i] = next;
        }
    }

    // ---------- docked controls card ----------
    const CW = 216, CH = 144;
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const helpCanvas = document.createElement('canvas');
    helpCanvas.className = 'hud-panel-canvas';
    helpCanvas.width = CW * DPR;
    helpCanvas.height = CH * DPR;
    const hctx = helpCanvas.getContext('2d');
    let helpMounted = false;

    function drawHelp() {
        hctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        hctx.clearRect(0, 0, CW, CH);
        if (window.hudVisible === false) return;

        hctx.save();
        hctx.fillStyle = 'rgba(14,12,22,0.88)';
        hctx.strokeStyle = '#d4af37';
        hctx.lineWidth = 2;
        hctx.beginPath(); hctx.roundRect(1, 0, CW - 2, CH, 8); hctx.fill(); hctx.stroke();
        hctx.strokeStyle = 'rgba(212,175,55,0.25)';
        hctx.lineWidth = 1;
        hctx.beginPath(); hctx.roundRect(5, 4, CW - 10, CH - 8, 5); hctx.stroke();

        hctx.fillStyle = '#d4af37';
        hctx.font = 'bold 9.5px serif';
        hctx.fillText('CENTRIFUGE CONTROLS', 10, 15);
        hctx.fillStyle = '#e8dcb5';
        hctx.font = '9px monospace';
        const lines = [
            'Click / 1-3 .. Select arm',
            'A D / Arrows . Turn (Shift=fine)',
            'Drag ......... Aim selected arm',
            'P / Space .... Pause / Resume',
            'Esc .......... Pause menu',
            'Back button .. Main Menu',
            'W S / R / F .. Drive/Reset/Feed'
        ];
        lines.forEach((t, k) => hctx.fillText(t, 10, 31 + k * 13.5));
        const i = S.sel;
        if (i >= 0 && arms()[i]) {
            const off = S.offsets[i] || 0, frac = off / CFG.maxOffset;
            const deg = Math.round(off * 180 / Math.PI), lim = Math.round(CFG.maxOffset * 180 / Math.PI);
            hctx.fillStyle = S.atLimit ? '#e57373' : '#4dd0e1';
            hctx.fillText('ARM ' + (i + 1) + ' ' + (deg >= 0 ? '+' : '') + deg + '/' + lim + '°' + (S.atLimit ? ' LIM' : ''), 10, 134);
            hctx.fillStyle = 'rgba(255,255,255,0.15)';
            hctx.fillRect(CW - 60, 127, 50, 4.5);
            hctx.fillStyle = S.atLimit ? '#e57373' : '#4dd0e1';
            hctx.fillRect(CW - 35, 127, 25 * frac, 4.5);
        } else {
            hctx.fillStyle = '#8d8466';
            hctx.fillText('No arm selected · H: Hide HUD', 10, 134);
        }
        hctx.restore();
    }

    function drawHighlight() {
        const c = arms()[S.sel];
        if (!c) return;
        const g = geom(c, S.sel);
        if (g.angle == null) return;
        const a = g.angle + CFG.angleOffset;
        const base = a - (S.offsets[S.sel] || 0);
        const tx = CFG.cx + Math.cos(a) * g.len, ty = CFG.cy + Math.sin(a) * g.len;
        ctx.save();
        // allowed range wedge (moves with the arm's automatic motion)
        ctx.strokeStyle = 'rgba(77,208,225,0.55)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(CFG.cx, CFG.cy, g.len * 0.85, base - CFG.maxOffset, base + CFG.maxOffset);
        ctx.stroke();
        ctx.setLineDash([]);
        [-1, 1].forEach(s => {
            const la = base + s * CFG.maxOffset;
            ctx.beginPath();
            ctx.moveTo(CFG.cx + Math.cos(la) * g.len * 0.78, CFG.cy + Math.sin(la) * g.len * 0.78);
            ctx.lineTo(CFG.cx + Math.cos(la) * g.len * 0.92, CFG.cy + Math.sin(la) * g.len * 0.92);
            ctx.stroke();
        });
        // glowing arm
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 18;
        ctx.strokeStyle = S.atLimit ? 'rgba(229,115,115,0.7)' : 'rgba(0,229,255,0.7)';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(CFG.cx + Math.cos(a) * CFG.innerRadius, CFG.cy + Math.sin(a) * CFG.innerRadius);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(tx, ty, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e0f7fa';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('ARM ' + (S.sel + 1), tx + 22, ty - 12);
        ctx.restore();
    }

    function frame() {
        if (!helpMounted) {
            const slot = document.getElementById('hud-slot-controls');
            if (slot) { slot.appendChild(helpCanvas); helpMounted = true; }
        }
        if (!canvas) canvas = findCanvas();
        if (canvas) {
            const r = canvas.getBoundingClientRect();
            Object.assign(overlay.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }
        ctx.clearRect(0, 0, L.W, L.H);
        drawHelp();
        drawHighlight();
    }

    let last = performance.now();
    (function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!(window.isOrreryPaused && window.isOrreryPaused())) {
            update(dt);
        }
        frame();
        requestAnimationFrame(loop);
    })(last);
    window.knockCentrifugeArm = (armIdx, deflectionRad = 0.5, durationSec = 1.5) => {
        const list = arms();
        const entry = list[armIdx];
        if (!entry) return false;
        while (S.offsets.length < list.length) S.offsets.push(0);
        while (S.knockTimers.length < list.length) S.knockTimers.push(0);
        const prev = S.offsets[armIdx] || 0;
        const next = clamp(prev + deflectionRad, -CFG.maxOffset, CFG.maxOffset);
        const delta = next - prev;
        if (entry.cent) {
            const cfg = entry.config;
            if (cfg && !Array.isArray(cfg.armPhaseOffsets)) {
                const n = cfg.armCount || entry.state.armAngles.length;
                cfg.armPhaseOffsets = Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2);
            }
            if (cfg && cfg.armPhaseOffsets) cfg.armPhaseOffsets[entry.armIndex] += delta;
            entry.state.armAngles[entry.armIndex] += delta;
            if (typeof entry.cent._recomputeKinematics === 'function') entry.cent._recomputeKinematics();
        }
        S.offsets[armIdx] = next;
        S.knockTimers[armIdx] = durationSec;
        return true;
    };
    window.controlsReset = () => {
        const list = arms();
        for (let i = 0; i < S.offsets.length; i++) {
            const off = S.offsets[i];
            const entry = list[i];
            if (off && entry && entry.cent && entry.config && entry.config.armPhaseOffsets) {
                entry.config.armPhaseOffsets[entry.armIndex] -= off;
                if (typeof entry.cent._recomputeKinematics === 'function') {
                    entry.cent._recomputeKinematics();
                }
            }
        }
        S.sel = -1; S.drag = false; S.keys = {}; S.offsets = []; S.knockTimers = []; S.atLimit = false;
    };
})();