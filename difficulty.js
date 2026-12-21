// difficulty.js: difficulty per level, level timer, and failure conditions
(function () {
    const L = { W: 1280, H: 720 };
    const CX = 640, CY = 360;
    const CARD = { w: 216, h: 126 };   // docked status card dimensions (top-left column)

    const getLevelCfg = n => (window.LEVELS && window.LEVELS[n]) || null;

    const S = {
        level: 0, cfg: null, active: false, over: false, failed: false, paused: false,
        left: 0, base: 0, time: 0, brief: 0, idle: 0, lastSig: null
    };

    const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const currentLabel = v => (v <= 50 ? 'LOW' : v <= 80 ? 'MEDIUM' : 'HIGH');
    const mistakesNow = () => (window.collectorStats && typeof window.collectorStats.rejected === 'number')
        ? window.collectorStats.rejected : 0;
    const usedMistakes = () => Math.floor(Math.max(0, mistakesNow() - S.base) / S.cfg.mistakeDiv);
    const allowed = () => S.cfg.mistakeLimit != null ? S.cfg.mistakeLimit : S.cfg.lives * S.cfg.mistakesPerLife;
    const menuOpen = () => {
        const m = document.getElementById('orrery-menu');
        return !!m && m.style.display !== 'none' && !m.classList.contains('om-hide');
    };

    // ---------- tide hook (uses the game's own call if it exists, otherwise applies it here) ----------
    let origApply = null, lastTideCall = 0;
    function wrapTide(t) {
        if (!t || t.__wrapped || typeof t.applyTo !== 'function') return;
        t.__wrapped = true;
        origApply = t.applyTo.bind(t);
        t.applyTo = function () { lastTideCall = performance.now(); return origApply.apply(null, arguments); };
    }

    // ---------- apply a level's difficulty ----------
    function apply(n) {
        const cfg = getLevelCfg(n);
        if (!cfg) { S.active = false; closeBriefing(); return; }
        const timeLim = cfg.timeLimit != null ? cfg.timeLimit : cfg.time;
        const armScale = cfg.armSpeed != null ? cfg.armSpeed : cfg.armScale;
        removeFail();
        Object.assign(S, {
            level: n, cfg, active: true, over: false, failed: false, paused: true,
            left: timeLim, time: 0, brief: 0, idle: 0, lastSig: null
        });
        S.base = mistakesNow();
        const t = window.tide;
        if (t) {
            wrapTide(t);
            t.interval = cfg.tideInterval; t.transition = cfg.tideTransition; t.strength = cfg.tideStrength;
            t.jitter = cfg.tideJitter || 0;
            t.surgeInterval = cfg.tideSurgeInterval || 0;
            t.surgeDuration = cfg.tideSurgeDuration || 4;
            t.surgeMult = cfg.tideSurgeMult || 2;
            t.reset();
        }
        if (window.oreSys && typeof window.oreSys.setLevelConfig === 'function') {
            window.oreSys.setLevelConfig({
                oreTypes: cfg.oreTypes,
                oreSpawnRate: cfg.oreSpawnRate,
                oreCap: cfg.oreCap,
                hazardDarkClumps: cfg.hazardDarkClumps,
                extraStars: cfg.extraStars
            });
        }
        if (window.retro) window.retro.arms.forEach((a, idx) => {
            if (a.__bs0 === undefined) a.__bs0 = a.baseSpeed;
            a.baseSpeed = a.__bs0 * armScale;
            a.accel = a.baseSpeed / 1.5;
            a.omega = (a.omega < 0 ? -1 : 1) * a.baseSpeed;
            a.__i0 = a.__i0 || a.interval;
            a.minInterval = cfg.retroIntervalMin || 0;
            a.maxInterval = cfg.retroIntervalMax || 0;
            if (a.minInterval > 0 && a.maxInterval >= a.minInterval) {
                a.interval = (a.minInterval + a.maxInterval) * 0.5;
                a.timer = a.nextInterval ? a.nextInterval() : a.interval;
            } else if (cfg.retroInterval) {
                a.interval = +(cfg.retroInterval + (idx - 1) * 0.4).toFixed(2);
                a.timer = a.interval;
            } else {
                a.interval = a.__i0 * cfg.retroScale;
                a.timer = a.interval;
            }
        });
        if (window.hudCfg) { window.hudCfg.maxLives = cfg.lives; window.hudCfg.mistakesPerLife = cfg.mistakesPerLife; }
        showBriefing(n, cfg);
    }
    window.addEventListener('orrery:start', e => {
        const n = (e.detail && e.detail.level) || 1;
        S.active = false;
        S.over = false;
        S.failed = false;
        removeFail();
        closeBriefing();
        setTimeout(() => apply(n), 450);              // after levels.js and level2.js finished their setup
    });

    // ---------- ore movement: ore cap, turbulence, pulse ----------
    function forces(dt) {
        const sys = window.oreSys, cfg = S.cfg;
        if (!sys || !sys.particles) return;
        const list = sys.particles;
        const cap = cfg.oreCap != null ? cfg.oreCap : cfg.maxInPlay;
        if (cap && list.length > cap) list.length = cap;
        const tideHooked = performance.now() - lastTideCall < 400;
        for (const p of list) {
            const P = p.position && typeof p.position.x === 'number' ? p.position : p;
            const V = p.velocity && typeof p.velocity.vx === 'number' ? p.velocity : p;
            if (typeof V.vx !== 'number' || typeof P.x !== 'number') continue;
            if (!tideHooked && origApply && window.tide) origApply(p, CX, CY, dt);
            if (cfg.turbulence || cfg.pulse) {
                if (p.__ph === undefined) p.__ph = Math.random() * 6.283;
                const ph = p.__ph, t = S.time, tu = cfg.turbulence, pu = cfg.pulse;
                const dx = P.x - CX, dy = P.y - CY, r = Math.hypot(dx, dy) || 1;
                const rad = pu * Math.sin(t * 0.9 + ph * 0.5);
                V.vx += (tu * (Math.sin(t * 1.9 + ph) + 0.6 * Math.sin(t * 0.7 + ph * 2.3)) + rad * dx / r) * dt;
                V.vy += (tu * (Math.cos(t * 1.5 + ph * 1.3) + 0.6 * Math.cos(t * 0.8 + ph)) + rad * dy / r) * dt;
            }
            const sp = Math.hypot(V.vx, V.vy);
            if (sp > cfg.vmax) { V.vx *= cfg.vmax / sp; V.vy *= cfg.vmax / sp; }
        }
    }

    // detects the game's pause by watching whether the ore moves
    function detectPause(dt) {
        const sys = window.oreSys;
        if (!sys || !sys.particles || !sys.particles.length) { S.paused = false; S.lastSig = null; return; }
        let sig = 0;
        for (let i = 0; i < Math.min(5, sys.particles.length); i++) {
            const p = sys.particles[i], P = p.position && typeof p.position.x === 'number' ? p.position : p;
            sig += P.x * 1.3 + P.y;
        }
        if (S.lastSig !== null && Math.abs(sig - S.lastSig) < 1e-4) S.idle += dt; else S.idle = 0;
        S.lastSig = sig;
        S.paused = S.idle > 0.35;
    }

    // ---------- failure screen ----------
    const style = document.createElement('style');
    style.textContent = `
  #lv-fail{position:fixed;inset:0;z-index:910;display:flex;align-items:center;justify-content:center;
    background:rgba(20,3,6,.8);font-family:Georgia,serif;color:#e8dcb5;animation:lfIn .5s ease}
  @keyframes lfIn{from{opacity:0}to{opacity:1}}
  #lv-fail .lf-box{width:min(440px,90vw);text-align:center;padding:30px 26px;border:2px solid #ef5350;border-radius:14px;
    background:linear-gradient(180deg,rgba(32,14,20,.97),rgba(12,8,14,.97));box-shadow:0 0 50px rgba(239,83,80,.35)}
  #lv-fail .lf-eyebrow{letter-spacing:.4em;font-size:12px;color:#c98a8a}
  #lv-fail h2{margin:10px 0 6px;font-size:clamp(26px,4vw,38px);letter-spacing:.1em;color:#ff8a80;text-shadow:0 0 18px rgba(239,83,80,.5)}
  #lv-fail p{margin:6px 0;font-size:14px;line-height:1.55;color:#d9b9b9}
  #lv-fail .lf-stats{margin:14px 0 18px;font:13px monospace;color:#e8dcb5}
  #lv-fail button{display:block;width:100%;margin:9px 0;padding:12px;font:700 14px Georgia,serif;letter-spacing:.2em;
    text-transform:uppercase;border-radius:9px;cursor:pointer;border:2px solid #f5d76e;color:#f5d76e;background:rgba(18,16,30,.9)}
  #lv-fail button.lf-main{color:#2a1d04;background:linear-gradient(180deg,#f7e08a,#d4af37 45%,#a67c12)}
  #lv-fail button:hover,#lv-fail button:focus-visible{filter:brightness(1.15);outline:none;box-shadow:0 0 22px rgba(245,215,110,.5)}
  `;
    document.head.appendChild(style);

    let failBox = null;
    function removeFail() { if (failBox) { failBox.remove(); failBox = null; } }
    function go(n) {
        if (window.startLevel) return window.startLevel(n);
        window.gameLevel = n;
        ['keydown', 'keyup'].forEach(t =>
            document.body.dispatchEvent(new KeyboardEvent(t, { key: 'r', code: 'KeyR', bubbles: true })));
        window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level: n } }));
    }
    function fail(reason) {
        S.over = true; S.failed = true;
        if (window.oreSys && window.oreSys.particles) window.oreSys.particles.length = 0;   // nothing can be completed now
        const cnt = window.collectorStats ? window.collectorStats.counts : { Cu: 0, Fe: 0, Au: 0, Co: 0 };
        const timeLim = S.cfg.timeLimit != null ? S.cfg.timeLimit : S.cfg.time;
        const exactSpent = Math.max(0, timeLim - Math.max(0, S.left));
        if (exactSpent < 20) {
            const mLog = window.getMistakeLog ? window.getMistakeLog() : [];
            console.warn('[Fast Loss Warning] Level ' + S.level + ' (' + (S.cfg.title || S.cfg.name) + ') lost in ' + exactSpent.toFixed(2) + 's (' + reason + '). Mistake log:', mLog);
        }
        const spent = Math.round(exactSpent);
        const isTime = reason === 'time';
        const oreText = `Copper ${cnt.Cu | 0} &nbsp; Iron ${cnt.Fe | 0} &nbsp; Gold ${cnt.Au | 0}` +
            (S.cfg.oreTypes && S.cfg.oreTypes.includes('cobalt') ? ` &nbsp; Cobalt ${cnt.Co | 0}` : '');
        failBox = document.createElement('div');
        failBox.id = 'lv-fail';
        failBox.innerHTML = `<div class="lf-box">
      <div class="lf-eyebrow">${isTime ? 'TIME EXPIRED' : 'TOO MANY MISTAKES'}</div>
      <h2>${isTime ? 'THE TIDE RAN OUT' : 'MECHANISM JAMMED'}</h2>
      <p>${isTime ? 'The clock reached zero before every collector was filled.'
                : 'Too much ore went into the wrong collectors and the gears seized.'}</p>
      <div class="lf-stats">Level ${S.level} &middot; ${S.cfg.title || S.cfg.name}<br>
      ${oreText}<br>
      Mistakes ${Math.min(usedMistakes(), allowed())}/${allowed()} &nbsp; Time ${fmt(spent)}</div>
      <button class="lf-main" data-a="retry">Retry Level ${S.level}</button>
      ${S.level > 1 ? `<button data-a="prev">Previous Level (${S.level - 1})</button>` : ''}
      <button data-a="menu">Main Menu</button></div>`;
        document.body.appendChild(failBox);
        failBox.querySelector('[data-a="retry"]').focus();
        failBox.addEventListener('click', e => {
            const b = e.target.closest('[data-a]');
            if (!b) return;
            const a = b.dataset.a, n = S.level;
            removeFail();
            if (a === 'retry') go(n);
            else if (a === 'prev') go(Math.max(1, n - 1));
            else if (a === 'menu' && window.openMenu) window.openMenu();
        });
    }
    window.addEventListener('keydown', e => {
        if (failBox && e.key === 'Enter') { e.stopImmediatePropagation(); e.preventDefault(); const n = S.level; removeFail(); go(n); return; }
        if (S.active && !S.over && e.key.toLowerCase() === 'r') {        // R = restart the epoch: fresh timer and mistakes
            S.left = S.cfg.timeLimit != null ? S.cfg.timeLimit : S.cfg.time;
            setTimeout(() => { S.base = mistakesNow(); }, 60);
        }
    }, true);

    // ---------- drawing (overlay for briefing + docked canvas for status card) ----------
    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:57;';
    document.body.appendChild(overlay);
    const c = overlay.getContext('2d');
    let canvas = null;
    const findCanvas = () => [...document.querySelectorAll('canvas')]
        .filter(x => x !== overlay && !x.classList.contains('hud-panel-canvas') && x.width > 500)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const cardCanvas = document.createElement('canvas');
    cardCanvas.className = 'hud-panel-canvas';
    cardCanvas.width = CARD.w * DPR;
    cardCanvas.height = CARD.h * DPR;
    const dc = cardCanvas.getContext('2d');
    let cardMounted = false;

    function bar(ctx, x, y, w, frac, color) {
        ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x, y, w, 5);
        ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 5);
    }

    function drawCard() {
        dc.setTransform(DPR, 0, 0, DPR, 0, 0);
        dc.clearRect(0, 0, CARD.w, CARD.h);
        if (!S.active || window.hudVisible === false) {
            cardCanvas.style.display = 'none';
            return;
        }
        cardCanvas.style.display = 'block';

        const cfg = S.cfg, { w, h } = CARD;
        const timeLim = cfg.timeLimit != null ? cfg.timeLimit : cfg.time;
        const cap = cfg.oreCap != null ? cfg.oreCap : cfg.maxInPlay;
        const used = usedMistakes(), max = allowed();
        const lowTime = S.left < 20, hot = used >= max * 0.75;
        const blink = 0.6 + 0.4 * Math.sin(S.time * 8);
        dc.save();
        dc.fillStyle = 'rgba(14,12,22,0.88)';
        dc.strokeStyle = (lowTime || hot) && !S.over ? '#ef5350' : '#d4af37'; dc.lineWidth = 2;
        dc.beginPath(); dc.roundRect(1, 0, w - 2, h, 8); dc.fill(); dc.stroke();
        dc.strokeStyle = 'rgba(212,175,55,0.25)'; dc.lineWidth = 1;
        dc.beginPath(); dc.roundRect(5, 4, w - 10, h - 8, 5); dc.stroke();

        dc.textAlign = 'left'; dc.font = 'bold 9.5px serif'; dc.fillStyle = cfg.color;
        dc.fillText('L' + S.level + ' · ' + (cfg.title || cfg.name).toUpperCase(), 10, 15);

        dc.fillStyle = '#d4af37'; dc.font = 'bold 9px serif'; dc.fillText('TIME LEFT', 10, 33);
        dc.textAlign = 'right'; dc.font = 'bold 16px monospace';
        dc.globalAlpha = lowTime && !S.over ? blink : 1;
        dc.fillStyle = lowTime ? '#ef5350' : '#f5d76e';
        dc.fillText(fmt(S.left), w - 10, 34);
        dc.globalAlpha = 1;
        bar(dc, 10, 41, w - 20, S.left / timeLim, lowTime ? '#ef5350' : '#d4af37');

        dc.textAlign = 'left'; dc.fillStyle = '#d4af37'; dc.font = 'bold 9px serif'; dc.fillText('MISTAKES', 10, 62);
        dc.textAlign = 'right'; dc.font = 'bold 11px monospace'; dc.fillStyle = hot ? '#ef5350' : '#e8dcb5';
        dc.fillText(Math.min(used, max) + ' / ' + max, w - 10, 63);
        bar(dc, 10, 69, w - 20, used / max, hot ? '#ef5350' : '#ffb74d');

        dc.textAlign = 'left'; dc.font = '9px monospace'; dc.fillStyle = '#cbbf94';
        const jitterTxt = cfg.tideJitter ? '±' + cfg.tideJitter + 's' : '';
        const surgeTxt = cfg.tideSurgeInterval ? ' · 2X@' + cfg.tideSurgeInterval + 's' : '';
        dc.fillText('Tide ' + cfg.tideInterval + 's' + jitterTxt + ' ' + currentLabel(cfg.tideStrength) + surgeTxt, 10, 90);
        const gateTxt = cfg.gateOpenSec ? (cfg.lanes + 'L ' + cfg.gateOpenSec + 's/' + cfg.gateClosedSec + 's') : ('Cap ' + cap);
        const revTxt = cfg.retroIntervalMin ? ('flip ' + cfg.retroIntervalMin + '-' + cfg.retroIntervalMax + 's') : (cfg.reverse ? (cfg.retroInterval ? 'flip ~' + cfg.retroInterval + 's' : 'arms reverse') : 'steady arm');
        dc.fillText(gateTxt + ' · ' + revTxt, 10, 102);

        const inPlay = window.oreSys && window.oreSys.particles ? window.oreSys.particles.length : 0;
        if (S.paused) { dc.fillStyle = '#4dd0e1'; dc.fillText('PAUSED (timer stopped)', 10, 116); }
        else if (inPlay < 4 && !S.over) { dc.globalAlpha = blink; dc.fillStyle = '#ffd54f'; dc.fillText('Low on ore: press F to feed', 10, 116); dc.globalAlpha = 1; }
        else if (cfg.mistakeLimit != null) {
            dc.fillStyle = cfg.color || '#9c9273'; dc.font = '8px monospace';
            const recStr = cfg.recoverEvery ? ' · -1/' + cfg.recoverEvery + ' sorted' : '';
            const hazStr = cfg.hazardComets ? ' · comets' : (cfg.hazardDarkClumps ? ' · dark Fe' : '');
            dc.fillText((cfg.mistakeLimit + ' max' + recStr + hazStr).slice(0, 39), 10, 116);
        }
        dc.restore();
    }

    function briefLines(cfg) {
        const timeLim = cfg.timeLimit != null ? cfg.timeLimit : cfg.time;
        const cap = cfg.oreCap != null ? cfg.oreCap : cfg.maxInPlay;
        const maxM = cfg.mistakeLimit != null ? cfg.mistakeLimit : cfg.lives * cfg.mistakesPerLife;
        const recEvery = cfg.recoverEvery || cfg.mistakeRecoveryEvery;
        const lines = [
            (cfg.subtitle ? cfg.subtitle + ' · ' : '') + 'Time ' + fmt(timeLim) + ' · Mistakes ' + maxM + (recEvery ? ' (-1/' + recEvery + ' sorted)' : ''),
            'Tide ' + cfg.tideInterval + 's' + (cfg.tideJitter ? ' (±' + cfg.tideJitter + 's)' : '') + ', ' + currentLabel(cfg.tideStrength).toLowerCase() + (cfg.tideSurgeInterval ? ' + 2x surge every ' + cfg.tideSurgeInterval + 's' : ' current'),
            cfg.lanes >= 2 ? (cfg.lanes + ' lanes · ' + (cfg.gateOpenSec ? cfg.gateOpenSec + 's open / ' + cfg.gateClosedSec + 's closed' : 'alternating gates')) : 'Single outer collector ring (tutorial)',
            'Cap ' + cap + ' · Spawn ' + (cfg.spawnRateMult || cfg.oreSpawnRate) + 'x · ' + (cfg.retroIntervalMin ? 'arms flip ' + cfg.retroIntervalMin + '-' + cfg.retroIntervalMax + 's' : (cfg.reverse ? 'arms reverse' : 'steady arm'))
        ];
        if (cfg.hazardDarkClumps) lines.push('Hazard: Dark Fe clumps — DO NOT collect!');
        if (cfg.hazardComets) lines.push('Hazard: Fast comets knock arms off course for 1.5s!');
        if (cfg.preciseSplit) lines.push('Exact quota split: excess ore bounces cleanly');
        return lines;
    }

    // ---------- dismissible Mission Briefing modal card (pauses game until OK / Start) ----------
    const briefEl = document.createElement('div');
    briefEl.id = 'mission-briefing';
    briefEl.setAttribute('role', 'dialog');
    briefEl.setAttribute('aria-modal', 'true');
    briefEl.setAttribute('aria-label', 'Mission Briefing');
    briefEl.innerHTML = `
      <div class="mb-card">
        <div class="mb-eyebrow">MISSION BRIEFING</div>
        <h2 class="mb-title" id="mb-title"></h2>
        <ul class="mb-list" id="mb-list"></ul>
        <button type="button" class="mb-btn" id="mb-start-btn">Start</button>
        <div class="mb-hint">Enter / Space = Start Level</div>
      </div>`;
    document.body.appendChild(briefEl);

    function showBriefing(level, cfg) {
        if (menuOpen() || S.over) return;
        const titleEl = briefEl.querySelector('#mb-title');
        const listEl = briefEl.querySelector('#mb-list');
        if (titleEl) {
            titleEl.textContent = 'LEVEL ' + level + ' · ' + (cfg.title || cfg.name).toUpperCase();
            titleEl.style.color = cfg.color;
        }
        if (listEl) {
            listEl.innerHTML = briefLines(cfg).map(line => '<li>' + line + '</li>').join('');
        }
        briefEl.classList.add('mb-open');
        const btn = briefEl.querySelector('#mb-start-btn');
        if (btn) btn.focus({ preventScroll: true });
    }

    function closeBriefing() {
        if (!briefEl.classList.contains('mb-open')) return;
        briefEl.classList.remove('mb-open');
        S.paused = false;
        S.lastSig = null;
        S.idle = 0;
        const btn = briefEl.querySelector('#mb-start-btn');
        if (btn && document.activeElement === btn) btn.blur();
        if (window.triggerLevelBanner && S.level) window.triggerLevelBanner(S.level);
    }

    window.dismissBriefing = closeBriefing;

    briefEl.addEventListener('click', e => {
        if (e.target.closest('#mb-start-btn') || e.target === briefEl) {
            closeBriefing();
        }
    });

    window.addEventListener('keydown', e => {
        if (!briefEl.classList.contains('mb-open')) return;
        const k = e.key;
        if (k === 'Enter' || k === ' ' || e.code === 'Space' || k === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) closeBriefing();
        }
    }, true);

    let last = performance.now();
    (function loop(now) {
        requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!cardMounted) {
            const slot = document.getElementById('hud-slot-difficulty');
            if (slot) { slot.appendChild(cardCanvas); cardMounted = true; }
        }
        if (!canvas) canvas = findCanvas();
        if (canvas) {
            const r = canvas.getBoundingClientRect();
            Object.assign(overlay.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }
        c.clearRect(0, 0, L.W, L.H);
        if (!S.active) { drawCard(); return; }

        const extPaused = !!(window.isOrreryPaused && window.isOrreryPaused());
        if (!S.over && !menuOpen()) {
            if (extPaused) {
                S.paused = true;
            } else {
                detectPause(dt);
                S.time += dt;
                if (!S.paused) {
                    forces(dt);
                    S.left -= dt;
                    if (S.left <= 0) { S.left = 0; fail('time'); }
                    const warmup = S.cfg.warmupSeconds != null ? S.cfg.warmupSeconds
                        : (S.cfg.mistakeWarmup != null ? S.cfg.mistakeWarmup : 10);
                    const inWarmup = S.time < warmup;
                    if (mistakesNow() < S.base) S.base = mistakesNow();
                    else if (!inWarmup && usedMistakes() >= allowed()) fail('mistakes');
                }
            }
        }
        drawCard();
    })(last);

    window.effMistakes = () => (S.active ? usedMistakes() : null);
    window.difficulty = {
        get LEVELS() { return window.LEVELS; },
        state: S
    };    // for tuning in the console
})();