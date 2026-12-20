// levels.js: Master LEVELS config registry, progression unlocks, reachability check, and Level 1 tutorial room
(function () {
    const L = { W: 1280, H: 720 };

    // Single source-of-truth configuration table for all 5 levels
    const ORE_WEIGHTS = { copper: 0.44, iron: 0.36, gold: 0.20, cobalt: 0.22 };
    const ORE_SYM_TO_ID = { Cu: 'copper', Fe: 'iron', Au: 'gold', Co: 'cobalt' };

    const LEVELS = {
        1: {
            level: 1,
            title: 'Tutorial Room',
            name: 'APPRENTICE',
            badge: 'TUTORIAL · 1 ARM',
            color: '#81c784',
            desc: 'Learn the ropes: 1 planetary arm, slow steady tides, no reversals, and forgiving mistakes.',
            tip: 'Learn arms & tides to fill outer rings.',
            timeLimit: 240,
            mistakeLimit: 12,
            lives: 3,
            mistakesPerLife: 4,
            mistakeDiv: 3,
            mistakeCooldown: 0.5,
            grace: 8,
            tideInterval: 20,
            tideJitter: 0,
            tideTransition: 2,
            tideStrength: 45,
            oreTypes: ['copper', 'iron', 'gold'],
            oreSpawnRate: 0.7,
            oreCap: 14,
            targets: { Cu: 5, Fe: 5, Au: 3 },
            lanes: 1,
            gateOpenFraction: 1.0,
            armCount: 1,
            armSpeed: 0.7,
            retroScale: 1,
            reverse: false,
            turbulence: 0,
            pulse: 0,
            vmax: 240,
            preciseSplit: false
        },
        2: {
            level: 2,
            title: 'Dual Lanes',
            name: 'MASTER',
            badge: 'MASTER · 3 ARMS',
            color: '#ef9a9a',
            desc: 'Dual gated lanes A & B, 3 planetary arms, retrograde reversals, and fast tides.',
            tip: 'EBB feeds Lane A · FLOOD feeds Lane B.',
            timeLimit: 180,
            mistakeLimit: 25,
            lives: 5,
            mistakesPerLife: 5,
            mistakeDiv: 1,
            mistakeCooldown: 0.6,
            mistakeRecoveryEvery: 8,
            grace: 6,
            tideInterval: 8,
            tideJitter: 0,
            tideTransition: 0.9,
            tideStrength: 100,
            oreTypes: ['copper', 'iron', 'gold'],
            oreSpawnRate: 0.65,
            oreCap: 30,
            targets: { Cu: 2, Fe: 2, Au: 1 },
            lanes: 2,
            gateOpenFraction: 1.0,
            armCount: 3,
            armSpeed: 1.2,
            retroScale: 0.6,
            reverse: true,
            turbulence: 45,
            pulse: 35,
            vmax: 218,
            preciseSplit: false
        },
        3: {
            level: 3,
            title: 'Tidal Surge',
            name: 'SURGE',
            badge: '4 ORES · HIGH TIDE',
            color: '#4fc3f7',
            desc: 'Cobalt ore joins the chamber. Shorter HIGH tides, tighter gate windows, fewer mistakes.',
            tip: '4th ore Cobalt (Co) + tighter gate windows.',
            timeLimit: 210,
            mistakeLimit: 18,
            lives: 3,
            mistakesPerLife: 6,
            mistakeDiv: 1,
            mistakeCooldown: 0.8,
            mistakeRecoveryEvery: 6,
            mistakeStartGrace: 3,
            mistakeTideGrace: 3,
            tideWarning: 1.5,
            grace: 3,
            tideInterval: 8.0,
            tideJitter: 0,
            tideTransition: 0.7,
            tideStrength: 135,
            oreTypes: ['copper', 'iron', 'gold', 'cobalt'],
            oreSpawnRate: 1.1,
            oreCap: 32,
            targets: { Cu: 2, Fe: 2, Au: 1, Co: 1 },
            lanes: 2,
            gateOpenFraction: 0.85,
            armCount: 3,
            armSpeed: 1.35,
            retroScale: 0.55,
            reverse: true,
            turbulence: 52,
            pulse: 42,
            vmax: 306,
            preciseSplit: false
        },
        4: {
            level: 4,
            title: 'Retrograde Storm',
            name: 'STORM',
            badge: 'RAPID REVERSALS',
            color: '#ffb74d',
            desc: 'Frequent retrograde arm flips, compressed chamber cap, larger dual-lane quotas.',
            tip: '30 mistakes · -1 per 4 sorted · watch flips.',
            timeLimit: 210,
            mistakeLimit: 30,
            lives: 3,
            mistakesPerLife: 10,
            mistakeDiv: 1,
            mistakeCooldown: 1.2,
            mistakeRecoveryEvery: 4,
            mistakeStartGrace: 4,
            mistakeRetroGrace: 2,
            retroWarning: 1.5,
            absorbWrongOnly: true,
            grace: 4,
            tideInterval: 7.0,
            tideJitter: 0,
            tideTransition: 0.6,
            tideStrength: 155,
            oreTypes: ['copper', 'iron', 'gold', 'cobalt'],
            oreSpawnRate: 1.15,
            oreCap: 22,
            targets: { Cu: 2, Fe: 2, Au: 2, Co: 1 },
            lanes: 2,
            gateOpenFraction: 1.0,
            armCount: 3,
            armSpeed: 1.55,
            retroScale: 0.38,
            reverse: true,
            turbulence: 60,
            pulse: 48,
            vmax: 324,
            preciseSplit: false
        },
        5: {
            level: 5,
            title: 'Grand Orrery',
            name: 'GRAND ORRERY',
            badge: 'FINAL · EXACT SPLIT',
            color: '#ce93d8',
            desc: 'Unpredictable jittered tides, brief gates, peak speed, and exact per-sector ore split quotas.',
            tip: '25 limits · -1 per 4 · exact quota split!',
            timeLimit: 240,
            mistakeLimit: 25,
            lives: 5,
            mistakesPerLife: 5,
            mistakeDiv: 1,
            mistakeCooldown: 1.2,
            mistakeRecoveryEvery: 4,
            mistakeStartGrace: 5,
            mistakeTideGrace: 2,
            mistakeRetroGrace: 2,
            tideWarning: 1.5,
            retroWarning: 1.5,
            absorbWrongOnly: true,
            grace: 5,
            tideInterval: 4.8,
            tideJitter: 1.5,
            tideTransition: 0.5,
            tideStrength: 185,
            oreTypes: ['copper', 'iron', 'gold', 'cobalt'],
            oreSpawnRate: 1.68,
            oreCap: 34,
            targets: { Cu: 3, Fe: 3, Au: 2, Co: 2 },
            lanes: 2,
            gateOpenFraction: 0.90,
            armCount: 3,
            armSpeed: 1.75,
            retroScale: 0.30,
            reverse: true,
            turbulence: 68,
            pulse: 56,
            vmax: 323,
            preciseSplit: true
        }
    };
    window.LEVELS = LEVELS;

    // Safe localStorage progression with in-memory fallback
    const STORAGE_KEY = 'orrery_unlocked_level';
    let memUnlocked = 1;
    function readUnlocked() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            const n = parseInt(raw, 10);
            if (n >= 1 && n <= 5) { memUnlocked = n; return n; }
        } catch (err) { /* ignore storage restrictions */ }
        return memUnlocked;
    }
    function writeUnlocked(n) {
        memUnlocked = Math.max(1, Math.min(5, n | 0));
        try { window.localStorage.setItem(STORAGE_KEY, String(memUnlocked)); } catch (err) { /* fallback in memUnlocked */ }
    }
    window.OrreryProgress = {
        getUnlocked() { return readUnlocked(); },
        isUnlocked(n) { return (n | 0) <= 1 || (n | 0) <= readUnlocked(); },
        unlock(n) {
            const next = Math.min(5, Math.max(readUnlocked(), n | 0));
            writeUnlocked(next);
            window.dispatchEvent(new CustomEvent('orrery:progress', { detail: { unlocked: next } }));
            return next;
        },
        reset() {
            writeUnlocked(1);
            window.dispatchEvent(new CustomEvent('orrery:progress', { detail: { unlocked: 1 } }));
        }
    };

    // Console verification helper: confirms targets in every level are reachable within timeLimit
    window.checkLevelReachability = function () {
        const rows = [];
        let allOk = true;
        Object.keys(LEVELS).forEach(k => {
            const cfg = LEVELS[k];
            const totalWeight = cfg.oreTypes.reduce((s, id) => s + (ORE_WEIGHTS[id] || 0.2), 0);
            const totalTargets = Object.values(cfg.targets).reduce((s, v) => s + v, 0) * cfg.lanes;
            const totalSpawned = cfg.oreCap + cfg.oreSpawnRate * cfg.timeLimit;
            const bottleneck = Object.keys(cfg.targets).reduce((best, sym) => {
                const need = cfg.targets[sym] * cfg.lanes;
                const w = (ORE_WEIGHTS[ORE_SYM_TO_ID[sym]] || 0.2) / totalWeight;
                const expectedSupply = totalSpawned * w;
                const ratio = +(expectedSupply / need).toFixed(2);
                return (!best || ratio < best.ratio) ? { sym, need, expectedSupply: +expectedSupply.toFixed(1), ratio } : best;
            }, null);
            const openWindowSec = +(cfg.timeLimit * cfg.gateOpenFraction).toFixed(1);
            const ok = totalSpawned >= totalTargets * 3 && bottleneck.ratio >= 2.0 && openWindowSec >= totalTargets * 1.5;
            if (!ok) allOk = false;
            rows.push({
                level: cfg.level,
                title: cfg.title,
                timeLimit: cfg.timeLimit,
                totalTargets,
                expectedTotalOre: Math.round(totalSpawned),
                openGateSec: openWindowSec,
                rarestOre: `${bottleneck.sym} (${bottleneck.expectedSupply}/${bottleneck.need} = ${bottleneck.ratio}x)`,
                reachable: ok
            });
        });
        if (console.table) console.table(rows);
        return { ok: allOk, levels: rows };
    };

    const CFG = {
        stepTimeout: 30,
        card: { w: 216, h: 192 }
    };
    const NAMES = { Cu: 'Copper', Fe: 'Iron', Au: 'Gold' };
    const COL = {
        gold: '#d4af37', goldHi: '#f5d76e', text: '#e8dcb5', dim: '#8d8466',
        bg: 'rgba(14,12,22,0.88)', ok: '#81c784', Cu: '#e08a4b', Fe: '#9fc5e8', Au: '#ffd54f'
    };

    const S = {
        level: 1, step: 0, stepT: 0, done: false, t0: performance.now(), rot: 0,
        lastTide: null, tideFlipped: false, banner: 0, bannerText: ''
    };

    const counts = () => (window.collectorStats ? window.collectorStats.counts : { Cu: 0, Fe: 0, Au: 0 });
    const collected = () => { const c = counts(); return c.Cu + c.Fe + c.Au; };
    const goalsMet = () => {
        const c = counts();
        const t = LEVELS[1].targets;
        return Object.keys(t).every(k => c[k] >= t[k]);
    };

    const STEPS = [
        {
            title: '1  ROTATE THE ARM',
            text: 'Click an arm (or press 1), then turn it with A / D. Hold Shift for fine control.',
            done: () => S.rot >= 12
        },
        {
            title: '2  COLLECT ORE',
            text: 'Spinning arms fling ore outward. Copper: top ring. Iron: lower right. Gold: lower left.',
            done: () => collected() >= 1
        },
        {
            title: '3  WATCH THE TIDE',
            text: 'EBB pushes ore clockwise, FLOOD reverses it. Wait for the flip and use it.',
            done: () => S.tideFlipped
        },
        {
            title: '4  FINISH THE JOB',
            text: 'Wrong ore bounces back, so just retry. Fill all three goals to clear the level.',
            done: () => false
        }
    ];

    // ---------- level setup ----------
    function capture() {
        const list = window.centSys && window.centSys.centrifuges;
        if (list && !window.__allArms) window.__allArms = list.slice();
        if (window.retro && !window.__allRetro) {
            window.__allRetro = window.retro.arms.slice();
            window.__allRetro.forEach(a => { a.__r0 = a.retrograde; });
        }
        if (window.tide && window.tide.__tr0 === undefined) window.tide.__tr0 = window.tide.transition;
    }
    function setArms(n) {
        const list = window.centSys && window.centSys.centrifuges;
        if (list && window.__allArms) { list.length = 0; list.push(...window.__allArms.slice(0, n)); }
        if (window.retro && window.__allRetro) {
            window.retro.arms.length = 0;
            window.retro.arms.push(...window.__allRetro.slice(0, n));
        }
    }
    function configure(level) {
        capture();
        const cfg = LEVELS[level] || LEVELS[1];
        setArms(cfg.armCount);
        if (window.retro) {
            window.retro.arms.forEach(a => {
                a.retrograde = !!cfg.reverse && (a.__r0 !== undefined ? a.__r0 : true);
                if (!cfg.reverse) a.dir = 1;
            });
        }
        if (window.tide) {
            window.tide.interval = cfg.tideInterval;
            window.tide.transition = cfg.tideTransition;
            window.tide.jitter = cfg.tideJitter || 0;
            window.tide.strength = cfg.tideStrength;
            window.tide.reset();
        }
        if (window.hudCfg) window.hudCfg.mistakesPerLife = cfg.mistakesPerLife;
        S.bannerText = 'LEVEL ' + level + '  -  ' + cfg.title.toUpperCase();
        S.banner = 2.6;
    }

    window.addEventListener('orrery:start', e => {
        const level = (e.detail && e.detail.level) || 1;
        removeComplete();
        Object.assign(S, {
            level, step: 0, stepT: 0, done: false, t0: performance.now(),
            rot: 0, tideFlipped: false, lastTide: null
        });
        setTimeout(() => configure(level), 250);   // after the game finished resetting
    });

    // ---------- input tracking ----------
    window.addEventListener('keydown', e => {
        if (S.level !== 1 || S.done) return;
        const k = e.key.toLowerCase();
        if (k === 'a' || k === 'd' || k === 'arrowleft' || k === 'arrowright') S.rot++;
        if (k === 'n' && S.step < STEPS.length - 1) { S.step++; S.stepT = 0; }
    });

    // ---------- level complete screen ----------
    const style = document.createElement('style');
    style.textContent = `
  #lv-complete{position:fixed;inset:0;z-index:900;display:flex;align-items:center;justify-content:center;
    background:rgba(3,4,14,.78);font-family:Georgia,serif;color:#e8dcb5;animation:lvIn .5s ease}
  @keyframes lvIn{from{opacity:0}to{opacity:1}}
  #lv-complete .lv-box{width:min(440px,90vw);text-align:center;padding:30px 26px;border:2px solid #d4af37;border-radius:14px;
    background:linear-gradient(180deg,rgba(24,20,38,.97),rgba(10,9,20,.97));box-shadow:0 0 50px rgba(212,175,55,.35)}
  #lv-complete .lv-eyebrow{letter-spacing:.4em;font-size:12px;color:#9c8a4e}
  #lv-complete h2{margin:10px 0 6px;font-size:clamp(26px,4vw,38px);letter-spacing:.1em;color:#f5d76e;text-shadow:0 0 18px rgba(212,175,55,.5)}
  #lv-complete p{margin:6px 0;font-size:14px;line-height:1.55;color:#cbbf94}
  #lv-complete .lv-stats{margin:14px 0 18px;font:13px monospace;color:#e8dcb5}
  #lv-complete button{display:block;width:100%;margin:9px 0;padding:12px;font:700 14px Georgia,serif;letter-spacing:.2em;
    text-transform:uppercase;border-radius:9px;cursor:pointer;border:2px solid #f5d76e;color:#f5d76e;background:rgba(18,16,30,.9)}
  #lv-complete button.lv-main{color:#2a1d04;background:linear-gradient(180deg,#f7e08a,#d4af37 45%,#a67c12)}
  #lv-complete button:hover,#lv-complete button:focus-visible{filter:brightness(1.15);outline:none;box-shadow:0 0 22px rgba(245,215,110,.5)}
  `;
    document.head.appendChild(style);

    let box = null;
    function removeComplete() { if (box) { box.remove(); box = null; } }
    function go(n) {
        if (window.startLevel) return window.startLevel(n);
        window.gameLevel = n;
        ['keydown', 'keyup'].forEach(t =>
            document.body.dispatchEvent(new KeyboardEvent(t, { key: 'r', code: 'KeyR', bubbles: true })));
        window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level: n } }));
    }
    function complete() {
        S.done = true;
        const c = counts(), mist = window.collectorStats ? window.collectorStats.rejected : 0;
        const secs = Math.round((performance.now() - S.t0) / 1000);
        box = document.createElement('div');
        box.id = 'lv-complete';
        box.innerHTML = `<div class="lv-box">
      <div class="lv-eyebrow">TUTORIAL COMPLETE</div>
      <h2>LEVEL 1 CLEARED</h2>
      <p>The mechanism is yours. Next, the tide turns faster and the planetary arms begin to reverse.</p>
      <div class="lv-stats">Copper ${c.Cu} &nbsp; Iron ${c.Fe} &nbsp; Gold ${c.Au}<br>Mistakes ${mist} &nbsp; Time ${secs}s</div>
      <button class="lv-main" data-a="next">Next: Level 2</button>
      <button data-a="replay">Replay Level 1</button>
      <button data-a="menu">Main Menu</button></div>`;
        document.body.appendChild(box);
        box.querySelector('[data-a="next"]').focus();
        box.addEventListener('click', e => {
            const a = e.target.closest('[data-a]');
            if (!a) return;
            const act = a.dataset.a;
            removeComplete();
            if (act === 'next') go(2);
            else if (act === 'replay') go(1);
            else if (act === 'menu' && window.openMenu) window.openMenu();
        });
    }
    window.addEventListener('keydown', e => {
        if (box && e.key === 'Enter') {
            e.stopImmediatePropagation();
            const b = box.querySelector('[data-a="next"]');
            if (document.activeElement === b || !box.contains(document.activeElement)) b.click();
        }
    }, true);

    // ---------- drawing (overlay for banner + docked canvas for tutorial goals) ----------
    const overlay = document.createElement('canvas');
    overlay.width = L.W; overlay.height = L.H;
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:55;';
    document.body.appendChild(overlay);
    const ctx = overlay.getContext('2d');
    let canvas = null;
    const findCanvas = () => [...document.querySelectorAll('canvas')]
        .filter(c => c !== overlay && !c.classList.contains('hud-panel-canvas') && c.width > 500)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const cardCanvas = document.createElement('canvas');
    cardCanvas.className = 'hud-panel-canvas';
    cardCanvas.width = CFG.card.w * DPR;
    cardCanvas.height = CFG.card.h * DPR;
    const cc = cardCanvas.getContext('2d');
    let cardMounted = false;

    function wrapText(c, text, x, y, maxW, lh) {
        let line = '';
        text.split(' ').forEach(word => {
            const test = line ? line + ' ' + word : word;
            if (c.measureText(test).width > maxW && line) { c.fillText(line, x, y); line = word; y += lh; }
            else line = test;
        });
        if (line) c.fillText(line, x, y);
    }

    function drawCard() {
        cc.setTransform(DPR, 0, 0, DPR, 0, 0);
        cc.clearRect(0, 0, CFG.card.w, CFG.card.h);
        if (S.level !== 1 || S.done || window.hudVisible === false) {
            cardCanvas.style.display = 'none';
            return;
        }
        cardCanvas.style.display = 'block';

        const { w, h } = CFG.card, cnt = counts();
        cc.save();
        cc.fillStyle = COL.bg; cc.strokeStyle = COL.gold; cc.lineWidth = 2;
        cc.beginPath(); cc.roundRect(1, 0, w - 2, h, 8); cc.fill(); cc.stroke();
        cc.strokeStyle = 'rgba(212,175,55,0.25)'; cc.lineWidth = 1;
        cc.beginPath(); cc.roundRect(5, 4, w - 10, h - 8, 5); cc.stroke();

        cc.fillStyle = COL.gold; cc.font = 'bold 9.5px serif'; cc.textAlign = 'left';
        cc.fillText('LEVEL 1 · TUTORIAL ROOM', 10, 15);

        const t = LEVELS[1].targets;
        Object.keys(t).forEach((k, i) => {
            const ry = 33 + i * 16, need = t[k], have = Math.min(cnt[k], need), ok = cnt[k] >= need;
            cc.fillStyle = ok ? COL.ok : COL[k]; cc.font = 'bold 10px monospace'; cc.textAlign = 'left';
            cc.fillText((ok ? '\u2713 ' : '\u2022 ') + NAMES[k], 10, ry);
            cc.fillStyle = 'rgba(255,255,255,0.15)'; cc.fillRect(82, ry - 6.5, 84, 5.5);
            cc.fillStyle = ok ? COL.ok : COL[k]; cc.fillRect(82, ry - 6.5, 84 * have / need, 5.5);
            cc.textAlign = 'right'; cc.fillStyle = COL.text;
            cc.fillText(have + '/' + need, w - 10, ry);
        });

        cc.strokeStyle = 'rgba(212,175,55,0.35)';
        cc.beginPath(); cc.moveTo(10, 81); cc.lineTo(w - 10, 81); cc.stroke();

        const st = STEPS[S.step];
        cc.textAlign = 'left'; cc.fillStyle = COL.goldHi; cc.font = 'bold 10px serif';
        cc.fillText(st.title, 10, 96);
        cc.fillStyle = COL.text; cc.font = '9.5px monospace';
        wrapText(cc, st.text, 10, 111, w - 20, 12.5);

        for (let i = 0; i < STEPS.length; i++) {
            cc.fillStyle = i <= S.step ? COL.gold : 'rgba(255,255,255,0.2)';
            cc.beginPath(); cc.arc(16 + i * 13, h - 13, 3.2, 0, Math.PI * 2); cc.fill();
        }
        cc.textAlign = 'right'; cc.fillStyle = COL.dim; cc.font = '9px monospace';
        cc.fillText('N = next tip', w - 10, h - 10);
        cc.restore();
    }

    function drawBanner(c, dt) {
        S.banner -= dt;
        const a = Math.min(1, S.banner / 0.6);
        c.save();
        c.globalAlpha = a;
        c.font = 'bold 26px serif';
        const w = c.measureText(S.bannerText).width + 60;
        c.fillStyle = 'rgba(10,10,24,0.85)'; c.strokeStyle = COL.gold; c.lineWidth = 2;
        c.beginPath(); c.roundRect(640 - w / 2, 318, w, 52, 10); c.fill(); c.stroke();
        c.fillStyle = COL.goldHi; c.textAlign = 'center';
        c.shadowColor = COL.gold; c.shadowBlur = 12;
        c.fillText(S.bannerText, 640, 354);
        c.restore();
    }

    let last = performance.now();
    (function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const paused = window.isOrreryPaused && window.isOrreryPaused();
        if (!cardMounted) {
            const slot = document.getElementById('hud-slot-goals');
            if (slot) { slot.appendChild(cardCanvas); cardMounted = true; }
        }
        if (!canvas) canvas = findCanvas();
        if (canvas) {
            const r = canvas.getBoundingClientRect();
            Object.assign(overlay.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        }
        ctx.clearRect(0, 0, L.W, L.H);

        if (S.level === 1 && !S.done && !paused) {
            if (window.tide) {
                if (S.lastTide && window.tide.state !== S.lastTide) S.tideFlipped = true;
                S.lastTide = window.tide.state;
            }
            S.stepT += dt;
            const st = STEPS[S.step];
            if (S.step < STEPS.length - 1 && (st.done() || S.stepT > CFG.stepTimeout)) { S.step++; S.stepT = 0; }
            if (goalsMet()) complete();
        }
        drawCard();
        if (S.banner > 0) drawBanner(ctx, paused ? 0 : dt);
        requestAnimationFrame(loop);
    })(last);
})();