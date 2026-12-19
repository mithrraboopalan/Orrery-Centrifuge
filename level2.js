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
            A: { label: 'LANE A', side: -1, color: '#4dd0e1', gate: 'EBB', sectors: { Cu: 237, Fe: 180, Au: 123 } },
            B: { label: 'LANE B', side: 1, color: '#f48fb1', gate: 'FLOOD', sectors: { Au: -57, Fe: 0, Cu: 57 } }
        },
        card: { w: 216, h: 194 }
    };
    const ORE = { Cu: '#e08a4b', Fe: '#9fc5e8', Au: '#ffd54f' };
    const KEYS = ['type', 'ore', 'oreType', 'kind', 'material', 'element', 'metal', 'species', 'symbol', 'name'];

    const S = {
        active: false, done: false, time: 0, t0: 0, mistakes: 0,
        debug: false,
        gates: {
            A: { state: 'OPEN', accepting: true, cycles: 0 },
            B: { state: 'CLOSED', accepting: false, cycles: 0 }
        },
        lane: { A: { Cu: 0, Fe: 0, Au: 0 }, B: { Cu: 0, Fe: 0, Au: 0 } },
        flash: { A: { Cu: 0, Fe: 0, Au: 0 }, B: { Cu: 0, Fe: 0, Au: 0 } }
    };
    // Replaces the shared stats while Level 2 is active so the HUD shows combined totals
    const shared = { counts: { Cu: 0, Fe: 0, Au: 0 }, get rejected() { return S.mistakes; } };
    const fx = [];
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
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
    const gateOpen = k => !window.tide || window.tide.state === CFG.lanes[k].gate;
    const laneDone = k => Object.keys(CFG.targets).every(o => S.lane[k][o] >= CFG.targets[o]);
    const inSector = (deg, ang) => Math.abs(wrap(ang - deg * Math.PI / 180)) <= CFG.halfWidth;

    function syncGates(resetCycles = false) {
        ['A', 'B'].forEach(k => {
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
                        `[Level2 Gate] Lane ${k} -> ${g.state} | accepting=${g.accepting} | cycle=${g.cycles} | tide=${window.tide ? window.tide.state : 'N/A'}`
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
        ['A', 'B'].forEach(k => ['Cu', 'Fe', 'Au'].forEach(o => { S.lane[k][o] = 0; S.flash[k][o] = 0; }));
        shared.counts.Cu = shared.counts.Fe = shared.counts.Au = 0;
        S.mistakes = 0; S.done = false; S.t0 = performance.now();
        fx.length = 0; removeBox();
        syncGates(true);
    }
    function oldOverlay(show) {
        document.querySelectorAll('canvas').forEach(cv => {
            if (cv.style.zIndex === '53') cv.style.display = show ? '' : 'none';
        });
    }
    function activate() {
        oldOverlay(false);
        window.__origStats = window.__origStats || window.collectorStats;
        window.collectorStats = shared;
        window.laneMode = true;
        S.active = true;
        if (window.oreSys && window.oreSys.particles) {
            window.oreSys.particles.forEach(p => {
                p.__k = null;
                p.__lane = null;
                p.__m2 = false;
                p.__rej2 = 0;
            });
        }
        const t = window.tide;
        if (t) { t.interval = CFG.tideInterval; t.transition = CFG.tideTransition; t.reset(); }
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
        if (level === 2) setTimeout(activate, 300);   // after levels.js has configured the arms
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

    function process(dt) {
        const sys = window.oreSys;
        if (!sys || !sys.particles) return;
        syncGates(false);
        const R = ringR(), t = window.tide, list = sys.particles, now = performance.now();
        for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            if (p.collectionStatus && p.collectionStatus !== 'ORBITING') continue;
            kindOf(p);
            const P = p.position && typeof p.position.x === 'number' ? p.position : p;
            const V = p.velocity && typeof p.velocity.vx === 'number' ? p.velocity : p;
            if (typeof P.x !== 'number' || typeof P.y !== 'number') continue;
            const dx = P.x - CFG.cx, dy = P.y - CFG.cy, r = Math.hypot(dx, dy) || 1;

            if (r < CFG.hubRadius) { p.__lane = null; continue; }          // sun area is neutral
            if (!p.__lane) p.__lane = dx < 0 ? 'A' : 'B';
            const lane = CFG.lanes[p.__lane];

            if (dx * lane.side < 0) {                                       // divider wall
                P.x = CFG.cx + lane.side * 3;
                if (typeof V.vx === 'number') V.vx = lane.side * Math.abs(V.vx) * CFG.wallBounce;
                if (now - (p.__wall || 0) > 300) {
                    p.__wall = now;
                    fx.push({ t: 'ring', x: P.x, y: P.y, life: 0.3, max: 0.3, color: '#f5d76e' });
                }
                continue;
            }

            if (t && CFG.laneCurrent && typeof V.vx === 'number') {         // opposite current per lane
                const a = CFG.laneCurrent * t.dir * (p.__lane === 'A' ? 1 : -1) * dt;
                V.vx += (-dy / r) * a; V.vy += (dx / r) * a;
            }

            const rad = p.radius || 4;
            if (r + rad < R) continue;
            const kind = kindOf(p);
            if (!kind) continue;
            const ang = Math.atan2(dy, dx);
            const hx = CFG.cx + Math.cos(ang) * R, hy = CFG.cy + Math.sin(ang) * R;
            let sec = null;
            for (const k of Object.keys(lane.sectors)) if (inSector(lane.sectors[k], ang)) { sec = k; break; }
            const open = S.gates[p.__lane].accepting;

            if (sec === kind && open) {                                     // correct ore, gate open: collect
                list.splice(i, 1);
                if (sys.hoveredParticle === p) sys.hoveredParticle = null;
                S.lane[p.__lane][kind]++;
                shared.counts[kind]++;
                S.flash[p.__lane][kind] = 1;
                burst(hx, hy, ORE[kind]);
                puff(hx, hy, ORE[kind], '+1 ' + kind + ' ' + p.__lane);
                continue;
            }
            bounceBack(P, V, dx, dy, r, R, rad);                            // everything else bounces back
            if (now - (p.__rej2 || 0) < 400) continue;
            p.__rej2 = now;
            if (sec && !open) {
                fx.push({ t: 'ring', x: hx, y: hy, life: 0.35, max: 0.35, color: '#ffb74d' });
                puff(hx, hy, '#ffb74d', 'CLOSED');
            } else if (sec && sec !== kind) {
                if (!p.__m2) { p.__m2 = true; S.mistakes++; }                 // one mistake per ore
                fx.push({ t: 'ring', x: hx, y: hy, life: 0.35, max: 0.35, color: '#ef5350' });
            }
        }
        if (!S.done && laneDone('A') && laneDone('B')) complete();
    }

    // ---------- completion ----------
    function go(n) {
        if (window.startLevel) return window.startLevel(n);
        window.gameLevel = n;
        ['keydown', 'keyup'].forEach(t =>
            document.body.dispatchEvent(new KeyboardEvent(t, { key: 'r', code: 'KeyR', bubbles: true })));
        window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level: n } }));
    }
    function complete() {
        S.done = true;
        const secs = Math.round((performance.now() - S.t0) / 1000), a = S.lane.A, b = S.lane.B;
        box = document.createElement('div');
        box.id = 'lv-complete';
        box.innerHTML = `<div class="lv-box">
      <div class="lv-eyebrow">DUAL-TARGET CHALLENGE</div>
      <h2>LEVEL 2 CLEARED</h2>
      <p>Both lanes are sorted. The orrery runs true.</p>
      <div class="lv-stats">Lane A: Cu ${a.Cu} Fe ${a.Fe} Au ${a.Au}<br>Lane B: Cu ${b.Cu} Fe ${b.Fe} Au ${b.Au}<br>
      Mistakes ${S.mistakes} &nbsp; Time ${secs}s</div>
      <button class="lv-main" data-a="r2">Replay Level 2</button>
      <button data-a="r1">Play Level 1 again</button>
      <button data-a="menu">Main Menu</button></div>`;
        document.body.appendChild(box);
        box.querySelector('[data-a="r2"]').focus();
        box.addEventListener('click', e => {
            const x = e.target.closest('[data-a]');
            if (!x) return;
            const act = x.dataset.a;
            removeBox();
            if (act === 'r2') go(2);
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
        Object.keys(CFG.lanes).forEach(k => {
            const ln = CFG.lanes[k], open = gateOpen(k);
            const a0 = ln.side < 0 ? Math.PI / 2 : -Math.PI / 2;
            const warn = open && t && t.timer < 1.5 ? 0.55 + 0.45 * Math.sin(S.time * 16) : 1;

            c.save();                                           // lane tint
            c.globalAlpha = open ? 0.11 : 0.04; c.fillStyle = ln.color;
            c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, a0, a0 + Math.PI); c.closePath(); c.fill();
            c.restore();

            c.save();                                           // lane band outside the ring
            c.globalAlpha = open ? 0.9 : 0.35; c.strokeStyle = ln.color; c.lineWidth = 3;
            c.beginPath(); c.arc(cx, cy, R + 20, a0, a0 + Math.PI); c.stroke();
            c.restore();

            Object.keys(ln.sectors).forEach(kind => {
                const cr = ln.sectors[kind] * Math.PI / 180, f = S.flash[k][kind];
                S.flash[k][kind] = Math.max(0, f - dt * 1.8);
                c.save();
                c.strokeStyle = ORE[kind]; c.lineCap = 'round';
                c.globalAlpha = open ? 0.95 * warn : 0.28;
                c.lineWidth = 7 + 6 * f;
                c.shadowColor = ORE[kind]; c.shadowBlur = open ? 8 + 20 * f : 0;
                if (!open) c.setLineDash([4, 6]);
                c.beginPath(); c.arc(cx, cy, R + 9, cr - CFG.halfWidth, cr + CFG.halfWidth); c.stroke();
                c.restore();

                const lx = cx + Math.cos(cr) * (R + 38), ly = cy + Math.sin(cr) * (R + 38);
                const txt = kind + ' ' + Math.min(S.lane[k][kind], CFG.targets[kind]) + '/' + CFG.targets[kind];
                const ok = S.lane[k][kind] >= CFG.targets[kind];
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

        c.save();                                             // divider wall
        c.strokeStyle = '#f5d76e'; c.lineWidth = 3; c.setLineDash([10, 7]);
        c.shadowColor = '#f5d76e'; c.shadowBlur = 10;
        c.beginPath();
        c.moveTo(cx, cy - R - 8); c.lineTo(cx, cy - CFG.hubRadius);
        c.moveTo(cx, cy + CFG.hubRadius); c.lineTo(cx, cy + R + 8);
        c.stroke();
        c.restore();

        const py = Math.max(16, cy - R - 50);
        ['A', 'B'].forEach(k => {
            const ln = CFG.lanes[k], open = gateOpen(k);
            plate(ln.label + '  ' + (open ? 'GATE OPEN' : 'CLOSED'), k === 'A' ? cx - 10 : cx + 10, py,
                open ? ln.color : '#8d8466', k === 'A' ? 'right' : 'left');
        });
    }

    function drawCard() {
        dc.setTransform(DPR, 0, 0, DPR, 0, 0);
        dc.clearRect(0, 0, CFG.card.w, CFG.card.h);
        if (!S.active || window.hudVisible === false) {
            cardCanvas.style.display = 'none';
            return;
        }
        cardCanvas.style.display = 'block';

        const { w, h } = CFG.card, t = window.tide;
        dc.save();
        dc.fillStyle = 'rgba(14,12,22,0.88)'; dc.strokeStyle = '#d4af37'; dc.lineWidth = 2;
        dc.beginPath(); dc.roundRect(1, 0, w - 2, h, 8); dc.fill(); dc.stroke();
        dc.strokeStyle = 'rgba(212,175,55,0.25)'; dc.lineWidth = 1;
        dc.beginPath(); dc.roundRect(5, 4, w - 10, h - 8, 5); dc.stroke();
        dc.fillStyle = '#d4af37'; dc.font = 'bold 9.5px serif'; dc.textAlign = 'left';
        dc.fillText('LEVEL 2 · DUAL LANES', 10, 15);

        ['A', 'B'].forEach((k, idx) => {
            const ln = CFG.lanes[k], open = gateOpen(k), y0 = 23 + idx * 77;
            dc.fillStyle = ln.color; dc.font = 'bold 10px monospace'; dc.textAlign = 'left';
            dc.fillText(ln.label + ' ' + (laneDone(k) ? '\u2713' : ''), 10, y0 + 11);
            dc.textAlign = 'right';
            dc.fillStyle = open ? '#81c784' : '#ffb74d';
            const left = t ? Math.max(0, t.timer).toFixed(1) + 's' : '';
            dc.fillText(open ? 'OPEN ' + left : 'CLOSED', w - 10, y0 + 11);
            Object.keys(CFG.targets).forEach((o, i) => {
                const ry = y0 + 26 + i * 14, need = CFG.targets[o], have = Math.min(S.lane[k][o], need), ok = S.lane[k][o] >= need;
                dc.fillStyle = ok ? '#81c784' : ORE[o]; dc.textAlign = 'left'; dc.font = 'bold 9.5px monospace';
                dc.fillText((ok ? '\u2713 ' : '\u2022 ') + o, 10, ry);
                dc.fillStyle = 'rgba(255,255,255,0.15)'; dc.fillRect(50, ry - 6.5, 114, 5.5);
                dc.fillStyle = ok ? '#81c784' : ORE[o]; dc.fillRect(50, ry - 6.5, 114 * have / need, 5.5);
                dc.textAlign = 'right'; dc.fillStyle = '#e8dcb5';
                dc.fillText(have + '/' + need, w - 10, ry);
            });
            dc.strokeStyle = ln.color; dc.globalAlpha = 0.4;
            dc.beginPath(); dc.moveTo(10, y0 + 58); dc.lineTo(w - 10, y0 + 58); dc.stroke();
            dc.globalAlpha = 1;
        });
        dc.fillStyle = '#8d8466'; dc.font = '9px monospace'; dc.textAlign = 'left';
        dc.fillText('F = feed more ore', 10, h - 9);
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
        const lines = [
            `[F2] LEVEL 2 GATE DEBUG   ringR=${ringR()}   tide=${t ? t.state + ' ' + Math.max(0, t.timer).toFixed(1) + 's' : 'N/A'}`,
            `LANE A: ${S.gates.A.state.padEnd(6)} | accepting=${String(S.gates.A.accepting).padEnd(5)} | cycles=${S.gates.A.cycles} | Cu:${S.lane.A.Cu}/3 Fe:${S.lane.A.Fe}/3 Au:${S.lane.A.Au}/2`,
            `LANE B: ${S.gates.B.state.padEnd(6)} | accepting=${String(S.gates.B.accepting).padEnd(5)} | cycles=${S.gates.B.cycles} | Cu:${S.lane.B.Cu}/3 Fe:${S.lane.B.Fe}/3 Au:${S.lane.B.Au}/2`
        ];
        const w = 520, h = 60, x = 20, y = L.H - h - 20;
        c.save();
        c.fillStyle = 'rgba(6, 10, 22, 0.92)';
        c.strokeStyle = '#d4af37';
        c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(x, y, w, h, 6); c.fill(); c.stroke();
        c.font = 'bold 10.5px monospace';
        c.textAlign = 'left';
        lines.forEach((line, idx) => {
            c.fillStyle = idx === 0 ? '#f5d76e'
                : (idx === 1 ? (S.gates.A.accepting ? '#4dd0e1' : '#ffb74d') : (S.gates.B.accepting ? '#f48fb1' : '#ffb74d'));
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