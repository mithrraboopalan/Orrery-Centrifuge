// debug.js: error catcher, loop monitor, listener-leak detector, mobile audio unlock
(function () {
    const SHOW = /[?&]debug/.test(location.search);
    const errors = [];
    const listenerCount = {};
    const WATCH = ['keydown', 'keyup', 'mousedown', 'mousemove', 'mouseup',
        'touchstart', 'touchmove', 'touchend', 'pointerdown', 'resize'];
    let fps = 0, worstDt = 0, longFrames = 0, loops = 0, maxLoops = 0;

    // 1. Catch every JS error and failed script load
    window.addEventListener('error', function (e) {
        const t = e.target;
        const msg = (t && t.src)
            ? 'FAILED TO LOAD: ' + t.src
            : (e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno);
        errors.push(msg);
        console.error('[debug]', msg);
    }, true);
    window.addEventListener('unhandledrejection', function (e) {
        errors.push('Promise: ' + (e.reason && e.reason.message || e.reason));
    });

    // 2. Monitor requestAnimationFrame (fps, slow frames, duplicate loops)
    const origRAF = window.requestAnimationFrame.bind(window);
    let scheduled = 0, lastTs = 0, frames = 0, acc = 0;
    window.requestAnimationFrame = function (cb) {
        scheduled++;
        return origRAF(function (ts) {
            if (ts !== lastTs) {
                if (lastTs) {
                    const dt = ts - lastTs;
                    acc += dt; frames++;
                    if (dt > worstDt) worstDt = dt;
                    if (dt > 50) longFrames++;
                    if (acc >= 500) { fps = Math.round(frames * 1000 / acc); frames = 0; acc = 0; }
                }
                loops = scheduled; scheduled = 0;
                if (loops > maxLoops) {
                    maxLoops = loops;
                    if (loops > 1) errors.push('WARNING: ' + loops + ' rAF loops per frame (restart may start a second game loop)');
                }
                lastTs = ts;
            }
            cb(ts);
        });
    };

    // 3. Count input listeners (a count that grows after restart means a leak)
    const origAdd = EventTarget.prototype.addEventListener;
    const origRem = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (type, fn, opts) {
        if (WATCH.indexOf(type) > -1) listenerCount[type] = (listenerCount[type] || 0) + 1;
        return origAdd.call(this, type, fn, opts);
    };
    EventTarget.prototype.removeEventListener = function (type, fn, opts) {
        if (WATCH.indexOf(type) > -1 && listenerCount[type]) listenerCount[type]--;
        return origRem.call(this, type, fn, opts);
    };

    // 4. Mobile fix: resume AudioContext on first touch/key/click
    const Native = window.AudioContext || window.webkitAudioContext;
    if (Native) {
        const ctxs = [];
        const Wrapped = function (o) { const c = new Native(o); ctxs.push(c); return c; };
        Wrapped.prototype = Native.prototype;
        window.AudioContext = Wrapped;
        const unlock = function () {
            ctxs.forEach(function (c) { if (c.state === 'suspended') c.resume(); });
        };
        ['pointerdown', 'touchend', 'keydown'].forEach(function (t) {
            origAdd.call(window, t, unlock, { passive: true });
        });
    }

    // 5. Mobile fix: stop page scrolling/zooming while touching the canvas
    origAdd.call(window, 'DOMContentLoaded', function () {
        const c = document.querySelector('canvas');
        if (c) c.style.touchAction = 'none';
    });

    // 6. On-screen overlay (open the game with ?debug, or press the ` key)
    let box;
    function ensureBox() {
        if (box) return;
        box = document.createElement('pre');
        box.style.cssText = 'position:fixed;top:4px;left:4px;z-index:99999;margin:0;padding:6px;' +
            'background:rgba(0,0,0,.75);color:#0f0;font:11px monospace;max-width:90vw;' +
            'pointer-events:none;white-space:pre-wrap';
        document.body.appendChild(box);
    }
    function render() {
        if (!box) return;
        box.textContent =
            'FPS ' + fps + ' | worst frame ' + Math.round(worstDt) + 'ms | slow frames ' + longFrames +
            '\nloops/frame ' + loops + ' | listeners ' + JSON.stringify(listenerCount) +
            '\nerrors ' + errors.length + '\n' + errors.slice(-5).join('\n');
    }
    origAdd.call(window, 'DOMContentLoaded', function () {
        if (SHOW) ensureBox();
        setInterval(render, 300);
    });
    origAdd.call(window, 'keydown', function (e) {
        if (e.key === '`') { if (box) { box.remove(); box = null; } else ensureBox(); }
    });

    window.__dbg = { errors: errors, listeners: listenerCount };
})();