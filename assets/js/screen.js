/* =========================================================
   大屏 /screen 逻辑
   ========================================================= */
(function () {
  const CFG = window.APP_CONFIG || {};
  const { $, $$, esc } = U;
  const body = document.body;
  const BOARD_PHASES = ["display", "voting", "result", "ended"];
  const S = {
    phase: null, round: null, state: null, couplets: [], counts: {}, total: 0,
    boardSig: "", slotInit: false, slotDone: new Set(),
    spotIdx: -1, voteTimer: null, resultToken: 0, winRendered: false,
    opened: new Set(), stamps: {}, // 轮播：已开门的桌、各桌盖的印章（仅本机，本轮有效）
  };

  /* ---------- 舞台缩放 ----------
     两种显示模式（⋯ 菜单切换，记在本机）：
     · 年会大屏 3432×936（默认）：整块大屏等比放进窗口；两侧屏显示年会PPT主背景；
       1920×1080 的舞台非等比放进中间屏 1980×936（横 ×1.03125、纵 ×0.866667），LED 上看起来是正常 16:9
     · 普通16:9屏幕：笔记本 / 投影彩排用，舞台等比缩放 */
  const WALL_W = 3432, WALL_H = 936, MID_SX = 1980 / 1920, MID_SY = 936 / 1080;
  const isWall = () => body.classList.contains("wall");
  function fitStage() {
    const root = document.documentElement.style;
    let sx, sy;
    if (isWall()) {
      const w = Math.min(innerWidth / WALL_W, innerHeight / WALL_H);
      sx = w * MID_SX; sy = w * MID_SY;
      root.setProperty("--wall-w", (WALL_W * w).toFixed(1) + "px");
      root.setProperty("--wall-h", (WALL_H * w).toFixed(1) + "px");
    } else {
      sx = sy = Math.min(innerWidth / 1920, innerHeight / 1080);
    }
    root.setProperty("--sx", sx.toFixed(5));
    root.setProperty("--sy", sy.toFixed(5));
    root.setProperty("--s", Math.min(sx, sy).toFixed(5));
    if (window.FX && FX.resize) FX.resize();
  }
  function setDisplayMode(m) {
    body.classList.toggle("wall", m !== "single");
    U.store.set("dlbbk-display", m === "single" ? "single" : "wall");
    const sel = document.getElementById("dispMode"); if (sel) sel.value = m === "single" ? "single" : "wall";
    fitStage(); reportState();
  }
  // 年会大屏模式：烟花等特效只画在中间屏，并按 16:9 舞台的比例拉伸
  if (window.FX) FX.frameFn = () => {
    if (!isWall()) return null;
    const r = document.getElementById("stage").getBoundingClientRect();
    return { left: r.left, top: r.top, w: r.width, h: r.height, iw: r.width / MID_SX, ih: r.height / MID_SY };
  };
  window.addEventListener("resize", fitStage);
  document.addEventListener("fullscreenchange", () => setTimeout(fitStage, 50));
  setDisplayMode(U.store.get("dlbbk-display", "wall"));
  document.getElementById("dispMode").onchange = (e) => setDisplayMode(e.target.value);

  /* ---------- 鼠标静止自动隐藏控制台 ---------- */
  let idleT = 0;
  function wake() {
    body.classList.remove("idle");
    clearTimeout(idleT);
    idleT = setTimeout(() => { if ($("#ctrlMore").hidden && $("#modal").hidden && !$("#ctrl").matches(":hover")) body.classList.add("idle"); }, 3500);
  }
  ["mousemove", "mousedown", "keydown"].forEach((e) => window.addEventListener(e, wake));
  wake();

  $("#eventName").textContent = CFG.EVENT_NAME || "";
  if (API.mode === "demo") { body.classList.add("demo"); $("#conn").className = "conn demo"; $("#conn").title = "演示模式（未配置 Supabase）"; }

  /* ---------- 二维码 ---------- */
  const qrReady = (window.QR_STATIC && window.QR_STATIC.base === U.baseUrl()) ? Promise.resolve() : loadScriptChain([
    "../assets/vendor/qrcode.js",
    "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js",
    "https://unpkg.com/qrcode-generator@1.4.4/qrcode.js",
  ], () => typeof window.qrcode === "function").catch(() => null);
  function qrSVG(text) {
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" width="100%" height="100%" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fbf5e6"/><path d="${d}" fill="#2c0605"/></svg>`;
  }
  const playUrl = U.baseUrl() + "play/";
  const voteUrl = U.baseUrl() + "vote/";
  $("#playUrl").textContent = playUrl;
  if (API.mode === "demo") {
    $("#playUrl").innerHTML = `<b style="color:#ffe39a">⚠ 演示模式：手机扫码打不开</b><br>二维码指向的是这台电脑上的文件，手机无法访问。<br>正式部署（Supabase + 网站托管）后即可扫码。`;
  }
  const QS = window.QR_STATIC;
  const staticOk = QS && QS.base === U.baseUrl();
  if (staticOk) { $("#playQr").innerHTML = QS.play; $("#miniQrBox").innerHTML = QS.vote; }
  if (!staticOk) qrReady.then(() => {
    if (typeof window.qrcode !== "function") throw 0;
    $("#playQr").innerHTML = qrSVG(playUrl);
    $("#miniQrBox").innerHTML = qrSVG(voteUrl);
  }).catch(() => {
    $("#playQr").innerHTML = `<div style="display:grid;place-items:center;height:100%;font:700 28px/1.4 monospace;color:#7d0f12;word-break:break-all">${esc(playUrl)}</div>`;
  });

  /* ---------- 页眉 ---------- */
  const HDR_SHEEP = {
    setup: ["14", "01"], submit: ["14", "01"], display: ["07", "06"],
    voting: ["19", "18"], result: ["04", "13"], ended: ["04", "13"],
  };
  function setHeader(st) {
    const p = U.PHASE[st.phase] || U.PHASE.setup;
    $("#phaseZh").textContent = p.zh; $("#phaseJa").textContent = p.ja;
    const sh = HDR_SHEEP[st.phase] || HDR_SHEEP.setup;
    $("#hdrSheepL").src = `../assets/img/sheep-${sh[0]}.webp`;
    $("#hdrSheepR").src = `../assets/img/sheep-${sh[1]}.webp`;
    $("#hdrSheepR").classList.toggle("flip", st.phase === "voting");
    $$("#phaseBtns button").forEach((b) => b.classList.toggle("on", b.dataset.phase === st.phase));
    $("#tCount").textContent = st.table_count;
    $("#subTotal").textContent = st.table_count;
  }

  /* ---------- 征集：桌位 ---------- */
  function renderSlots() {
    const n = S.state.table_count;
    const done = new Set(S.couplets.map((c) => c.table_no));
    const wrap = $("#slots");
    if (wrap.children.length !== n) {
      wrap.innerHTML = "";
      for (let t = 1; t <= n; t++) {
        const el = document.createElement("div");
        el.className = "slot hidden-content"; el.dataset.t = t;
        el.innerHTML = `<div class="gate-holder">${U.gateHTML({ table_no: t, hengpi: `${t}号桌`, shang: "", xia: "" })}<div class="stamp">已提交<small>投稿済</small></div><button class="slot-ja" data-t="${t}">✎ 编辑日语</button></div>
          <div class="label">${t}号桌<small>${U.tblJa(t)}</small></div>`;
        wrap.appendChild(el);
        U.observeFit(el.querySelector(".gate"));
      }
      // 每个桌位占 2 个半格：最后一行不满时（如 9 桌 = 5 + 4）可以居中
      const cols = n <= 4 ? n : Math.ceil(n / 2), rest = n % cols;
      wrap.style.gridTemplateColumns = `repeat(${cols * 2}, 1fr)`;
      $$(".slot", wrap).forEach((s, i) => {
        s.style.height = n <= 4 ? "600px" : "345px";
        s.style.gridColumn = rest && i === n - rest ? `${cols - rest + 1} / span 2` : "span 2";
      });
    }
    let fresh = 0;
    $$(".slot", wrap).forEach((el) => {
      const t = Number(el.dataset.t), isDone = done.has(t);
      if (isDone && !el.classList.contains("done")) {
        el.classList.add("done");
        if (S.slotInit && !S.slotDone.has(t)) {
          fresh++;
          setTimeout(() => { const r = el.getBoundingClientRect(); FX.burstAt(r.left + r.width / 2, r.top + r.height * 0.35); }, 300);
        }
      } else if (!isDone) el.classList.remove("done");
      // 已提交的桌：可马上人工编辑日语（已有译文时显示 ✓）
      const c = S.couplets.find((x) => x.table_no === t);
      const has = !!(c && (c.ja_hengpi || c.ja_shang || c.ja_xia));
      const jb = el.querySelector(".slot-ja");
      jb.classList.toggle("has", has);
      jb.textContent = has ? "✓ 日语已编辑" : "✎ 编辑日语";
    });
    S.slotDone = done; S.slotInit = true;
    if (fresh) SFX.ding();
    $("#subCount").textContent = done.size;
  }

  $("#slots").addEventListener("click", (e) => {
    const b = e.target.closest(".slot-ja"); if (!b) return;
    const c = S.couplets.find((x) => x.table_no === Number(b.dataset.t));
    if (c) editTranslation(c);
  });

  /* ---------- 大门看板 ---------- */
  function boardLayout(n) {
    const gap = n >= 9 ? 12 : n >= 7 ? 16 : n >= 5 ? 24 : 40;
    const colW = Math.min(n <= 3 ? 360 : 320, (1840 - gap * (n - 1)) / Math.max(1, n));
    const b = $("#board");
    b.style.setProperty("--gap", gap + "px");
    b.style.setProperty("--col-w", colW + "px");
    return colW;
  }
  function renderBoard(reveal) {
    const list = S.couplets;
    const sig = list.map((c) => [c.table_no, c.hengpi, c.shang, c.xia, c.ja_hengpi, c.ja_shang, c.ja_xia].join("|")).join("#");
    if (sig === S.boardSig && !reveal) return;
    S.boardSig = sig;
    const board = $("#board");
    if (!list.length) {
      board.innerHTML = `<div class="no-votes">还没有作品<small>まだ作品がありません</small></div>`;
      return;
    }
    const colW = boardLayout(list.length);
    board.innerHTML = list.map((c, i) => `
      <div class="col${reveal ? " reveal" : ""}" data-i="${i}" data-t="${c.table_no}" style="--d:${(i * 0.35).toFixed(2)}s">
        <div class="col-tag">${c.table_no}号桌<small>${U.tblJa(c.table_no)}</small></div>
        <div class="col-gate">${U.gateHTML(c)}</div>
        <div class="washi col-washi">${U.washiHTML(c)}</div>
        <div class="col-bar"><span class="crown">👑</span><div class="bar-track"></div><div class="bar-fill"></div><div class="bar-num">0</div></div>
      </div>`).join("");
    const maxFs = Math.max(14, Math.min(26, colW / 9.5));
    $$(".col", board).forEach((col) => {
      U.observeFit(col.querySelector(".gate"));
      const w = col.querySelector(".col-washi");
      U.observeFit(w, () => U.fitBlock(w.querySelector(".washi-text"), maxFs, 10));
      col.addEventListener("click", () => openSpot(Number(col.dataset.i)));
    });
    if (reveal) {
      SFX.gong(0.7);
      list.forEach((_, i) => setTimeout(() => SFX.pop(), 300 + i * 350));
      setTimeout(() => $$(".col.reveal").forEach((c) => c.classList.remove("reveal")), list.length * 350 + 3200);
    }
    updateBars(S.counts, false);
  }

  /* ---------- 票数柱 ---------- */
  function updateBars(counts, animate) {
    const vals = S.couplets.map((c) => counts[c.table_no] || 0);
    const max = Math.max(1, ...vals);
    const top = Math.max(0, ...vals);
    let total = 0;
    $$("#board .col").forEach((col) => {
      const t = Number(col.dataset.t), v = counts[t] || 0, old = S.counts[t] || 0;
      total += v;
      const ratio = v / max;
      col.querySelector(".bar-fill").style.height = `calc((100% - 46px) * ${ratio.toFixed(3)})`;
      col.querySelector(".bar-num").style.bottom = `calc((100% - 46px) * ${ratio.toFixed(3)} + 6px)`;
      col.querySelector(".bar-num").textContent = v;
      col.querySelector(".crown").style.bottom = `calc((100% - 46px) * ${ratio.toFixed(3)} + 18px)`;
      col.classList.toggle("lead", top > 0 && v === top);
      if (animate && v > old) {
        const p = document.createElement("div"); p.className = "plus1"; p.textContent = "+" + (v - old);
        p.style.bottom = `calc((100% - 46px) * ${ratio.toFixed(3)} + 50px)`;
        col.querySelector(".col-bar").appendChild(p); setTimeout(() => p.remove(), 1000);
      }
    });
    if (animate && total > S.total) { const now = Date.now(); if (!S._popAt || now - S._popAt > 250) { S._popAt = now; SFX.pop(); } }
    S.counts = { ...counts }; S.total = total;
    $("#voteTotal b").textContent = total;
  }
  async function pollVotes() {
    try { updateBars(await API.getVoteCounts(), true); } catch (e) { console.warn(e); }
  }
  function startVotes() { if (S.voteTimer) return; pollVotes(); S.voteTimer = setInterval(pollVotes, 1000); }
  function stopVotes() { clearInterval(S.voteTimer); S.voteTimer = null; }

  /* ---------- 浮层 ---------- */
  function openOverlay(html) { const ov = $("#overlay"); ov.hidden = false; $("#ovStage").innerHTML = html; }
  function closeOverlay() { clearAiTimers(); $("#overlay").hidden = true; $("#ovStage").innerHTML = ""; $("#ovStage").classList.remove("closed", "opening", "ai-done"); S.spotIdx = -1; S.winRendered = false; body.classList.remove("spot-open"); reportState(); }

  /* 聚焦某一桌 */
  function openSpot(i) {
    if (S.phase === "result" || S.phase === "ended") return;
    const list = S.couplets; if (!list.length) return;
    i = (i + list.length) % list.length; S.spotIdx = i;
    const c = list[i];
    S.spotSig = JSON.stringify(c);
    body.classList.add("spot-open"); // 放大时隐藏底部控制台，避免挡住「编辑日语」等按钮
    const v = S.counts[c.table_no] || 0;
    // 展示阶段：第一次放大时门是关着的，按空格 / 点门 / 「开门」按钮开门
    const closed = S.phase === "display" && !S.opened.has(c.table_no);
    openOverlay(`
      <div class="spot">
        <div class="spot-gate"><div class="col-tag">${c.table_no}号桌<small>${U.tblJa(c.table_no)}</small></div>${U.gateHTML(c)}</div>
        <div class="washi spot-washi">
          <div class="spot-zh">${esc(c.hengpi)}<small>${esc(c.shang)}<br>${esc(c.xia)}</small></div>
          ${U.washiHTML(c)}
        </div>
        <div class="open-hint">按 <kbd>空格键</kbd> 开门<small>スペースキーで開門</small></div>
        <div class="ai-chat"><div class="ai-head"><span class="ai-dot"></span>AI羊 · 智能解析<small>AIヒツジ</small></div><div class="ai-lines"></div></div>
      </div>
      <div class="stamps">${(S.stamps[c.table_no] || []).map((m) => stampHTML(m)).join("")}</div>
      ${S.phase === "voting" ? `<div class="spot-votes">${v}<small>票 / 票数</small></div>` : ""}
      <button class="spot-nav prev" data-act="prev">‹</button>
      <button class="spot-nav next" data-act="next">›</button>
      <div class="spot-tools">
        <button data-act="open" class="open-btn">🚪 开门</button>
        <button data-act="ja" class="ja-btn">🈂 查看日语意译</button>
        <span class="stamp-btns">${STAMPS.map((m, k) => `<button data-stamp="${m.ch}" title="${m.ja}（键盘 ${k + 1}）">${m.ch}</button>`).join("")}<button data-act="unstamp" title="撤销最后一个印章 / 最後のはんこを取り消す">↺</button></span>
        <button data-act="edit">✎ 编辑日语</button>
        ${CFG.AUTO_TRANSLATE && API.mode !== "demo" ? `<button data-act="tr">🈂 自动意译</button>` : ""}
        <button data-act="del">🗑 删除此作品</button>
        <button data-act="close">✕ 关闭 (Esc)</button>
      </div>`);
    clearAiTimers();
    $("#ovStage").classList.remove("opening", "ai-done");
    $("#ovStage").classList.toggle("closed", closed);
    // 门后的 AI 羊、扫描光束与取景框
    const doors = $("#ovStage .spot-gate .doors"), gb = $("#ovStage .spot-gate .gate-body");
    if (doors) doors.insertAdjacentHTML("beforeend", AI_SHEEP_SVG);
    if (gb) gb.insertAdjacentHTML("beforeend", `<div class="scan-frame"></div><div class="scan-beam"></div>`);
    U.observeFit($("#ovStage .gate"));
    const w = $("#ovStage .spot-washi .washi-text");
    if (w) requestAnimationFrame(() => U.fitBlock(w, 40, 18));
    SFX.pop(); reportState();
  }
  $("#overlay").addEventListener("click", async (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (S.spotIdx < 0) return;
    const sb = e.target.closest("[data-stamp]");
    if (sb) return addStamp(sb.dataset.stamp);
    if (!act && $("#ovStage").classList.contains("closed") && e.target.closest(".spot-gate")) return openDoor();
    if (!act) { if (e.target.id === "overlay" || e.target.classList.contains("spot")) closeOverlay(); return; }
    const c = S.couplets[S.spotIdx];
    if (act === "open") return openDoor();
    if (act === "ja") return finishAi();
    if (act === "unstamp") return removeStamp();
    if (act === "prev") openSpot(S.spotIdx - 1);
    else if (act === "next") openSpot(S.spotIdx + 1);
    else if (act === "close") closeOverlay();
    else if (act === "edit") editTranslation(c);
    else if (act === "tr") translateOne(c, true);
    else if (act === "del") {
      const ok = await ask({ title: `删除${c.table_no}号桌作品？`, body: "该桌作品与其得票都会被删除，该桌可以重新提交。", ok: "确认删除" });
      if (ok) admin((pin) => API.admin.deleteCouplet(pin, c.table_no)).then((r) => { if (r !== undefined) { closeOverlay(); refresh(); } });
    }
  });

  /* 轮播作品：从第 1 桌开始放大，之后用 ‹ › 按钮或键盘 ←/→ 手动翻页 */
  function startCarousel(i) {
    if (!BOARD_PHASES.slice(0, 2).includes(S.phase)) return notify("展示或投票阶段才能轮播", true);
    if (!S.couplets.length) return notify("本轮还没有提交的作品，无法轮播", true);
    $("#ctrlMore").hidden = true;
    openSpot(i != null ? i : S.spotIdx < 0 ? 0 : S.spotIdx);
  }
  $("#btnCarousel").onclick = () => startCarousel();

  /* ================= 主持人操作台（另一个窗口）远程控制 =================
     操作台通过 LINK 发来命令；大屏执行后回报自己的状态（放大的是哪一桌、门开到哪一步等）。
     操作台在线时，大屏上的操作按钮全部隐藏，LED 画面更干净。 */
  let opTimer = 0;
  const opLinked = () => body.classList.contains("op-linked");
  // 提示：操作台在线时发到操作台，否则在大屏上显示
  function notify(msg, err) { if (opLinked()) LINK.send("notice", { msg, err: !!err }); else U.toast(esc(msg), err); }
  function spotStage() {
    const st = $("#ovStage");
    return st.classList.contains("closed") ? "closed" : st.classList.contains("ai-done") ? "ai-done" : st.classList.contains("opening") ? "opening" : "open";
  }
  function reportState() {
    if (!window.LINK) return;
    const c = S.spotIdx >= 0 && $("#ovStage .spot") ? S.couplets[S.spotIdx] : null;
    LINK.send("state", {
      phase: S.phase, mode: isWall() ? "wall" : "single", muted: SFX.muted,
      spot: c ? { table: c.table_no, stage: spotStage(), stamps: (S.stamps[c.table_no] || []).map((m) => m.ch) } : null,
    });
  }
  function spotIndexOf(table) { return S.couplets.findIndex((c) => c.table_no === table); }
  if (window.LINK) LINK.on((m) => {
    if (m.type === "hello") {
      body.classList.add("op-linked"); clearTimeout(opTimer);
      opTimer = setTimeout(() => body.classList.remove("op-linked"), 5000);
      reportState(); return;
    }
    if (m.type !== "cmd") return;
    SFX.unlock();
    const has = S.spotIdx >= 0 && !!$("#ovStage .spot");
    switch (m.cmd) {
      case "carousel": startCarousel(0); break;
      case "spot": { const i = spotIndexOf(m.table); if (i >= 0) startCarousel(i); break; }
      case "next": if (has) openSpot(S.spotIdx + 1); else startCarousel(0); break;
      case "prev": if (has) openSpot(S.spotIdx - 1); else startCarousel(S.couplets.length - 1); break;
      case "space": if (has) { if (spotStage() === "closed") openDoor(); else finishAi(); } break;
      // 一键推进（翻页笔 PageDown）：开始轮播 → 开门 → 显示日语意译 → 下一桌
      case "step":
        if (!has) startCarousel(0);
        else if (spotStage() === "closed") openDoor();
        else if (spotStage() === "opening") finishAi();
        else openSpot(S.spotIdx + 1);
        break;
      case "stamp": if (has) { if (spotStage() === "closed") notify("请先开门再盖印章", true); else addStamp(m.ch); } break;
      case "unstamp": if (has) removeStamp(); break;
      case "close": if (has) closeOverlay(); break;
      case "mode": setDisplayMode(m.mode); break;
      case "mute": if (SFX.muted !== !!m.on) { SFX.toggle(); syncMute(); } break;
    }
    reportState();
  });

  /* 开门：门扇打开 → AI 羊登场 → 光束扫描、对联展开 → AI 羊打字解说 → 和纸飘入 */
  const AI_SHEEP_SVG = `<svg class="ai-sheep" viewBox="0 0 200 240" aria-hidden="true">
    <line x1="100" y1="34" x2="100" y2="10" stroke="#9fb4c8" stroke-width="4"/><circle class="ai-ant" cx="100" cy="9" r="8" fill="#5ef0ff"/>
    <g fill="#fffaf0" stroke="#e6dccb" stroke-width="2">
      <circle cx="62" cy="62" r="24"/><circle cx="88" cy="46" r="26"/><circle cx="114" cy="46" r="26"/><circle cx="140" cy="62" r="24"/>
      <ellipse cx="100" cy="206" rx="78" ry="44"/><circle cx="40" cy="190" r="24"/><circle cx="160" cy="190" r="24"/>
    </g>
    <g fill="none" stroke="#b07a3a" stroke-width="9" stroke-linecap="round"><path d="M46 92 q-24 -6 -22 18 q2 18 20 12"/><path d="M154 92 q24 -6 22 18 q-2 18 -20 12"/></g>
    <ellipse cx="30" cy="124" rx="16" ry="9" fill="#f6c4c0" transform="rotate(-20 30 124)"/><ellipse cx="170" cy="124" rx="16" ry="9" fill="#f6c4c0" transform="rotate(20 170 124)"/>
    <ellipse cx="100" cy="124" rx="56" ry="54" fill="#fde7d3"/>
    <rect x="50" y="98" width="100" height="34" rx="17" fill="#0b1b3d" stroke="#5ef0ff" stroke-width="3"/>
    <rect class="ai-eye" x="62" y="110" width="24" height="10" rx="5" fill="#5ef0ff"/>
    <path d="M86 152 q14 12 28 0" fill="none" stroke="#a0524a" stroke-width="4" stroke-linecap="round"/>
    <circle cx="70" cy="150" r="7" fill="#f8b4b0" opacity=".7"/><circle cx="130" cy="150" r="7" fill="#f8b4b0" opacity=".7"/>
    <rect x="70" y="186" width="60" height="34" rx="8" fill="#0b1b3d" stroke="#5ef0ff" stroke-width="2.5"/>
    <text x="100" y="210" text-anchor="middle" font-size="20" font-weight="800" fill="#5ef0ff" font-family="Arial, sans-serif">AI</text>
  </svg>`;
  const AI_COMMENTS = [
    ["检测到满满的团队精神！", "チームワーク反応を検出しました！"],
    ["喜气指数：MAX！", "おめでた指数：MAX！"],
    ["这份创意，AI 也自愧不如！", "このセンス、AIにはマネできません！"],
    ["羊年好运 加载完成 100%", "羊年の幸運、ロード完了 100%"],
    ["警告：欢乐浓度过高！", "警告：笑いのレベルが高すぎます！"],
    ["才望子能量 充电完成！", "サイボウズ・パワー充填完了！"],
    ["建议立即收藏这副对联！", "この対聯、保存をおすすめします！"],
    ["文采飞扬，AI 羊为你点赞！", "AIヒツジもいいね！を押しました！"],
    ["灵感浓度超标，已自动备份！", "ひらめき濃度オーバー、自動バックアップ済み！"],
    ["本 AI 读完后，咩～地笑了出来", "読んだAIヒツジ、思わず「メェ〜」と笑いました"],
    ["已加入 AI 羊的私人收藏夹 ★", "AIヒツジのお気に入りに追加しました ★"],
    ["检测到加薪的气息……", "昇給の気配を検出しました……"],
    ["春节气氛 +999！", "お正月ムード +999！"],
    ["这一桌的默契，满格信号！", "このテーブルの息の合い方、電波フル！"],
    ["推荐指数：五颗星 ★★★★★", "おすすめ度：★★★★★"],
    ["正在申请把它贴到公司大门上…", "会社の玄関に貼る申請を送信中…"],
    ["AI 羊的电路板都被感动了！", "AIヒツジの回路が感動しています！"],
    ["吉祥话浓度：超出测量范围！", "縁起の良さ：測定範囲を超えました！"],
    ["团队合作值 已达上限！", "チームワーク値、上限に到達！"],
    ["检测到才华，正在疯狂鼓掌 👏", "才能を検出、ただいま全力で拍手中 👏"],
    ["此对联已通过 AI 羊的笑容测试 ✓", "AIヒツジの笑顔テストに合格しました ✓"],
    ["新年好运 正在下载… 下载完成！", "新年の幸運をダウンロード中… 完了！"],
    ["建议作为明年年会的标语！", "来年の年会スローガンにおすすめです！"],
    ["羊气冲天，好运连连！", "羊パワー全開、幸運が止まりません！"],
  ];
  // 每桌的一句话：本轮内不重复（打乱顺序依次分配；同一桌再次开门时保持同一句）。刷新页面后也能记住
  function commentFor(table) {
    const K = "dlbbk-ai-comments";
    let d = U.store.get(K, null);
    if (!d || d.round !== S.round) d = { round: S.round, map: {} };
    if (d.map[table] == null) {
      const used = new Set(Object.values(d.map));
      let pool = AI_COMMENTS.map((_, i) => i).filter((i) => !used.has(i));
      if (!pool.length) pool = AI_COMMENTS.map((_, i) => i); // 桌数多于句子数时才会重复
      d.map[table] = pool[Math.floor(Math.random() * pool.length)];
      U.store.set(K, d);
    }
    return AI_COMMENTS[d.map[table]] || AI_COMMENTS[0];
  }
  function clearAiTimers() { (S.aiTimers || []).forEach(clearTimeout); S.aiTimers = []; }
  function later(ms, fn) { (S.aiTimers = S.aiTimers || []).push(setTimeout(fn, ms)); }
  // 在 AI 对话框里逐字打出一行（中文 + 日文）
  function aiType(zh, ja, cls) {
    const box = $("#ovStage .ai-lines"); if (!box) return;
    box.querySelectorAll(".typing").forEach((x) => x.classList.remove("typing"));
    const line = document.createElement("div");
    line.className = "ai-line typing" + (cls ? " " + cls : "");
    line.innerHTML = `<span class="zh"></span><small class="ja"></small>`;
    box.appendChild(line);
    const zs = Array.from(zh), js = Array.from(ja || "");
    let i = 0;
    const step = () => {
      if (!line.isConnected) return;
      if (i < zs.length) line.firstChild.textContent += zs[i];
      if (i < js.length) line.lastChild.textContent += js[i];
      if (i % 2 === 0) SFX.tick();
      i++;
      if (i < Math.max(zs.length, js.length)) later(32, step);
    };
    step();
  }
  function openDoor() {
    const st = $("#ovStage");
    if (S.spotIdx < 0 || !st.classList.contains("closed")) return;
    const c = S.couplets[S.spotIdx]; if (!c) return;
    S.opened.add(c.table_no);
    clearAiTimers();
    st.classList.remove("closed"); st.classList.add("opening");
    SFX.drum(1); later(220, () => SFX.drum(0.8));
    later(500, () => SFX.boot());
    later(700, () => aiType(`AI 羊启动… 开始扫描 ${c.table_no}号桌 的作品`, `${U.tblJa(c.table_no)}の作品をスキャン中…`));
    later(650, () => SFX.scan(3)); reportState();
    const a = U.len(c.shang), b = U.len(c.xia), h = U.len(c.hengpi);
    later(3700, () => {
      SFX.beep(); SFX.gong(0.7);
      aiType(`上联 ${a}字 · 下联 ${b}字 → ${a === b ? "✓ 字数完全对称" : "字数不同，个性十足！"}`,
             a === b ? "字数ぴったり一致 ✓" : "字数が違う…個性的！", a === b ? "ok" : "warn");
      const g = $("#ovStage .spot-gate .doors");
      if (g) {
        const r = g.getBoundingClientRect();
        FX.burstAt(r.left + r.width / 2, r.top + r.height * 0.3);
        later(250, () => FX.burstAt(r.left + r.width * 0.2, r.top + r.height * 0.15));
        later(450, () => FX.burstAt(r.left + r.width * 0.8, r.top + r.height * 0.15));
      }
    });
    later(4700, () => aiType(`横批 ${h}字 ✓ 解析完成！`, "解析完了！", "ok"));
    const cm = commentFor(c.table_no);
    later(5600, () => { SFX.beep(); aiType(cm[0], cm[1], "hot"); });
    // 解说结束后不自动切换：主持人按空格或「和訳へ」按钮再显示和纸
    later(7000, () => { const ls = $("#ovStage .ai-lines"); if (ls) ls.insertAdjacentHTML("beforeend", `<div class="ai-next">▶ 按 空格键 查看日语意译<small>スペースキーで和訳へ</small></div>`); });
  }
  // 结束 AI 解说：对话框收起，和纸（日语意译）飘入（空格键 / 「查看日语意译」按钮）
  function finishAi() {
    const st = $("#ovStage");
    if (!st.classList.contains("opening") || st.classList.contains("ai-done")) return;
    clearAiTimers();
    st.classList.add("ai-done"); reportState();
  }

  /* 主持人印章 */
  const STAMPS = [
    { ch: "妙", ja: "妙（お見事）" },
    { ch: "绝", ja: "絶（絶品）" },
    { ch: "笑", ja: "笑（面白い）" },
    { ch: "赞", ja: "賛（最高）" },
  ];
  function stampHTML(m, fresh) {
    return `<div class="seal${fresh ? " new" : ""}" style="left:${m.x}px;top:${m.y}px;--r:${m.r}deg">${esc(m.ch)}</div>`;
  }
  function addStamp(ch) {
    if (S.spotIdx < 0 || $("#ovStage").classList.contains("closed")) return;
    const c = S.couplets[S.spotIdx]; if (!c) return;
    const list = (S.stamps[c.table_no] = S.stamps[c.table_no] || []);
    // 印章盖在门和和纸的边角，尽量不挡住对联文字（依次使用下列位置，稍微随机偏移）
    const SLOTS = [[905, 235], [1640, 245], [930, 865], [1500, 880], [1270, 170], [1215, 900], [250, 240], [830, 990]];
    const [bx, by] = SLOTS[list.length % SLOTS.length];
    const m = { ch, x: Math.round(bx + Math.random() * 40 - 20), y: Math.round(by + Math.random() * 40 - 20), r: Math.round(Math.random() * 36 - 18) };
    list.push(m);
    const box = $("#ovStage .stamps");
    if (box) box.insertAdjacentHTML("beforeend", stampHTML(m, true));
    setTimeout(() => {
      SFX.drum(0.9); SFX.crack(0.5);
      const sp = $("#ovStage .spot"); if (sp) { sp.classList.remove("shake"); void sp.offsetWidth; sp.classList.add("shake"); }
    }, 230); reportState();
  }
  function removeStamp() {
    const c = S.couplets[S.spotIdx]; if (!c) return;
    const list = S.stamps[c.table_no] || [];
    if (!list.length) return;
    list.pop();
    const last = $("#ovStage .stamps .seal:last-child"); if (last) last.remove(); reportState();
  }

  /* ---------- 揭晓 ---------- */
  function ranking(counts) {
    return S.couplets.map((c) => ({ c, v: counts[c.table_no] || 0 })).sort((a, b) => b.v - a.v || a.c.table_no - b.c.table_no);
  }
  async function showResult(animated) {
    const token = ++S.resultToken;
    let counts = S.counts;
    try { counts = await API.getVoteCounts(); } catch (e) {}
    if (token !== S.resultToken) return;
    updateBars(counts, false);
    const ranked = ranking(counts);
    const top = ranked.length ? ranked[0].v : 0;
    const winners = top > 0 ? ranked.filter((r) => r.v === top) : [];

    if (animated) {
      openOverlay(`<div class="countdown"><div><div class="cd-title gold-shimmer">结果揭晓</div><div class="cd-sub">結果発表</div></div></div>`);
      SFX.roll(3.4);
      await U.sleep(1300);
      for (const n of [3, 2, 1]) {
        if (token !== S.resultToken) return;
        $("#ovStage").innerHTML = `<div class="countdown"><div class="cd-num">${n}</div></div>`;
        SFX.drum(1);
        await U.sleep(1000);
      }
      if (token !== S.resultToken) return;
    }
    renderWin(winners, ranked, animated);
    if (S.phase === "ended") finishCelebration(ranked);
  }
  function renderWin(winners, ranked, animated) {
    S.winRendered = true;
    if (!winners.length) {
      openOverlay(`<div class="no-votes">本轮还没有投票<small>投票がありませんでした</small></div>`);
      return;
    }
    const n = winners.length;
    const gh = n === 1 ? 680 : n === 2 ? 580 : 480;
    const gw = Math.round(gh * (n === 1 ? 0.66 : 0.6));
    const tables = winners.map((w) => `${w.c.table_no}号桌`).join(" · ");
    openOverlay(`
      ${animated ? `<div class="flash"></div>` : ""}
      <div class="win">
        <div class="rays"></div>
        <div class="win-banner">
          <div class="t gold-shimmer">${n > 1 ? "并列冠军" : "冠军"} · ${tables}</div>
          <div class="s">${n > 1 ? "同率優勝" : "優勝"} ${winners.map((w) => U.tblJa(w.c.table_no)).join("・")} — ${winners[0].v} 票</div>
        </div>
        <div class="win-gates" style="--wg-h:${gh}px;--wg-w:${gw}px">
          ${winners.map((w, i) => `
            <div class="win-item" style="animation-delay:${0.2 + i * 0.25}s">
              <div class="win-gate">${U.gateHTML(w.c, { winner: true, fu: true })}</div>
              <div class="win-meta">${w.c.table_no}号桌 <small>${U.tblJa(w.c.table_no)}</small> 🏆 ${w.v} 票</div>
              ${n === 1 ? `<div class="washi win-washi">${U.washiHTML(w.c)}</div>` : ""}
            </div>`).join("")}
        </div>
        <div class="win-sheep l"><img class="bob" src="../assets/img/sheep-04.webp" alt=""></div>
        ${n === 1 ? `<div class="win-sheep r" style="right:70px"><img class="bob" style="height:300px;animation-delay:-.8s" src="../assets/img/sheep-13.webp" alt=""></div>`
                 : `<div class="win-sheep r"><img class="bob" style="animation-delay:-.8s" src="../assets/img/sheep-05.webp" alt=""></div>`}
      </div>`);
    $$("#ovStage .gate").forEach((g) => U.observeFit(g));
    const ww = $("#ovStage .win-washi .washi-text");
    if (ww) setTimeout(() => U.fitBlock(ww, 28, 14), 50);
    if (S.phase === "result") {
      FX.celebrate(true); FX.salvo(6);
      if (animated) { SFX.gong(1); setTimeout(() => SFX.fanfare(), 300); }
    }
  }
  function finishCelebration(ranked) {
    FX.celebrate(false);
    const ov = $("#ovStage .win");
    if (!ov || ov.querySelector(".ranking")) return;
    ov.insertAdjacentHTML("beforeend", `
      <div class="ranking">${ranked.map((r, i) => `<div class="${i === 0 && r.v > 0 ? "first" : ""}">${r.c.table_no}号桌<b>${r.v}</b></div>`).join("")}</div>`);
    ov.classList.add("done");
    const banner = ov.querySelector(".win-banner .s");
    if (banner) banner.insertAdjacentHTML("afterend", `<div class="s" style="margin-top:14px;font-size:26px;opacity:.85">谢谢大家的参与！ ご参加ありがとうございました！</div>`);
  }

  /* ---------- 状态同步 ---------- */
  function onSnap(snap) {
    const st = snap.state, prev = S.phase;
    if (S.round !== null && st.round !== S.round) {
      S.slotDone = new Set(); S.slotInit = false; S.boardSig = ""; S.counts = {}; S.total = 0;
      S.opened = new Set(); S.stamps = {};
      $("#slots").innerHTML = ""; closeOverlay(); FX.celebrate(false); S.resultToken++;
    }
    S.round = st.round; S.state = st; S.couplets = snap.couplets;
    const phaseChanged = st.phase !== prev;
    S.phase = st.phase;
    body.className = body.className.replace(/\bphase-\w+/g, "").trim() + " phase-" + st.phase;
    setHeader(st);
    if (API.mode !== "demo") $("#conn").className = "conn ok";

    if (phaseChanged) {
      if (prev === "result" || prev === "ended") { if (!["result", "ended"].includes(st.phase)) { closeOverlay(); FX.celebrate(false); S.resultToken++; } }
      if (st.phase !== "voting") stopVotes();
      if (!BOARD_PHASES.includes(st.phase) && S.spotIdx >= 0) closeOverlay();
    }
    if (st.phase === "submit") renderSlots();
    if (BOARD_PHASES.includes(st.phase)) {
      const reveal = phaseChanged && prev !== null && !BOARD_PHASES.includes(prev) && st.phase === "display";
      renderBoard(reveal);
    }
    if (st.phase === "voting") startVotes();
    if (phaseChanged && st.phase === "result") showResult(prev === "voting" || prev === "display");
    if (phaseChanged && st.phase === "ended") {
      if (S.winRendered) finishCelebration(ranking(S.counts));
      else showResult(false);
    }
    if (st.phase === "display" && phaseChanged && prev === "submit" && CFG.AUTO_TRANSLATE && API.mode !== "demo") translateAll(true);
    if (S.spotIdx >= 0 && $("#ovStage .spot")) {
      // 聚焦中的作品有更新（例如日语意译刚生成）时，重新渲染
      const c = S.couplets[S.spotIdx];
      const sig = c ? JSON.stringify(c) : "";
      if (!c) closeOverlay();
      else if (S.spotSig && sig !== S.spotSig) openSpot(S.spotIdx);
    }
  }
  const refresh = API.watch(onSnap, 2000);
  window.addEventListener("offline", () => $("#conn").className = "conn bad");
  window.addEventListener("online", () => { refresh(); });

  /* ---------- 主持人权限 ---------- */
  async function getPin() {
    if (API.mode === "demo") return "2027";
    let pin = U.store.get("dlbbk-pin", null);
    if (pin) return pin;
    const v = await ask({ title: "主持人密码", body: "请输入 Supabase 建表脚本里设置的主持人 PIN。", fields: [{ name: "pin", label: "PIN", type: "password" }], ok: "确定" });
    if (!v || !v.pin) return null;
    const ok = await API.admin.check(v.pin).catch(() => false);
    if (!ok) { U.toast("密码不正确", true); return null; }
    U.store.set("dlbbk-pin", v.pin);
    return v.pin;
  }
  async function admin(fn) {
    const pin = await getPin(); if (!pin) return undefined;
    try { const r = await fn(pin); return r === undefined ? null : r; }
    catch (e) {
      if (e.code === "BAD_PIN") { U.store.set("dlbbk-pin", null); localStorage.removeItem("dlbbk-pin"); U.toast("主持人密码失效，请重新输入", true); }
      else U.toast(U.errMsg(e), true);
      return undefined;
    }
  }

  /* ---------- 控制台按钮 ---------- */
  $("#phaseBtns").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-phase]"); if (!b) return;
    SFX.unlock();
    const p = b.dataset.phase;
    if (p === S.phase) return;
    if (p === "result" && !S.couplets.length) return U.toast("还没有作品可以揭晓", true);
    if (p === "submit" && S.phase && BOARD_PHASES.includes(S.phase)) {
      const ok = await ask({ title: "回到征集阶段？", body: "已提交的作品会保留，各桌可以继续修改。", ok: "回到征集" });
      if (!ok) return;
    }
    await admin((pin) => API.admin.setPhase(pin, p));
    refresh();
  });
  const changeTables = (d) => admin((pin) => API.admin.setTableCount(pin, (S.state ? S.state.table_count : 9) + d)).then(refresh);
  $("#tMinus").onclick = () => changeTables(-1);
  $("#tPlus").onclick = () => changeTables(+1);
  const muteBtn = $("#btnMute");
  const syncMute = () => (muteBtn.textContent = SFX.muted ? "🔇" : "🔊");
  muteBtn.onclick = () => { SFX.toggle(); syncMute(); reportState(); }; syncMute();
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
  $("#btnFull").onclick = toggleFull;
  $("#btnMore").onclick = () => { $("#ctrlMore").hidden = !$("#ctrlMore").hidden; };
  $("#btnNewRound").onclick = async () => {
    const ok = await ask({ title: "开始新一轮？", body: "大屏回到开场画面，旧作品和票数保留在数据库中，但不再显示。", ok: "开始新一轮" });
    if (ok) { await admin((pin) => API.admin.newRound(pin)); refresh(); }
  };
  $("#btnLogout").onclick = () => { localStorage.removeItem("dlbbk-pin"); U.toast("已退出主持人"); };
  if (!(CFG.AUTO_TRANSLATE && API.mode !== "demo")) $("#btnTranslateAll").style.display = "none";
  $("#btnTranslateAll").onclick = () => translateAll(false);
  if (API.demo) {
    $("#dAddOne").onclick = () => { const t = API.demo.addOneCouplet(); if (!t) U.toast(S.phase === "submit" ? "所有桌都已提交" : "演示：已全部提交"); };
    $("#dFill").onclick = () => API.demo.seedCouplets();
    $("#dVotes").onclick = () => API.demo.addVotes(10);
    $("#dReset").onclick = async () => { if (await ask({ title: "清空演示数据？", ok: "清空" })) { API.demo.reset(); location.reload(); } };
  }

  window.addEventListener("keydown", (e) => {
    if (!$("#modal").hidden || (e.target && e.target.matches && e.target.matches("input,textarea"))) return;
    if (e.key === "f" || e.key === "F") toggleFull();
    else if (e.key === "m" || e.key === "M") { SFX.toggle(); syncMute(); }
    else if (e.key === " " && S.spotIdx >= 0) { e.preventDefault(); if ($("#ovStage").classList.contains("closed")) openDoor(); else finishAi(); }
    else if (/^[1-4]$/.test(e.key) && S.spotIdx >= 0) addStamp(STAMPS[Number(e.key) - 1].ch);
    else if (e.key === "Backspace" && S.spotIdx >= 0) { e.preventDefault(); removeStamp(); }
    else if (e.key === "Escape" && S.spotIdx >= 0) closeOverlay();
    else if (e.key === "ArrowRight" && S.spotIdx >= 0) openSpot(S.spotIdx + 1);
    else if (e.key === "ArrowLeft" && S.spotIdx >= 0) openSpot(S.spotIdx - 1);
  });

  /* ---------- 日语意译 ---------- */
  async function editTranslation(c) {
    const v = await ask({
      title: `${c.table_no}号桌 · 日语意译`,
      body: `<span style="font-family:var(--font-kai);font-size:20px">【${esc(c.hengpi)}】${esc(c.shang)} ／ ${esc(c.xia)}</span>`,
      fields: [
        { name: "ja_hengpi", label: "横批（和訳）", value: c.ja_hengpi || "" },
        { name: "ja_shang", label: "上联（和訳）", value: c.ja_shang || "" },
        { name: "ja_xia", label: "下联（和訳）", value: c.ja_xia || "" },
      ], ok: "保存",
    });
    if (!v) return;
    await admin((pin) => API.admin.setTranslation(pin, c.table_no, v));
    refresh();
  }
  async function translateOne(c, verbose) {
    const pin = await getPin(); if (!pin) return;
    try {
      if (verbose) U.toast(`${c.table_no}号桌翻译中…`);
      const t = await API.translate(pin, c);
      if (t) { await API.admin.setTranslation(pin, c.table_no, t); if (verbose) U.toast("翻译完成 ✓"); }
    } catch (e) { U.toast(`${c.table_no}号桌自动翻译失败，可手动编辑`, true); }
  }
  async function translateAll(onlyMissing) {
    const todo = S.couplets.filter((c) => !onlyMissing || !(c.ja_shang && c.ja_xia));
    if (!todo.length) return U.toast("没有需要翻译的作品");
    U.toast(`正在意译 ${todo.length} 桌作品…`);
    await Promise.all(todo.map((c) => translateOne(c, false)));
    refresh();
  }

  /* ---------- 弹窗 ---------- */
  function ask({ title, body: text, fields, ok, cancel }) {
    return new Promise((resolve) => {
      const m = $("#modal"), box = $("#modalBox");
      box.innerHTML = `<h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ""}
        ${(fields || []).map((f) => `<label>${esc(f.label)}</label><input name="${f.name}" type="${f.type || "text"}" value="${esc(f.value || "")}" autocomplete="off">`).join("")}
        <div class="row"><button class="btn" data-a="no">${esc(cancel || "取消")}</button><button class="btn primary" data-a="ok">${esc(ok || "确定")}</button></div>`;
      m.hidden = false; wake();
      const first = box.querySelector("input"); if (first) setTimeout(() => first.focus(), 30);
      const done = (val) => { m.hidden = true; m.onclick = null; box.onkeydown = null; resolve(val); };
      m.onclick = (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (e.target === m || a === "no") done(null);
        else if (a === "ok") {
          if (!fields) return done(true);
          const out = {}; fields.forEach((f) => (out[f.name] = box.querySelector(`[name="${f.name}"]`).value.trim())); done(out);
        }
      };
      box.onkeydown = (e) => { if (e.key === "Enter") box.querySelector('[data-a="ok"]').click(); if (e.key === "Escape") done(null); };
    });
  }

  FX.init($("#fx"));
})();
