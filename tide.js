const TIDE = { EBB: 'EBB', FLOOD: 'FLOOD' };

class TideSystem {
    constructor({ interval = 12, strength = 70, transition = 1.2, jitter = 0, surgeInterval = 0, surgeDuration = 4, surgeMult = 2 } = {}) {
        this.interval = interval;
        this.strength = strength;
        this.transition = transition;
        this.jitter = jitter;
        this.surgeInterval = surgeInterval;
        this.surgeDuration = surgeDuration;
        this.surgeMult = surgeMult;
        this.currentInterval = interval;
        this.reset();
    }
    _nextInterval() {
        if (!this.jitter) return this.interval;
        return Math.max(1.8, +(this.interval + (Math.random() * 2 - 1) * this.jitter).toFixed(2));
    }
    reset() {
        this.state = TIDE.EBB;
        this.currentInterval = this._nextInterval();
        this.timer = this.currentInterval;
        this.dir = 1;
        this.flash = 0;
        this.surgeTimer = this.surgeInterval || 0;
        this.surgeActive = false;
        this.surgeRemaining = 0;
    }
    switchState() {
        this.state = this.state === TIDE.EBB ? TIDE.FLOOD : TIDE.EBB;
        this.currentInterval = this._nextInterval();
        this.timer = this.currentInterval;
        this.flash = 1;
    }
    update(dt) {
        this.timer -= dt;
        if (this.timer <= 0) this.switchState();
        if (this.surgeInterval > 0) {
            if (this.surgeActive) {
                this.surgeRemaining -= dt;
                if (this.surgeRemaining <= 0) {
                    this.surgeActive = false;
                    this.surgeTimer = this.surgeInterval;
                }
            } else {
                this.surgeTimer -= dt;
                if (this.surgeTimer <= 0) {
                    this.surgeActive = true;
                    this.surgeRemaining = this.surgeDuration || 4;
                    this.flash = 1;
                }
            }
        } else {
            this.surgeActive = false;
        }
        const target = this.state === TIDE.EBB ? 1 : -1;
        const step = (2 / this.transition) * dt;
        this.dir += Math.max(-step, Math.min(step, target - this.dir));
        this.flash = Math.max(0, this.flash - dt / 1.2);
    }
    applyTo(p, cx = 640, cy = 360, dt = 0.016) {
        const pos = p.position || p;
        const vel = p.velocity || p;
        const dx = pos.x - cx, dy = pos.y - cy;
        const r = Math.hypot(dx, dy) || 1;
        const mult = this.surgeActive ? (this.surgeMult || 2) : 1;
        const a = this.strength * mult * this.dir * dt;
        vel.vx += (-dy / r) * a;
        vel.vy += (dx / r) * a;
    }
    draw(ctx) {
        const ebb = this.state === TIDE.EBB;
        const col = ebb ? '#4fc3f7' : '#ffb74d';
        const w = 190, h = 60, x = 112, y = 120;
        ctx.clearRect(0, 0, 400, 400);
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(10,12,30,0.85)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = 'bold 20px serif';
        ctx.fillText('TIDE: ' + this.state, 12, 26);
        ctx.font = '11px monospace';
        ctx.fillText(ebb ? 'current: clockwise' : 'current: counter-clockwise', 12, 42);
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(12, 48, w - 24, 5);
        ctx.fillStyle = col;
        ctx.fillRect(12, 48, (w - 24) * Math.min(1, this.timer / this.interval), 5);
        if (this.flash > 0) {
            ctx.globalAlpha = this.flash;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(w / 2, h / 2, (1 - this.flash) * 150 + 10, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}

// Self-running HUD on its own canvas (no changes to your draw code)
window.tide = new TideSystem({ interval: 12 });
const hud = document.createElement('canvas');
hud.width = 400; hud.height = 400;
hud.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:50;';
document.body.appendChild(hud);
const hctx = hud.getContext('2d');
let last = performance.now();
(function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!(window.isOrreryPaused && window.isOrreryPaused())) {
        window.tide.update(dt);
    }
    window.tide.draw(hctx);
    requestAnimationFrame(loop);
})(last);

window.addEventListener('keydown', e => {
    if (window.isOrreryPaused && window.isOrreryPaused()) return;
    if (e.key === 't' || e.key === 'T') window.tide.switchState();
    if (e.key === 'r' || e.key === 'R') window.tide.reset();
});