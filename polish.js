// polish.js: input hardening and fade-in for menu/end screens
(function () {
    // Stop arrow keys, space and W/A/S/D-style keys from scrolling the page
    const BLOCK = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
    window.addEventListener('keydown', function (e) {
        if (BLOCK.indexOf(e.key) > -1) e.preventDefault();
    }, { passive: false });

    // No right-click menu or long-press menu on the game
    window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // Block double-tap zoom on mobile
    let lastTouch = 0;
    window.addEventListener('touchend', function (e) {
        const now = Date.now();
        if (now - lastTouch < 300) e.preventDefault();
        lastTouch = now;
    }, { passive: false });

    // Fade in overlays and screens as they appear
    document.addEventListener('DOMContentLoaded', function () {
        const obs = new MutationObserver(function (list) {
            list.forEach(function (m) {
                m.addedNodes.forEach(function (n) {
                    if (n.nodeType === 1 && n.tagName !== 'CANVAS' && n.tagName !== 'SCRIPT') {
                        n.classList.add('ui-fade');
                    }
                });
            });
        });
        obs.observe(document.body, { childList: true });
    });

    // Pause audio when the tab is hidden, resume when it returns
    document.addEventListener('visibilitychange', function () {
        const ctxs = window.__audioCtxs || [];
        ctxs.forEach(function (c) {
            if (document.hidden) c.suspend(); else c.resume();
        });
    });
})();