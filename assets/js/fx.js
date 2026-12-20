/* =========================================================
   大屏特效：烟花 / 鞭炮串 / 红纸屑 / 金色飘光
   全部画在一张全屏 canvas 上
   ========================================================= */
(function () {
  const FX = {};
  let cv, cx, W = 0, H = 0, raf = 0, last = 0;
  const parts = [];      // 粒子
  const rockets = [];
  let strings = [];      // 鞭炮串
  let fireworksOn = false, crackersOn = false, ambientOn = true, stringsVisible = false;
  let nextRocket = 0;

  const GOLDS = ["#fff3c9", "#ffe39a", "#ffd25e", "#f8cf63", "#ffb703"];
  const REDS = ["#ff3b30", "#ff5a4a", "#e0262a", "#ff7a59"];
  const PINKS = ["#ff9ec7", "#ffb4a2", "#ffd6e0"];
  const PALETTES = [GOLDS, REDS, [...GOLDS, ...REDS], PINKS.concat(GOLDS), ["#fff", "#ffe39a", "#ff9ec7"]];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];

  /* 画布区域：默认整个窗口。
     年会LED大屏模式下由 FX.frameFn 返回「中间屏」的位置（CSS 像素）和画布内部分辨率，
     让烟花只出现在中间屏，并且和 16:9 舞台一样做非等比拉伸（现场看起来是正圆）。 */
  let F = { left: 0, top: 0, w: 1, h: 1 };
  FX.frameFn = null;
  FX.resize = function () {
    if (!cv) return;
    const f = (FX.frameFn && FX.frameFn()) || { left: 0, top: 0, w: window.innerWidth, h: window.innerHeight, iw: window.innerWidth, ih: window.innerHeight };
    F = f;
    Object.assign(cv.style, { left: f.left + "px", top: f.top + "px", width: f.w + "px", height: f.h + "px" });
    W = cv.width = Math.max(1, Math.round(f.iw)); H = cv.height = Math.max(1, Math.round(f.ih));
    buildStrings();
  };
  FX.init = function (canvas) {
    cv = canvas; cx = cv.getContext("2d");
    window.addEventListener("resize", () => FX.resize()); FX.resize();
    last = performance.now(); raf = requestAnimationFrame(loop);
  };

  /* ---------- 烟花 ---------- */
  function launch(x, targetY, palette) {
    rockets.push({ x, y: H + 10, vx: rnd(-0.6, 0.6), vy: -rnd(13, 17) * (H / 1080), ty: targetY, pal: palette || pick(PALETTES) });
    if (window.SFX && Math.random() < 0.5) SFX.launch();
  }
  function explode(x, y, pal) {
    const n = 90 + ((Math.random() * 60) | 0);
    const kind = Math.random();
    const sp = rnd(4, 7) * (H / 1080);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05);
      let v = sp * (kind < 0.35 ? 1 : rnd(0.35, 1));           // 圆环 / 菊花
      if (kind > 0.85) v = sp * (0.6 + 0.4 * Math.abs(Math.sin(a * 2.5))); // 花瓣
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1.1, 1.9), age: 0, color: pick(pal), size: rnd(1.6, 3), drag: 0.985, g: 0.06, glow: true, twinkle: Math.random() < 0.3 });
    }
    // 中心闪光
    parts.push({ x, y, vx: 0, vy: 0, life: 0.25, age: 0, color: "#fff8e0", size: 60, drag: 1, g: 0, flash: true });
    if (window.SFX) SFX.boom(rnd(0.5, 0.9));
  }

  /* ---------- 鞭炮串 ---------- */
  function buildStrings() {
    const n = 22, sx = Math.max(10, W * 0.012);
    const mk = (x) => ({ x, top: H * 0.02, n, size: sx, burned: 0, timer: 0, pause: 0 });
    strings = [mk(W * 0.045), mk(W * 0.955)];
  }
  function drawCracker(x, y, s, tilt) {
    cx.save(); cx.translate(x, y); cx.rotate(tilt);
    const w = s * 0.9, h = s * 2.2;
    const g = cx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, "#8e0b10"); g.addColorStop(0.45, "#ff3b30"); g.addColorStop(1, "#9e1414");
    cx.fillStyle = g; cx.fillRect(-w / 2, -h / 2, w, h);
    cx.fillStyle = "#f8cf63"; cx.fillRect(-w / 2, -h / 2, w, h * 0.12); cx.fillRect(-w / 2, h / 2 - h * 0.12, w, h * 0.12);
    cx.restore();
  }
  function updateStrings(dt) {
    strings.forEach((s, si) => {
      const step = s.size * 1.35;
      const bottom = s.top + 40 + s.n * step;
      // 绳子
      cx.strokeStyle = "#c98d22"; cx.lineWidth = 2;
      cx.beginPath(); cx.moveTo(s.x, s.top); cx.lineTo(s.x, bottom - s.burned * step); cx.stroke();
      // 顶部装饰结
      cx.fillStyle = "#e0262a"; cx.beginPath(); cx.arc(s.x, s.top + 14, s.size * 0.9, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = "#ffe39a"; cx.font = `${s.size * 1.2}px "KaiTi", serif`; cx.textAlign = "center"; cx.textBaseline = "middle";
      cx.fillText("福", s.x, s.top + 15);
      const alive = s.n - s.burned;
      for (let i = 0; i < alive; i++) {
        const y = s.top + 40 + i * step;
        drawCracker(s.x - s.size * 0.75, y, s.size, -0.9);
        drawCracker(s.x + s.size * 0.75, y, s.size, 0.9);
      }
      if (!crackersOn) return;
      if (s.pause > 0) { s.pause -= dt; if (s.pause <= 0) { s.burned = 0; } return; }
      s.timer += dt;
      const rate = 0.075 + si * 0.01;
      while (s.timer > rate) {
        s.timer -= rate;
        const y = s.top + 40 + (s.n - s.burned - 1) * step;
        burst(s.x, y, s.size);
        s.burned++;
        if (s.burned >= s.n) { s.pause = 1.2; break; }
      }
      // 引线火花
      const fy = s.top + 40 + (s.n - s.burned) * step;
      for (let k = 0; k < 2; k++) parts.push({ x: s.x, y: fy, vx: rnd(-2, 2), vy: rnd(-3, 0.5), life: rnd(0.2, 0.45), age: 0, color: pick(GOLDS), size: rnd(1, 2), drag: 0.95, g: 0.1, glow: true });
    });
  }
  function burst(x, y, s) {
    if (window.SFX) SFX.crack(rnd(0.4, 0.8));
    parts.push({ x, y, vx: 0, vy: 0, life: 0.09, age: 0, color: "#fff6d0", size: s * 3.2, drag: 1, g: 0, flash: true });
    for (let i = 0; i < 10; i++) parts.push({ x, y, vx: rnd(-5, 5), vy: rnd(-5, 3), life: rnd(0.2, 0.5), age: 0, color: pick(GOLDS), size: rnd(1, 2.2), drag: 0.92, g: 0.12, glow: true });
    for (let i = 0; i < 6; i++) parts.push({ x, y, vx: rnd(-4, 4) + (x < W / 2 ? 1.5 : -1.5), vy: rnd(-5, -1), life: rnd(2.5, 4), age: 0, color: pick(REDS), size: rnd(4, 8), drag: 0.97, g: 0.05, paper: true, rot: rnd(0, 6), vr: rnd(-0.3, 0.3) });
    // 烟
    parts.push({ x, y, vx: rnd(-0.4, 0.4), vy: rnd(-0.8, -0.3), life: rnd(1, 1.6), age: 0, color: "rgba(255,240,220,", size: rnd(10, 18), drag: 0.99, g: -0.01, smoke: true });
  }

  /* ---------- 彩纸雨 ---------- */
  FX.confetti = function (count) {
    for (let i = 0; i < (count || 160); i++) {
      parts.push({ x: rnd(0, W), y: rnd(-H * 0.4, -10), vx: rnd(-1, 1), vy: rnd(1, 3), life: rnd(5, 8), age: 0, color: pick([...REDS, ...GOLDS]), size: rnd(6, 12), drag: 0.995, g: 0.02, paper: true, rot: rnd(0, 6), vr: rnd(-0.2, 0.2) });
    }
  };
  // x, y 是窗口坐标（getBoundingClientRect），换算成画布坐标
  FX.burstAt = function (x, y) { explode((x - F.left) * (W / F.w), (y - F.top) * (H / F.h), pick(PALETTES)); };

  /* ---------- 主循环 ---------- */
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    cx.globalCompositeOperation = "source-over";
    cx.clearRect(0, 0, W, H);

    // 环境金光
    if (ambientOn && Math.random() < 0.35) {
      parts.push({ x: rnd(0, W), y: H + 5, vx: rnd(-0.2, 0.2), vy: -rnd(0.4, 1.2), life: rnd(6, 10), age: 0, color: pick(GOLDS), size: rnd(1, 2.6), drag: 1, g: 0, glow: true, ambient: true, twinkle: true });
    }
    // 自动烟花
    if (fireworksOn && now > nextRocket) {
      const k = Math.random() < 0.25 ? 3 : 1;
      for (let i = 0; i < k; i++) launch(rnd(W * 0.12, W * 0.88), rnd(H * 0.12, H * 0.45));
      nextRocket = now + rnd(350, 900);
    }

    if (stringsVisible) updateStrings(dt);

    cx.globalCompositeOperation = "lighter";
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.x += r.vx; r.y += r.vy; r.vy += 0.18 * (H / 1080);
      parts.push({ x: r.x, y: r.y, vx: rnd(-0.3, 0.3), vy: rnd(0.5, 1.5), life: 0.5, age: 0, color: "#ffd27a", size: 1.6, drag: 0.96, g: 0.02, glow: true });
      if (r.vy >= -1 || r.y <= r.ty) { explode(r.x, r.y, r.pal); rockets.splice(i, 1); }
    }

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age >= p.life) { parts.splice(i, 1); continue; }
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.x += p.vx; p.y += p.vy;
      const a = 1 - p.age / p.life;
      if (p.flash) {
        const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        g.addColorStop(0, `rgba(255,248,220,${a})`); g.addColorStop(1, "rgba(255,200,80,0)");
        cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, p.size, 0, Math.PI * 2); cx.fill();
      } else if (p.paper) {
        cx.globalCompositeOperation = "source-over";
        p.rot += p.vr; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale(1, Math.abs(Math.sin(p.rot * 2)) + 0.2);
        cx.globalAlpha = Math.min(1, a * 2); cx.fillStyle = p.color; cx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        cx.restore(); cx.globalAlpha = 1; cx.globalCompositeOperation = "lighter";
      } else if (p.smoke) {
        cx.globalCompositeOperation = "source-over";
        cx.fillStyle = p.color + (a * 0.18).toFixed(3) + ")"; cx.beginPath(); cx.arc(p.x, p.y, p.size * (2 - a), 0, Math.PI * 2); cx.fill();
        cx.globalCompositeOperation = "lighter";
      } else {
        let alpha = p.ambient ? Math.min(1, p.age) * a * 0.7 : a;
        if (p.twinkle) alpha *= 0.55 + 0.45 * Math.sin(p.age * 18 + i);
        cx.globalAlpha = Math.max(0, alpha);
        cx.fillStyle = p.color;
        cx.beginPath(); cx.arc(p.x, p.y, p.size, 0, Math.PI * 2); cx.fill();
        if (p.glow && !p.ambient) { cx.globalAlpha = alpha * 0.25; cx.beginPath(); cx.arc(p.x, p.y, p.size * 3, 0, Math.PI * 2); cx.fill(); }
        cx.globalAlpha = 1;
      }
    }
    if (parts.length > 4000) parts.splice(0, parts.length - 4000);
    raf = requestAnimationFrame(loop);
  }

  FX.celebrate = function (on) {
    fireworksOn = on; crackersOn = on;
    canvasShowStrings(on);
    if (on) { nextRocket = 0; FX.confetti(220); }
  };
  function canvasShowStrings(on) { stringsVisible = on; strings.forEach((s) => { s.burned = 0; s.pause = 0; s.timer = 0; }); }
  FX.ambient = function (on) { ambientOn = on; };
  FX.salvo = function (n) { for (let i = 0; i < (n || 5); i++) setTimeout(() => launch(rnd(W * 0.15, W * 0.85), rnd(H * 0.12, H * 0.4)), i * 140); };
  window.FX = FX;
})();
