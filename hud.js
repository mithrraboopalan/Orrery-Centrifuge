// hud.js: docked brass-and-gold HUD, responsive layout manager, Pause/Resume & Back navigation
(function () {
    const COL_BASE_W = 216;
    const CFG = {
        w: COL_BASE_W,
        h: 300,
        gap: 6,
        maxLives: 3,
        mistakesPerLife: 6,
        points: { Cu: 10, Fe: 15, Au: 30, Co: 25 },
        mistakePenalty: 2,
        hideOldTide: true
    };
    const COL = {
        gold: '#d4af37', goldHi: '#f5d76e', text: '#e8dcb5', dim: '#8d8466',
        bg: 'rgba(14,12,22,0.88)', ebb: '#4fc3f7', flood: '#ffb74d', danger: '#ef5350',
        Cu: '#e08a4b', Fe: '#9fc5e8', Au: '#ffd54f', Co: '#6c8cff'
    };

    window.gameLevel = window.gameLevel || 1;
    window.orreryCarryScore = window.orreryCarryScore || 0;
    window.hudCfg = CFG;
    window.hudVisible = true;

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // ---------- state helpers ----------
    const isMenuOpen = () => {
        const m = document.getElementById('orrery-menu');
        return !!m && m.style.display !== 'none' && !m.classList.contains('om-hide');
    };
    const isEndScreenOpen = () => !!(
        document.getElementById('es-screen') ||
        document.getElementById('lv-complete') ||
        document.getElementById('lv-fail')
    );

    const isBriefingOpen = () => {
        const mb = document.getElementById('mission-briefing');
        return !!mb && mb.classList.contains('mb-open');
    };

    // ---------- docked HUD & navigation DOM ----------
    function el(tag, id, cls) {
        const node = document.createElement(tag);
        if (id) node.id = id;
        if (cls) node.className = cls;
        return node;
    }

    const navTL = el('div', 'hud-nav-tl');
    const navRow = el('div', 'hud-nav-row', 'hud-nav-row');
    const backBtn = el('button', 'hud-back-btn');
    backBtn.type = 'button';
    backBtn.tabIndex = -1;
    backBtn.innerHTML = '&#8592; Back';
    navRow.appendChild(backBtn);

    const titleBadge = el('div', 'hud-title-badge');
    titleBadge.innerHTML = '<div class="htb-main">ORRERY CENTRIFUGE</div><div class="htb-sub">Celestial Mechanics</div>';
    navTL.append(navRow, titleBadge);

    const pauseBtn = el('button', 'hud-pause-btn');
    pauseBtn.type = 'button';
    pauseBtn.tabIndex = -1;
    pauseBtn.textContent = 'Pause';

    const colTL = el('div', 'hud-col-tl', 'hud-col');
    const slotArms = el('div', 'hud-slot-arms', 'hud-slot');
    const slotDiff = el('div', 'hud-slot-difficulty', 'hud-slot');
    colTL.append(slotArms, slotDiff);

    const colBL = el('div', 'hud-col-bl', 'hud-col');
    const slotControls = el('div', 'hud-slot-controls', 'hud-slot');
    colBL.appendChild(slotControls);

    const colTR = el('div', 'hud-col-tr', 'hud-col');
    const slotStatus = el('div', 'hud-slot-status', 'hud-slot');
    colTR.appendChild(slotStatus);

    const colBR = el('div', 'hud-col-br', 'hud-col');
    const slotGoals = el('div', 'hud-slot-goals', 'hud-slot');
    colBR.appendChild(slotGoals);

    const pauseOverlay = el('div', 'pause-overlay', 'pause-overlay');
    pauseOverlay.setAttribute('role', 'dialog');
    pauseOverlay.setAttribute('aria-modal', 'true');
    pauseOverlay.setAttribute('aria-label', 'Game Paused');
    pauseOverlay.innerHTML = `
      <div class="po-card">
        <div class="po-eyebrow">CELESTIAL MECHANISM</div>
        <h2 class="po-title">PAUSED</h2>
        <div class="po-view" data-po-view="main">
          <div class="po-actions">
            <button type="button" class="po-btn po-primary" data-po-act="resume">Resume</button>
            <button type="button" class="po-btn" data-po-act="restart">Restart</button>
            <button type="button" class="po-btn" data-po-act="menu">Main Menu</button>
          </div>
          <div class="po-hint">P / Space / Esc = Resume &nbsp;&middot;&nbsp; R = Restart</div>
        </div>
        <div class="po-view" data-po-view="confirm" style="display:none">
          <p class="po-confirm-msg">Leave level? Progress will be lost.</p>
          <div class="po-actions">
            <button type="button" class="po-btn po-danger" data-po-act="confirm-menu">Leave to Menu</button>
            <button type="button" class="po-btn po-primary" data-po-act="cancel-menu">Cancel</button>
          </div>
        </div>
      </div>`;

    document.body.append(navTL, pauseBtn, colTL, colBL, colTR, colBR, pauseOverlay);

    // ---------- responsive layout coordinator ----------
    const layoutMetrics = { colW: COL_BASE_W, margin: 14, sideGap: 28, canvasW: 836, canvasH: 470 };

    function updateLayout() {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let margin = vw < 760 || vh < 600 ? 12 : 14;
        let sideGap = vw < 820 ? 24 : 28;
        let colW = COL_BASE_W;

        if (vw < 760) {
            colW = Math.max(122, Math.floor(vw * 0.21));
        } else if (vw < 980) {
            colW = 176;
        } else if (vw < 1180) {
            colW = 200;
        }

        // Prevent top and bottom corner stacks from colliding on short viewports
        const maxColHeightFrac = (vh - margin * 2 - 12) / 512;
        if (maxColHeightFrac < 1) {
            colW = Math.max(118, Math.min(colW, Math.floor(COL_BASE_W * maxColHeightFrac)));
        }

        document.documentElement.style.setProperty('--hud-margin', margin + 'px');
        document.documentElement.style.setProperty('--hud-col-w', colW + 'px');

        const stage = document.querySelector('.stage');
        const shell = document.querySelector('.canvas-shell');
        const topReserve = vw < 900 ? 48 : 52;
        const bottomReserve = margin;
        const sideReserve = margin + colW + sideGap;

        const availW = Math.max(220, vw - sideReserve * 2);
        const availH = Math.max(124, vh - topReserve - bottomReserve);
        const bezelPad = Math.round(Math.max(6, Math.min(10, Math.min(vw, vh) * 0.009)));
        const maxCanvasW = Math.max(200, availW - bezelPad * 2);
        const maxCanvasH = Math.max(112, availH - bezelPad * 2);

        const canvasW = Math.floor(Math.min(maxCanvasW, (maxCanvasH * 16) / 9));
        const canvasH = Math.floor((canvasW * 9) / 16);

        if (stage) {
            stage.style.padding = `${topReserve}px ${sideReserve}px ${bottomReserve}px ${sideReserve}px`;
        }
        if (shell) {
            shell.style.width = canvasW + 'px';
            shell.style.height = canvasH + 'px';
        }

        layoutMetrics.colW = colW;
        layoutMetrics.margin = margin;
        layoutMetrics.sideGap = sideGap;
        layoutMetrics.canvasW = canvasW;
        layoutMetrics.canvasH = canvasH;
    }

    window.OrreryLayout = { update: updateLayout, getMetrics: () => layoutMetrics };
    window.addEventListener('resize', updateLayout);
    window.addEventListener('DOMContentLoaded', updateLayout);
    updateLayout();

    // ---------- pause / resume / navigation controller ----------
    const P = { paused: false, confirming: false };

    function syncGamePauseState() {
        const g = window.OrreryGame;
        if (g) {
            g.state = P.paused ? 'PAUSED' : 'RUNNING';
        }
        const d = window.difficulty && window.difficulty.state;
        if (d) {
            d.paused = P.paused;
        }
    }

    function renderPauseUI() {
        const menuOpen = isMenuOpen();
        const endOpen = isEndScreenOpen();
        const hideChrome = menuOpen || endOpen;

        document.body.classList.toggle('hud-chrome-hidden', hideChrome);
        document.body.classList.toggle('hud-hidden', !window.hudVisible);

        pauseBtn.textContent = P.paused ? 'Resume' : 'Pause';
        pauseBtn.classList.toggle('is-paused', P.paused);
        pauseBtn.setAttribute('aria-pressed', String(P.paused));

        const briefOpen = isBriefingOpen();

        if (P.paused && !hideChrome && !briefOpen) {
            pauseOverlay.classList.add('po-open');
            const mainView = pauseOverlay.querySelector('[data-po-view="main"]');
            const confirmView = pauseOverlay.querySelector('[data-po-view="confirm"]');
            if (mainView) mainView.style.display = P.confirming ? 'none' : '';
            if (confirmView) confirmView.style.display = P.confirming ? '' : 'none';
        } else {
            pauseOverlay.classList.remove('po-open');
        }
    }

    function pause(opts = {}) {
        if (isMenuOpen() || isEndScreenOpen()) return;
        P.paused = true;
        P.confirming = !!opts.confirm;
        syncGamePauseState();
        renderPauseUI();
        if (opts.confirm) {
            const btn = pauseOverlay.querySelector('[data-po-act="cancel-menu"]');
            if (btn) btn.focus({ preventScroll: true });
        } else {
            const btn = pauseOverlay.querySelector('[data-po-act="resume"]');
            if (btn) btn.focus({ preventScroll: true });
        }
    }

    function resume() {
        P.paused = false;
        P.confirming = false;
        syncGamePauseState();
        renderPauseUI();
        if (document.activeElement && pauseOverlay.contains(document.activeElement)) {
            document.activeElement.blur();
        }
    }

    function togglePause() {
        if (isMenuOpen() || isEndScreenOpen() || isBriefingOpen()) return;
        if (P.paused) resume();
        else pause();
    }

    function requestBack() {
        if (isMenuOpen() || isEndScreenOpen()) return;
        if (window.dismissBriefing) window.dismissBriefing();
        pause({ confirm: true });
    }

    function leaveToMenu() {
        P.paused = false;
        P.confirming = false;
        syncGamePauseState();
        renderPauseUI();
        if (window.openMenu) {
            window.openMenu();
        }
    }

    function restartCurrentLevel() {
        const level = window.gameLevel || 1;
        P.paused = false;
        P.confirming = false;
        syncGamePauseState();
        renderPauseUI();

        if (window.resetCollectorStats) window.resetCollectorStats();
        if (window.resetRetro) window.resetRetro();
        if (window.controlsReset) window.controlsReset();
        if (window.fxReset) window.fxReset();
        if (window.OrreryGame && typeof window.OrreryGame.restart === 'function') {
            window.OrreryGame.restart();
        }
        if (window.startLevel) {
            window.startLevel(level);
        } else {
            window.gameLevel = level;
            if (window.tide) window.tide.reset();
            window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level } }));
        }
    }

    window.OrreryPause = {
        pause,
        resume,
        toggle: togglePause,
        requestBack,
        leaveToMenu,
        isPaused: () => P.paused,
    };
    window.isOrreryPaused = () => P.paused || isMenuOpen() || isEndScreenOpen() || isBriefingOpen();
    window.restartCurrentLevel = restartCurrentLevel;

    // Button listeners (prevent focus stealing so Space/Enter stay clean)
    backBtn.addEventListener('mousedown', e => e.preventDefault());
    backBtn.addEventListener('click', () => { backBtn.blur(); requestBack(); });

    pauseBtn.addEventListener('mousedown', e => e.preventDefault());
    pauseBtn.addEventListener('click', () => { pauseBtn.blur(); togglePause(); });

    pauseOverlay.addEventListener('click', e => {
        const btn = e.target.closest('[data-po-act]');
        if (!btn) return;
        const act = btn.dataset.poAct;
        if (act === 'resume') resume();
        else if (act === 'restart') restartCurrentLevel();
        else if (act === 'menu') { P.confirming = true; renderPauseUI(); }
        else if (act === 'confirm-menu') leaveToMenu();
        else if (act === 'cancel-menu') { P.confirming = false; renderPauseUI(); }
    });

    // Global keyboard controls for Pause, Esc, Restart (R), and Hide HUD (H)
    window.addEventListener('keydown', e => {
        if (isMenuOpen()) return;

        const key = e.key;
        const lower = key.toLowerCase();

        // R restarts cleanly from every active / paused / briefing state
        if (lower === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            if (e.isTrusted === false) return;
            if (isEndScreenOpen()) return; // endscreen.js handles R directly
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) {
                if (window.dismissBriefing) window.dismissBriefing();
                restartCurrentLevel();
            }
            return;
        }

        if (isEndScreenOpen() || isBriefingOpen()) return;

        if (key === ' ' || e.code === 'Space' || lower === 'p' || key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) {
                togglePause();
            }
            return;
        }

        if (lower === 'h' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
            window.hudVisible = !window.hudVisible;
            renderPauseUI();
        }
    }, true);

    window.addEventListener('orrery:start', () => {
        P.paused = false;
        P.confirming = false;
        shownScore = window.orreryCarryScore || 0;
        syncGamePauseState();
        updateLayout();
        renderPauseUI();
    });

    // ---------- data & drawing (right-top HUD column) ----------
    let tAcc = 0, spin = 0, shownScore = 0, prevCounts = { Cu: 0, Fe: 0, Au: 0, Co: 0 };
    const chipFlash = { Cu: 0, Fe: 0, Au: 0, Co: 0 };

    function stats() {
        const cs = window.collectorStats;
        const counts = cs ? cs.counts : { Cu: 0, Fe: 0, Au: 0, Co: 0 };
        const co = counts.Co || 0;
        const mistakes = (window.effMistakes && window.effMistakes() !== null)
            ? window.effMistakes()
            : (cs ? cs.rejected : 0);
        const inPlay = window.oreSys && window.oreSys.particles ? window.oreSys.particles.length : 0;
        const collected = (counts.Cu || 0) + (counts.Fe || 0) + (counts.Au || 0) + co;
        const carry = window.orreryCarryScore || 0;
        const score = Math.max(0, carry + (counts.Cu || 0) * CFG.points.Cu + (counts.Fe || 0) * CFG.points.Fe +
            (counts.Au || 0) * CFG.points.Au + co * CFG.points.Co - mistakes * CFG.mistakePenalty);
        const lives = Math.max(0, CFG.maxLives - Math.floor(mistakes / CFG.mistakesPerLife));
        return { counts, mistakes, inPlay, collected, total: inPlay + collected, score, lives };
    }

    function panel(c, y, h, accent, glow) {
        c.save();
        c.translate(0, y);
        c.fillStyle = COL.bg;
        c.strokeStyle = accent || COL.gold;
        c.lineWidth = 2;
        if (glow) { c.shadowColor = accent || COL.gold; c.shadowBlur = glow; }
        c.beginPath(); c.roundRect(1, 0, CFG.w - 2, h, 8); c.fill(); c.stroke();
        c.shadowBlur = 0;
        c.strokeStyle = 'rgba(212,175,55,0.25)';
        c.lineWidth = 1;
        c.beginPath(); c.roundRect(5, 4, CFG.w - 10, h - 8, 5); c.stroke();
        c.restore();
    }

    function label(c, text, x, y, align) {
        c.fillStyle = COL.gold;
        c.font = 'bold 9.5px serif';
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
        c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.5;
        c.beginPath(); c.arc(cx, cy, r, a0, a1, s < 0); c.stroke();
        const ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1);
        const tx = -Math.sin(a1) * s, ty = Math.cos(a1) * s, nx = Math.cos(a1), ny = Math.sin(a1);
        c.beginPath();
        c.moveTo(ex + tx * 6, ey + ty * 6);
        c.lineTo(ex + nx * 5, ey + ny * 5);
        c.lineTo(ex - nx * 5, ey - ny * 5);
        c.closePath(); c.fill();
        c.restore();
    }

    function drawLevel(c, y, s, dt) {
        const h = 48;
        panel(c, y, h);
        shownScore += (s.score - shownScore) * Math.min(1, dt * 6);
        if (Math.abs(s.score - shownScore) < 0.5) shownScore = s.score;
        c.save(); c.translate(0, y);
        label(c, 'LEVEL', 10, 14);
        label(c, 'SCORE', CFG.w - 10, 14, 'right');
        const lvCfg = window.LEVELS && window.LEVELS[window.gameLevel];
        c.fillStyle = COL.goldHi; c.textAlign = 'left';
        c.font = 'bold 20px serif';
        c.fillText(String(window.gameLevel), 10, 39);
        if (lvCfg && lvCfg.title) {
            c.fillStyle = COL.dim; c.font = '8.5px monospace';
            c.fillText(lvCfg.title.toUpperCase().slice(0, 14), 32, 37);
        }
        c.textAlign = 'right'; c.font = 'bold 17px monospace';
        c.fillText(String(Math.round(shownScore)).padStart(6, '0'), CFG.w - 10, 38);
        c.restore();
        return h;
    }

    function drawTide(c, y, dt, paused) {
        const t = window.tide;
        const h = 80;
        if (!t) return h;
        const ebb = t.state === 'EBB', col = ebb ? COL.ebb : COL.flood;
        if (!paused) spin += t.dir * dt * 2;
        panel(c, y, h, col, 5 + 12 * t.flash);
        c.save(); c.translate(0, y);

        label(c, t.surgeActive ? 'TIDE · SURGE 2X!' : 'TIDE', 10, 14);
        c.textAlign = 'right'; c.fillStyle = t.surgeActive ? '#ffd54f' : col; c.font = 'bold 10.5px monospace';
        c.fillText(Math.max(0, t.timer).toFixed(1) + 's', CFG.w - 10, 14);

        c.textAlign = 'left';
        c.shadowColor = col; c.shadowBlur = 8 + 12 * t.flash;
        c.fillStyle = col; c.font = 'bold 21px serif';
        c.fillText(t.state, 10, 37);
        c.shadowBlur = 0;
        c.font = '9px monospace'; c.fillStyle = t.surgeActive ? '#ffd54f' : COL.text;
        c.fillText(t.surgeActive ? 'SURGE: 2x speed (' + Math.max(0, t.surgeRemaining).toFixed(1) + 's)' : (ebb ? 'current: clockwise' : 'current: counter-clockwise'), 10, 50);

        circArrow(c, CFG.w - 25, 32, 11, spin, t.dir >= 0 ? 1 : -1, col);

        c.strokeStyle = col; c.lineWidth = 1.6; c.globalAlpha = 0.9;
        c.beginPath();
        for (let x = 0; x <= CFG.w - 20; x += 3) {
            const yy = 60 + 3 * Math.sin(x / 9 - spin * 2);
            x ? c.lineTo(10 + x, yy) : c.moveTo(10 + x, yy);
        }
        c.stroke();

        const lvCfg = window.LEVELS && window.LEVELS[window.gameLevel];
        const warnT = (lvCfg && lvCfg.tideWarning) ? lvCfg.tideWarning : 3;
        c.globalAlpha = t.timer < warnT ? 0.55 + 0.45 * Math.sin(tAcc * 12) : 1;
        const frac = clamp(t.timer / (t.currentInterval || t.interval || 1), 0, 1);
        c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(10, 69, CFG.w - 20, 4.5);
        c.fillStyle = col; c.fillRect(10, 69, (CFG.w - 20) * frac, 4.5);
        c.globalAlpha = 1;

        if (t.flash > 0) {
            c.globalAlpha = t.flash; c.strokeStyle = col; c.lineWidth = 2.5;
            c.beginPath(); c.roundRect(1, 0, CFG.w - 2, h, 8); c.stroke();
        }
        c.restore();
        return h;
    }

    function drawOre(c, y, s, dt) {
        const h = 80;
        panel(c, y, h);
        c.save(); c.translate(0, y);
        label(c, 'ORE', 10, 14);
        label(c, 'IN PLAY ' + s.inPlay + '/' + s.total, CFG.w - 10, 14, 'right');
        const frac = s.total ? s.collected / s.total : 0;
        c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(10, 21, CFG.w - 20, 4.5);
        c.fillStyle = COL.gold; c.fillRect(10, 21, (CFG.w - 20) * frac, 4.5);

        const lvCfg = window.LEVELS && window.LEVELS[window.gameLevel];
        const syms = lvCfg && lvCfg.targets ? Object.keys(lvCfg.targets) : ['Cu', 'Fe', 'Au'];
        const is4 = syms.length >= 4;
        const chipW = is4 ? 46 : 62;
        const chipStep = is4 ? 50 : 67;
        syms.forEach((k, i) => {
            const val = s.counts[k] || 0;
            if (val > (prevCounts[k] || 0)) chipFlash[k] = 1;
            prevCounts[k] = val;
            const f = chipFlash[k] || 0; chipFlash[k] = Math.max(0, f - dt * 2);
            const x = 10 + i * chipStep;
            c.save();
            c.shadowColor = COL[k]; c.shadowBlur = 12 * f;
            c.fillStyle = 'rgba(255,255,255,' + (0.04 + 0.12 * f) + ')';
            c.strokeStyle = COL[k]; c.lineWidth = 1.4 + 1.4 * f;
            c.beginPath(); c.roundRect(x, 31, chipW, 41, 6); c.fill(); c.stroke();
            c.restore();
            c.textAlign = 'center';
            c.fillStyle = COL[k]; c.font = 'bold 10px monospace';
            c.fillText(k, x + chipW * 0.5, 45);
            c.fillStyle = COL.text; c.font = is4 ? 'bold 15px monospace' : 'bold 17px monospace';
            c.fillText(String(val), x + chipW * 0.5, 65);
        });
        c.restore();
        return h;
    }

    function drawLives(c, y, s) {
        const lvCfg = window.LEVELS && window.LEVELS[window.gameLevel];
        const limit = (lvCfg && lvCfg.mistakeLimit != null) ? lvCfg.mistakeLimit : CFG.maxLives * CFG.mistakesPerLife;
        const mTotal = Math.min(limit, s.mistakes | 0);
        const mPerLife = Math.max(1, Math.ceil(limit / CFG.maxLives));
        const livesLeft = Math.max(0, Math.min(CFG.maxLives, Math.ceil((limit - mTotal) / mPerLife)));
        const h = 58, danger = livesLeft <= 1 || mTotal >= limit - 1;
        panel(c, y, h, danger ? COL.danger : COL.gold, danger ? 8 + 6 * Math.sin(tAcc * 6) : 0);
        c.save(); c.translate(0, y);
        label(c, 'LIVES', 10, 14);
        c.textAlign = 'right'; c.font = 'bold 9px monospace';
        c.fillStyle = mTotal >= limit ? COL.danger : COL.text;
        c.fillText(mTotal >= limit ? 'MECHANISM JAMMED' : 'MISTAKES ' + mTotal + '/' + limit, CFG.w - 10, 14);
        for (let i = 0; i < CFG.maxLives; i++) {
            const gx = 22 + i * 28, gy = 31;
            gearPath(c, gx, gy, 9, 10);
            if (i < livesLeft) { c.fillStyle = COL.gold; c.fill(); c.strokeStyle = COL.goldHi; }
            else { c.strokeStyle = COL.dim; }
            c.lineWidth = 1.4; c.stroke();
            c.beginPath(); c.arc(gx, gy, 2.8, 0, Math.PI * 2);
            c.fillStyle = COL.bg; c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(10, 46, CFG.w - 20, 4.5);
        c.fillStyle = mTotal >= limit - 1 ? COL.danger : COL.flood;
        c.fillRect(10, 46, (CFG.w - 20) * (limit > 0 ? mTotal / limit : 0), 4.5);
        c.restore();
        return h;
    }

    // ---------- docked canvas ----------
    const statusCanvas = document.createElement('canvas');
    statusCanvas.className = 'hud-panel-canvas';
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    statusCanvas.width = CFG.w * DPR;
    statusCanvas.height = CFG.h * DPR;
    slotStatus.appendChild(statusCanvas);
    const ctx = statusCanvas.getContext('2d');

    let oldHidden = false;
    let last = performance.now();

    (function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const paused = window.isOrreryPaused();
        if (!paused) tAcc += dt;

        if (CFG.hideOldTide && !oldHidden && window.tide) {
            window.tide.draw = function (c) { c.clearRect(0, 0, 400, 400); };
            oldHidden = true;
        }

        renderPauseUI();

        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.clearRect(0, 0, CFG.w, CFG.h);
        if (window.hudVisible && !isMenuOpen()) {
            const s = stats();
            let y = 0;
            y += drawLevel(ctx, y, s, paused ? 0 : dt) + CFG.gap;
            y += drawTide(ctx, y, dt, paused) + CFG.gap;
            y += drawOre(ctx, y, s, paused ? 0 : dt) + CFG.gap;
            y += drawLives(ctx, y, s) + 12;
            ctx.fillStyle = COL.dim; ctx.font = '9.5px monospace'; ctx.textAlign = 'left';
            ctx.fillText('[H] Hide HUD', 4, y);
        }
        requestAnimationFrame(loop);
    })(last);
})();
