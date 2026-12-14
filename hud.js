// hud.js: brass-and-gold HUD (level, score, ore, collections, tide, lives)
(function () {
    const L = { W: 1280, H: 720 };
    const CFG = {
        x: 1056, y: 92, w: 190, gap: 8,         // right-hand column position
        maxLives: 3, mistakesPerLife: 6,         // 6 wrong-ore rejections cost one life
        points: { Cu: 10, Fe: 15, Au: 30 }, mistakePenalty: 2,
        hideOldTide: true                        // replaces the small tide plaque from tide.js
    };
    const COL = {
        gold: '#d4af37', goldHi: '#f5d76e', text: '#e8dcb5', dim: '#8d8466',
        bg: 'rgba(14,12,22,0.86)', ebb: '#4fc3f7', flood: '#ffb74d', danger: '#ef5350',
        Cu: '#e08a4b', Fe: '#9fc5e8', Au: '#ffd54f'
    };
    window.gameLevel = window.gameLevel || 1;
    window.hudCfg = CFG;
    let visible = true, tAcc = 0, spin = 0, shownScore = 0, prevCounts = { Cu: 0, Fe: 0, Au: 0 };
    const chipFlash = { Cu: 0, Fe: 0, Au: 0 };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // ---------- data ----------
    function stats() {
        const cs = window.collectorStats;
        const counts = cs ? cs.counts : { Cu: 0, Fe: 0, Au: 0 };
        const mistakes = (window.effMistakes && window.effMistakes() !== null) ? window.effMistakes() : (cs ? cs.rejected : 0);
        const inPlay = window.oreSys && window.oreSys.particles ? window.oreSys.particles.length : 0;
        const collected = counts.Cu + counts.Fe + counts.Au;
        const score = Math.max(0, counts.Cu * CFG.points.Cu + counts.Fe * CFG.points.Fe +
            counts.Au * CFG.points.Au - mistakes * CFG.mistakePenalty);
        const lives = Math.max(0, CFG.maxLives - Math.floor(mistakes / CFG.mistakesPerLife));
        return { counts, mistakes, inPlay, collected, total: inPlay + collected, score, lives };
    }

    // ---------- drawing helpers ----------
    function panel(c, y, h, accent, glow) {
        c.save();
        c.translate(CFG.x, y);
        c.fillStyle = COL.bg;
        c.strokeStyle = accent || COL.gold;
        c.lineWidth = 2;
        if (glow) { c.shadowColor = accent || COL.gold; c.shadowBlur = glow; }
        c.beginPath(); c.roundRect(0, 0, CFG.w, h, 8); c.fill(); c.stroke();
        c.shadowBlur = 0;
        c.strokeStyle = 'rgba(212,175,55,0.25)';
        c.lineWidth = 1;
        c.beginPath(); c.roundRect(4, 4, CFG.w - 8, h - 8, 5); c.stroke();
        c.restore();
    }
    function label(c, text, x, y, align) {
        c.fillStyle = COL.gold;
        c.font = 'bold 10px serif';
        c.textAlign = align || 'left';
        c.fillText(text, x, y);
    }
    function gearPath(c, x, y, r, teeth) {
        c.beginPath();
        for (let i = 0; i < teeth * 2; i++) {
            const a = (i / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.78 : r;
            const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
            i ? c.lineTo(px, py) : c.moveTo(px, py);
        }
        c.closePath();
    }
    function circArrow(c, cx, cy, r, a0, s, col) {
        const a1 = a0 + s * 1.5 * Math.PI;
        c.save();
        c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 3;
        c.beginPath(); c.arc(cx, cy, r, a0, a1, s < 0); c.stroke();
        const ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1);
        const tx = -Math.sin(a1) * s, ty = Math.cos(a1) * s, nx = Math.cos(a1), ny = Math.sin(a1);
        c.beginPath();
        c.moveTo(ex + tx * 7, ey + ty * 7);
        c.lineTo(ex + nx * 6, ey + ny * 6);
        c.lineTo(ex - nx * 6, ey - ny * 6);
        c.closePath(); c.fill();
        c.restore();
    }

    // ---------- panels ----------
    function drawLevel(c, y, s, dt) {
        panel(c, y, 58);
        shownScore += (s.score - shownScore) * Math.min(1, dt * 6);
        if (Math.abs(s.score - shownScore) < 0.5) shownScore = s.score;
        c.save(); c.translate(CFG.x, y);
        label(c, 'LEVEL', 12, 16);
        label(c, 'SCORE', CFG.w - 12, 16, 'right');
        c.fillStyle = COL.goldHi; c.textAlign = 'left';
        c.font = 'bold 26px serif';
        c.fillText(String(window.gameLevel), 12, 46);
        c.textAlign = 'right'; c.font = 'bold 20px monospace';
        c.fillText(String(Math.round(shownScore)).padStart(6, '0'), CFG.w - 12, 44);
        c.restore();
    }

    function drawTide(c, y, dt) {
        const t = window.tide;
        if (!t) return;
        const h = 104, ebb = t.state === 'EBB', col = ebb ? COL.ebb : COL.flood;
        spin += t.dir * dt * 2;
        panel(c, y, h, col, 6 + 14 * t.flash);
        c.save(); c.translate(CFG.x, y);

        label(c, 'TIDE', 12, 16);
        c.textAlign = 'right'; c.fillStyle = col; c.font = 'bold 11px monospace';
        c.fillText(Math.max(0, t.timer).toFixed(1) + 's', CFG.w - 12, 16);

        c.textAlign = 'left';
        c.shadowColor = col; c.shadowBlur = 8 + 14 * t.flash;
        c.fillStyle = col; c.font = 'bold 28px serif';
        c.fillText(t.state, 12, 46);
        c.shadowBlur = 0;
        c.font = '10px monospace'; c.fillStyle = COL.text;
        c.fillText(ebb ? 'current: clockwise' : 'current: counter-clockwise', 12, 62);

        circArrow(c, CFG.w - 34, 40, 14, spin, t.dir >= 0 ? 1 : -1, col);

        c.strokeStyle = col; c.lineWidth = 2; c.globalAlpha = 0.9;
        c.beginPath();
        for (let x = 0; x <= CFG.w - 24; x += 3) {
            const yy = 76 + 4 * Math.sin(x / 9 - spin * 2);
            x ? c.lineTo(12 + x, yy) : c.moveTo(12 + x, yy);
        }
        c.stroke();

        c.globalAlpha = t.timer < 3 ? 0.55 + 0.45 * Math.sin(tAcc * 12) : 1;
        const frac = clamp(t.timer / t.interval, 0, 1);
        c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(12, 90, CFG.w - 24, 6);
        c.fillStyle = col; c.fillRect(12, 90, (CFG.w - 24) * frac, 6);
        c.globalAlpha = 1;

        if (t.flash > 0) {                    // pulse when the tide changes
            const g = (1 - t.flash) * 12;
            c.globalAlpha = t.flash; c.strokeStyle = col; c.lineWidth = 3;
            c.beginPath(); c.roundRect(-g, -g, CFG.w + 2 * g, h + 2 * g, 10 + g); c.stroke();
        }
        c.restore();
    }

    function drawOre(c, y, s, dt) {
        const h = 100;
        panel(c, y, h);
        c.save(); c.translate(CFG.x, y);
        label(c, 'ORE', 12, 16);
        label(c, 'IN PLAY ' + s.inPlay + '/' + s.total, CFG.w - 12, 16, 'right');
        const frac = s.total ? s.collected / s.total : 0;
        c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(12, 26, CFG.w - 24, 6);
        c.fillStyle = COL.gold; c.fillRect(12, 26, (CFG.w - 24) * frac, 6);

        ['Cu', 'Fe', 'Au'].forEach((k, i) => {
            if (s.counts[k] > prevCounts[k]) chipFlash[k] = 1;
            prevCounts[k] = s.counts[k];
            const f = chipFlash[k]; chipFlash[k] = Math.max(0, f - dt * 2);
            const x = 8 + i * 60;
            c.save();
            c.shadowColor = COL[k]; c.shadowBlur = 16 * f;
            c.fillStyle = 'rgba(255,255,255,' + (0.04 + 0.12 * f) + ')';
            c.strokeStyle = COL[k]; c.lineWidth = 1.5 + 1.5 * f;
            c.beginPath(); c.roundRect(x, 42, 54, 48, 6); c.fill(); c.stroke();
            c.restore();
            c.textAlign = 'center';
            c.fillStyle = COL[k]; c.font = 'bold 11px monospace';
            c.fillText(k, x + 27, 58);
            c.fillStyle = COL.text; c.font = 'bold 20px monospace';
            c.fillText(String(s.counts[k]), x + 27, 82);
        });
        c.restore();
    }

    function drawLives(c, y, s) {
        const h = 68, danger = s.lives <= 1;
        panel(c, y, h, danger ? COL.danger : COL.gold, danger ? 8 + 6 * Math.sin(tAcc * 6) : 0);
        c.save(); c.translate(CFG.x, y);
        label(c, 'LIVES', 12, 16);
        const m = s.lives === 0 ? CFG.mistakesPerLife : s.mistakes % CFG.mistakesPerLife;
        c.textAlign = 'right'; c.font = 'bold 10px monospace';
        c.fillStyle = s.lives === 0 ? COL.danger : COL.text;
        c.fillText(s.lives === 0 ? 'MECHANISM JAMMED' : 'MISTAKES ' + m + '/' + CFG.mistakesPerLife, CFG.w - 12, 16);
        for (let i = 0; i < CFG.maxLives; i++) {
            const gx = 26 + i * 34, gy = 36;
            gearPath(c, gx, gy, 11, 10);
            if (i < s.lives) { c.fillStyle = COL.gold; c.fill(); c.strokeStyle = COL.goldHi; }
            else { c.strokeStyle = COL.dim; }
            c.lineWidth = 1.5; c.stroke();
            c.beginPath(); c.arc(gx, gy, 3.5, 0, Math.PI * 2);
            c.fillStyle = COL.bg; c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(12, 54, CFG.w - 24, 6);
        c.fillStyle = m >= CFG.mistakesPerLife - 1 ? COL.danger : COL.flood;
        c.fillRect(12, 54, (CFG.w - 24) * (m / CFG.mistakesPerLife), 6);
        c.restore();
    }

    // ---------- overlay ----------
    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:54;';
    document.body.appendChild(overlay);
    const ctx = overlay.getContext('2d');
    let canvas = null, oldHidden = false;
    const findCanvas = () => [...document.querySelectorAll('canvas')]
        .filter(c => c !== overlay && c.width > 500)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;

    window.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'h') visible = !visible; });

    let last = performance.now();
    (function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now; tAcc += dt;

        if (CFG.hideOldTide && !oldHidden && window.tide) {   // hide tide.js's small plaque
            window.tide.draw = function (c) { c.clearRect(0, 0, 400, 400); };
            oldHidden = true;
        }
        if (!canvas) canvas = findCanvas();
        if (canvas) {
            const r = canvas.getBoundingClientRect();
            Object.assign(overlay.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }

        ctx.clearRect(0, 0, L.W, L.H);
        if (visible) {
            const s = stats();
            let y = CFG.y;
            drawLevel(ctx, y, s, dt); y += 58 + CFG.gap;
            drawTide(ctx, y, dt); y += 104 + CFG.gap;
            drawOre(ctx, y, s, dt); y += 100 + CFG.gap;
            drawLives(ctx, y, s); y += 68 + 12;
            ctx.fillStyle = COL.dim; ctx.font = '9px monospace'; ctx.textAlign = 'left';
            ctx.fillText('[H] hide HUD', CFG.x, y);
        }
        requestAnimationFrame(loop);
    })(last);
})();