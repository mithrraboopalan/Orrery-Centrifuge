// collectors.js: copper / iron / gold collector sectors on the outer ring
(function () {
    const L = { W: 1280, H: 720 };
    const CFG = {
        cx: 640, cy: 360,                 // orrery centre (sun)
        ringRadius: 'auto',               // or a fixed number such as 300
        defaultRadius: 300,
        calibrateSeconds: 8,              // auto mode learns the ring size for this long
        halfWidth: 55 * Math.PI / 180,    // each sector spans 110 degrees
        sectors: { Cu: -90, Fe: 30, Au: 150 }, // centre angle of each sector in degrees
        bounce: 0.6
    };
    const INFO = {
        Cu: { name: 'COPPER', color: '#e08a4b' },
        Fe: { name: 'IRON', color: '#9fc5e8' },
        Au: { name: 'GOLD', color: '#ffd54f' }
    };
    const KEYS = ['type', 'ore', 'oreType', 'kind', 'material', 'element', 'metal', 'species', 'symbol', 'name'];

    const ORE_LABELS = {
        Cu: 'Copper', Fe: 'Iron', Au: 'Gold', Co: 'Cobalt',
        copper: 'Copper', iron: 'Iron', gold: 'Gold', cobalt: 'Cobalt'
    };
    const counts = { Cu: 0, Fe: 0, Au: 0 };
    const flash = { Cu: 0, Fe: 0, Au: 0 };
    let rejected = 0, correctCount1 = 0, ringR = typeof CFG.ringRadius === 'number' ? CFG.ringRadius : null;
    let elapsed = 0, maxR = 0, debug = false, logged = false, lastMistakeTime = -1000;
    let mistakeSources = {}, mistakeLog = [];
    const fx = [];
    window.collectorStats = { counts, get rejected() { return rejected; } };                   // visual effects
    window.resetMistakeTracking = () => { lastMistakeTime = -1000; mistakeSources = {}; mistakeLog = []; };
    window.getMistakeLog = () => mistakeLog.slice();
    window.fillLevel1Targets = () => {
        const cfg1 = window.LEVELS && window.LEVELS[1];
        const tgt = (cfg1 && cfg1.targets) || { Cu: 5, Fe: 5, Au: 3 };
        Object.keys(tgt).forEach(k => { counts[k] = tgt[k]; });
        return true;
    };
    window.getTopMistakeSource = () => {
        let bestKey = null, bestVal = 0;
        Object.keys(mistakeSources).forEach(k => {
            if (mistakeSources[k] > bestVal) { bestVal = mistakeSources[k]; bestKey = k; }
        });
        return bestKey ? { label: bestKey, count: bestVal } : null;
    };
    window.resetCollectorStats = () => {
        counts.Cu = counts.Fe = counts.Au = 0; if ('Co' in counts) counts.Co = 0;
        rejected = 0; correctCount1 = 0; lastMistakeTime = -1000; mistakeSources = {}; mistakeLog = []; fx.length = 0;
        if (window.oreSys && window.oreSys.particles) {
            window.oreSys.particles.forEach(p => { p.mistakeCounted = false; p.__counted = false; });
        }
    };
    window.resetMistakeCooldown = () => { lastMistakeTime = -1000; };

    function addMistake(ore, reason, opts) {
        if (!ore || ore.mistakeCounted || ore.__counted) return false;
        const o = opts || {};
        const lv = window.gameLevel || 1;
        const cfg = window.LEVELS && window.LEVELS[lv];
        const laneState = window.laneMode && window.level2Debug && window.level2Debug.state;
        const ds = window.difficulty && window.difficulty.state;
        const tNow = laneState ? laneState.time : (ds ? ds.time : performance.now() / 1000);
        const elapsedLv = ds ? ds.time : (laneState ? laneState.time : tNow);

        if (laneState && cfg && !o.bypassGrace) {
            const tideGrace = cfg.mistakeTideGrace || 0;
            const retroGrace = cfg.mistakeRetroGrace || 0;
            if (tideGrace > 0 && laneState.lastTideFlipTime >= 0 && (laneState.time - laneState.lastTideFlipTime) < tideGrace) return false;
            if (retroGrace > 0 && laneState.lastRetroFlipTime >= 0 && (laneState.time - laneState.lastRetroFlipTime) < retroGrace) return false;
        }

        const cd = (cfg && cfg.mistakeGraceSeconds != null) ? cfg.mistakeGraceSeconds
            : ((cfg && cfg.mistakeCooldown != null) ? cfg.mistakeCooldown : 1.5);
        if (!o.bypassCooldown && (tNow - lastMistakeTime < cd)) return false;

        ore.mistakeCounted = true;
        ore.__counted = true;
        lastMistakeTime = tNow;

        const limit = cfg ? (cfg.mistakeLimit != null ? cfg.mistakeLimit : cfg.lives * cfg.mistakesPerLife) : 15;
        const warmup = (cfg && cfg.warmupSeconds != null) ? cfg.warmupSeconds
            : ((cfg && cfg.mistakeWarmup != null) ? cfg.mistakeWarmup : 10);
        const inWarmup = warmup > 0 && elapsedLv < warmup;

        let total;
        if (laneState) {
            if (inWarmup && laneState.mistakes >= limit - 1) laneState.mistakes = limit - 1;
            else laneState.mistakes++;
            total = laneState.mistakes;
            const sys = window.oreSys;
            if (sys && sys.particles) {
                const idx = sys.particles.indexOf(ore);
                if (idx !== -1) sys.particles.splice(idx, 1);
                if (sys.hoveredParticle === ore) sys.hoveredParticle = null;
            }
        } else {
            if (inWarmup && rejected >= limit - 1) rejected = limit - 1;
            else rejected++;
            total = rejected;
        }

        const kind = ore.kind || ore.__k2 || ore.__k || ore.type;
        const oreLabel = (ore.isHazard ? 'Dark ' : '') + (ORE_LABELS[kind] || kind || 'Ore');
        const colSym = o.collector || (typeof reason === 'string' ? (reason.match(/^(Cu|Fe|Au|Co)\b/) || [])[1] : null);
        const colLabel = o.collectorLabel || (colSym ? (ORE_LABELS[colSym] + ' collector') : String(reason || 'wrong collector'));
        const sourceKey = oreLabel + ' hitting ' + colLabel;
        mistakeSources[sourceKey] = (mistakeSources[sourceKey] || 0) + 1;
        mistakeLog.push({ time: +elapsedLv.toFixed(2), ore: oreLabel, collector: colLabel });

        console.log('MISTAKE', ore.id, kind, reason, 'total:', total);
        return true;
    }
    window.addMistake = addMistake;
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

    function toKind(v) {
        if (v && typeof v === 'object') v = v.symbol || v.name || v.id || v.type;
        if (typeof v !== 'string') return null;
        const s = v.toLowerCase();
        if (/^(cu|copper)/.test(s)) return 'Cu';
        if (/^(fe|iron)/.test(s)) return 'Fe';
        if (/^(au|gold)/.test(s)) return 'Au';
        return null;
    }
    function kindOf(p) {
        if (p.__k !== undefined && p.__kType === p.type) return p.__k;
        let k = null;
        for (const key of KEYS) { k = toKind(p[key]); if (k) break; }
        p.__k = k;
        p.__kType = p.type;
        if (!logged) { logged = true; console.log('collectors: ore keys', Object.keys(p), 'detected kind:', k); }
        return k;
    }
    const inSector = (kind, ang) => Math.abs(wrap(ang - CFG.sectors[kind] * Math.PI / 180)) <= CFG.halfWidth;

    // ---------- effects ----------
    function burst(x, y, color) {
        for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 90;
            fx.push({ t: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7, max: 0.7, color });
        }
        fx.push({ t: 'ring', x, y, life: 0.5, max: 0.5, color });
    }

    // ---------- game logic ----------
    function process(dt) {
        if (window.laneMode || (window.gameLevel && window.gameLevel > 1)) return;
        const sys = window.oreSys;
        if (!sys || !sys.particles) return;
        const list = sys.particles;
        if (!ringR) {
            elapsed += dt;
            if (elapsed > CFG.calibrateSeconds) {
                ringR = maxR > 200 ? maxR - 3 : CFG.defaultRadius;
                console.log('collectors: ring radius set to', ringR);
            }
        }
        const now = performance.now();
        for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            const P = p.position && typeof p.position.x === 'number' ? p.position : p;
            const V = p.velocity && typeof p.velocity.vx === 'number' ? p.velocity : p;
            if (typeof P.x !== 'number' || typeof P.y !== 'number') continue;
            const dx = P.x - CFG.cx, dy = P.y - CFG.cy, r = Math.hypot(dx, dy) || 1;
            if (!ringR) { if (r < 520) maxR = Math.max(maxR, r); continue; }
            const rad = p.radius || 4;
            if (r + rad < ringR) continue;
            const kind = kindOf(p);
            if (!kind) continue;
            const ang = Math.atan2(dy, dx);
            const hx = CFG.cx + Math.cos(ang) * ringR, hy = CFG.cy + Math.sin(ang) * ringR;

            if (inSector(kind, ang)) {                       // correct collector: collect
                list.splice(i, 1);
                if (sys.hoveredParticle === p) sys.hoveredParticle = null;
                counts[kind]++;
                flash[kind] = 1;
                correctCount1++;
                const cfg1 = window.LEVELS && window.LEVELS[1];
                const recEvery1 = (cfg1 && (cfg1.recoverEvery || cfg1.mistakeRecoveryEvery)) || 3;
                if (correctCount1 % recEvery1 === 0 && rejected > 0) {
                    rejected = Math.max(0, rejected - 1);
                    fx.push({ t: 'ring', x: hx, y: hy, life: 0.55, max: 0.55, color: '#81c784' });
                    fx.push({ t: 'text', x: hx, y: hy - 18, text: '-1 mistake', life: 1, max: 1, color: '#81c784' });
                }
                burst(hx, hy, INFO[kind].color);
                fx.push({ t: 'text', x: hx, y: hy, text: '+1 ' + kind, life: 1, max: 1, color: INFO[kind].color });
            } else {                                         // wrong collector: reject and bounce
                const nx = dx / r, ny = dy / r;
                if (typeof V.vx === 'number' && typeof V.vy === 'number') {
                    const vn = V.vx * nx + V.vy * ny;
                    if (vn > 0) { V.vx -= (1 + CFG.bounce) * vn * nx; V.vy -= (1 + CFG.bounce) * vn * ny; }
                    V.vx -= nx * 25; V.vy -= ny * 25;
                }
                const back = ringR - rad - 1;
                P.x = CFG.cx + nx * back; P.y = CFG.cy + ny * back;
                if (now - (p.__rej || 0) > 400) {
                    p.__rej = now;
                    const hitSec = Object.keys(CFG.sectors).find(sk => inSector(sk, ang)) || 'outer ring';
                    addMistake(p, hitSec + ' sector', { collector: hitSec === 'outer ring' ? null : hitSec, collectorLabel: hitSec === 'outer ring' ? 'outer ring' : null });
                    fx.push({ t: 'rej', x: hx, y: hy, life: 0.35, max: 0.35 });
                }
            }
        }
    }

    // ---------- overlay ----------
    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:53;';
    document.body.appendChild(overlay);
    const ctx = overlay.getContext('2d');
    let canvas = null;
    const findCanvas = () => document.getElementById('gameCanvas') || [...document.querySelectorAll('canvas')]
        .filter(c => c !== overlay && !c.classList.contains('hud-panel-canvas') && c.id !== 'om-bg' && c.width > 500)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;

    function draw(dt) {
        ctx.clearRect(0, 0, L.W, L.H);
        const R = ringR || CFG.defaultRadius;
        for (const k of Object.keys(CFG.sectors)) {
            const c = CFG.sectors[k] * Math.PI / 180, info = INFO[k], f = flash[k];
            flash[k] = Math.max(0, f - dt * 1.8);
            ctx.save();
            ctx.strokeStyle = info.color; ctx.lineCap = 'round';
            ctx.globalAlpha = 0.55 + 0.45 * f;
            ctx.lineWidth = 5 + 7 * f;
            ctx.shadowColor = info.color; ctx.shadowBlur = 6 + 22 * f;
            ctx.beginPath(); ctx.arc(CFG.cx, CFG.cy, R + 8, c - CFG.halfWidth, c + CFG.halfWidth); ctx.stroke();
            ctx.restore();

            const lx = CFG.cx + Math.cos(c) * (R + 38), ly = CFG.cy + Math.sin(c) * (R + 38);
            const txt = k + ' ' + info.name + '  ' + counts[k];
            ctx.save();
            ctx.translate(lx, ly);
            ctx.scale(1 + 0.2 * f, 1 + 0.2 * f);
            ctx.font = 'bold 12px monospace';
            const w = ctx.measureText(txt).width + 16;
            ctx.fillStyle = 'rgba(10,12,30,0.85)';
            ctx.strokeStyle = info.color; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.roundRect(-w / 2, -11, w, 22, 6); ctx.fill(); ctx.stroke();
            ctx.fillStyle = info.color; ctx.textAlign = 'center';
            ctx.fillText(txt, 0, 4);
            ctx.restore();
        }

        for (let i = fx.length - 1; i >= 0; i--) {
            const e = fx[i]; e.life -= dt;
            if (e.life <= 0) { fx.splice(i, 1); continue; }
            const a = e.life / e.max;
            ctx.save();
            ctx.globalAlpha = a;
            if (e.t === 'spark') {
                e.x += e.vx * dt; e.y += e.vy * dt;
                ctx.fillStyle = e.color;
                ctx.beginPath(); ctx.arc(e.x, e.y, 2.5, 0, Math.PI * 2); ctx.fill();
            } else if (e.t === 'ring') {
                ctx.strokeStyle = e.color; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(e.x, e.y, (1 - a) * 40 + 4, 0, Math.PI * 2); ctx.stroke();
            } else if (e.t === 'text') {
                e.y -= 30 * dt;
                ctx.fillStyle = e.color; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
                ctx.fillText(e.text, e.x, e.y);
            } else if (e.t === 'rej') {
                ctx.strokeStyle = '#ef5350'; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(e.x, e.y, (1 - a) * 14 + 4, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.restore();
        }

        if (debug) {
            ctx.fillStyle = '#e8dcb5'; ctx.font = '12px monospace'; ctx.textAlign = 'left';
            ctx.fillText('ringR=' + (ringR ? ringR.toFixed(0) : 'learning ' + maxR.toFixed(0)) +
                '  rejected=' + rejected + '   ([ ] adjust, K hide)', 24, 700);
        }
    }

    // ---------- keys ----------
    window.addEventListener('keydown', e => {
        if (window.isOrreryPaused && window.isOrreryPaused()) return;
        const k = e.key.toLowerCase();
        if (k === 'k') debug = !debug;
        if (e.key === '[' && ringR) ringR -= 2;
        if (e.key === ']' && ringR) ringR += 2;
        if (k === 'r' && window.resetCollectorStats) window.resetCollectorStats();
    });

    let last = performance.now();
    (function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const paused = window.isOrreryPaused && window.isOrreryPaused();
        if (!canvas) canvas = findCanvas();
        if (canvas) {
            const r = canvas.getBoundingClientRect();
            Object.assign(overlay.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }
        if (!paused) process(dt);
        draw(paused ? 0 : dt);
        requestAnimationFrame(loop);
    })(last);
})();