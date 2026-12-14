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

    const S = { sel: -1, offsets: [], drag: false, mouse: { x: 0, y: 0 }, keys: {}, atLimit: false, logged: new Set() };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const arms = () => (window.centSys && window.centSys.centrifuges) || [];

    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:52;';
    document.body.appendChild(overlay);
    const ctx = overlay.getContext('2d');
    let canvas = null;

    function findCanvas() {
        return [...document.querySelectorAll('canvas')]
            .filter(c => c !== overlay && c.width > 500)
            .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;
    }

    function geom(c, i) {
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
        if (!canvas || ev.target !== canvas || ev.button !== 0) return;
        S.mouse = toLogical(ev);
        const hit = pickArm(S.mouse);
        if (hit >= 0) { S.sel = hit; S.drag = true; }
    });
    window.addEventListener('mousemove', ev => {
        if (!canvas) return;
        S.mouse = toLogical(ev);
        if (ev.target === canvas && !S.drag) canvas.style.cursor = pickArm(S.mouse) >= 0 ? 'pointer' : '';
    });
    window.addEventListener('mouseup', () => { S.drag = false; });

    window.addEventListener('keydown', e => {
        S.keys[e.key.toLowerCase()] = true; S.keys.shift = e.shiftKey;
        if (e.key === 'Escape') S.sel = -1;
        if (['1', '2', '3', '4', '5', '6'].includes(e.key) && arms()[+e.key - 1]) S.sel = +e.key - 1;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.preventDefault();
    });
    window.addEventListener('keyup', e => { S.keys[e.key.toLowerCase()] = false; S.keys.shift = e.shiftKey; });

    // ---------- update ----------
    function update(dt) {
        const list = arms();
        while (S.offsets.length < list.length) S.offsets.push(0);
        S.atLimit = false;
        const i = S.sel, c = list[i];
        if (!c) return;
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
        if (next !== old) { c[g.ak] += next - old; S.offsets[i] = next; }
    }

    // ---------- drawing ----------
    function drawHelp() {
        const x = 24, y = 505, w = 290, h = 160;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(10,12,30,0.85)';
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(0, 0, w, h, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#d4af37';
        ctx.font = 'bold 12px serif';
        ctx.fillText('CENTRIFUGE CONTROLS', 12, 18);
        ctx.fillStyle = '#e8dcb5';
        ctx.font = '11px monospace';
        const lines = [
            'Click arm / 1-3 ..... select',
            'A D or < > .......... rotate (Shift = fine)',
            'Drag with mouse ..... aim selected arm',
            'Esc ................. deselect',
            'Space / click sun ... pause   W S ... drive',
            'R reset   T tide   G reverse arms'
        ];
        lines.forEach((t, k) => ctx.fillText(t, 12, 38 + k * 16));
        const i = S.sel;
        if (i >= 0 && arms()[i]) {
            const off = S.offsets[i] || 0, frac = off / CFG.maxOffset;
            const deg = Math.round(off * 180 / Math.PI), lim = Math.round(CFG.maxOffset * 180 / Math.PI);
            ctx.fillStyle = S.atLimit ? '#e57373' : '#4dd0e1';
            ctx.fillText('ARM ' + (i + 1) + '  offset ' + (deg >= 0 ? '+' : '') + deg + '/' + lim + ' deg' + (S.atLimit ? '  LIMIT' : ''), 12, 148);
            ctx.fillStyle = 'rgba(255,255,255,0.15)';
            ctx.fillRect(220, 140, 60, 6);
            ctx.fillStyle = ctx.fillStyle = S.atLimit ? '#e57373' : '#4dd0e1';
            ctx.fillRect(250, 140, 30 * frac, 6);
        } else {
            ctx.fillStyle = '#9fa8b8';
            ctx.fillText('No arm selected', 12, 148);
        }
        ctx.restore();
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
        update(dt);
        frame();
        requestAnimationFrame(loop);
    })(last);
    window.controlsReset = () => { S.sel = -1; S.drag = false; S.keys = {}; S.offsets = []; S.atLimit = false; };
})();