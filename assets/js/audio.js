/* =========================================================
   音效：全部用 WebAudio 实时合成，无需音频文件
   ========================================================= */
(function () {
  let ctx = null, master = null, noiseBuf = null;
  let muted = (window.U && U.store.get("dlbbk-muted", false)) || false;

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  ["pointerdown", "keydown"].forEach((ev) => window.addEventListener(ev, ensure, { passive: true }));

  function noise(t, dur, { freq = 2000, q = 0.8, type = "bandpass", gain = 0.6, attack = 0.002 } = {}) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t, Math.random() * 1.2); src.stop(t + dur + 0.05);
  }
  function tone(t, freq, dur, { type = "sine", gain = 0.3, attack = 0.005, slideTo = null } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }

  const SFX = {
    get muted() { return muted; },
    toggle() {
      muted = !muted; U.store.set("dlbbk-muted", muted);
      if (ensure()) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
      return muted;
    },
    unlock: ensure,
    /* 鞭炮单响 */
    crack(vol = 1) {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      noise(t, 0.05 + Math.random() * 0.05, { freq: 1500 + Math.random() * 2500, q: 0.7, gain: 0.55 * vol });
      noise(t, 0.12, { freq: 180, type: "lowpass", q: 0.5, gain: 0.35 * vol });
    },
    /* 烟花：升空哨音 + 爆炸 */
    launch() {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      tone(t, 500 + Math.random() * 300, 0.9, { type: "sine", gain: 0.04, slideTo: 1800 + Math.random() * 600 });
    },
    boom(vol = 1) {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      noise(t, 1.4, { freq: 120, type: "lowpass", q: 0.3, gain: 0.9 * vol, attack: 0.004 });
      noise(t, 0.6, { freq: 900, q: 0.4, gain: 0.25 * vol });
      for (let i = 0; i < 10; i++) noise(t + 0.25 + Math.random() * 0.8, 0.03, { freq: 3000 + Math.random() * 3000, gain: 0.08 * vol });
    },
    /* 叮——新作品到达 */
    ding() {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      [1318.5, 1975.5, 2637].forEach((f, i) => tone(t + i * 0.07, f, 1.1, { gain: 0.12 / (i + 1) }));
    },
    /* 投票“咚” */
    pop() {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      tone(t, 660, 0.18, { type: "triangle", gain: 0.12, slideTo: 990 });
    },
    /* 锣 */
    gong(vol = 1) {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      [110, 165.5, 221, 293, 392].forEach((f, i) => tone(t, f, 3.2 - i * 0.3, { type: i ? "sine" : "triangle", gain: (0.32 / (i + 1)) * vol, attack: 0.01 }));
      noise(t, 0.4, { freq: 600, q: 0.6, gain: 0.25 * vol });
    },
    /* 鼓点（倒计时） */
    drum(vol = 1) {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      tone(t, 150, 0.35, { type: "sine", gain: 0.7 * vol, slideTo: 55 });
      noise(t, 0.08, { freq: 1200, q: 0.5, gain: 0.2 * vol });
    },
    /* 滚鼓 */
    roll(seconds) {
      if (!ensure() || muted) return; const t0 = ctx.currentTime; const n = Math.floor(seconds * 18);
      for (let i = 0; i < n; i++) {
        const p = i / n;
        noise(t0 + i / 18, 0.07, { freq: 260 + p * 200, type: "lowpass", q: 0.6, gain: 0.12 + p * 0.45 });
      }
    },
    /* AI 启动音（上行电子音） */
    boot() {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      [523.3, 784, 1046.5, 1568].forEach((f, i) => tone(t + i * 0.08, f, 0.22, { type: "square", gain: 0.035 }));
      tone(t + 0.34, 2093, 0.5, { gain: 0.06 });
    },
    /* AI 扫描音（持续的电子扫频） */
    scan(seconds = 3) {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      const n = Math.floor(seconds / 0.25);
      for (let i = 0; i < n; i++) tone(t + i * 0.25, 900 + (i % 2) * 300, 0.2, { type: "sine", gain: 0.035, slideTo: 1500 + (i % 2) * 300 });
      tone(t, 220, seconds, { type: "sawtooth", gain: 0.012, slideTo: 440 });
    },
    /* 打字声 */
    tick() {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      noise(t, 0.025, { freq: 3500 + Math.random() * 1500, q: 1.2, gain: 0.08 });
    },
    /* 解析完成“哔哔” */
    beep() {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      tone(t, 1760, 0.09, { type: "square", gain: 0.05 }); tone(t + 0.12, 2349, 0.16, { type: "square", gain: 0.05 });
    },
    /* 胜利号角（喜庆五声音阶） */
    fanfare() {
      if (!ensure() || muted) return; const t = ctx.currentTime;
      const notes = [523.3, 587.3, 659.3, 784, 880, 1046.5, 880, 1046.5];
      notes.forEach((f, i) => { tone(t + i * 0.11, f, 0.5, { type: "square", gain: 0.05 }); tone(t + i * 0.11, f * 2, 0.4, { gain: 0.04 }); });
      tone(t + 0.95, 1046.5, 1.6, { type: "sawtooth", gain: 0.05 });
      tone(t + 0.95, 1318.5, 1.6, { type: "square", gain: 0.035 });
    },
  };
  window.SFX = SFX;
})();
