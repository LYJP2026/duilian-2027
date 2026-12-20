/* =========================================================
   主持人操作台 /operator
   · 流程、桌数、日语意译、删除等「数据」操作：直接调用 Supabase（需主持人 PIN），大屏轮询后自动跟随
   · 轮播放大、开门、印章等「大屏画面」操作：通过 LINK（BroadcastChannel）实时发给大屏窗口
   ========================================================= */
(function () {
  const CFG = window.APP_CONFIG || {};
  const { $, $$, esc } = U;
  const body = document.body;
  const ORDER = ["setup", "submit", "display", "voting", "result", "ended"];
  const S = { snap: null, state: null, couplets: [], counts: {}, scr: null, scrAt: 0, dbAt: 0, screenWin: null };

  if (API.mode === "demo") body.classList.add("demo");

  /* ---------- 大屏窗口 ---------- */
  $("#btnOpenScreen").onclick = () => {
    const w = window.open("../screen/", "duilianScreen", "popup,width=1400,height=420");
    if (!w) return U.toast("浏览器拦截了弹出窗口，请允许本页面打开弹出窗口", true, 4000);
    S.screenWin = w; LINK.peers.add(w);
    U.toast("大屏窗口已打开：把它拖到 LED 大屏上，在大屏窗口里按 <b>F</b> 全屏", false, 6000);
  };
  const cmd = (name, data) => {
    if (!screenLinked()) U.toast("大屏还没有连接：请先点「🖥 打开大屏窗口」", true);
    LINK.send("cmd", Object.assign({ cmd: name }, data || {}));
  };
  const screenLinked = () => Date.now() - S.scrAt < 5000;

  LINK.on((m) => {
    if (m.type === "state") { S.scr = m; S.scrAt = Date.now(); renderScreenState(); }
    else if (m.type === "notice") U.toast(esc(m.msg), m.err);
  });
  // 定时打招呼：大屏收到后会马上回报自己的状态，并隐藏大屏上的操作按钮
  setInterval(() => { LINK.send("hello"); renderPills(); }, 1500);
  LINK.send("hello");

  /* ---------- 状态灯 ---------- */
  function renderPills() {
    const db = $("#dbPill"), sc = $("#scrPill");
    if (API.mode === "demo") { db.className = "pill demo"; db.lastChild.textContent = "演示模式（本机数据）"; }
    else { const ok = Date.now() - S.dbAt < 8000; db.className = "pill " + (ok ? "ok" : "bad"); db.lastChild.textContent = ok ? "数据库已连接" : "数据库连接中…"; }
    const on = screenLinked();
    sc.className = "pill " + (on ? "ok" : "bad");
    sc.lastChild.textContent = on ? `大屏已连接（${S.scr && S.scr.mode === "single" ? "普通16:9" : "年会大屏"}）` : "大屏未连接";
  }

  /* ---------- 数据同步 ---------- */
  function onSnap(snap) {
    S.snap = snap; S.state = snap.state; S.couplets = snap.couplets || []; S.dbAt = Date.now();
    renderFlow(); renderWorks(); renderScreenState(); renderPills();
  }
  const refresh = API.watch(onSnap, 2000);
  setInterval(() => { if (S.snap) S.dbAt = S.dbAt; }, 1000);
  async function pollVotes() {
    if (!S.state || !["voting", "result", "ended"].includes(S.state.phase)) return;
    try { S.counts = await API.getVoteCounts(); renderWorks(); } catch (e) {}
  }
  setInterval(pollVotes, 1500);

  /* ---------- 流程 ---------- */
  function renderFlow() {
    const st = S.state; if (!st) return;
    $$("#phaseBtns button").forEach((b) => b.classList.toggle("on", b.dataset.phase === st.phase));
    $("#tCount").textContent = st.table_count;
    $("#subCount").textContent = `${S.couplets.length}/${st.table_count}`;
    $("#voteTotal").textContent = Object.values(S.counts).reduce((a, b) => a + b, 0);
    const i = ORDER.indexOf(st.phase);
    const nb = $("#btnNextPhase");
    nb.disabled = i >= ORDER.length - 1;
    nb.textContent = i < ORDER.length - 1 ? `下一步：${$(`#phaseBtns [data-phase="${ORDER[i + 1]}"] b`).textContent} ›` : "已经是最后一步";
    $(".panel.spot").classList.toggle("off", !["display", "voting"].includes(st.phase));
  }
  async function goPhase(p) {
    if (!S.state || p === S.state.phase) return;
    if (p === "result" && !S.couplets.length) return U.toast("还没有作品可以揭晓", true);
    if (p === "submit" && ["display", "voting", "result", "ended"].includes(S.state.phase)) {
      if (!(await ask({ title: "回到征集阶段？", body: "已提交的作品会保留，各桌可以继续修改。", ok: "回到征集" }))) return;
    }
    if (p === "result" && !(await ask({ title: "结束投票并揭晓？", body: "投票会马上截止，大屏开始倒计时并揭晓冠军。", ok: "结束投票 · 揭晓" }))) return;
    await admin((pin) => API.admin.setPhase(pin, p));
    refresh();
  }
  $("#phaseBtns").addEventListener("click", (e) => { const b = e.target.closest("button[data-phase]"); if (b) goPhase(b.dataset.phase); });
  $("#btnNextPhase").onclick = () => { const i = ORDER.indexOf(S.state && S.state.phase); if (i >= 0 && i < ORDER.length - 1) goPhase(ORDER[i + 1]); };
  const changeTables = (d) => admin((pin) => API.admin.setTableCount(pin, (S.state ? S.state.table_count : 9) + d)).then(refresh);
  $("#tMinus").onclick = () => changeTables(-1);
  $("#tPlus").onclick = () => changeTables(+1);

  /* ---------- 作品一览 ---------- */
  function renderWorks() {
    const st = S.state; if (!st) return;
    const showVotes = ["voting", "result", "ended"].includes(st.phase);
    const canSpot = ["display", "voting"].includes(st.phase);
    const curT = S.scr && S.scr.spot ? S.scr.spot.table : null;
    const rows = [];
    for (let t = 1; t <= st.table_count; t++) {
      const c = S.couplets.find((x) => x.table_no === t);
      if (!c) { rows.push(`<div class="work empty"><div class="no">${t}号桌<small>${U.tblJa(t)}</small></div><div class="txt">未提交</div><div></div></div>`); continue; }
      const ja = [c.ja_hengpi && `「${esc(c.ja_hengpi)}」`, c.ja_shang && esc(c.ja_shang), c.ja_xia && esc(c.ja_xia)].filter(Boolean).join(" ／ ");
      rows.push(`<div class="work${curT === t ? " cur" : ""}">
        <div class="no">${t}号桌<small>${U.tblJa(t)}</small></div>
        <div class="txt"><div class="hp">${esc(c.hengpi)}</div><div class="ln">${esc(U.norm(c.shang))}　/　${esc(U.norm(c.xia))}</div>
          <div class="ja${ja ? "" : " miss"}">${ja || "还没有日语意译"}</div></div>
        <div class="side">
          ${showVotes ? `<div class="votes">${S.counts[t] || 0}<small>票</small></div>` : ""}
          <div class="acts">
            ${canSpot ? `<button class="b" data-act="spot" data-t="${t}">放大</button>` : ""}
            <button class="b" data-act="ja" data-t="${t}">✎ 日语</button>
            <button class="b" data-act="del" data-t="${t}">删除</button>
          </div>
        </div>
      </div>`);
    }
    const html = rows.join("");
    if (html !== S.worksHtml) { $("#workList").innerHTML = html; S.worksHtml = html; }
    $("#voteTotal").textContent = Object.values(S.counts).reduce((a, b) => a + b, 0);
  }
  $("#workList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const t = Number(b.dataset.t), c = S.couplets.find((x) => x.table_no === t); if (!c) return;
    if (b.dataset.act === "spot") cmd("spot", { table: t });
    else if (b.dataset.act === "ja") editTranslation(c);
    else if (b.dataset.act === "del") {
      if (await ask({ title: `删除${t}号桌作品？`, body: "该桌作品与其得票都会被删除，该桌可以重新提交。", ok: "确认删除" })) {
        await admin((pin) => API.admin.deleteCouplet(pin, t)); refresh();
      }
    }
  });

  /* ---------- 轮播控制 ---------- */
  const STAGE_TEXT = { closed: "门还关着", opening: "AI 羊解说中", "ai-done": "已显示日语意译", open: "已开门" };
  function renderScreenState() {
    const sp = S.scr && screenLinked() ? S.scr.spot : null;
    const box = $("#spotNow");
    const c = sp && S.couplets.find((x) => x.table_no === sp.table);
    if (!c) box.innerHTML = `<div class="now-empty">${screenLinked() ? "大屏没有放大作品" : "大屏未连接"}</div>`;
    else {
      const ja = [c.ja_hengpi && `「${esc(c.ja_hengpi)}」`, c.ja_shang && `上：${esc(c.ja_shang)}`, c.ja_xia && `下：${esc(c.ja_xia)}`].filter(Boolean).join("<br>");
      box.innerHTML = `<div class="tag">${sp.table}号桌 ${U.tblJa(sp.table)}<span class="stage-chip${sp.stage === "opening" ? " ai" : ""}">${STAGE_TEXT[sp.stage] || ""}</span></div>
        <div class="hp">${esc(c.hengpi)}</div><div class="ln">${esc(U.norm(c.shang))}<br>${esc(U.norm(c.xia))}</div>
        ${ja ? `<div class="ja">${ja}</div>` : ""}
        ${sp.stamps && sp.stamps.length ? `<div class="seals">印章：${sp.stamps.map(esc).join(" ")}</div>` : ""}`;
    }
    const step = $("#btnStep");
    step.textContent = !sp ? "▶ 开始轮播" : sp.stage === "closed" ? "🚪 开门" : sp.stage === "opening" ? "🈂 查看日语意译" : "➜ 下一桌";
    // 一览里高亮当前放大的桌
    S.worksHtml = ""; renderWorks();
    if (S.scr) {
      const sel = $("#dispMode"); if (document.activeElement !== sel) sel.value = S.scr.mode === "single" ? "single" : "wall";
      $("#btnMute").textContent = S.scr.muted ? "🔇 声音关" : "🔊 声音开";
    }
  }
  $("#btnCarousel").onclick = () => cmd("carousel");
  $("#btnStep").onclick = () => cmd("step");
  $(".spot-btns").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cmd],[data-stamp]"); if (!b) return;
    if (b.dataset.stamp) cmd("stamp", { ch: b.dataset.stamp }); else cmd(b.dataset.cmd);
  });
  $("#dispMode").onchange = (e) => cmd("mode", { mode: e.target.value });
  $("#btnMute").onclick = () => cmd("mute", { on: !(S.scr && S.scr.muted) });

  /* ---------- 键盘 / 翻页笔 ---------- */
  window.addEventListener("keydown", (e) => {
    if (!$("#modal").hidden || (e.target && e.target.matches && e.target.matches("input,textarea,select"))) return;
    const k = e.key;
    if (k === "PageDown") { e.preventDefault(); cmd("step"); }
    else if (k === " ") { e.preventDefault(); cmd("space"); }
    else if (k === "ArrowRight") { e.preventDefault(); cmd("next"); }
    else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); cmd("prev"); }
    else if (/^[1-4]$/.test(k)) cmd("stamp", { ch: ["妙", "绝", "笑", "赞"][Number(k) - 1] });
    else if (k === "Backspace") { e.preventDefault(); cmd("unstamp"); }
    else if (k === "Escape") cmd("close");
  });

  /* ---------- 更多 ---------- */
  $("#btnMore").onclick = () => { $("#opMore").hidden = !$("#opMore").hidden; };
  $("#btnNewRound").onclick = async () => {
    if (await ask({ title: "开始新一轮？", body: "大屏回到开场画面，旧作品和票数保留在数据库中，但不再显示。", ok: "开始新一轮" })) {
      await admin((pin) => API.admin.newRound(pin)); S.counts = {}; refresh();
    }
  };
  $("#btnLogout").onclick = () => { localStorage.removeItem("dlbbk-pin"); U.toast("已退出主持人"); };
  if (!(CFG.AUTO_TRANSLATE && API.mode !== "demo")) $("#btnTranslateAll").style.display = "none";
  $("#btnTranslateAll").onclick = async () => {
    const pin = await getPin(); if (!pin) return;
    U.toast(`正在意译 ${S.couplets.length} 桌作品…`);
    await Promise.all(S.couplets.map(async (c) => { try { const t = await API.translate(pin, c); if (t) await API.admin.setTranslation(pin, c.table_no, t); } catch (e) {} }));
    refresh();
  };
  if (API.demo) {
    $("#dAddOne").onclick = () => { if (!API.demo.addOneCouplet()) U.toast("所有桌都已提交"); };
    $("#dFill").onclick = () => API.demo.seedCouplets();
    $("#dVotes").onclick = () => API.demo.addVotes(10);
    $("#dReset").onclick = async () => { if (await ask({ title: "清空演示数据？", ok: "清空" })) { API.demo.reset(); S.counts = {}; refresh(); } };
  }

  /* ---------- 日语意译（在操作台编辑，不会显示在大屏上） ---------- */
  async function editTranslation(c) {
    const v = await ask({
      title: `${c.table_no}号桌 · 日语意译`,
      body: `<span style="font-family:var(--font-kai);font-size:19px">【${esc(c.hengpi)}】${esc(c.shang)} ／ ${esc(c.xia)}</span>`,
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

  /* ---------- 主持人权限（PIN 只在操作台输入，不会出现在大屏上） ---------- */
  async function getPin() {
    if (API.mode === "demo") return "2027";
    const pin = U.store.get("dlbbk-pin", null);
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
      if (e.code === "BAD_PIN") { localStorage.removeItem("dlbbk-pin"); U.toast("主持人密码失效，请重新输入", true); }
      else U.toast(U.errMsg(e), true);
      return undefined;
    }
  }

  /* ---------- 弹窗 ---------- */
  function ask({ title, body: text, fields, ok, cancel }) {
    return new Promise((resolve) => {
      const m = $("#modal"), box = $("#modalBox");
      box.innerHTML = `<h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ""}
        ${(fields || []).map((f) => `<label>${esc(f.label)}</label><input name="${f.name}" type="${f.type || "text"}" value="${esc(f.value || "")}" autocomplete="off">`).join("")}
        <div class="row"><button class="b" data-a="no">${esc(cancel || "取消")}</button><button class="b gold" data-a="ok">${esc(ok || "确定")}</button></div>`;
      m.hidden = false;
      const first = box.querySelector("input"); setTimeout(() => (first || box.querySelector('[data-a="ok"]')).focus(), 30);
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

  renderPills();
})();
