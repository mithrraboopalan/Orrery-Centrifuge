// menu.js: main menu for BRASS CELESTIAL ORRERY
(function () {
    const FALLBACK_LEVELS = [
        { level: 1, title: 'Tutorial Room', desc: 'Master basic centrifuge alignment and learn to sort copper, iron and gold at a calm tide.' },
        { level: 2, title: 'Dual Lanes', desc: 'Dual lanes A & B, 3 planetary arms, retrograde reversals, and faster tides.' },
        { level: 3, title: 'Tidal Surge', desc: 'Cobalt ore joins the chamber. Shorter HIGH tides and tighter gate windows.' },
        { level: 4, title: 'Retrograde Storm', desc: 'Frequent retrograde arm flips, compressed chamber cap, larger dual-lane quotas.' },
        { level: 5, title: 'Grand Orrery', desc: 'Jittered tides, brief gates, peak speed, and exact per-sector ore split quotas.' }
    ];

    // ---------- styles ----------
    const css = `
  #orrery-menu{position:fixed;inset:0;z-index:1000;font-family:Georgia,'Times New Roman',serif;color:#e8dcb5;
    background:radial-gradient(ellipse at center,#14183a 0%,#070816 60%,#02030a 100%);transition:opacity .5s ease}
  #orrery-menu.om-hide{opacity:0;pointer-events:none}
  #om-bg{position:absolute;inset:0;width:100%;height:100%}
  .om-vignette{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 40%,rgba(0,0,0,.65) 100%)}
  .om-screen{position:absolute;inset:0;display:none;overflow:auto;padding:24px;text-align:center}
  .om-screen.om-active{display:flex;animation:omIn .5s ease}
  .om-inner{margin:auto;max-width:960px;width:100%}
  @keyframes omIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  .om-eyebrow{letter-spacing:.5em;font-size:clamp(10px,1.2vw,14px);color:#9c8a4e;text-transform:uppercase;margin-bottom:14px}
  .om-title{font-size:clamp(30px,5.2vw,78px);letter-spacing:.08em;margin:0;font-weight:700;line-height:1.1;
    background:linear-gradient(180deg,#fff2b0 0%,#f5d76e 35%,#b8860b 70%,#e6c35c 100%);
    -webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 18px rgba(212,175,55,.35))}
  .om-divider{display:flex;align-items:center;justify-content:center;gap:12px;margin:16px auto 0;max-width:420px}
  .om-divider i{flex:1;height:1px;background:linear-gradient(90deg,transparent,#d4af37,transparent)}
  .om-divider b{width:9px;height:9px;background:#f5d76e;transform:rotate(45deg);box-shadow:0 0 10px #f5d76e}
  .om-sub{max-width:640px;margin:18px auto 30px;font-size:clamp(14px,1.6vw,19px);line-height:1.55;color:#cbbf94;font-style:italic}
  .om-btn{display:block;width:min(320px,80vw);margin:12px auto;padding:14px 22px;font:700 16px/1 Georgia,serif;letter-spacing:.2em;
    text-transform:uppercase;color:#2a1d04;border:2px solid #f5d76e;border-radius:10px;cursor:pointer;
    background:linear-gradient(180deg,#f7e08a 0%,#d4af37 45%,#a67c12 100%);
    box-shadow:0 4px 0 #6f5209,0 8px 24px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.5);
    transition:transform .12s,box-shadow .12s,filter .12s}
  .om-btn:hover,.om-btn:focus-visible{transform:translateY(-2px);filter:brightness(1.12);outline:none;
    box-shadow:0 6px 0 #6f5209,0 0 30px rgba(245,215,110,.5),inset 0 1px 0 rgba(255,255,255,.5)}
  .om-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #6f5209}
  .om-btn.om-secondary{background:rgba(18,16,30,.8);color:#f5d76e;box-shadow:0 4px 0 #3a2d08,0 8px 24px rgba(0,0,0,.5)}
  .om-btn-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:min(420px,88vw);margin:10px auto}
  .om-btn-row .om-btn{flex:1 1 68px;min-width:68px;width:auto;margin:0;padding:10px 6px;font-size:12px;letter-spacing:.1em}
  .om-btn.om-locked,.om-card.om-locked{opacity:.48;cursor:not-allowed;filter:grayscale(.45);border-color:#5a4a22}
  .om-btn.om-locked:hover,.om-card.om-locked:hover{transform:none;box-shadow:0 4px 0 #3a2d08,0 8px 24px rgba(0,0,0,.5)}
  .om-lock-tag{display:block;font:700 10px monospace;letter-spacing:.08em;color:#ffb74d;margin-top:2px}
  .om-hint{margin-top:22px;font-size:12px;letter-spacing:.2em;color:#7c6f45;text-transform:uppercase}
  .om-h2{font-size:clamp(24px,3.4vw,42px);letter-spacing:.14em;margin:0 0 22px;color:#f5d76e;text-shadow:0 0 18px rgba(212,175,55,.4)}
  .om-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;text-align:left;margin-bottom:20px}
  .om-box{background:rgba(14,12,22,.82);border:1.5px solid #8a6d1f;border-radius:10px;padding:14px 16px;box-shadow:0 0 18px rgba(0,0,0,.5)}
  .om-box h3{margin:0 0 8px;font-size:13px;letter-spacing:.2em;color:#f5d76e}
  .om-box p{margin:0;font-size:14px;line-height:1.5;color:#d9ceab}
  .om-keys{display:grid;grid-template-columns:auto 1fr;gap:5px 12px;font-size:13px;color:#d9ceab}
  .om-keys kbd{font:700 11px monospace;color:#2a1d04;background:linear-gradient(#f5d76e,#c9a227);border-radius:4px;padding:2px 6px;white-space:nowrap}
  .om-cards{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;margin-bottom:14px}
  .om-card{width:min(265px,86vw);display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 14px;cursor:pointer;
    background:rgba(14,12,22,.85);color:#e8dcb5;border:2px solid #8a6d1f;border-radius:14px;font-family:inherit;
    transition:transform .15s,box-shadow .15s,border-color .15s}
  .om-card:hover:not(:disabled),.om-card:focus-visible:not(:disabled){transform:translateY(-4px);border-color:#f5d76e;outline:none;box-shadow:0 0 30px rgba(245,215,110,.4)}
  .om-card-n{font-size:38px;font-weight:700;color:#f5d76e;line-height:1}
  .om-card-t{font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#f5d76e}
  .om-card-d{font-size:13px;line-height:1.45;color:#cbbf94;font-style:italic}
  .om-card-go{font-size:11px;letter-spacing:.25em;color:#d4af37}
  `;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    // ---------- markup ----------
    const root = document.createElement('div');
    root.id = 'orrery-menu';
    root.innerHTML = `
    <canvas id="om-bg"></canvas><div class="om-vignette"></div>

    <section class="om-screen om-active" data-screen="main"><div class="om-inner">
      <div class="om-eyebrow">Celestial Mechanics</div>
      <h1 class="om-title">BRASS CELESTIAL ORRERY</h1>
      <div class="om-divider"><i></i><b></b><i></i></div>
      <p class="om-sub">Command the epicycle-arm centrifuges, ride the turning tide, and sort copper, iron, gold and cobalt into their collector rings.</p>
      <button class="om-btn" data-action="play">Play Game</button>
      <div class="om-btn-row" id="om-quick-levels"></div>
      <button class="om-btn om-secondary" data-action="how">How to Play</button>
      <button class="om-btn om-secondary" data-action="levels">Level Selection (1-5)</button>
      <div class="om-hint">Press Enter to play &middot; Shift+1..5 = debug jump</div>
    </div></section>

    <section class="om-screen" data-screen="how"><div class="om-inner">
      <h2 class="om-h2">HOW TO PLAY</h2>
      <div class="om-grid">
        <div class="om-box"><h3>OBJECTIVE</h3><p>Spin the centrifuge arms to fling mixed ores outward. Each ore must reach the collector sector matching its metal: Copper (Cu), Iron (Fe), Gold (Au), and Cobalt (Co) in advanced rooms.</p></div>
        <div class="om-box"><h3>THE TIDE</h3><p>The current flips between EBB (clockwise) and FLOOD (counter-clockwise) on a timer. Watch the countdown and time every adjustment around the next flip.</p></div>
        <div class="om-box"><h3>RETROGRADE ARMS</h3><p>Some planetary arms slow, stop and reverse on their own schedules. The Planetary Arms panel shows each arm's direction.</p></div>
        <div class="om-box"><h3>MISTAKES</h3><p>Ore thrown into the wrong collector bounces back and counts as a mistake. Too many mistakes cost a life.</p></div>
        <div class="om-box" style="grid-column:1/-1"><h3>CONTROLS</h3>
          <div class="om-keys">
            <span><kbd>Click</kbd> / <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></span><span>Select an arm</span>
            <span><kbd>A</kbd> <kbd>D</kbd> / <kbd>&larr;</kbd> <kbd>&rarr;</kbd></span><span>Rotate the selected arm (hold Shift for fine control)</span>
            <span><kbd>Drag</kbd></span><span>Aim the selected arm with the mouse</span>
            <span><kbd>P</kbd> / <kbd>Space</kbd> / Sun</span><span>Pause or resume</span>
            <span><kbd>Esc</kbd></span><span>Pause menu</span>
            <span><kbd>Back</kbd> button</span><span>Return to Main Menu</span>
            <span><kbd>W</kbd> <kbd>S</kbd> / <kbd>Wheel</kbd></span><span>Centrifuge drive speed</span>
            <span><kbd>R</kbd></span><span>Restart level</span>
            <span><kbd>T</kbd> / <kbd>G</kbd> / <kbd>Shift+1..5</kbd></span><span>Flip tide / reverse arms / jump level (debug)</span>
            <span><kbd>H</kbd> / <kbd>M</kbd></span><span>Hide HUD / open this menu</span>
          </div>
        </div>
      </div>
      <button class="om-btn" data-action="back">Back</button>
    </div></section>

    <section class="om-screen" data-screen="levels"><div class="om-inner">
      <h2 class="om-h2">SELECT LEVEL</h2>
      <div class="om-cards" id="om-level-cards"></div>
      <button class="om-btn om-secondary" data-action="back">Back</button>
    </div></section>`;
    document.body.appendChild(root);

    function levelList() {
        if (window.LEVELS) return Object.keys(window.LEVELS).sort((a, b) => a - b).map(k => window.LEVELS[k]);
        return FALLBACK_LEVELS;
    }
    function unlockedLevel() {
        return window.OrreryProgress ? window.OrreryProgress.getUnlocked() : 1;
    }
    function renderLevelUI() {
        const list = levelList();
        const maxUnl = unlockedLevel();
        const quickEl = root.querySelector('#om-quick-levels');
        const cardsEl = root.querySelector('#om-level-cards');
        if (quickEl) {
            quickEl.innerHTML = list.map(l => {
                const locked = l.level > maxUnl;
                return `<button class="om-btn om-secondary${locked ? ' om-locked' : ''}" data-level="${l.level}" ${locked ? 'disabled title="Complete Level ' + (l.level - 1) + ' to unlock"' : ''}>` +
                    `${locked ? '&#128274; ' : ''}Lv ${l.level}</button>`;
            }).join('');
        }
        if (cardsEl) {
            cardsEl.innerHTML = list.map(l => {
                const locked = l.level > maxUnl;
                return `<button class="om-card${locked ? ' om-locked' : ''}" data-level="${l.level}" ${locked ? 'disabled' : ''}>` +
                    `<span class="om-card-n">${l.level}</span>` +
                    `<span class="om-card-t">${l.title}</span>` +
                    `<span class="om-card-d">${l.desc}</span>` +
                    `<span class="om-card-go">${locked ? '&#128274; WIN LV ' + (l.level - 1) + ' TO UNLOCK' : 'ENTER &#9656;'}</span>` +
                    `</button>`;
            }).join('');
        }
    }
    renderLevelUI();
    window.addEventListener('DOMContentLoaded', renderLevelUI);
    window.addEventListener('orrery:progress', renderLevelUI);

    // ---------- screens ----------
    let visible = true;
    function show(name) {
        if (name === 'levels' || name === 'main') renderLevelUI();
        root.querySelectorAll('.om-screen').forEach(s => s.classList.toggle('om-active', s.dataset.screen === name));
        const first = root.querySelector('.om-active .om-btn:not(:disabled), .om-active .om-card:not(:disabled)');
        if (first) first.focus({ preventScroll: true });
    }

    // ---------- starting the game ----------
    function applyLevel(n) {
        window.gameLevel = n;
        const cfg = window.LEVELS && window.LEVELS[n];
        if (window.tide) {
            window.tide.interval = cfg ? cfg.tideInterval : (n >= 2 ? 8 : 12);
            window.tide.transition = cfg ? cfg.tideTransition : window.tide.transition;
            window.tide.jitter = cfg ? (cfg.tideJitter || 0) : 0;
            window.tide.strength = cfg ? cfg.tideStrength : window.tide.strength;
            window.tide.reset();
        }
        if (window.retro) window.retro.arms.forEach(a => {
            a.__i0 = a.__i0 || a.interval;
            a.interval = a.__i0 * (cfg ? cfg.retroScale : (n === 2 ? 0.7 : 1));
            a.timer = a.interval;
        });
    }
    function press(key, code) {
        ['keydown', 'keyup'].forEach(t =>
            document.body.dispatchEvent(new KeyboardEvent(t, { key, code, bubbles: true })));
    }
    function start(level) {
        if (level === 1) window.orreryCarryScore = 0;
        if (window.OrreryPause && window.OrreryPause.resume) {
            window.OrreryPause.resume();
        }
        if (window.resetCollectorStats) window.resetCollectorStats();
        if (window.resetRetro) window.resetRetro();
        if (window.controlsReset) window.controlsReset();
        if (window.fxReset) window.fxReset();
        if (window.OrreryGame && typeof window.OrreryGame.restart === 'function') {
            window.OrreryGame.restart();
        }
        applyLevel(level);
        visible = false;
        root.classList.add('om-hide');
        root.style.display = 'none';
        document.body.classList.remove('hud-chrome-hidden');
        if (document.activeElement) document.activeElement.blur();
        if (window.OrreryLayout) window.OrreryLayout.update();
        window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level } }));
    }
    function openMenu() {
        if (window.dismissBriefing) window.dismissBriefing();
        if (window.OrreryPause && window.OrreryPause.isPaused && window.OrreryPause.isPaused()) {
            window.OrreryPause.resume();
        }
        renderLevelUI();
        root.style.display = '';
        void root.offsetWidth;
        root.classList.remove('om-hide');
        document.body.classList.add('hud-chrome-hidden');
        visible = true;
        show('main');
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
    }
    window.startLevel = start; window.openMenu = openMenu;
    root.addEventListener('click', e => {
        const lv = e.target.closest('[data-level]');
        if (lv) {
            const n = +lv.dataset.level;
            if (lv.disabled || (window.OrreryProgress && !window.OrreryProgress.isUnlocked(n))) return;
            return start(n);
        }
        const a = e.target.closest('[data-action]');
        if (!a) return;
        const act = a.dataset.action;
        if (act === 'play') start(Math.min(unlockedLevel(), window.gameLevel || 1));
        else if (act === 'how') show('how');
        else if (act === 'levels') show('levels');
        else if (act === 'back') show('main');
    });

    // keys: Shift+1..5 debug level jump + block game controls while menu is open
    window.addEventListener('keydown', e => {
        if (e.shiftKey && !e.repeat && e.code && /^Digit[1-5]$/.test(e.code)) {
            const n = +e.code.slice(5);
            e.preventDefault();
            e.stopImmediatePropagation();
            if (window.OrreryProgress) window.OrreryProgress.unlock(n);
            const es = document.getElementById('es-screen');
            if (es) es.remove();
            start(n);
            return;
        }
        if (!visible) {
            if (e.key.toLowerCase() === 'm' && !e.repeat) openMenu();
            return;
        }
        e.stopImmediatePropagation();
        const active = root.querySelector('.om-active');
        if (e.key === 'Escape' && active && active.dataset.screen !== 'main') { show('main'); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            const items = [...root.querySelectorAll('.om-active .om-btn:not(:disabled), .om-active .om-card:not(:disabled)')];
            let i = items.indexOf(document.activeElement);
            const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight';
            i = i < 0 ? (fwd ? 0 : items.length - 1) : (i + (fwd ? 1 : -1) + items.length) % items.length;
            if (items[i]) items[i].focus();
            e.preventDefault();
        }
    }, true);
    window.addEventListener('keyup', e => { if (visible) e.stopImmediatePropagation(); }, true);

    // ---------- animated background ----------
    const cv = root.querySelector('#om-bg'), g = cv.getContext('2d');
    let W = 0, H = 0, stars = [], raf = 0;
    const t0 = performance.now();

    function resize() {
        W = cv.width = window.innerWidth;
        H = cv.height = window.innerHeight;
        stars = Array.from({ length: Math.round(W * H / 5500) }, () => ({
            x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.4 + 0.3,
            tw: Math.random() * 6.28, sp: 0.6 + Math.random() * 1.8
        }));
    }
    window.addEventListener('resize', resize);
    resize();

    function gear(x, y, r, n, rot, alpha) {
        const s = 2 * Math.PI / n, rin = r * 0.86;
        g.save();
        g.translate(x, y);
        g.rotate(rot - 0.25 * s);
        g.globalAlpha = alpha;
        const pts = [];
        for (let k = 0; k < n; k++) {
            const a = k * s;
            pts.push([rin, a], [r, a + 0.1 * s], [r, a + 0.4 * s], [rin, a + 0.5 * s]);
        }
        g.beginPath();
        pts.forEach((p, i) => {
            const px = Math.cos(p[1]) * p[0], py = Math.sin(p[1]) * p[0];
            i ? g.lineTo(px, py) : g.moveTo(px, py);
        });
        g.closePath();
        const grad = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
        grad.addColorStop(0, '#6f5209');
        grad.addColorStop(1, '#d4af37');
        g.fillStyle = grad;
        g.fill();
        g.strokeStyle = '#f5d76e';
        g.lineWidth = 2;
        g.stroke();
        g.beginPath(); g.arc(0, 0, r * 0.62, 0, 6.2832);
        g.fillStyle = 'rgba(5,6,18,.92)'; g.fill();
        g.stroke();
        g.lineWidth = Math.max(3, r * 0.07);
        for (let k = 0; k < 6; k++) {
            const a = k * Math.PI / 3;
            g.beginPath();
            g.moveTo(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16);
            g.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
            g.stroke();
        }
        g.beginPath(); g.arc(0, 0, r * 0.16, 0, 6.2832);
        g.fillStyle = '#d4af37'; g.fill();
        g.restore();
    }

    function meshed(ax, ay, rA, nA, thA, phi, rB, alpha) {
        const nB = Math.max(6, Math.round(nA * rB / rA));
        const d = 0.93 * (rA + rB);
        const thB = phi + Math.PI - Math.PI / nB - (thA - phi) * nA / nB;
        gear(ax, ay, rA, nA, thA, alpha);
        gear(ax + Math.cos(phi) * d, ay + Math.sin(phi) * d, rB, nB, thB, alpha);
    }

    function orrery(cx, cy, R, t) {
        g.save();
        g.translate(cx, cy);
        const glow = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.35);
        glow.addColorStop(0, 'rgba(255,214,102,.22)');
        glow.addColorStop(1, 'rgba(255,214,102,0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(0, 0, R * 0.35, 0, 6.2832); g.fill();
        g.strokeStyle = 'rgba(212,175,55,.22)';
        g.lineWidth = 1.2;
        [0.35, 0.5, 0.65, 0.8, 1].forEach(f => { g.beginPath(); g.arc(0, 0, R * f, 0, 6.2832); g.stroke(); });
        g.save();
        g.rotate(t * 0.03);
        for (let k = 0; k < 72; k++) {
            const a = k * Math.PI / 36, l = k % 6 === 0 ? 0.08 : 0.04;
            g.beginPath();
            g.moveTo(Math.cos(a) * R * 1.03, Math.sin(a) * R * 1.03);
            g.lineTo(Math.cos(a) * R * (1.03 + l), Math.sin(a) * R * (1.03 + l));
            g.stroke();
        }
        g.restore();
        [{ f: .35, sp: .9, c: '#e08a4b', r: 5 }, { f: .5, sp: -.6, c: '#9fc5e8', r: 6 },
        { f: .65, sp: .4, c: '#ffd54f', r: 7 }, { f: .8, sp: -.25, c: '#ef9a9a', r: 5 },
        { f: 1, sp: .15, c: '#81d4fa', r: 6 }].forEach((p, i) => {
            const a = t * p.sp * 0.5 + i * 1.7;
            g.shadowColor = p.c; g.shadowBlur = 14;
            g.fillStyle = p.c;
            g.beginPath(); g.arc(Math.cos(a) * R * p.f, Math.sin(a) * R * p.f, p.r, 0, 6.2832); g.fill();
            g.shadowBlur = 0;
        });
        g.restore();
    }

    function frame(now) {
        if (!visible) return;
        const t = (now - t0) / 1000, m = Math.min(W, H);
        g.clearRect(0, 0, W, H);
        stars.forEach(s => {
            g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.tw));
            g.fillStyle = '#fff6d6';
            g.fillRect(s.x, s.y, s.r, s.r);
        });
        g.globalAlpha = 1;
        orrery(W / 2, H / 2, m * 0.46, t);
        meshed(W * 0.07, H * 0.93, m * 0.24, 20, t * 0.25, -0.96, m * 0.14, 0.6);
        meshed(W * 0.94, H * 0.1, m * 0.2, 18, -t * 0.3, 2.4, m * 0.11, 0.6);
        gear(W * 0.06, H * 0.12, m * 0.09, 12, t * 0.5, 0.5);
        gear(W * 0.95, H * 0.9, m * 0.12, 14, -t * 0.35, 0.5);
        g.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    show('main');
})();