/* =========================================================
   手机端 /play —— 各桌提交对联（单页表单）
   顺序：桌号 → 上联 → 下联 → 横批 → 「请预览检查」 → 「提交」
   ========================================================= */
(function () {
  const { $, esc } = U;
  const app = $("#app");
  const S = { snap: null, view: "", table: U.store.get("dlbbk-table", null), editing: false, success: false, busy: false };

  const RULES = {
    shang: { label: "上联", min: 5, max: 15, tip: "字数不低于5个字且不高于15个字" },
    xia: { label: "下联", min: 5, max: 15, tip: "字数不低于5个字且不高于15个字" },
    hengpi: { label: "横批", min: 4, max: 4, tip: "只能为4个字" },
  };

  const coupletOf = (t) => S.snap && S.snap.couplets.find((c) => c.table_no === t);
  const draftKey = () => `dlbbk-draft-${S.snap.state.round}`;

  function render() {
    const st = S.snap.state;
    if (S.table && S.table > st.table_count) S.table = null;
    $("#tableTag").hidden = !S.table;
    if (S.table) $("#tableTag").textContent = `${S.table}号桌`;

    let view;
    if (st.phase === "setup") view = "wait";
    else if (st.phase !== "submit") view = "closed";
    else if (S.success || (S.table && coupletOf(S.table) && !S.editing)) view = "done";
    else view = "form";

    const mine = view === "done" ? JSON.stringify(coupletOf(S.table) || "") : "";
    const key = [view, st.round, view === "form" ? st.table_count : S.table, mine].join("|");
    if (key === S.view) return;
    S.view = key;
    ({ wait: vWait, closed: vClosed, done: vDone, form: vForm })[view]();
    window.scrollTo({ top: 0 });
  }

  function vWait() {
    app.innerHTML = `
      <div class="state">
        <img class="bob" src="../assets/img/sheep-12.webp" alt="">
        <h2 class="gold-text">征集即将开始</h2>
        <p>主持人宣布开始后，这里会自动打开提交页面</p>
        <p class="ja">司会の合図で投稿画面が自動で開きます</p>
        <div class="dots"><span></span><span></span><span></span></div>
      </div>${demoNote()}`;
  }
  function vClosed() {
    app.innerHTML = `
      <div class="state">
        <img class="bob" src="../assets/img/sheep-07.webp" alt="">
        <h2 class="gold-text">征集已结束</h2>
        <p>作品已经贴上大门啦，快去投票吧！</p>
        <p class="ja">投稿は締め切りました。投票に参加しよう！</p>
        <a class="btn-gold" href="../vote/">去投票<small>投票ページへ</small></a>
      </div>`;
  }
  function vDone() {
    const c = coupletOf(S.table);
    app.innerHTML = `
      <div class="state pop-in">
        <img class="bob" src="../assets/img/sheep-10.webp" alt="">
        <h2 class="gold-text">提交成功！</h2>
        <p>请看大屏幕～</p>
        <p class="ja">投稿完了！大スクリーンに注目！</p>
      </div>
      ${c ? `<div class="card" style="text-align:center">
        <div class="hint">${S.table}号桌的作品</div>
        <div style="font:400 30px/1.3 var(--font-brush);color:var(--red-700);margin-top:6px">${esc(c.hengpi)}</div>
        <div style="font:500 20px/1.6 var(--font-kai);color:var(--red-800)">上联：${esc(c.shang)}<br>下联：${esc(c.xia)}</div>
      </div>` : ""}
      <div class="link-row"><button class="btn-line" id="edit">✎ 修改作品</button></div>`;
    $("#edit").onclick = () => { S.editing = true; S.success = false; S.view = ""; render(); };
  }

  function vForm() {
    const st = S.snap.state;
    const d = U.store.get(draftKey(), {});
    const base = (S.table && coupletOf(S.table)) || {};
    const v = (k) => esc(d[k] != null && d[k] !== "" ? d[k] : base[k] || "");
    let opts = `<option value="" disabled ${S.table ? "" : "selected"}>请选择桌号</option>`;
    for (let t = 1; t <= st.table_count; t++) opts += `<option value="${t}" ${S.table === t ? "selected" : ""}>${t}号桌</option>`;

    const field = (k) => `
      <div class="field">
        <div class="lbl">${RULES[k].label}<span class="cnt" id="c-${k}"></span></div>
        <input class="inp" id="${k}" type="text" enterkeyhint="next" maxlength="30" placeholder="${RULES[k].tip}" value="${v(k)}" autocomplete="off">
        <div class="err" id="e-${k}"></div>
      </div>`;

    app.innerHTML = `
      <div class="card">
        <div class="field" style="margin-top:0">
          <div class="lbl">桌号</div>
          <div class="sel-wrap"><select class="inp" id="table" required>${opts}</select></div>
          <div class="err" id="e-table"></div>
          <div class="note" id="n-table" hidden>这桌已经提交过，再次提交会覆盖之前的作品</div>
        </div>
        ${field("shang")}
        ${field("xia")}
        ${field("hengpi")}
        <button class="btn-ghost" id="preview" type="button">请预览检查</button>
        <button class="btn-gold compact" id="submit" type="button">提交</button>
      </div>
      ${demoNote()}
      <div class="sheet" id="sheet" hidden><div class="sheet-box" id="sheetBox"></div></div>`;

    const val = (k) => $("#" + k).value;
    const check = (k) => {
      const n = U.len(val(k)), r = RULES[k];
      return { n, ok: n >= r.min && n <= r.max };
    };
    const showCount = () => {
      ["shang", "xia", "hengpi"].forEach((k) => {
        const { n, ok } = check(k);
        const el = $("#c-" + k);
        el.textContent = n ? `${n} 字` : "";
        el.classList.toggle("bad", n > 0 && !ok);
        if (ok) { $("#e-" + k).textContent = ""; $("#" + k).classList.remove("bad"); }
      });
      U.store.set(draftKey(), { shang: val("shang"), xia: val("xia"), hengpi: val("hengpi") });
    };
    const syncTableNote = () => {
      const t = Number(val("table")) || null;
      $("#n-table").hidden = !(t && coupletOf(t));
      if (t) $("#e-table").textContent = "";
    };
    // 全部校验，返回是否通过，并在字段下方显示错误
    const validate = () => {
      let ok = true;
      if (!val("table")) { $("#e-table").textContent = "请选择桌号"; ok = false; }
      ["shang", "xia", "hengpi"].forEach((k) => {
        const c = check(k), r = RULES[k];
        let msg = "";
        if (!c.n) msg = `请输入${r.label}`;
        else if (!c.ok) msg = k === "hengpi" ? `横批只能为4个字（现在 ${c.n} 个字）` : `${r.label}需要5–15个字（现在 ${c.n} 个字）`;
        $("#e-" + k).textContent = msg;
        $("#" + k).classList.toggle("bad", !!msg);
        if (msg) ok = false;
      });
      return ok;
    };

    $("#table").addEventListener("change", () => {
      S.table = Number(val("table")); U.store.set("dlbbk-table", S.table);
      $("#tableTag").hidden = false; $("#tableTag").textContent = `${S.table}号桌`;
      const c = coupletOf(S.table);
      if (c && !val("shang") && !val("xia") && !val("hengpi")) { $("#shang").value = c.shang; $("#xia").value = c.xia; $("#hengpi").value = c.hengpi; }
      syncTableNote(); showCount();
    });
    ["shang", "xia", "hengpi"].forEach((k) => $("#" + k).addEventListener("input", showCount));
    // 输入框回车跳到下一项
    [["shang", "xia"], ["xia", "hengpi"]].forEach(([a, b]) => $("#" + a).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#" + b).focus(); } }));
    $("#hengpi").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
    showCount(); syncTableNote();

    /* 请预览检查 */
    $("#preview").onclick = () => {
      const t = Number(val("table")) || null;
      const row = (k) => {
        const c = check(k);
        const shown = k === "hengpi" ? U.clean(val(k)) : U.norm(val(k));
        return `<div><b>${RULES[k].label}</b><span>${esc(shown) || "（未填写）"}</span>${c.ok ? `<em class="ok">✓ ${c.n}字</em>` : `<em class="ng">✗ ${c.n}字</em>`}</div>`;
      };
      const allOk = validate();
      $("#sheetBox").innerHTML = `
        <h3>预览：${t ? t + "号桌" : "未选择桌号"}</h3>
        <div class="sheet-gate" id="sheetGate"></div>
        <div class="sheet-list">${row("shang")}${row("xia")}${row("hengpi")}</div>
        ${allOk ? "" : `<div class="err" style="text-align:center;margin-top:10px">还有内容不符合要求，请返回修改</div>`}
        <div class="sheet-btns">
          <button class="btn-ghost" id="back" type="button">返回修改</button>
          <button class="btn-gold" id="submit2" type="button" ${allOk ? "" : "disabled"}>提交</button>
        </div>`;
      $("#sheet").hidden = false;
      const g = $("#sheetGate");
      g.innerHTML = U.gateHTML({ table_no: t, hengpi: U.clean(val("hengpi")) || "横批", shang: U.norm(val("shang")) || "上联", xia: U.norm(val("xia")) || "下联" });
      requestAnimationFrame(() => U.fitGate(g.querySelector(".gate")));
      $("#back").onclick = () => ($("#sheet").hidden = true);
      $("#submit2").onclick = () => { $("#sheet").hidden = true; doSubmit(); };
    };
    $("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") $("#sheet").hidden = true; });

    /* 提交 */
    $("#submit").onclick = doSubmit;
    async function doSubmit() {
      if (S.busy) return;
      if (!validate()) { const first = app.querySelector(".err:not(:empty)"); if (first) first.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      S.busy = true; $("#submit").disabled = true; $("#submit").textContent = "提交中…";
      try {
        S.table = Number(val("table")); U.store.set("dlbbk-table", S.table);
        await API.submitCouplet({ table: S.table, hengpi: val("hengpi"), shang: val("shang"), xia: val("xia") });
        if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {}
        U.store.set(draftKey(), {});
        S.success = true; S.editing = false; S.view = "";
        refresh(); render();
      } catch (e) {
        U.toast(U.errMsg(e), true);
        const b = $("#submit"); if (b) { b.disabled = false; b.textContent = "提交"; }
      } finally { S.busy = false; }
    }
  }

  function demoNote() {
    return API.mode === "demo" ? `<div class="demo-banner">演示模式：数据仅保存在本机浏览器，提交内容不会出现在其他设备的大屏上</div>` : "";
  }

  const refresh = API.watch((snap) => {
    const prevRound = S.snap && S.snap.state.round;
    S.snap = snap;
    if (prevRound && prevRound !== snap.state.round) { S.success = false; S.editing = false; }
    if (snap.state.phase !== "submit") { S.success = false; S.editing = false; }
    render();
  }, 3000);
})();
