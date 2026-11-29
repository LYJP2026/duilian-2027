/* =========================================================
   公共工具：脚本加载 / 大门渲染 / 字号自适应 / 提示
   ========================================================= */
(function () {
  /* 按顺序尝试加载脚本，直到 test() 为真 */
  window.loadScriptChain = function (urls, test) {
    return new Promise((resolve, reject) => {
      let i = 0;
      const next = () => {
        if (test && test()) return resolve();
        if (i >= urls.length) return reject(new Error("SCRIPT_LOAD_FAILED"));
        const s = document.createElement("script");
        s.src = urls[i++];
        s.onload = () => (test && !test() ? next() : resolve());
        s.onerror = next;
        document.head.appendChild(s);
      };
      next();
    });
  };

  const U = {};
  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  U.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  U.clean = (t) => String(t || "").replace(/[\s\u3000]/g, "");
  // 上联/下联用：保留词间空格（多个空格合并为一个，去掉首尾，全角空格视为空格）
  U.norm = (t) => String(t || "").replace(/[\s\u3000]+/g, " ").trim();
  U.len = (t) => Array.from(U.clean(t)).length;
  U.chars = (t) => Array.from(U.clean(t));
  U.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // 日语桌号：テーブル①（1〜20 用圆圈数字）
  U.tblJa = (n) => { n = +n; return "テーブル" + (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : n); };

  U.baseUrl = function () {
    const cfg = (window.APP_CONFIG || {}).PUBLIC_BASE_URL;
    if (cfg) return cfg.replace(/\/+$/, "") + "/";
    return new URL("../", location.href).href;
  };

  U.voterId = function () {
    const K = "dlbbk-voter";
    let v = null;
    try { v = localStorage.getItem(K); } catch (e) {}
    if (!v) {
      v = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
      try { localStorage.setItem(K, v); } catch (e) {}
    }
    return v;
  };

  U.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  let toastWrap = null;
  U.toast = function (msg, isErr, ms) {
    if (!toastWrap) { toastWrap = document.createElement("div"); toastWrap.className = "toast-wrap"; document.body.appendChild(toastWrap); }
    const t = document.createElement("div");
    t.className = "toast" + (isErr ? " err" : "");
    t.innerHTML = msg;
    toastWrap.appendChild(t);
    setTimeout(() => { t.style.transition = "opacity .4s"; t.style.opacity = "0"; setTimeout(() => t.remove(), 400); }, ms || 2600);
  };

  U.ERR = {
    NOT_SUBMIT_PHASE: "现在不是提交时间 / 投稿受付時間外です",
    NOT_VOTING_PHASE: "现在不是投票时间 / 投票時間外です",
    BAD_TABLE: "桌号无效 / テーブル番号が無効です",
    BAD_HENGPI: "横批必须是 4 个字 / 横批は4文字",
    BAD_SHANG: "上联需要 5–15 字 / 上聯は5〜15文字",
    BAD_XIA: "下联需要 5–15 字 / 下聯は5〜15文字",
    BAD_PIN: "主持人密码不正确",
    BAD_VOTER: "设备识别失败，请刷新 / 再読み込みしてください",
    NETWORK: "网络不稳定，请重试 / 通信エラー、もう一度どうぞ",
  };
  U.errMsg = (e) => U.ERR[(e && e.code) || (window.API && API.errCode(e))] || U.ERR.NETWORK;

  /* ---------- 大门 ---------- */
  U.gateHTML = function (c, opts) {
    opts = opts || {};
    const span = (t) => U.chars(t).map((ch) => `<span>${U.esc(ch)}</span>`).join("");
    // 竖排对联：空格显示为字间的小间隔
    const spanV = (t) => Array.from(U.norm(t)).map((ch) => (ch === " " ? `<i class="gap"></i>` : `<span>${U.esc(ch)}</span>`)).join("");
    const cfg = window.APP_CONFIG || {};
    return `
      <div class="gate${opts.winner ? " winner" : ""}" data-table="${c.table_no || ""}">
        <div class="gate-roof"><div class="tiles"></div><div class="eave"></div><div class="ridge"></div>${cfg.ROOF_TEXT ? `<div class="roof-text">${span(cfg.ROOF_TEXT)}</div>` : ""}</div>
        <div class="gate-lintel"><div class="hengpi">${span(c.hengpi)}</div></div>
        <div class="gate-body">
          <div class="strip shang">${spanV(c.shang)}</div>
          <div class="doors">
            <div class="leaf left"></div><div class="leaf right"></div>
            <div class="gate-emblem${opts.fu ? " fu" : ""}">${opts.fu ? U.fuHTML() : opts.logo ? U.logoHTML(cfg) : ""}</div>
          </div>
          <div class="strip xia">${spanV(c.xia)}</div>
        </div>
        <div class="gate-step"></div>
      </div>`;
  };
  U.logoHTML = function (cfg) {
    const txt = U.esc(cfg.LOGO_TEXT || "cybozu");
    if (!cfg.LOGO_URL) return `<span class="logo-text">${txt}</span>`;
    return `<img src="${U.esc(cfg.LOGO_URL)}" alt="${txt}" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span class="logo-text" style="display:none">${txt}</span>`;
  };

  /* 传统倒贴剪纸「福」：红色菱形剪纸 + 倒写的福字 */
  U.fuHTML = function () {
    return `<svg class="fu-svg" viewBox="0 0 200 200" aria-label="福">
      <g transform="rotate(45 100 100)">
        <rect x="34" y="34" width="132" height="132" rx="6" fill="#c8161d" stroke="#8e0b10" stroke-width="2"/>
        <rect x="34" y="34" width="132" height="132" rx="6" fill="none" stroke="#ffe39a" stroke-width="5" stroke-linecap="round" stroke-dasharray="0 11"/>
        <rect x="46" y="46" width="108" height="108" rx="3" fill="none" stroke="#ffe39a" stroke-width="2.5"/>
        <rect x="52" y="52" width="96" height="96" rx="2" fill="none" stroke="#ffe39a" stroke-width="1.2" stroke-dasharray="6 4"/>
        <g fill="#ffe39a"><circle cx="46" cy="46" r="5"/><circle cx="154" cy="46" r="5"/><circle cx="46" cy="154" r="5"/><circle cx="154" cy="154" r="5"/></g>
      </g>
      <text x="100" y="100" transform="rotate(180 100 100)" text-anchor="middle" dominant-baseline="central"
        style="font-family:var(--font-brush);font-size:84px" fill="#ffe39a" stroke="#8e0b10" stroke-width="1.5" paint-order="stroke">福</text>
    </svg>`;
  };

  /* 根据实际尺寸计算对联字号 */
  U.fitGate = function (gate) {
    if (!gate) return;
    gate.querySelectorAll(".strip").forEach((s) => {
      const n = Math.max(1, s.querySelectorAll("span").length + 0.6 * s.querySelectorAll(".gap").length);
      const cs = getComputedStyle(s);
      const h = s.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const w = s.clientWidth;
      const fs = Math.max(6, Math.min(w * 0.8, (h / n) * 0.9));
      s.style.fontSize = fs.toFixed(1) + "px";
    });
    const hp = gate.querySelector(".hengpi");
    if (hp) {
      const n = hp.children.length || 4;
      const fs = Math.max(6, Math.min(hp.clientHeight * 0.74, (hp.clientWidth / n) * 0.78));
      hp.style.fontSize = fs.toFixed(1) + "px";
    }
    const rt = gate.querySelector(".roof-text");
    if (rt) {
      const n = rt.children.length || 1;
      const fs = Math.max(6, Math.min(rt.clientHeight * 0.92, (rt.clientWidth / n) * 0.8));
      rt.style.fontSize = fs.toFixed(1) + "px";
    }
    const doors = gate.querySelector(".doors");
    const em = gate.querySelector(".gate-emblem");
    if (doors && em) em.style.fontSize = (doors.clientWidth / 12).toFixed(1) + "px";
  };

  /* 文本块缩字直到放得下 */
  U.fitBlock = function (el, max, min) {
    if (!el) return;
    let fs = max;
    el.style.fontSize = fs + "px";
    let guard = 60;
    while (guard-- > 0 && fs > min && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) {
      fs -= fs > 24 ? 2 : 1;
      el.style.fontSize = fs + "px";
    }
  };

  /* 自动在尺寸变化时重排（一个全局 ResizeObserver） */
  const ro = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver((entries) => entries.forEach((en) => {
        const t = en.target;
        if (t.classList.contains("gate")) U.fitGate(t);
        else if (t._fit) t._fit();
      }))
    : null;
  U.observeFit = function (el, fn) {
    if (fn) el._fit = fn;
    if (ro) ro.observe(el);
    requestAnimationFrame(() => (fn ? fn() : U.fitGate(el)));
  };

  U.washiHTML = function (c) {
    const has = c.ja_hengpi || c.ja_shang || c.ja_xia;
    const inner = has
      ? `${c.ja_hengpi ? `<div class="ja-h">「${U.esc(c.ja_hengpi)}」</div>` : ""}
         ${c.ja_shang ? `<div class="ja-line"><b>上</b>${U.esc(c.ja_shang)}</div>` : ""}
         ${c.ja_xia ? `<div class="ja-line"><b>下</b>${U.esc(c.ja_xia)}</div>` : ""}`
      : `<div class="ja-pending">和訳準備中…</div>`;
    return `<div class="washi-text">${inner}</div><div class="hanko">${c.table_no || ""}</div>`;
  };

  U.PHASE = {
    setup: { zh: "准备中", ja: "準備中" },
    submit: { zh: "征集对联", ja: "対聯募集中" },
    display: { zh: "作品展示", ja: "作品発表" },
    voting: { zh: "投票进行中", ja: "投票受付中" },
    result: { zh: "结果揭晓", ja: "結果発表" },
    ended: { zh: "圆满结束", ja: "終了" },
  };

  window.U = U;
})();
