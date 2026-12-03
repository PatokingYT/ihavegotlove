/**
 * Ultra-Smooth 60/120fps Interactive Ambient Particle Engine + Cursor Sparkle Trail + Spring 3D Tilt Physics.
 * Adapts automatically to light (white) or dark backgrounds so particles always look crisp and alive.
 */

class ParticleEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.mode = "snow";
    this.intensity = 45;
    this.isLight = true;
    this.trailMode = "sparkles";
    this.particles = [];
    this.confetti = [];
    this.hearts3d = [];
    this.trails = [];
    this.mouseX = 0;
    this.lastTrailTime = 0;
    this.rafId = null;
    this.running = false;

    this.resize = this.resize.bind(this);
    this.tick = this.tick.bind(this);
    window.addEventListener("resize", this.resize);
    window.addEventListener("pointermove", (e) => {
      this.mouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 1.4;
      if (this.trailMode && this.trailMode !== "none") {
        const now = performance.now();
        if (now - this.lastTrailTime > 26) {
          this.lastTrailTime = now;
          this.spawnTrail(e.clientX, e.clientY);
        }
      }
    });
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  configure(mode = "snow", intensity = 45, { isLight = true, trailMode = "sparkles" } = {}) {
    this.mode = mode || "none";
    this.intensity = Math.max(0, Math.min(100, Number(intensity ?? 45)));
    this.isLight = Boolean(isLight);
    this.trailMode = trailMode || "none";
    this.rebuildParticles();
    if (!this.running) {
      this.running = true;
      this.tick();
    }
  }

  spawnTrail(x, y) {
    if (this.trails.length > 65) this.trails.shift();
    this.trails.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * 0.7,
      vy: 0.35 + Math.random() * 0.7,
      size: 2.6 + Math.random() * 3.2,
      life: 0,
      maxLife: 28 + Math.random() * 18,
      rot: Math.random() * Math.PI,
      kind: this.trailMode,
    });
  }

  rebuildParticles() {
    this.particles = [];
    if (this.mode === "none" || this.intensity === 0) return;
    const count = Math.floor((this.intensity / 100) * 85) + 12;
    for (let i = 0; i < count; i++) {
      this.particles.push(this.spawnParticle(true));
    }
  }

  spawnParticle(randomY = false) {
    const layer = Math.random() < 0.22 ? 2 : Math.random() < 0.58 ? 1 : 0;
    const baseSize = layer === 2 ? 4.4 : layer === 1 ? 2.6 : 1.5;
    return {
      layer,
      x: Math.random() * this.width,
      y: randomY ? Math.random() * this.height : this.mode === "hearts" ? this.height + 20 : -20,
      size: baseSize + Math.random() * 2.0,
      speedY: (layer + 1) * (0.3 + Math.random() * 0.4),
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.008 + Math.random() * 0.014,
      swayAmp: 0.35 + Math.random() * 0.6,
      alpha: layer === 2 ? 0.62 : layer === 1 ? 0.48 : 0.28,
      twinkle: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.03,
    };
  }

  burst(x = this.width / 2, y = this.height / 2, count = 48) {
    const palette = this.isLight
      ? ["#111111", "#e11d48", "#f472b6", "#d97706", "#a1a1aa", "#fb7185"]
      : ["#ffffff", "#f472b6", "#e8c07d", "#fda4af", "#d4d4d8", "#fde68a"];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.random() * 6.2;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.4,
        size: 3 + Math.random() * 4.5,
        color: palette[i % palette.length],
        alpha: 1,
        life: 0,
        maxLife: 52 + Math.random() * 40,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.22,
      });
    }
    if (!this.running) {
      this.running = true;
      this.tick();
    }
  }

  /**
   * 3D-shaded tumbling hearts burst (with specular gloss and depth scaling).
   */
  burstHearts3D(x = this.width / 2, y = this.height / 2, count = 28) {
    const hues = [
      ["#fb7185", "#be123c"],
      ["#f472b6", "#be185d"],
      ["#fda4af", "#e11d48"],
      ["#f9a8d4", "#db2777"],
      ["#fbbf24", "#d97706"],
    ];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.2 + Math.random() * 6.8;
      const [c1, c2] = hues[i % hues.length];
      this.hearts3d.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.6,
        size: 9 + Math.random() * 14,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: 0.08 + Math.random() * 0.14,
        tilt: (Math.random() - 0.5) * 0.6,
        c1,
        c2,
        life: 0,
        maxLife: 62 + Math.random() * 38,
      });
    }
    if (!this.running) {
      this.running = true;
      this.tick();
    }
  }

  drawStar(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(0, 0, s, 0);
    ctx.quadraticCurveTo(0, 0, 0, s);
    ctx.quadraticCurveTo(0, 0, -s, 0);
    ctx.quadraticCurveTo(0, 0, 0, -s);
    ctx.fill();
    ctx.restore();
  }

  drawHeart(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 10, size / 10);
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(0, 0, -5, 0, -5, 3);
    ctx.bezierCurveTo(-5, 6, 0, 8.5, 0, 10.5);
    ctx.bezierCurveTo(0, 8.5, 5, 6, 5, 3);
    ctx.bezierCurveTo(5, 0, 0, 0, 0, 3);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  tick() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Ambient particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.swayPhase += p.swaySpeed;
      p.twinkle += 0.04;
      p.rot += p.rotSpeed;

      const wind = this.mouseX * (p.layer + 0.5) * 0.52;
      p.x += Math.sin(p.swayPhase) * p.swayAmp + wind;

      if (this.mode === "hearts") {
        p.y -= p.speedY * 0.82;
        if (p.y < -25) this.particles[i] = this.spawnParticle(false);
      } else if (this.mode === "sparkles") {
        p.y -= p.speedY * 0.25;
        if (p.y < -15) p.y = this.height + 15;
      } else {
        p.y += p.speedY;
        if (p.y > this.height + 20) this.particles[i] = this.spawnParticle(false);
      }

      if (p.x < -20) p.x = this.width + 20;
      if (p.x > this.width + 20) p.x = -20;

      if (this.mode === "snow") {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = this.isLight
          ? `rgba(148, 163, 184, ${p.alpha * 0.55})`
          : `rgba(255, 255, 255, ${p.alpha})`;
        ctx.fill();
      } else if (this.mode === "sparkles") {
        const a = p.alpha * (0.4 + 0.6 * Math.abs(Math.sin(p.twinkle)));
        const col = this.isLight
          ? `rgba(180, 130, 70, ${a * 0.8})`
          : `rgba(255, 232, 180, ${a})`;
        this.drawStar(ctx, p.x, p.y, p.size * 1.4, col);
      } else if (this.mode === "hearts") {
        const col = this.isLight
          ? `rgba(225, 29, 72, ${p.alpha * 0.42})`
          : `rgba(244, 114, 182, ${p.alpha * 0.82})`;
        this.drawHeart(ctx, p.x, p.y, p.size * 2.0, col);
      } else if (this.mode === "petals") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.6, p.size * 0.85, 0, 0, Math.PI * 2);
        ctx.fillStyle = this.isLight
          ? `rgba(244, 114, 182, ${p.alpha * 0.55})`
          : `rgba(251, 207, 232, ${p.alpha * 0.82})`;
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Smooth cursor trail particles
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.life++;
      t.x += t.vx;
      t.y += t.vy;
      const a = Math.max(0, 1 - t.life / t.maxLife);

      if (t.kind === "hearts") {
        this.drawHeart(
          ctx,
          t.x,
          t.y,
          t.size * 1.7 * a,
          this.isLight ? `rgba(225, 29, 72, ${a * 0.65})` : `rgba(244, 114, 182, ${a * 0.85})`
        );
      } else if (t.kind === "snow") {
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.size * 0.7 * a, 0, Math.PI * 2);
        ctx.fillStyle = this.isLight
          ? `rgba(100, 116, 139, ${a * 0.5})`
          : `rgba(255, 255, 255, ${a * 0.85})`;
        ctx.fill();
      } else {
        this.drawStar(
          ctx,
          t.x,
          t.y,
          t.size * 1.5 * a,
          this.isLight ? `rgba(24, 24, 27, ${a * 0.5})` : `rgba(255, 255, 255, ${a * 0.88})`
        );
      }

      if (t.life >= t.maxLife) this.trails.splice(i, 1);
    }

    // 3. Confetti bursts
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life++;
      c.x += c.vx;
      c.y += c.vy;
      c.vy += 0.14;
      c.vx *= 0.985;
      c.rot += c.rotSpeed;
      c.alpha = Math.max(0, 1 - c.life / c.maxLife);

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = c.alpha;
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.65);
      ctx.restore();

      if (c.life >= c.maxLife) this.confetti.splice(i, 1);
    }

    // 4. 3D Shaded Tumbling Hearts Burst
    for (let i = this.hearts3d.length - 1; i >= 0; i--) {
      const h = this.hearts3d[i];
      h.life++;
      h.x += h.vx;
      h.y += h.vy;
      h.vy += 0.12;
      h.vx *= 0.988;
      h.spin += h.spinSpeed;
      const alpha = Math.max(0, 1 - Math.pow(h.life / h.maxLife, 1.4));
      const scaleX = Math.max(0.22, Math.abs(Math.cos(h.spin)));

      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.tilt);
      ctx.scale((h.size / 10) * scaleX, h.size / 10);
      ctx.globalAlpha = alpha;

      const grad = ctx.createRadialGradient(-2, 2, 0.5, 0, 5, 8);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.28, h.c1);
      grad.addColorStop(1, h.c2);

      ctx.beginPath();
      ctx.moveTo(0, 3);
      ctx.bezierCurveTo(0, 0, -5, 0, -5, 3);
      ctx.bezierCurveTo(-5, 6, 0, 8.5, 0, 10.5);
      ctx.bezierCurveTo(0, 8.5, 5, 6, 5, 3);
      ctx.bezierCurveTo(5, 0, 0, 0, 0, 3);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      if (h.life >= h.maxLife) this.hearts3d.splice(i, 1);
    }

    this.rafId = requestAnimationFrame(this.tick);
  }
}

let engineInstance = null;

export function getParticles() {
  if (!engineInstance) {
    const el = document.getElementById("ambient-canvas");
    engineInstance = new ParticleEngine(el);
  }
  return engineInstance;
}

/**
 * Attach silky spring-interpolated 3D cursor tilt + specular light sheen to any element
 * (inspired by the ultra-smooth glass card interaction in the reference video).
 */
export function attachSpringTilt(el, { maxTilt = 11, scale = 1.02, perspective = 1000 } = {}) {
  if (!el) return () => {};
  let targetX = 0;
  let targetY = 0;
  let curX = 0;
  let curY = 0;
  let hovering = false;
  let rafId = null;

  const animate = () => {
    curX += (targetX - curX) * 0.13;
    curY += (targetY - curY) * 0.13;
    const s = hovering ? scale : 1;
    el.style.transform = `perspective(${perspective}px) rotateX(${curX.toFixed(2)}deg) rotateY(${curY.toFixed(
      2
    )}deg) scale3d(${s}, ${s}, ${s})`;

    if (hovering || Math.abs(curX) > 0.04 || Math.abs(curY) > 0.04) {
      rafId = requestAnimationFrame(animate);
    } else {
      el.style.transform = "";
      rafId = null;
    }
  };

  const onMove = (e) => {
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    targetY = (px - 0.5) * maxTilt * 2;
    targetX = -(py - 0.5) * maxTilt * 2;
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    hovering = true;
    if (!rafId) rafId = requestAnimationFrame(animate);
  };

  const onLeave = () => {
    hovering = false;
    targetX = 0;
    targetY = 0;
    if (!rafId) rafId = requestAnimationFrame(animate);
  };

  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerleave", onLeave);

  return () => {
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerleave", onLeave);
    if (rafId) cancelAnimationFrame(rafId);
  };
}

/**
 * Smooth rotating typewriter effect (just like `~Coreline|` in the reference video).
 */
export function startTypewriter(el, phrases, { typeSpeed = 62, deleteSpeed = 36, pauseMs = 1750 } = {}) {
  const list = (phrases || []).map((s) => s.trim()).filter(Boolean);
  if (!el || list.length === 0) return () => {};

  let phraseIdx = 0;
  let charIdx = 0;
  let deleting = false;
  let timer = null;
  let stopped = false;

  const step = () => {
    if (stopped) return;
    const current = list[phraseIdx % list.length];
    if (!deleting) {
      charIdx++;
      el.textContent = current.slice(0, charIdx);
      if (charIdx >= current.length) {
        if (list.length === 1) return;
        deleting = true;
        timer = setTimeout(step, pauseMs);
      } else {
        timer = setTimeout(step, typeSpeed + Math.random() * 28);
      }
    } else {
      charIdx--;
      el.textContent = current.slice(0, charIdx);
      if (charIdx <= 0) {
        deleting = false;
        phraseIdx++;
        timer = setTimeout(step, 340);
      } else {
        timer = setTimeout(step, deleteSpeed);
      }
    }
  };

  el.textContent = "";
  timer = setTimeout(step, 260);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
