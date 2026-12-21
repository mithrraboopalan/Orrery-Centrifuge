// fx.js: lightweight visual effects (glow, brass highlights, sparks, tide + arm-reversal effects)
(function () {
    const L = { W: 1280, H: 720 };
    const CFG = {
        cx: 640, cy: 360,
        ringRadius: 300,         // outer ring (auto-uses collectorRing() when available)
        sunRadius: 58,
        angleOffset: 0,          // use -Math.PI/2 if the glow sits 90 degrees off the arms
        armLength: 148,          // arm length in game units; adjust if the tip glow misses the arm tip
        innerRadius: 40,
        collisionDv: 45,         // sudden speed change that counts as a collision
        maxSparks: 420,
        intensity: 1             // 0.5 = calmer, 1.5 = flashier
    };
    const COL = {
        Cu: '#e08a4b', Fe: '#9fc5e8', Au: '#ffd54f', Co: '#6c8cff', brass: '#ffcf6e', hot: '#fff3c4',
        ebb: '#4fc3f7', flood: '#ffb74d'
    };
    const ANGLE_KEYS = ['angle', 'rotation', 'theta', 'phase', 'armAngle', 'currentAngle'];
    const LEN_KEYS = ['armLength', 'length', 'reach', 'armRadius'];
    const KIND_KEYS = ['type', 'ore', 'oreType', 'kind', 'material', 'element', 'metal', 'species', 'symbol', 'name'];

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const rnd = (a, b) => a + Math.random() * (b - a);
    const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

    // ---------- overlay canvas ----------
    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:49;';
    document.body.appendChild(overlay);
    const ctx = overlay.getContext('2d');
    let canvas = null;
    const findCanvas = () => [...document.querySelectorAll('canvas')]
        .filter(c => c !== overlay && !c.classList.contains('hud-panel-canvas') && c.width > 500)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;
    const menuOpen = () => {
        const m = document.getElementById('orrery-menu');
        return !!m && m.style.display !== 'none' && !m.classList.contains('om-hide');
    };

    // ---------- pre-drawn glow sprites (one per colour) ----------
    const SPR = {};
    Object.keys(COL).forEach(k => {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 64;
        const g = cv.getContext('2d'), [r, gg, b] = rgb(COL[k]);
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,.95)');
        gr.addColorStop(0.18, `rgba(${r},${gg},${b},.8)`);
        gr.addColorStop(0.5, `rgba(${r},${gg},${b},.22)`);
        gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
        SPR[k] = cv;
    });
    function blob(key, x, y, size, alpha) {
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.drawImage(SPR[key] || SPR.brass, x - size / 2, y - size / 2, size, size);
    }

    // ---------- spark pool (fixed size, no allocation during play) ----------
    const SP = Array.from({ length: CFG.maxSparks }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 10, key: 'brass', drag: 1.4 }));
    let spi = 0;
    function spark(x, y, vx, vy, life, size, key, drag) {
        const s = SP[spi]; spi = (spi + 1) % SP.length;
        s.on = true; s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.life = s.max = life; s.size = size; s.key = key; s.drag = drag === undefined ? 1.4 : drag;
    }
    function burst(x, y, key, n, speed, life, size, dirX, dirY, spread) {
        n = Math.round(n * q * CFG.intensity);
        for (let i = 0; i < n; i++) {
            let a = Math.random() * Math.PI * 2;
            if (dirX !== undefined) a = Math.atan2(dirY, dirX) + rnd(-spread, spread);
            const sp = speed * rnd(0.45, 1);
            spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, life * rnd(0.6, 1), size * rnd(0.7, 1.2), Math.random() < 0.3 ? 'hot' : key);
        }
    }

    // ---------- expanding waves ----------
    const WV = [];
    function wave(x, y, r0, r1, life, key, width) {
        if (WV.length > 40) WV.shift();
        WV.push({ x, y, r0, r1, life, max: life, key, width });
    }

    // ---------- state ----------
    let on = true, q = 1, time = 0, ema = 0.016, qTimer = 0, goodTime = 0, frameNo = 0;
    let lastTide = null, flash = 0, flashKey = 'ebb', gearRot = 0, warnedArms = false;
    const seen = new Map();          // ore particle -> last known position (to spot collections)
    const AS = [];                   // per-arm effect state
    const STR = Array.from({ length: 28 }, () => ({ u: Math.random(), a: Math.random() * 6.283, len: rnd(0.25, 0.7), sp: rnd(0.25, 0.6) }));

    const ringR = () => (window.collectorRing ? window.collectorRing() : CFG.ringRadius);
    const arms = () => (window.centSys && window.centSys.centrifuges) || [];

    window.addEventListener('keydown', e => {
        if (e.key.toLowerCase() === 'v' && !menuOpen()) on = !on;
    });

    function kindKey(p) {
        if (p.__fk !== undefined) return p.__fk;
        let k = null;
        for (const key of KIND_KEYS) {
            let v = p[key];
            if (v && typeof v === 'object') v = v.symbol || v.name || v.id;
            if (typeof v !== 'string') continue;
            const s = v.toLowerCase();
            k = /^(cu|copper)/.test(s) ? 'Cu' : /^(fe|iron)/.test(s) ? 'Fe' : /^(au|gold)/.test(s) ? 'Au' : /^(co|cobalt)/.test(s) ? 'Co' : null;
            if (k) break;
        }
        return (p.__fk = k || 'brass');
    }

    // ---------- tide transition ----------
    function tideFlip(t) {
        const key = t.state === 'EBB' ? 'ebb' : 'flood', dir = t.state === 'EBB' ? 1 : -1, R = ringR();
        flash = 1; flashKey = key;
        wave(CFG.cx, CFG.cy, 30, R + 30, 1.2, key, 7);
        wave(CFG.cx, CFG.cy, 10, R + 10, 1.7, key, 3);
        const n = Math.round(36 * q * CFG.intensity);
        for (let i = 0; i < n; i++) {                       // sparks that sweep along the new current direction
            const a = Math.random() * 6.283, r = R * rnd(0.5, 0.95), sp = rnd(90, 190);
            spark(CFG.cx + Math.cos(a) * r, CFG.cy + Math.sin(a) * r, -Math.sin(a) * sp * dir, Math.cos(a) * sp * dir, rnd(0.8, 1.3), 13, key, 0.8);
        }
    }

    // ---------- drawing pieces ----------
    function drawAmbient(dt, R, t) {
        const { cx, cy } = CFG, pulse = 0.5 + 0.5 * Math.sin(time * 1.4);
        blob('brass', cx, cy, 170 + 20 * pulse, 0.30 + 0.08 * pulse);            // soft sun glow

        gearRot += dt * 0.32 * (t ? (t.dir >= 0 ? 1 : -1) * Math.min(1, Math.abs(t.dir) + 0.2) : 1);
        ctx.globalAlpha = 0.26; ctx.strokeStyle = COL.brass; ctx.lineWidth = 3;     // slow gear halo around the sun
        const teeth = 14, r0 = CFG.sunRadius;
        ctx.beginPath();
        for (let k = 0; k < teeth; k++) {
            const a = gearRot + (k * 6.2832) / teeth;
            ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
            ctx.lineTo(cx + Math.cos(a) * (r0 + 8), cy + Math.sin(a) * (r0 + 8));
        }
        ctx.stroke();
        ctx.lineWidth = 1.5; ctx.globalAlpha = 0.18;
        ctx.beginPath(); ctx.arc(cx, cy, r0, 0, 6.2832); ctx.stroke();
        ctx.setLineDash([2, 9]);
        ctx.beginPath(); ctx.arc(cx, cy, r0 + 15, -gearRot * 1.6, -gearRot * 1.6 + 6.2832); ctx.stroke();
        ctx.setLineDash([]);

        ctx.globalAlpha = 0.11; ctx.lineWidth = 1.5;                               // slow bezel ticks
        ctx.beginPath();
        for (let k = 0; k < 72; k++) {
            const a = -time * 0.05 + (k * 6.2832) / 72, rr = R * 0.62;
            ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
            ctx.lineTo(cx + Math.cos(a) * (rr + (k % 6 === 0 ? 9 : 4)), cy + Math.sin(a) * (rr + (k % 6 === 0 ? 9 : 4)));
        }
        ctx.stroke();

        const h = time * 0.5; ctx.lineWidth = 3; ctx.strokeStyle = COL.hot;         // brass glint travelling round the ring
        for (let k = 0; k < 8; k++) {
            ctx.globalAlpha = 0.5 * (1 - k / 8);
            ctx.beginPath(); ctx.arc(cx, cy, R - 2, h - k * 0.07, h - (k + 1) * 0.07 + 0.002); ctx.stroke();
        }
    }

    function drawFlow(dt, R, t) {
        if (!t || q < 1) return;
        const dir = t.dir >= 0 ? 1 : -1, key = dir > 0 ? COL.ebb : COL.flood;
        ctx.strokeStyle = key; ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (const s of STR) {
            s.a += t.dir * s.sp * dt;
            const r = R * (0.34 + 0.62 * s.u);
            ctx.globalAlpha = 0.07 + 0.13 * s.u;
            ctx.beginPath(); ctx.arc(CFG.cx, CFG.cy, r, s.a, s.a - dir * s.len, dir > 0); ctx.stroke();
        }
        ctx.lineCap = 'butt';
    }

    function drawArms(dt) {
        const centrifuges = arms(), { cx, cy } = CFG;
        const list = [];
        for (let ci = 0; ci < centrifuges.length; ci++) {
            const c = centrifuges[ci];
            if (c && c.state && Array.isArray(c.state.armAngles)) {
                const len = (c.config && typeof c.config.primaryLength === 'number' && c.config.primaryLength > 40 && c.config.primaryLength < 260)
                    ? c.config.primaryLength : CFG.armLength;
                for (let ai = 0; ai < c.state.armAngles.length; ai++) {
                    list.push({ ang: c.state.armAngles[ai], len });
                }
            } else if (c) {
                const ak = ANGLE_KEYS.find(k => typeof c[k] === 'number');
                if (!ak) { if (!warnedArms) { warnedArms = true; console.log('fx: no angle key on arm', Object.keys(c)); } continue; }
                const lk = LEN_KEYS.find(k => typeof c[k] === 'number' && c[k] > 40 && c[k] < 260);
                list.push({ ang: c[ak], len: lk ? c[lk] : CFG.armLength });
            }
        }
        for (let i = 0; i < list.length; i++) {
            const { ang, len } = list[i], inner = CFG.innerRadius;
            const st = AS[i] || (AS[i] = { prev: null, om: 0, sign: 0, glow: 0 });
            if (st.prev !== null) {
                const raw = wrap(ang - st.prev) / Math.max(dt, 0.001);
                st.om += (raw - st.om) * Math.min(1, dt * 6);                          // smoothed angular speed
            }
            st.prev = ang;
            const a = ang + CFG.angleOffset, ca = Math.cos(a), sa = Math.sin(a);
            const tx = cx + ca * len, ty = cy + sa * len;

            const s = st.om > 0.05 ? 1 : st.om < -0.05 ? -1 : 0;                     // reversal detected
            if (s !== 0) {
                if (st.sign !== 0 && s !== st.sign) {
                    st.glow = 1;
                    wave(tx, ty, 6, 52, 0.8, 'brass', 3);
                    burst(tx, ty, 'brass', 12, 110, 0.7, 12);
                }
                st.sign = s;
            }
            st.glow = Math.max(0, st.glow - dt / 1.3);

            const cfg = window.LEVELS && window.LEVELS[window.gameLevel || 1];
            const trailsBoost = cfg && cfg.armTrails;
            const mag = Math.min(1, Math.abs(st.om) / 0.5);                          // motion trail, fades smoothly through the reversal
            if (mag > 0.04 || trailsBoost) {
                const m = trailsBoost ? Math.max(0.75, mag) : mag;
                const span = clamp((st.om || 0.6) * (trailsBoost ? 0.55 : 0.3), -1.4, 1.4);
                ctx.strokeStyle = trailsBoost ? '#d946ef' : COL.brass; ctx.lineCap = 'round';
                const steps = trailsBoost ? 7 : 5;
                for (let k = 0; k < steps; k++) {
                    ctx.globalAlpha = (trailsBoost ? 0.55 : 0.38) * (1 - k / steps) * m; ctx.lineWidth = (trailsBoost ? 8 : 6) - k;
                    ctx.beginPath(); ctx.arc(cx, cy, len, a - span * (k / steps), a - span * ((k + 1) / steps), span > 0); ctx.stroke();
                }
                ctx.lineCap = 'butt';
            }

            const u = 0.5 + 0.5 * Math.sin(time * 1.1 + i * 2.1), gr = inner + (len - inner) * u;   // brass glint on the arm
            blob('hot', cx + ca * gr, cy + sa * gr, 20, 0.5);
            ctx.strokeStyle = COL.hot; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.4;
            ctx.beginPath();
            ctx.moveTo(cx + ca * (gr - 12) - sa * 2.5, cy + sa * (gr - 12) + ca * 2.5);
            ctx.lineTo(cx + ca * (gr + 12) - sa * 2.5, cy + sa * (gr + 12) + ca * 2.5);
            ctx.stroke();

            const ra = window.retro && window.retro.arms[i];                         // tip glow; pulses while stopped
            const stopped = ra ? ra.status === 'STOPPED' : false;
            blob('brass', tx, ty, 38 + (stopped ? 10 * Math.sin(time * 9) : 0) + st.glow * 26, 0.45 + st.glow * 0.45);
        }
    }

    function collectFx(x, y, key) {
        wave(x, y, 4, 48, 0.6, key, 4);
        blob(key, x, y, 100, 0.9);
        const dx = x - CFG.cx, dy = y - CFG.cy;
        burst(x, y, key, 14, 130, 0.7, 12, dx, dy, 1.2);
        spark(x, y, 0, 0, 0.28, 90, key, 0);
        spark(x, y, 0, 0, 0.18, 55, 'hot', 0);
    }

    function drawOre(dt, R) {
        const sys = window.oreSys;
        if (!sys || !sys.particles) { seen.clear(); return; }
        const list = sys.particles;
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            const P = p.position && typeof p.position.x === 'number' ? p.position : p;
            const V = p.velocity && typeof p.velocity.vx === 'number' ? p.velocity : p;
            if (typeof P.x !== 'number' || typeof P.y !== 'number') continue;
            const key = kindKey(p);
            let rec = seen.get(p);
            if (!rec) { rec = { x: 0, y: 0, r: 0, key }; seen.set(p, rec); }
            rec.x = P.x; rec.y = P.y; rec.r = Math.hypot(P.x - CFG.cx, P.y - CFG.cy); rec.key = key; rec.f = frameNo;

            if (p.__fph === undefined) p.__fph = Math.random() * 6.283;
            blob(key, P.x, P.y, 26, 0.5 + 0.25 * Math.sin(time * 4 + p.__fph));        // glowing ore

            if (typeof V.vx === 'number' && typeof V.vy === 'number') {
                const sp = Math.hypot(V.vx, V.vy);
                if (q >= 1 && sp > 30) {                                                 // short motion trail
                    ctx.strokeStyle = COL[key] || COL.brass; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
                    ctx.globalAlpha = Math.min(0.5, sp / 400);
                    ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(P.x - V.vx * 0.05, P.y - V.vy * 0.05); ctx.stroke();
                    ctx.lineCap = 'butt';
                }
                if (p.__fvx !== undefined && time - (p.__fcd || 0) > 0.12) {              // collision sparks from sudden speed change
                    const dv = Math.hypot(V.vx - p.__fvx, V.vy - p.__fvy);
                    if (dv > CFG.collisionDv) {
                        p.__fcd = time;
                        burst(P.x, P.y, 'brass', Math.min(8, dv / 22), 150, 0.5, 11, V.vx, V.vy, 0.9);
                        blob('hot', P.x, P.y, 30, 0.9);
                    }
                }
                p.__fvx = V.vx; p.__fvy = V.vy;
            }
        }
        let gone = 0, nearRing = [];                                                 // ore that disappeared = collected
        seen.forEach((rec, p) => {
            if (rec.f === frameNo) return;
            gone++;
            if (rec.r > R - 50) nearRing.push(rec);
            seen.delete(p);
        });
        if (gone <= 6) nearRing.forEach(r => collectFx(r.x, r.y, r.key));            // many at once = level reset, so skip
    }

    function drawSparks(dt) {
        for (let i = 0; i < SP.length; i++) {
            const s = SP[i];
            if (!s.on) continue;
            s.life -= dt;
            if (s.life <= 0) { s.on = false; continue; }
            const k = 1 - s.drag * dt;
            s.vx *= k; s.vy *= k; s.x += s.vx * dt; s.y += s.vy * dt;
            const a = s.life / s.max;
            blob(s.key, s.x, s.y, s.size * (0.6 + 0.4 * a) * 2, a);
        }
    }

    function drawWaves(dt) {
        for (let i = WV.length - 1; i >= 0; i--) {
            const w = WV[i]; w.life -= dt;
            if (w.life <= 0) { WV.splice(i, 1); continue; }
            const a = w.life / w.max, e = 1 - a * a;
            ctx.globalAlpha = a * 0.9; ctx.strokeStyle = COL[w.key] || COL.brass; ctx.lineWidth = w.width * a + 1;
            ctx.beginPath(); ctx.arc(w.x, w.y, w.r0 + (w.r1 - w.r0) * e, 0, 6.2832); ctx.stroke();
        }
    }

    function drawThemeOverlay(R) {
        const cfg = window.LEVELS && window.LEVELS[window.gameLevel || 1];
        const theme = cfg && cfg.visualTheme;
        if (!theme || theme === 'classic' || theme === 'dual') return;
        ctx.save();
        if (theme === 'blue') {
            const gr = ctx.createRadialGradient(CFG.cx, CFG.cy, R * 0.25, CFG.cx, CFG.cy, R * 1.45);
            gr.addColorStop(0, 'rgba(30, 130, 255, 0.08)');
            gr.addColorStop(1, 'rgba(10, 40, 120, 0.14)');
            ctx.fillStyle = gr; ctx.fillRect(0, 0, L.W, L.H);
        } else if (theme === 'purpleRed') {
            const pulse = 0.5 + 0.5 * Math.sin(time * 3.5);
            const gr = ctx.createRadialGradient(CFG.cx, CFG.cy, R * 0.2, CFG.cx, CFG.cy, R * 1.5);
            gr.addColorStop(0, 'rgba(180, 30, 160, 0.09)');
            gr.addColorStop(1, `rgba(220, 35, 70, ${(0.08 + 0.07 * pulse).toFixed(3)})`);
            ctx.fillStyle = gr; ctx.fillRect(0, 0, L.W, L.H);
        } else if (theme === 'goldGrand') {
            const pulse = 0.5 + 0.5 * Math.sin(time * 4.0);
            const gr = ctx.createRadialGradient(CFG.cx, CFG.cy, R * 0.15, CFG.cx, CFG.cy, R * 1.5);
            gr.addColorStop(0, `rgba(255, 215, 90, ${(0.10 + 0.06 * pulse).toFixed(3)})`);
            gr.addColorStop(1, 'rgba(212, 175, 55, 0.04)');
            ctx.fillStyle = gr; ctx.fillRect(0, 0, L.W, L.H);
            if (cfg.pulsingBorder) {
                ctx.globalAlpha = 0.45 + 0.45 * pulse;
                ctx.strokeStyle = '#ffd54f';
                ctx.lineWidth = 4 + 2 * pulse;
                ctx.beginPath(); ctx.roundRect(4, 4, L.W - 8, L.H - 8, 12); ctx.stroke();
            }
        }
        ctx.restore();
    }

    function drawFlash(dt, R) {
        if (flash <= 0) return;
        flash = Math.max(0, flash - dt / 0.7);
        const [r, g, b] = rgb(COL[flashKey]), gr = ctx.createRadialGradient(CFG.cx, CFG.cy, R * 0.7, CFG.cx, CFG.cy, R * 1.7);
        gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
        gr.addColorStop(1, `rgba(${r},${g},${b},${0.3 * flash})`);
        ctx.globalAlpha = 1; ctx.fillStyle = gr; ctx.fillRect(0, 0, L.W, L.H);
    }

    // ---------- main loop ----------
    let last = performance.now();
    (function loop(now) {
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now; frameNo++;
        if (!canvas) canvas = findCanvas();
        if (canvas) {
            const r = canvas.getBoundingClientRect();
            Object.assign(overlay.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }
        const paused = window.isOrreryPaused && window.isOrreryPaused();
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, L.W, L.H);
        if (!on || menuOpen()) { seen.clear(); return; }
        const stepDt = paused ? 0 : dt;
        if (!paused) time += dt;

        if (!paused) {
            ema += (dt - ema) * 0.05;                                                    // automatic quality control
            qTimer += dt;
            if (qTimer > 1) {
                qTimer = 0;
                if (ema > 0.026 && q > 0.5) { q = 0.5; goodTime = 0; }
                else if (ema < 0.019 && q < 1) { goodTime += 1; if (goodTime >= 4) { q = 1; goodTime = 0; } }
            }
        }

        const R = ringR(), t = window.tide;
        if (t && !paused) { if (lastTide && t.state !== lastTide) tideFlip(t); lastTide = t.state; }

        ctx.globalCompositeOperation = 'lighter';
        drawThemeOverlay(R);
        drawFlash(stepDt, R);
        drawAmbient(stepDt, R, t);
        drawFlow(stepDt, R, t);
        drawArms(stepDt);
        drawOre(stepDt, R);
        drawWaves(stepDt);
        drawSparks(stepDt);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    })(last);

    window.fx = { CFG, toggle: () => { on = !on; }, quality: () => q };
    window.fxReset = () => { SP.forEach(s => { s.on = false; }); WV.length = 0; seen.clear(); AS.length = 0; flash = 0; lastTide = null; };
})();