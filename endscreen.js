// endscreens.js: Victory / Game Over screens, final results, and a real freeze of the game
(function () {
    const CFG = {
        timeBonusPerSecond: 2,          // bonus points per second left on a win
        stars: [0.2, 0.5],              // 3 stars if mistakes <= 20% of allowed, 2 stars if <= 50%
        points: { Cu: 10, Fe: 15, Au: 30, Co: 25 }, penalty: 2   // used only if hud.js settings are missing
    };
    const NAMES = { Cu: 'Copper', Fe: 'Iron', Au: 'Gold', Co: 'Cobalt' };
    const COLS = { Cu: '#e08a4b', Fe: '#9fc5e8', Au: '#ffd54f', Co: '#6c8cff' };
    const TIPS = {
        1: {
            time: 'Tip: press F early to feed ore, and let the tide flip carry ore round to the right collector.',
            mistakes: 'Tip: ore only counts at its matching collector. Check each sector colour before releasing ore.'
        },
        2: {
            time: 'Tip: the gates alternate. Work Lane A while EBB is open and Lane B during FLOOD.',
            mistakes: 'Tip: a CLOSED flash costs nothing. Only the wrong ore at an open gate counts as a mistake.'
        },
        3: {
            time: 'Tip: Cobalt (Co) is nimble and HIGH tides flip faster. Feed early and watch both lanes.',
            mistakes: 'Tip: keep wrong ores away from open sectors during Tidal Surge.'
        },
        4: {
            time: 'Tip: arms reverse frequently and chamber cap is lower—use quick micro-adjustments.',
            mistakes: 'Tip: 30 mistakes allowed in Retrograde Storm, and every 4 sorted recovers 1.'
        },
        5: {
            time: 'Tip: jittered tides change fast! Watch the countdown bar carefully across all 4 sectors.',
            mistakes: 'Tip: 25 mistakes allowed, -1 per 4 sorted. Filled sectors bounce overflow cleanly!'
        }
    };

    const S = { screen: null, frozen: false, startT: performance.now(), anim: 0, ctx: null, campaign: {} };
    const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

    // ---------------------------------------------------------------- freeze / unfreeze
    const nativeRAF = window.requestAnimationFrame.bind(window);
    const held = [];
    window.requestAnimationFrame = function (cb) {
        if (S.frozen) {                                    // only the game's own loop (game.js) is held back
            let st = '';
            try { st = new Error().stack || ''; } catch (e) { }
            if (st.indexOf('game.js') !== -1) { held.push(cb); return 0; }
        }
        return nativeRAF(cb);
    };

    let savedTide = null, savedStep = null, hard = false;

    function oreSig() {
        const sys = window.oreSys;
        if (!sys || !sys.particles || !sys.particles.length) return null;
        let s = 0;
        for (let i = 0; i < Math.min(6, sys.particles.length); i++) {
            const p = sys.particles[i], P = p.position && typeof p.position.x === 'number' ? p.position : p;
            s += P.x * 1.3 + P.y;
        }
        return s;
    }
    function hardFreeze() {                              // backup: zero the ore speed if the loop could not be held
        if (hard) return;
        hard = true;
        console.warn('endscreens: game loop could not be held, freezing the ore instead');
        (function loop() {
            if (!hard) return;
            const sys = window.oreSys;
            if (sys && sys.particles) sys.particles.forEach(p => {
                const V = p.velocity && typeof p.velocity.vx === 'number' ? p.velocity : p;
                if (typeof V.vx === 'number') { V.vx = 0; V.vy = 0; }
            });
            nativeRAF(loop);
        })();
    }
    function verifyFrozen() {
        if (!S.frozen) return;
        const a = oreSig();
        if (a === null) return;
        setTimeout(() => {
            const b = oreSig();
            if (S.frozen && b !== null && Math.abs(a - b) > 0.5) hardFreeze();
        }, 250);
    }
    function freeze() {
        if (S.frozen) return;
        S.frozen = true;
        const t = window.tide;
        if (t && typeof t.update === 'function') { savedTide = t.update; t.update = function () { }; }      // tide stops
        const r = window.retro;
        if (r && typeof r.step === 'function') { savedStep = r.step; r.step = function () { return 0; }; } // arm timers stop
        setTimeout(verifyFrozen, 450);
    }
    function unfreeze() {
        if (!S.frozen) return;
        S.frozen = false; hard = false;
        const t = window.tide; if (t && savedTide) t.update = savedTide; savedTide = null;
        const r = window.retro; if (r && savedStep) r.step = savedStep; savedStep = null;
        held.splice(0).forEach(cb => nativeRAF(cb));
        ['a', 'd', 'w', 's', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Shift'].forEach(k =>
            window.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true })));                    // clear stuck keys
    }

    // ---------------------------------------------------------------- results
    function gather(win, reason) {
        const level = window.gameLevel || 1;
        const D = window.difficulty;
        const cfgL = (window.LEVELS && window.LEVELS[level]) || (D && D.LEVELS && D.LEVELS[level]);
        const st = D && D.state;
        const cs = window.collectorStats, counts = { Cu: 0, Fe: 0, Au: 0, Co: 0 };
        if (cs && cs.counts) Object.keys(counts).forEach(k => { counts[k] = cs.counts[k] | 0; });
        const eff = window.effMistakes ? window.effMistakes() : null;
        let mistakes = eff !== null && eff !== undefined ? eff : (cs && typeof cs.rejected === 'number' ? cs.rejected : 0);
        const allowed = cfgL ? (cfgL.mistakeLimit != null ? cfgL.mistakeLimit : cfgL.lives * cfgL.mistakesPerLife) : 0;
        if (allowed) mistakes = Math.min(mistakes, allowed);
        const limit = cfgL ? (cfgL.timeLimit != null ? cfgL.timeLimit : cfgL.time) : 0;
        const left = st && typeof st.left === 'number' ? Math.max(0, st.left) : 0;
        const used = cfgL ? limit - left : (performance.now() - S.startT) / 1000;
        const hc = window.hudCfg, pts = (hc && hc.points) || CFG.points, pen = hc && hc.mistakePenalty != null ? hc.mistakePenalty : CFG.penalty;
        const orePts = counts.Cu * pts.Cu + counts.Fe * pts.Fe + counts.Au * pts.Au + counts.Co * (pts.Co || 25);
        const carry = window.orreryCarryScore || 0;
        const penalty = Math.min(carry + orePts, mistakes * pen);
        const bonus = win ? Math.round(left) * CFG.timeBonusPerSecond : 0;
        const total = carry + orePts - penalty + bonus;
        const ratio = allowed ? mistakes / allowed : 0;
        const stars = ratio <= CFG.stars[0] ? 3 : ratio <= CFG.stars[1] ? 2 : 1;
        const hasNext = win && (window.LEVELS ? !!window.LEVELS[level + 1] : (D && D.LEVELS ? !!D.LEVELS[level + 1] : level < 5));
        if (win) {
            if (window.OrreryProgress) window.OrreryProgress.unlock(level + 1);
            S.campaign[level] = { time: Math.max(0, Math.round(used)), mistakes };
        }
        let campaignTime = 0, campaignMistakes = 0;
        Object.keys(S.campaign).forEach(k => {
            campaignTime += S.campaign[k].time | 0;
            campaignMistakes += S.campaign[k].mistakes | 0;
        });
        let best = 0, newBest = false;
        if (win) {
            try {
                const key = 'orrery_best_L' + level;
                best = +localStorage.getItem(key) || 0;
                if (total > best) { newBest = true; best = total; localStorage.setItem(key, String(total)); }
            } catch (e) { }
        }
        const activeOres = cfgL && cfgL.targets ? Object.keys(cfgL.targets) : ['Cu', 'Fe', 'Au'];
        return {
            win, reason, level, name: cfgL ? (cfgL.title || cfgL.name) : '', counts, activeOres, mistakes, allowed, limit, used, left,
            carry, orePts, penalty, bonus, total, stars, hasNext, best, newBest, campaignTime, campaignMistakes
        };
    }

    // ---------------------------------------------------------------- screen
    const style = document.createElement('style');
    style.textContent = `
  #es-screen{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:16px;
    font-family:Georgia,'Times New Roman',serif;color:#e8dcb5;overflow:auto;animation:esFade .45s ease;
    background:rgba(3,4,14,.78);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
  #es-screen.es-lose{background:rgba(22,3,6,.8)}
  @keyframes esFade{from{opacity:0}to{opacity:1}}
  @keyframes esRise{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}
  @keyframes esPop{0%{transform:scale(.3);opacity:0}70%{transform:scale(1.25)}100%{transform:scale(1);opacity:1}}
  @keyframes esGlow{0%,100%{text-shadow:0 0 14px var(--es)}50%{text-shadow:0 0 30px var(--es)}}
  #es-screen .es-card{--es:#f5d76e;width:min(470px,94vw);margin:auto;text-align:center;padding:26px 24px 20px;border:2px solid #d4af37;
    border-radius:16px;background:linear-gradient(180deg,rgba(26,21,40,.97),rgba(10,9,20,.97));
    box-shadow:0 0 60px rgba(212,175,55,.3);animation:esRise .5s ease}
  #es-screen.es-lose .es-card{--es:#ff8a80;border-color:#ef5350;background:linear-gradient(180deg,rgba(34,14,20,.97),rgba(12,8,14,.97));
    box-shadow:0 0 60px rgba(239,83,80,.3)}
  .es-eyebrow{letter-spacing:.35em;font-size:11px;color:#9c8a4e;text-transform:uppercase}
  .es-lose .es-eyebrow{color:#c98a8a}
  .es-title{margin:8px 0 4px;font-size:clamp(34px,6vw,52px);letter-spacing:.12em;color:var(--es);animation:esGlow 2.4s ease-in-out infinite}
  .es-sub{margin:0 auto 12px;max-width:380px;font-size:14px;line-height:1.5;color:#cbbf94;font-style:italic}
  .es-lose .es-sub{color:#d9b9b9}
  .es-stars{font-size:34px;letter-spacing:.15em;margin:2px 0 6px}
  .es-stars span{color:#3a3320;display:inline-block}
  .es-stars span.on{color:#f5d76e;text-shadow:0 0 14px #f5d76e;animation:esPop .5s ease both}
  .es-stars span.on:nth-child(2){animation-delay:.25s}.es-stars span.on:nth-child(3){animation-delay:.5s}
  .es-score{margin:6px 0 12px}
  .es-score small{display:block;letter-spacing:.3em;font-size:10px;color:#9c8a4e}
  .es-score b{display:block;font:700 40px/1.1 monospace;color:#f5d76e;text-shadow:0 0 16px rgba(245,215,110,.5)}
  .es-lose .es-score b{color:#e8dcb5;text-shadow:none}
  .es-best{display:inline-block;margin-top:4px;padding:2px 10px;font:700 11px monospace;letter-spacing:.2em;color:#2a1d04;
    background:linear-gradient(#f7e08a,#d4af37);border-radius:10px;animation:esPop .5s ease .8s both}
  .es-chips{display:flex;gap:8px;justify-content:center;margin:8px 0 12px}
  .es-chip{flex:1;max-width:120px;padding:8px 4px;border:1.5px solid var(--c);border-radius:8px;background:rgba(255,255,255,.04)}
  .es-chip i{display:block;font:700 11px monospace;color:var(--c);font-style:normal;letter-spacing:.15em}
  .es-chip b{display:block;font:700 22px monospace;color:#e8dcb5}
  .es-rows{width:100%;margin:0 0 10px;border-collapse:collapse;font:12px monospace;text-align:left}
  .es-rows td{padding:4px 6px;border-bottom:1px solid rgba(212,175,55,.18)}
  .es-rows td:last-child{text-align:right;color:#f5d76e}
  .es-rows .neg{color:#ef9a9a}.es-rows .pos{color:#a5d6a7}
  .es-tip{margin:0 0 10px;font-size:12px;line-height:1.5;color:#b9a98a}
  .es-btns{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:6px}
  .es-btn{width:100%;padding:12px;font:700 14px Georgia,serif;letter-spacing:.2em;text-transform:uppercase;border-radius:9px;cursor:pointer;
    color:#f5d76e;background:rgba(18,16,30,.9);border:2px solid #8a6d1f;transition:filter .12s,transform .12s,box-shadow .12s}
  .es-btn.es-primary{color:#2a1d04;border-color:#f5d76e;background:linear-gradient(180deg,#f7e08a,#d4af37 45%,#a67c12)}
  .es-btn.es-next-big{padding:15px 18px;font-size:16px;letter-spacing:.22em;box-shadow:0 0 22px rgba(245,215,110,.35)}
  .es-btn:hover:not(:disabled),.es-btn:focus-visible{filter:brightness(1.15);outline:none;transform:translateY(-1px);
    box-shadow:0 0 22px rgba(245,215,110,.5)}
  .es-btn:disabled{opacity:.35;cursor:not-allowed}
  .es-hint{margin-top:10px;font:10px monospace;letter-spacing:.15em;color:#7c6f45}
  `;
    document.head.appendChild(style);

    function closeScreen() {
        if (S.anim) { cancelAnimationFrame(S.anim); S.anim = 0; }
        if (S.screen) { S.screen.remove(); S.screen = null; }
        const oldC = document.getElementById('lv-complete');
        if (oldC) oldC.remove();
        const oldF = document.getElementById('lv-fail');
        if (oldF) oldF.remove();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }
    function go(n) {
        if (window.startLevel) return window.startLevel(n);
        window.gameLevel = n;
        ['keydown', 'keyup'].forEach(t =>
            document.body.dispatchEvent(new KeyboardEvent(t, { key: 'r', code: 'KeyR', bubbles: true })));
        window.dispatchEvent(new CustomEvent('orrery:start', { detail: { level: n } }));
    }
    function act(a) {
        const level = S.ctx ? S.ctx.level : 1;
        const prevTotal = S.ctx ? S.ctx.total : 0;
        closeScreen();
        if (a === 'menu') {
            window.orreryCarryScore = 0;
            if (window.openMenu) window.openMenu();        // the game stays frozen behind the menu until Play is pressed
            else location.reload();
            return;
        }
        if (a === 'next') {
            if (window.OrreryProgress) window.OrreryProgress.unlock(level + 1);
            window.orreryCarryScore = prevTotal;
        } else if (a === 'playagain') {
            window.orreryCarryScore = 0;
        } else if (a === 'restart') {
            if (level === 1) window.orreryCarryScore = 0;
        }
        unfreeze();                                      // unfreeze first, then reset
        go(a === 'next' ? level + 1 : (a === 'playagain' ? 1 : level));
    }

    function show(d) {
        S.ctx = d;
        const el = document.createElement('div');
        el.id = 'es-screen';
        el.className = d.win ? 'es-win' : 'es-lose';
        const isFinalWin = d.win && !d.hasNext;
        const eyebrow = 'LEVEL ' + d.level + (d.name ? '  -  ' + d.name : '');
        const sub = d.win
            ? (isFinalWin
                ? 'All five celestial chambers mastered! Total Score: ' + d.total.toLocaleString('en-US')
                : 'Goals complete! Proceed to Level ' + (d.level + 1) + ' or replay this chamber.')
            : (d.reason === 'time' ? 'The clock reached zero before the collectors were filled.'
                : 'Too much ore went into the wrong collectors and the gears seized.');
        const stars = d.win ? '<div class="es-stars">' + [1, 2, 3].map(i => '<span class="' + (i <= d.stars ? 'on' : '') + '">&#9733;</span>').join('') + '</div>' : '';
        const chips = (d.activeOres || ['Cu', 'Fe', 'Au']).map(k =>
            '<div class="es-chip" style="--c:' + COLS[k] + '"><i>' + NAMES[k].toUpperCase() + '</i><b>' + (d.counts[k] || 0) + '</b></div>').join('');
        const rows =
            (d.carry > 0 ? '<tr><td>Carried score</td><td class="pos">+' + d.carry + '</td></tr>' : '') +
            '<tr><td>Ore points</td><td class="pos">+' + d.orePts + '</td></tr>' +
            '<tr><td>Mistake penalty</td><td class="neg">-' + d.penalty + '</td></tr>' +
            (d.win ? '<tr><td>Time bonus (' + fmt(d.left) + ' left)</td><td class="pos">+' + d.bonus + '</td></tr>' : '') +
            '<tr><td>Mistakes</td><td>' + d.mistakes + (d.allowed ? ' / ' + d.allowed : '') + '</td></tr>' +
            '<tr><td>Time used</td><td>' + fmt(d.used) + (d.limit ? ' of ' + fmt(d.limit) : '') + '</td></tr>' +
            (isFinalWin ? '<tr><td>Total Orrery Time</td><td>' + fmt(d.campaignTime) + '</td></tr>' +
                '<tr><td>Total Orrery Mistakes</td><td>' + d.campaignMistakes + '</td></tr>' : '') +
            '<tr><td>Result</td><td>' + (isFinalWin ? 'ORRERY COMPLETED' : (d.win ? 'LEVEL CLEARED' : (d.reason === 'time' ? 'TIME UP' : 'OUT OF MISTAKES'))) + '</td></tr>';
        const tip = !d.win && TIPS[d.level] ? '<p class="es-tip">' + TIPS[d.level][d.reason === 'time' ? 'time' : 'mistakes'] + '</p>' : '';

        // Win (L1..L4): [NEXT LEVEL] (primary gold), [RETRY], [MENU]
        // Win (L5): "YOU COMPLETED THE ORRERY!" + [PLAY AGAIN], [MENU]
        // Lose: [RETRY], [MENU] only
        const primary = d.win ? (d.hasNext ? 'next' : 'playagain') : 'restart';
        const titleText = isFinalWin ? 'YOU COMPLETED THE ORRERY!' : (d.win ? 'LEVEL ' + d.level + ' COMPLETE' : 'GAME OVER');
        const titleStyle = isFinalWin ? ' style="font-size:clamp(22px,3.6vw,30px);letter-spacing:.08em"' : (d.win ? ' style="font-size:clamp(24px,4vw,34px);letter-spacing:.08em"' : '');
        const btnsHtml = d.win
            ? (d.hasNext
                ? '<button class="es-btn es-primary es-next-big" data-a="next">Next Level</button>' +
                  '<button class="es-btn" data-a="restart">Retry</button>' +
                  '<button class="es-btn" data-a="menu">Menu</button>'
                : '<button class="es-btn es-primary es-next-big" data-a="playagain">Play Again</button>' +
                  '<button class="es-btn" data-a="menu">Menu</button>')
            : '<button class="es-btn es-primary" data-a="restart">Retry</button>' +
              '<button class="es-btn" data-a="menu">Menu</button>';

        el.innerHTML =
            '<div class="es-card">' +
            '<div class="es-eyebrow">' + eyebrow + '</div>' +
            '<h2 class="es-title"' + titleStyle + '>' + titleText + '</h2>' +
            '<p class="es-sub">' + sub + '</p>' + stars +
            '<div class="es-score"><small>' + (isFinalWin ? 'TOTAL SCORE' : 'FINAL SCORE') + '</small><b id="es-num">0</b>' +
            (d.newBest ? '<span class="es-best">NEW BEST</span>' : (d.win && d.best ? '<small>BEST ' + d.best + '</small>' : '')) + '</div>' +
            '<div class="es-chips">' + chips + '</div>' +
            '<table class="es-rows">' + rows + '</table>' + tip +
            '<div class="es-btns">' + btnsHtml + '</div>' +
            '<div class="es-hint">ENTER = ' + (primary === 'next' ? 'NEXT LEVEL' : (primary === 'playagain' ? 'PLAY AGAIN' : 'RETRY')) + ' &nbsp; R = RETRY &nbsp; ESC = MENU</div>' +
            '</div>';
        document.body.appendChild(el);
        S.screen = el;
        const btnsShown = [...el.querySelectorAll('.es-btn')].map(b => b.textContent.trim());
        if (d.win) console.log('Level ' + d.level + ' won -> showing buttons:', btnsShown);
        el.addEventListener('click', e => {
            const b = e.target.closest('[data-a]');
            if (b && !b.disabled) act(b.dataset.a);
        });
        const num = el.querySelector('#es-num'), t0 = performance.now();
        (function tick(now) {
            if (S.screen !== el) return;
            const k = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - k, 3);
            num.textContent = Math.round(d.total * e).toLocaleString('en-US');
            if (k < 1) S.anim = nativeRAF(tick);
        })(t0);
        setTimeout(() => { const p = el.querySelector('.es-primary'); if (p) p.focus(); }, 60);
    }

    // ---------------------------------------------------------------- terminal state
    function terminal(win, reason) {
        if (S.screen) return;
        const d = gather(win, reason);
        if (window.difficulty && window.difficulty.state) window.difficulty.state.over = true;   // stop the level timer
        freeze();
        show(d);
    }
    function retire(n) {                               // switches off the old screen's buttons and key handlers, then removes it
        try { const x = document.createElement('i'); x.setAttribute('data-a', 'x'); n.appendChild(x); x.click(); } catch (e) { }
        if (n.parentNode) n.remove();
    }
    new MutationObserver(muts => {
        muts.forEach(m => m.addedNodes.forEach(n => {
            if (!n || n.nodeType !== 1) return;
            if (n.id === 'lv-complete') { retire(n); terminal(true); }
            else if (n.id === 'lv-fail') {
                const eb = n.querySelector('.lf-eyebrow');
                const timeUp = !!eb && /time/i.test(eb.textContent);
                retire(n); terminal(false, timeUp ? 'time' : 'mistakes');
            }
        }));
    }).observe(document.body, { childList: true });

    window.addEventListener('orrery:start', () => { S.startT = performance.now(); closeScreen(); unfreeze(); });

    // ---------------------------------------------------------------- keyboard (blocks game keys while a screen is open)
    window.addEventListener('keydown', e => {
        const el = S.screen;
        if (!el) return;
        e.stopImmediatePropagation();
        const k = e.key, btns = [...el.querySelectorAll('.es-btn:not([disabled])')];
        if (k === 'Enter' && !e.repeat) {
            e.preventDefault();
            const a = document.activeElement;
            const target = (a && a.tagName === 'BUTTON' && el.contains(a) && !a.disabled)
                ? a : el.querySelector('.es-primary');
            if (target) target.click();
        } else if ((k === 'r' || k === 'R') && !e.repeat) {
            const b = el.querySelector('[data-a="restart"]') || el.querySelector('[data-a="playagain"]');
            if (b) b.click();
        } else if (k === 'Escape' && !e.repeat) {
            e.preventDefault();
            const b = el.querySelector('[data-a="menu"]'); if (b) b.click();
        } else if ((k === 'n' || k === 'N') && !e.repeat) {
            const b = el.querySelector('[data-a="next"]:not([disabled])'); if (b) b.click();
        } else if (k.indexOf('Arrow') === 0) {
            const i = btns.indexOf(document.activeElement), fwd = k === 'ArrowDown' || k === 'ArrowRight';
            const n = i < 0 ? 0 : (i + (fwd ? 1 : -1) + btns.length) % btns.length;
            if (btns[n]) btns[n].focus();
            e.preventDefault();
        }
    }, true);
    window.addEventListener('keyup', e => { if (S.screen) e.stopImmediatePropagation(); }, true);

    // test hook: endscreens.demo('win') | ('time') | ('mistakes')
    window.endscreens = {
        demo(kind) { terminal(kind === 'win', kind === 'time' ? 'time' : 'mistakes'); },
        freeze, unfreeze, isFrozen: () => S.frozen
    };
})();