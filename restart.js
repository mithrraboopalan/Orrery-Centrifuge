// restart.js: instant full restart (R key, Restart buttons, Play / Next / Retry) without reloading the page
(function () {
    const S = { started: false, level: 1, last: 0, armsSnap: null, retroSnap: null, timers: [] };
    const menuOpen = () => {
        const m = document.getElementById('orrery-menu');
        return !!m && m.style.display !== 'none' && !m.classList.contains('om-hide');
    };
    const screenOpen = () => !!(document.getElementById('es-screen') ||
        document.getElementById('lv-complete') || document.getElementById('lv-fail'));
    function tap(key) {
        const code = key === ' ' ? 'Space' : key.length === 1 ? 'Key' + key.toUpperCase() : key;
        ['keydown', 'keyup'].forEach(t =>
            document.body.dispatchEvent(new KeyboardEvent(t, { key, code, bubbles: true })));
    }

    // ---------- remember the clean starting state of the arms (once, at load) ----------
    (function snap() {
        const cs = window.centSys, r = window.retro;
        if (!S.armsSnap && cs && cs.centrifuges && cs.centrifuges.length) {
            S.armsSnap = cs.centrifuges.map(c => {
                const props = {};
                Object.keys(c).forEach(k => { if (typeof c[k] === 'number') props[k] = c[k]; });
                return { obj: c, props };
            });
        }
        if (!S.retroSnap && r && r.arms && r.arms.length) {
            S.retroSnap = r.arms.map(a => ({ obj: a, dir: a.dir }));
        }
        if (!S.armsSnap || !S.retroSnap) requestAnimationFrame(snap);
    })();

    // ---------- the full reset ----------
    const hasFlags = p => Object.keys(p).some(k => k.charAt(0) === '_' && k.charAt(1) === '_');

    function ensureOre(tries) {
        const sys = window.oreSys;
        if (!sys || !sys.particles || sys.particles.length > 0 || tries <= 0) return;
        tap('f');                                                  // feed ore if the game did not respawn any
        S.timers.push(setTimeout(() => ensureOre(tries - 1), 160));
    }
    function unpauseIfStuck() {
        const d = window.difficulty && window.difficulty.state;
        const frozen = window.endscreens && window.endscreens.isFrozen && window.endscreens.isFrozen();
        if (d && d.active && !d.over && d.paused && !frozen && !menuOpen()) tap(' ');
    }

    function fullReset(level) {
        S.started = true; S.level = level;
        S.timers.forEach(clearTimeout); S.timers = [];

        const sys = window.oreSys;                                 // 1. ore: keep only brand-new particles
        if (sys) {
            if (sys.particles) {
                const fresh = sys.particles.filter(p => !hasFlags(p));
                sys.particles.length = 0;
                fresh.forEach(p => sys.particles.push(p));
            }
            if (sys.sparks) sys.sparks.length = 0;
            sys.hoveredParticle = null;
        }
        if (S.armsSnap) S.armsSnap.forEach(s =>                    // 2. arm angles and speeds
            Object.keys(s.props).forEach(k => { s.obj[k] = s.props[k]; }));
        if (S.retroSnap) S.retroSnap.forEach(s => {                // 3. retrograde arms
            const a = s.obj;
            a.dir = s.dir; a.omega = a.baseSpeed * a.dir; a.timer = a.interval; a.angle = 0; a.flash = 0;
        });
        if (window.tide) { window.tide.reset(); window.tide.flash = 0; }          // 4. tide
        [window.collectorStats, window.__origStats].forEach(cs => {               // 5. counts
            if (cs && cs.counts) { cs.counts.Cu = cs.counts.Fe = cs.counts.Au = 0; if ('Co' in cs.counts) cs.counts.Co = 0; }
        });
        if (window.controlsReset) window.controlsReset(); else tap('Escape');     // 6. selection and offsets
        if (window.fxReset) window.fxReset();                                      // 7. visual effects

        S.timers.push(setTimeout(() => ensureOre(4), 350));
        S.timers.push(setTimeout(unpauseIfStuck, 1200));
    }
    window.addEventListener('orrery:start', e => fullReset((e.detail && e.detail.level) || window.gameLevel || 1));

    // ---------- restart entry points ----------
    const style = document.createElement('style');
    style.textContent = `
  #rs-flash{position:fixed;inset:0;z-index:930;pointer-events:none;opacity:0;
    background:radial-gradient(ellipse at center,rgba(245,215,110,.38),rgba(245,215,110,.06) 70%)}
  @keyframes rsFlash{0%{opacity:1}100%{opacity:0}}
  #rs-btn{position:fixed;z-index:58;display:none;padding:5px 12px;font:700 11px Georgia,serif;letter-spacing:.16em;
    color:#f5d76e;background:rgba(14,12,22,.9);border:1.5px solid #d4af37;border-radius:6px;cursor:pointer;
    transition:filter .12s,box-shadow .12s}
  #rs-btn:hover{filter:brightness(1.25);box-shadow:0 0 14px rgba(245,215,110,.5)}
  `;
    document.head.appendChild(style);

    const flashEl = document.createElement('div');
    flashEl.id = 'rs-flash';
    document.body.appendChild(flashEl);
    function flashFx() {
        flashEl.style.animation = 'none'; void flashEl.offsetWidth;
        flashEl.style.animation = 'rsFlash .45s ease-out';
    }

    function restartLevel(n) {
        const now = performance.now();
        if (now - S.last < 350) return;                            // ignore double presses
        S.last = now;
        const level = n || window.gameLevel || S.level || 1;
        flashFx();
        if (window.startLevel) window.startLevel(level);           // applies level settings, resets the game, fires orrery:start
        else {
            window.gameLevel = level; tap('r');
            window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level } }));
        }
    }
    window.restartLevel = restartLevel;

    window.addEventListener('keydown', e => {                    // R key during play
        if (e.isTrusted === false) return;                         // our own synthetic R passes through to the game
        if (e.key !== 'r' && e.key !== 'R') return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;            // Ctrl+R still refreshes the browser
        if (!S.started || menuOpen() || screenOpen()) return;      // end screens and the menu handle R themselves
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) restartLevel();
    }, true);

    const btn = document.createElement('button');                // on-screen restart button
    btn.id = 'rs-btn';
    btn.tabIndex = -1;
    btn.innerHTML = '&#8635; RESTART (R)';
    btn.addEventListener('mousedown', e => e.preventDefault());  // keeps focus off the button so Space / Enter cannot trigger it
    btn.addEventListener('click', () => { restartLevel(); btn.blur(); });
    document.body.appendChild(btn);

    let canvas = null;
    const findCanvas = () => [...document.querySelectorAll('canvas')]
        .filter(c => c.id !== 'om-bg' && c.width > 500 && c.style.position !== 'fixed')
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;
    (function place() {
        requestAnimationFrame(place);
        if (!canvas) canvas = findCanvas();
        const show = S.started && !menuOpen() && !screenOpen();
        btn.style.display = show ? 'block' : 'none';
        if (show && canvas) {
            const r = canvas.getBoundingClientRect();
            btn.style.left = (r.left + 24 * r.width / 1280) + 'px';
            btn.style.top = (r.top + 678 * r.height / 720) + 'px';
        }
    })();

    // console helper: restartCheck() prints the main values so you can confirm a clean restart
    window.restartCheck = function () {
        const sys = window.oreSys, t = window.tide, cs = window.collectorStats, d = window.difficulty && window.difficulty.state;
        const arms = (window.centSys && window.centSys.centrifuges) || [];
        console.table({
            level: window.gameLevel,
            oreInPlay: sys && sys.particles ? sys.particles.length : '?',
            sparks: sys && sys.sparks ? sys.sparks.length : '?',
            counts: cs && cs.counts ? JSON.stringify(cs.counts) : '?',
            mistakes: window.effMistakes ? window.effMistakes() : (cs ? cs.rejected : '?'),
            timeLeft: d ? Math.round(d.left) : '?',
            tide: t ? t.state + ' ' + t.timer.toFixed(1) + 's' : '?',
            armAngles: arms.map(c => { const k = ['angle', 'rotation', 'theta', 'phase'].find(x => typeof c[x] === 'number'); return k ? c[k].toFixed(2) : '?'; }).join(', ')
        });
    };
})();