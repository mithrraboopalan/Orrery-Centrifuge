// Retrograde planetary arms: each arm has its own speed, reversal interval,
// smooth slow-down -> stop -> reverse, and a direction indicator HUD.
class RetrogradeArm {
    constructor({ name, baseSpeed = 0.6, interval = 10, retrograde = true, startDir = 1, accel = null }) {
        this.name = name;
        this.baseSpeed = baseSpeed;        // rad/s at full speed
        this.interval = interval;          // seconds between reversals
        this.retrograde = retrograde;      // false = this arm never reverses
        this.dir = startDir;               // +1 prograde, -1 retrograde
        this.accel = accel || baseSpeed / 1.5; // reversal takes about 3 seconds
        this.omega = baseSpeed * startDir; // current angular velocity
        this.timer = interval;
        this.angle = 0;
        this.flash = 0;
    }

    // Call once per frame. Returns the angle change to apply to the arm.
    step(dt) {
        if (this.retrograde) {
            this.timer -= dt;
            if (this.timer <= 0) {
                this.dir *= -1;
                this.timer += this.interval;
                this.flash = 1;
            }
        }
        const target = this.baseSpeed * this.dir;
        const maxStep = this.accel * dt;
        this.omega += Math.max(-maxStep, Math.min(maxStep, target - this.omega));
        this.angle += this.omega * dt;
        this.flash = Math.max(0, this.flash - dt);
        return this.omega * dt;
    }

    get status() {
        const ratio = this.omega / this.baseSpeed;
        if (Math.abs(ratio) < 0.08) return 'STOPPED';
        if (ratio * this.dir < 0.95) return 'TURNING';
        return this.dir > 0 ? 'PROGRADE' : 'RETROGRADE';
    }
}

class RetrogradeSystem {
    constructor(configs) {
        this.arms = configs.map(c => new RetrogradeArm(c));
    }
    step(i, dt) { return this.arms[i].step(dt); }
    omega(i) { return this.arms[i].omega; }
    angle(i) { return this.arms[i].angle; }
    forceReverse() {
        this.arms.forEach(a => { a.dir *= -1; a.timer = a.interval; a.flash = 1; });
    }

    drawHud(ctx, x, y) {
        const rowH = 26, w = 235, h = 30 + this.arms.length * rowH;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(10,12,30,0.85)';
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d4af37';
        ctx.font = 'bold 12px serif';
        ctx.fillText('PLANETARY ARMS', 12, 18);

        this.arms.forEach((a, i) => {
            const ry = 30 + i * rowH + rowH / 2;
            const st = a.status;
            const col = st === 'RETROGRADE' ? '#ffb74d' : st === 'PROGRADE' ? '#81c784'
                : st === 'STOPPED' ? '#e57373' : '#fff176';
            this._arrow(ctx, 22, ry, 8, a, col);
            ctx.fillStyle = '#e8dcb5';
            ctx.font = '11px monospace';
            ctx.fillText(a.name, 38, ry + 4);
            ctx.fillStyle = col;
            ctx.fillText(st, 100, ry + 4);
            // speed bar
            const bw = 40, ratio = Math.min(1, Math.abs(a.omega) / a.baseSpeed);
            ctx.fillStyle = 'rgba(255,255,255,0.15)';
            ctx.fillRect(185, ry - 3, bw, 6);
            ctx.fillStyle = col;
            ctx.fillRect(185, ry - 3, bw * ratio, 6);
            if (a.flash > 0) {
                ctx.globalAlpha = a.flash;
                ctx.strokeStyle = col;
                ctx.lineWidth = 2;
                ctx.strokeRect(4, ry - 12, w - 8, 24);
                ctx.globalAlpha = 1;
            }
        });
        ctx.restore();
    }

    // Rotating circular arrow that spins in the arm's real direction
    _arrow(ctx, cx, cy, r, a, col) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 2;
        if (Math.abs(a.omega) < a.baseSpeed * 0.08) {
            ctx.fillRect(cx - 4, cy - 4, 8, 8);
            ctx.restore();
            return;
        }
        const s = a.omega >= 0 ? 1 : -1;
        const a0 = a.angle, a1 = a0 + s * 1.5 * Math.PI;
        ctx.beginPath();
        ctx.arc(cx, cy, r, a0, a1, s < 0);
        ctx.stroke();
        const ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1);
        const tx = -Math.sin(a1) * s, ty = Math.cos(a1) * s;
        const nx = Math.cos(a1), ny = Math.sin(a1);
        ctx.beginPath();
        ctx.moveTo(ex + tx * 5, ey + ty * 5);
        ctx.lineTo(ex + nx * 4, ey + ny * 4);
        ctx.lineTo(ex - nx * 4, ey - ny * 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
}

// ---- Settings: edit these to tune each arm ----
window.retro = new RetrogradeSystem([
    { name: 'AURELIA', baseSpeed: 0.60, interval: 9, retrograde: true, startDir: 1 },
    { name: 'BRONTE', baseSpeed: 0.45, interval: 13, retrograde: true, startDir: -1 },
    { name: 'CHRONOS', baseSpeed: 0.75, interval: 7, retrograde: false, startDir: 1 }
]);

// Self-running HUD overlay (no change to your draw code)
(function () {
    const hud = document.createElement('canvas');
    hud.width = 400; hud.height = 400;
    hud.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:51;';
    document.body.appendChild(hud);
    const hctx = hud.getContext('2d');
    (function loop() {
        hctx.clearRect(0, 0, 400, 400);
        window.retro.drawHud(hctx, 112, 190);
        requestAnimationFrame(loop);
    })();
})();

// Debug key: G reverses all arms immediately
window.addEventListener('keydown', e => {
    if (e.key === 'g' || e.key === 'G') window.retro.forceReverse();
});