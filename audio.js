// audio.js: procedural sound effects (Web Audio API, no audio files)
(function () {
    const CFG = {
        volume: 0.5,            // master volume, 0 to 1
        gearTicks: true,        // mechanical ticking while the arms turn
        hum: true,              // low brass hum under the ticking
        countdown: true,        // soft beeps in the last 3 seconds before a tide flip
        gearGain: 1,            // scale the gear sounds (try 0.6 for quieter)
        collisionDv: 45         // speed change that counts as a collision
    };
    const KEY = 'orrery_muted';
    let muted = false;
    try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { }

    let AC = null, master = null, noiseBuf = null, humGain = null, humOsc = null, voices = 0;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const now = () => AC.currentTime;
    const ready = () => !!AC && AC.state === 'running' && !muted && !!master;

    // ---------- audio starts only after a user gesture ----------
    function init() {
        if (AC) return;
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        try {
            AC = new Ctor();
            const comp = AC.createDynamicsCompressor();       // keeps loud moments from clipping
            comp.threshold.value = -18; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.15;
            master = AC.createGain();
            master.gain.value = muted ? 0 : CFG.volume;
            master.connect(comp); comp.connect(AC.destination);

            const len = Math.floor(AC.sampleRate * 1.5);        // one shared noise buffer
            noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

            humOsc = AC.createOscillator(); humOsc.type = 'sawtooth'; humOsc.frequency.value = 46;   // gear hum
            const o2 = AC.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 69.5;
            const hf = AC.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 140;
            humGain = AC.createGain(); humGain.gain.value = 0;
            humOsc.connect(hf); o2.connect(hf); hf.connect(humGain); humGain.connect(master);
            humOsc.start(); o2.start();
        } catch (e) { AC = null; }
    }
    function ensure() {
        if (!AC) init();
        if (AC && AC.state === 'suspended' && !document.hidden) AC.resume().catch(() => { });
    }
    ['pointerdown', 'mousedown', 'touchstart', 'keydown'].forEach(ev =>
        window.addEventListener(ev, e => { if (e.isTrusted) ensure(); }, true));
    document.addEventListener('visibilitychange', () => {
        if (!AC) return;
        if (document.hidden) AC.suspend().catch(() => { });
        else if (!muted) AC.resume().catch(() => { });
    });
    function play(fn) {                                    // runs fn once the audio is running
        if (!AC || muted) return;
        const go = () => { if (!muted && AC.state === 'running') { try { fn(); } catch (e) { } } };
        if (AC.state === 'running') go(); else AC.resume().then(go).catch(() => { });
    }

    // ---------- sound building blocks ----------
    function tone(freq, t0, dur, o) {
        o = o || {};
        if (voices > 28) return;
        const t = now() + (t0 || 0), osc = AC.createOscillator(), g = AC.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(freq, t);
        if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(o.endFreq, t + dur);
        const a = o.attack || 0.005, peak = o.gain === undefined ? 0.2 : o.gain;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + a);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        let out = osc;
        if (o.lp) { const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); out = f; }
        out.connect(g); g.connect(master);
        voices++; osc.onended = () => { voices--; };
        osc.start(t); osc.stop(t + dur + 0.05);
    }
    function noise(t0, dur, f0, f1, q, gain, type) {
        if (voices > 28) return;
        const t = now() + (t0 || 0), src = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
        src.buffer = noiseBuf;
        f.type = type || 'bandpass'; f.Q.value = q || 1;
        f.frequency.setValueAtTime(f0, t);
        if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.01, dur / 3));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(master);
        voices++; src.onended = () => { voices--; };
        src.start(t, Math.random() * 0.5, dur + 0.05);
    }

    // ---------- the sounds ----------
    let tickFlip = false;
    const S = {
        tick() {                                           // gear tooth: alternating tick and tock
            tickFlip = !tickFlip;
            const k = tickFlip ? 1 : 0.78;
            noise(0, 0.018, (1500 + rnd(0, 700)) * k, null, 4, 0.11 * CFG.gearGain);
            tone(tickFlip ? 120 : 92, 0, 0.05, { gain: 0.09 * CFG.gearGain, endFreq: 60 });
        },
        clunk() {                                          // an arm reverses direction
            tone(95, 0, 0.2, { endFreq: 42, gain: 0.28 });
            noise(0, 0.07, 700, null, 2, 0.12);
            tone(1180, 0.01, 0.3, { gain: 0.04, type: 'triangle' });
        },
        collect(kind, delay) {                             // ore lands in its collector
            const notes = { Cu: [523.25, 784], Fe: [659.25, 987.77], Au: [783.99, 1174.66, 1567.98] }[kind] || [660, 990];
            notes.forEach((f, i) => tone(f, (delay || 0) + i * 0.045, 0.4 - i * 0.07, { gain: 0.14 - i * 0.03, attack: 0.004 }));
            noise(delay || 0, 0.09, 5200, 2600, 6, 0.04);
        },
        hit(dv) {                                          // ore bounces off metal
            const v = clamp(dv / 150, 0.25, 1);
            noise(0, 0.05, 2600 + rnd(0, 1500), null, 5, 0.12 * v);
            tone(rnd(700, 1100), 0, 0.06, { gain: 0.05 * v, type: 'triangle', endFreq: 400 });
        },
        tide(state) {                                      // tide flips: FLOOD rises, EBB falls
            const up = state === 'FLOOD';
            tone(up ? 330 : 440, 0, 0.3, { type: 'triangle', gain: 0.16, lp: 1400 });
            tone(up ? 440 : 330, 0.2, 0.45, { type: 'triangle', gain: 0.16, lp: 1400 });
            noise(0, 0.7, up ? 300 : 1500, up ? 1500 : 300, 1.5, 0.1);
        },
        beep(n) { tone(520 + (3 - n) * 90, 0, 0.09, { type: 'square', gain: 0.035, lp: 1800 }); },
        win() {
            const ch = [523.25, 659.25, 783.99, 1046.5];
            ch.forEach((f, i) => {
                tone(f, i * 0.12, 0.7, { gain: 0.16 });
                tone(f * 2.01, i * 0.12, 0.4, { gain: 0.06 });
            });
            ch.forEach(f => tone(f, 0.55, 1.5, { gain: 0.09, attack: 0.02, type: 'triangle' }));
            noise(0.55, 0.5, 6000, 3000, 6, 0.04);
        },
        lose() {
            tone(196, 0, 1.2, { type: 'sawtooth', endFreq: 46, gain: 0.16, lp: 700 });
            tone(110, 0.05, 0.5, { endFreq: 40, gain: 0.3 });
            noise(0, 0.3, 400, 100, 1, 0.12, 'lowpass');
            [293.66, 261.63, 233.08, 196].forEach((f, i) => tone(f, 0.25 + i * 0.28, 0.32, { type: 'triangle', gain: 0.12, lp: 900 }));
        },
        start() {
            tone(220, 0, 0.3, { endFreq: 880, gain: 0.09 });
            tone(880, 0.28, 0.4, { gain: 0.1 });
            noise(0, 0.3, 400, 3000, 1, 0.05);
        },
        click() {
            tone(880, 0, 0.05, { gain: 0.07, type: 'triangle' });
            noise(0, 0.02, 3000, null, 3, 0.05);
        }
    };

    // ---------- reading the game state ----------
    const menuOpen = () => {
        const m = document.getElementById('orrery-menu');
        return !!m && m.style.display !== 'none' && !m.classList.contains('om-hide');
    };
    const screenOpen = () => !!(document.getElementById('es-screen') ||
        document.getElementById('lv-complete') || document.getElementById('lv-fail'));
    function gameRunning() {
        if (menuOpen() || screenOpen()) return false;
        const e = window.endscreens;
        if (e && e.isFrozen && e.isFrozen()) return false;
        const d = window.difficulty && window.difficulty.state;
        return !(d && d.paused);
    }
    function speedFactor() {
        const ra = window.retro && window.retro.arms;
        if (!ra || !ra.length) return 1;
        let s = 0;
        ra.forEach(a => { s += a.baseSpeed ? Math.min(1.5, Math.abs(a.omega) / a.baseSpeed) : 1; });
        return s / ra.length;
    }

    // ---------- main loop ----------
    const prevCounts = { Cu: 0, Fe: 0, Au: 0 };
    const vel = new WeakMap();
    const retroDir = [];
    let prevObj = null, lastTide = null, lastSec = null, lastHit = 0, lastClunk = 0, tickAcc = 0, quietUntil = 0, warned = false;

    function frame(dt, t) {
        const running = gameRunning(), live = ready();
        const can = live && running && t >= quietUntil;
        const sf = speedFactor();

        if (humGain) {                                     // hum follows the arm speed
            const target = live && running && CFG.hum ? 0.022 * Math.min(1.2, sf) * CFG.gearGain : 0;
            humGain.gain.setTargetAtTime(target, now(), 0.2);
            humOsc.frequency.setTargetAtTime(42 + 16 * Math.min(1.2, sf), now(), 0.25);
        }
        if (live && running && CFG.gearTicks) {            // tick rate follows the arm speed
            tickAcc += (1.2 + 7 * sf) * dt;
            let n = 0;
            while (tickAcc >= 1 && n < 2) { S.tick(); tickAcc -= 1; n++; }
            if (tickAcc > 2) tickAcc = 0;
        } else tickAcc = 0;

        const cs = window.collectorStats, c = cs && cs.counts;       // ore collected
        if (c) {
            if (prevObj !== c) { prevObj = c;['Cu', 'Fe', 'Au'].forEach(k => { prevCounts[k] = c[k] | 0; }); }
            else['Cu', 'Fe', 'Au'].forEach(k => {
                const inc = (c[k] | 0) - prevCounts[k];
                if (inc > 0 && live && running) for (let i = 0; i < Math.min(inc, 3); i++) S.collect(k, i * 0.07);
                prevCounts[k] = c[k] | 0;
            });
        }

        const sys = window.oreSys;                                   // collisions = sudden speed changes
        if (sys && sys.particles) {
            for (let i = 0; i < sys.particles.length; i++) {
                const p = sys.particles[i], V = p.velocity && typeof p.velocity.vx === 'number' ? p.velocity : p;
                if (typeof V.vx !== 'number' || typeof V.vy !== 'number') continue;
                const o = vel.get(p);
                if (o) {
                    const dv = Math.hypot(V.vx - o.x, V.vy - o.y);
                    if (dv > CFG.collisionDv && can && t - lastHit > 70) { lastHit = t; S.hit(dv); }
                    o.x = V.vx; o.y = V.vy;
                } else vel.set(p, { x: V.vx, y: V.vy });
            }
        }

        const td = window.tide;                                      // tide flip and countdown
        if (td) {
            if (lastTide && td.state !== lastTide && can) S.tide(td.state);
            lastTide = td.state;
            const sec = Math.ceil(td.timer), inWindow = td.timer > 0 && sec <= 3;
            if (CFG.countdown && inWindow && sec !== lastSec && can) S.beep(sec);
            lastSec = inWindow ? sec : null;
        }

        const ra = window.retro && window.retro.arms;                // arm reversal
        if (ra) ra.forEach((a, i) => {
            if (retroDir[i] !== undefined && a.dir !== retroDir[i] && a.retrograde && can && t - lastClunk > 120) {
                lastClunk = t; S.clunk();
            }
            retroDir[i] = a.dir;
        });
    }

    let last = performance.now();
    (function loop(t) {
        requestAnimationFrame(loop);
        const dt = Math.min(0.1, (t - last) / 1000);
        last = t;
        if (!AC) return;
        try { frame(dt, t); }
        catch (e) { if (!warned) { warned = true; console.warn('audio: ', e); } }
    })(last);

    // ---------- events ----------
    window.addEventListener('orrery:start', () => {
        quietUntil = performance.now() + 1000;
        retroDir.length = 0;
        play(S.start);
    });
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType === 1 && n.id === 'es-screen') play(n.classList.contains('es-win') ? S.win : S.lose);
    }))).observe(document.body, { childList: true });
    document.addEventListener('click', e => {
        if (e.isTrusted && e.target.closest && e.target.closest('.om-btn,.om-card,.es-btn,#rs-btn')) play(S.click);
    });

    // ---------- mute button (HUD, next to RESTART) ----------
    const style = document.createElement('style');
    style.textContent = `
  #au-btn{position:fixed;z-index:1100;display:none;padding:5px 12px;font:700 11px Georgia,serif;letter-spacing:.16em;
    color:#f5d76e;background:rgba(14,12,22,.9);border:1.5px solid #d4af37;border-radius:6px;cursor:pointer;
    transition:filter .12s,box-shadow .12s}
  #au-btn:hover{filter:brightness(1.25);box-shadow:0 0 14px rgba(245,215,110,.5)}
  #au-btn.au-off{color:#8d8466;border-color:#6b5c2e}
  `;
    document.head.appendChild(style);
    const btn = document.createElement('button');
    btn.id = 'au-btn'; btn.tabIndex = -1;
    btn.addEventListener('mousedown', e => e.preventDefault());      // keeps focus off the button so Space and Enter never trigger it
    btn.addEventListener('click', () => { setMuted(!muted); btn.blur(); });
    document.body.appendChild(btn);
    function updateBtn() {
        btn.className = muted ? 'au-off' : '';
        btn.innerHTML = '&#9834; ' + (muted ? 'MUTED' : 'SOUND ON') + ' (U)';
        btn.title = muted ? 'Sound is off. Click or press U to turn it on.' : 'Click or press U to mute.';
    }
    function setMuted(m) {
        muted = m;
        try { localStorage.setItem(KEY, m ? '1' : '0'); } catch (e) { }
        if (master) master.gain.setTargetAtTime(m ? 0 : CFG.volume, AC.currentTime, 0.03);
        updateBtn();
        if (!m) { ensure(); play(S.click); }
    }
    updateBtn();
    window.addEventListener('keydown', e => {
        if (e.isTrusted && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'u') setMuted(!muted);
    }, true);

    let canvas = null;
    const findCanvas = () => [...document.querySelectorAll('canvas')]
        .filter(c => c.id !== 'om-bg' && c.width > 500 && c.style.position !== 'fixed')
        .sort((a, b) => b.width * b.height - a.width * a.height)[0] || null;
    (function place() {
        requestAnimationFrame(place);
        if (!canvas) canvas = findCanvas();
        if (!canvas) return;
        const r = canvas.getBoundingClientRect(), rb = document.getElementById('rs-btn');
        let left = r.left + 24 * r.width / 1280, top = r.top + 678 * r.height / 720;
        if (rb && rb.style.display !== 'none') { const rr = rb.getBoundingClientRect(); left = rr.right + 8; top = rr.top; }
        btn.style.left = left + 'px'; btn.style.top = top + 'px'; btn.style.display = 'block';
    })();

    // console helpers: gameAudio.test('win') | 'lose' | 'tide' | 'collect' | 'hit' | 'clunk' | 'tick' | 'start' | 'click'
    window.gameAudio = {
        toggle: () => setMuted(!muted), mute: () => setMuted(true), unmute: () => setMuted(false),
        test(name, arg) { ensure(); if (S[name]) play(() => S[name](arg === undefined ? (name === 'tide' ? 'FLOOD' : name === 'collect' ? 'Au' : 140) : arg)); },
        CFG
    };
})();