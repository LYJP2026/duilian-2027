/* =========================================================
   手机端 /vote —— 全员投票
   ========================================================= */
(function () {
  const { $, esc } = U;
  const app = $("#app"), vbar = $("#vbar"), btn = $("#voteBtn");
  const voter = U.voterId();
  const S = { snap: null, view: "", sel: null, mine: null, mineRound: null, busy: false };

  function cardHTML(c, selectable) {
    const ja = [c.ja_hengpi && `「${c.ja_hengpi}」`, c.ja_shang, c.ja_xia].filter(Boolean).map(esc).join("<br>");
    return `
      <button class="vcard${S.sel === c.table_no ? " sel" : ""}" data-t="${c.table_no}" ${selectable ? "" : "disabled"}>
        <div class="no"><b>${c.table_no}</b><small>${U.tblJa(c.table_no)}</small></div>
        <div>
          <div class="hp">${esc(c.hengpi)}</div>
          <div class="ln">${esc(c.shang)}<br>${esc(c.xia)}</div>
          ${ja ? `<div class="ja">${ja}</div>` : ""}
        </div>
        ${S.mine === c.table_no ? `<span class="mine">我的票 ✓</span>` : ""}
        ${selectable ? `<span class="check">✓</span>` : ""}
      </button>`;
  }

  async function loadMine() {
    const r = S.snap.state.round;
    if (S.mineRound === r) return;
    try { S.mine = await API.myVote(voter); S.mineRound = r; } catch (e) {}
  }

  async function render() {
    const st = S.snap.state;
    const p = U.PHASE[st.phase];
    $("#phaseTag").textContent = `${p.zh} · ${p.ja}`;
    if (st.phase === "voting") await loadMine();
    const sig = S.snap.couplets.map((c) => JSON.stringify(c)).join("#");
    const key = [st.phase, st.round, sig, S.mine].join("|");
    if (key === S.view) return;
    S.view = key;
    vbar.hidden = st.phase !== "voting";
    $("#hdrImg").src = `../assets/img/sheep-${{ voting: "19", result: "13", ended: "04" }[st.phase] || "12"}.webp`;
    if (st.phase === "setup" || st.phase === "submit") vWait();
    else if (st.phase === "display") vPreview();
    else if (st.phase === "voting") vVote();
    else if (st.phase === "result") vResultWait();
    else vEnded();
  }

  function vWait() {
    app.innerHTML = `
      <div class="state">
        <img class="bob" src="../assets/img/sheep-12.webp" alt="">
        <h2 class="gold-text">各桌正在创作中</h2>
        <p>投票开始后这里会自动打开，请稍候～</p>
        <p class="ja">ただいま各テーブルで創作中。投票開始まで少々お待ちください</p>
        <div class="dots"><span></span><span></span><span></span></div>
      </div>`;
  }
  function vPreview() {
    app.innerHTML = `
      <div class="card dark" style="text-align:center">
        <h2>作品展示中，投票马上开始！<small>まもなく投票開始！</small></h2>
      </div>
      <div class="vote-list">${S.snap.couplets.map((c) => cardHTML(c, false)).join("")}</div>`;
  }
  function vVote() {
    const list = S.snap.couplets;
    if (S.sel && !list.some((c) => c.table_no === S.sel)) S.sel = null;
    if (S.sel == null && S.mine) S.sel = S.mine;
    app.innerHTML = `
      ${S.mine ? `<div class="card voted pop-in"><img src="../assets/img/sheep-08.webp" alt=""><div><b>已投给${S.mine}号桌 ✓</b><span>投票完了！結果発表まで変更できます</span></div></div>`
               : `<div class="card dark" style="text-align:center"><h2>选出你最喜欢的一幅！<small>一番好きな作品をタップ</small></h2></div>`}
      <div class="vote-list">${list.map((c) => cardHTML(c, true)).join("")}</div>`;
    app.querySelectorAll(".vcard").forEach((el) => el.onclick = () => {
      S.sel = Number(el.dataset.t);
      app.querySelectorAll(".vcard").forEach((x) => x.classList.toggle("sel", Number(x.dataset.t) === S.sel));
      syncBtn();
    });
    syncBtn();
  }
  function syncBtn() {
    if (!S.sel) { btn.disabled = true; btn.innerHTML = `请选择一幅作品<small>作品を選んでください</small>`; return; }
    btn.disabled = S.busy || S.sel === S.mine;
    btn.innerHTML = S.sel === S.mine
      ? `已投给${S.sel}号桌 ✓<small>${U.tblJa(S.sel)}に投票済み</small>`
      : `${S.mine ? "改投" : "投给"}${S.sel}号桌<small>${U.tblJa(S.sel)}に${S.mine ? "変更する" : "投票する"}</small>`;
  }
  btn.onclick = async () => {
    if (!S.sel || S.busy) return;
    S.busy = true; syncBtn();
    try {
      await API.castVote(voter, S.sel);
      S.mine = S.sel; S.mineRound = S.snap.state.round;
      if (navigator.vibrate) navigator.vibrate([40, 40, 80]);
      U.toast(`投票成功！${S.sel}号桌 🎉`);
      S.view = ""; render();
    } catch (e) { U.toast(U.errMsg(e), true); }
    finally { S.busy = false; syncBtn(); }
  };

  function vResultWait() {
    app.innerHTML = `
      <div class="state">
        <img class="bob" src="../assets/img/sheep-13.webp" alt="">
        <h2 class="gold-text">结果揭晓中！</h2>
        <p>请看大屏幕～</p>
        <p class="ja">結果発表！大スクリーンに注目！</p>
        <div class="dots"><span></span><span></span><span></span></div>
      </div>`;
  }
  async function vEnded() {
    let counts = {};
    try { counts = await API.getVoteCounts(); } catch (e) {}
    const ranked = S.snap.couplets.map((c) => ({ c, v: counts[c.table_no] || 0 })).sort((a, b) => b.v - a.v || a.c.table_no - b.c.table_no);
    const w = ranked[0];
    if (!w || !w.v) { app.innerHTML = `<div class="state"><h2 class="gold-text">活动结束</h2><p>谢谢参与！ご参加ありがとうございました！</p></div>`; return; }
    app.innerHTML = `
      <div class="card winner-card pop-in">
        <img class="crown-sheep bob" src="../assets/img/sheep-04.webp" alt="">
        <div class="hint">🏆 冠军 · 優勝 — ${w.c.table_no}号桌（${w.v} 票）</div>
        <div class="hp">${esc(w.c.hengpi)}</div>
        <div class="ln">${esc(w.c.shang)}<br>${esc(w.c.xia)}</div>
        <div class="rank">${ranked.map((r) => `<div><span>${r.c.table_no}号桌</span><span>${r.v} 票</span></div>`).join("")}</div>
      </div>
      <div class="state" style="padding-top:8px"><p>谢谢大家的参与！</p><p class="ja">ご参加ありがとうございました！</p></div>`;
  }

  API.watch((snap) => { S.snap = snap; render(); }, 3000);
})();
