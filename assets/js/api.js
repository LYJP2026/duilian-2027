/* =========================================================
   数据层：Supabase 后端 / 本机演示后端，对外接口一致
   ========================================================= */
(function () {
  const CFG = window.APP_CONFIG || {};
  const IS_DEMO = !(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);

  const SAMPLE = [
    { hengpi: "羊年大吉", shang: "金羊送福迎新岁", xia: "瑞雪丰年报好春",
      ja_hengpi: "未年大吉", ja_shang: "金の羊が福を運び、新しい年を迎える", ja_xia: "瑞雪は豊年を告げ、よき春を知らせる" },
    { hengpi: "三阳开泰", shang: "三羊开泰迎新春", xia: "五福临门贺吉年",
      ja_hengpi: "三陽開泰（新春の吉兆）", ja_shang: "三匹の羊が泰平を開き、新春を迎える", ja_xia: "五つの福が門に訪れ、吉き年を祝う" },
    { hengpi: "代码无虫", shang: "需求不改天天准点", xia: "上线无错日日开心",
      ja_hengpi: "バグゼロ", ja_shang: "仕様変更なし、毎日定時で帰れる", ja_xia: "リリースはノーエラー、毎日ハッピー" },
    { hengpi: "喜气羊羊", shang: "马去羊来春意闹", xia: "人勤业旺福星临",
      ja_hengpi: "喜びいっぱい羊いっぱい", ja_shang: "午年が去り未年が来て、春の気配がにぎやか", ja_xia: "人は勤勉、事業は繁盛、福の星が舞い降りる" },
    { hengpi: "和衷共济", shang: "中日同事一家亲", xia: "东西合作万事兴",
      ja_hengpi: "心を一つに", ja_shang: "日中の仲間はひとつの家族", ja_xia: "力を合わせれば、すべてが栄える" },
    { hengpi: "团队之光", shang: "一群好羊齐奋进", xia: "满堂喜气共欢腾",
      ja_hengpi: "チームの光", ja_shang: "頼れる羊たちが、そろって前進", ja_xia: "会場いっぱいの喜びで、みんなで盛り上がろう" },
    { hengpi: "步步高升", shang: "新年加薪又加福", xia: "来年升职再升级",
      ja_hengpi: "どんどん上へ", ja_shang: "新年は昇給も福も倍増", ja_xia: "来年は昇進もレベルアップも" },
    { hengpi: "前程似锦", shang: "同心协力创佳绩", xia: "携手并肩谱新篇",
      ja_hengpi: "錦のような未来", ja_shang: "心を合わせて、すばらしい成果を", ja_xia: "肩を並べて、新しい物語を描こう" },
  ];

  function errCode(e) {
    const m = String((e && (e.message || e.details || e.hint)) || e || "").match(/[A-Z][A-Z_]{4,}/);
    return m ? m[0] : "NETWORK";
  }

  /* ---------------- 演示后端（localStorage） ---------------- */
  function makeDemo() {
    const KEY = "dlbbk-demo-v1";
    const listeners = new Set();
    const load = () => {
      try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.state) return d; } catch (e) {}
      return { state: { round: 1, phase: "setup", table_count: 8 }, couplets: {}, votes: {} };
    };
    let db = load();
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} emit(); };
    const emit = () => listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    window.addEventListener("storage", (ev) => { if (ev.key === KEY) { db = load(); emit(); } });
    const R = () => String(db.state.round);
    const cur = () => (db.couplets[R()] = db.couplets[R()] || {});
    const curVotes = () => (db.votes[R()] = db.votes[R()] || {});
    const clean = (t) => String(t || "").replace(/[\s\u3000]/g, "");
    const norm = (t) => String(t || "").replace(/[\s\u3000]+/g, " ").trim();
    const len = (t) => Array.from(clean(t)).length;
    const fail = (code) => { const e = new Error(code); e.code = code; throw e; };
    const checkPin = (pin) => { if (String(pin) !== "2027") fail("BAD_PIN"); };

    return {
      mode: "demo",
      async getSnapshot() {
        db = load();
        const list = Object.values(cur()).filter((c) => c.table_no <= db.state.table_count).sort((a, b) => a.table_no - b.table_no);
        return { state: { ...db.state }, couplets: list.map((c) => ({ ...c })) };
      },
      subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); },
      async submitCouplet(p) {
        db = load();
        if (db.state.phase !== "submit") fail("NOT_SUBMIT_PHASE");
        if (p.table < 1 || p.table > db.state.table_count) fail("BAD_TABLE");
        if (len(p.hengpi) !== 4) fail("BAD_HENGPI");
        if (len(p.shang) < 5 || len(p.shang) > 15) fail("BAD_SHANG");
        if (len(p.xia) < 5 || len(p.xia) > 15) fail("BAD_XIA");
        const old = cur()[p.table] || {};
        cur()[p.table] = {
          round: db.state.round, table_no: p.table,
          hengpi: clean(p.hengpi), shang: norm(p.shang), xia: norm(p.xia),
          ja_hengpi: p.ja_hengpi || old.ja_hengpi || null, ja_shang: p.ja_shang || old.ja_shang || null, ja_xia: p.ja_xia || old.ja_xia || null,
          updated_at: new Date().toISOString(),
        };
        save(); return "ok";
      },
      async castVote(voter, table) {
        db = load();
        if (db.state.phase !== "voting") fail("NOT_VOTING_PHASE");
        if (!cur()[table]) fail("BAD_TABLE");
        curVotes()[voter] = table; save(); return "ok";
      },
      async myVote(voter) { db = load(); return curVotes()[voter] || null; },
      async getVoteCounts() {
        db = load(); const out = {};
        Object.values(curVotes()).forEach((t) => { out[t] = (out[t] || 0) + 1; });
        return out;
      },
      admin: {
        async check(pin) { return String(pin) === "2027"; },
        async setPhase(pin, phase) { checkPin(pin); db = load(); db.state.phase = phase; save(); },
        async setTableCount(pin, n) { checkPin(pin); db = load(); db.state.table_count = Math.max(1, Math.min(8, n)); save(); },
        async newRound(pin) { checkPin(pin); db = load(); db.state.round += 1; db.state.phase = "setup"; save(); },
        async setTranslation(pin, table, t) {
          checkPin(pin); db = load(); const c = cur()[table];
          if (c) { c.ja_hengpi = t.ja_hengpi || null; c.ja_shang = t.ja_shang || null; c.ja_xia = t.ja_xia || null; save(); }
        },
        async deleteCouplet(pin, table) {
          checkPin(pin); db = load(); delete cur()[table];
          const v = curVotes(); Object.keys(v).forEach((k) => { if (v[k] === table) delete v[k]; }); save();
        },
      },
      demo: {
        seedCouplets() {
          db = load(); const n = db.state.table_count;
          const used = new Set(Object.values(cur()).map((c) => c.hengpi));
          const order = [...SAMPLE].sort(() => Math.random() - 0.5).sort((a, b) => used.has(a.hengpi) - used.has(b.hengpi));
          let k = 0;
          for (let t = 1; t <= n; t++) {
            if (cur()[t]) continue;
            cur()[t] = { round: db.state.round, table_no: t, ...order[k++ % order.length], updated_at: new Date().toISOString() };
          }
          save();
        },
        addOneCouplet() {
          db = load(); const n = db.state.table_count;
          for (let t = 1; t <= n; t++) if (!cur()[t]) {
            cur()[t] = { round: db.state.round, table_no: t, ...SAMPLE[Math.floor(Math.random() * SAMPLE.length)], updated_at: new Date().toISOString() };
            save(); return t;
          }
          return null;
        },
        addVotes(k) {
          db = load(); const tables = Object.keys(cur()).map(Number); if (!tables.length) return;
          const w = tables.map((t, i) => 1 + ((t * 7 + i * 3) % 5)); const sum = w.reduce((a, b) => a + b, 0);
          for (let i = 0; i < k; i++) {
            let r = Math.random() * sum, pick = tables[0];
            for (let j = 0; j < tables.length; j++) { r -= w[j]; if (r <= 0) { pick = tables[j]; break; } }
            curVotes()["demo-" + Math.random().toString(36).slice(2, 10)] = pick;
          }
          save();
        },
        reset() { localStorage.removeItem(KEY); db = load(); emit(); },
      },
      async translate() { return null; },
    };
  }

  /* ---------------- Supabase 后端（纯 HTTP 请求 + 轮询，不依赖任何外部脚本，适合中国大陆网络） ---------------- */
  function makeSupabase() {
    const BASE = CFG.SUPABASE_URL.replace(/\/+$/, "");
    const KEY = CFG.SUPABASE_ANON_KEY;
    const headers = { "Content-Type": "application/json", apikey: KEY };
    if (/^eyJ/.test(KEY)) headers.Authorization = "Bearer " + KEY; // 旧版 anon key（JWT）
    const fail = (code, raw) => { const e = new Error(code); e.code = code; e.raw = raw; throw e; };

    async function rpc(fn, args) {
      let res;
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
        res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args || {}), signal: ctl.signal });
        clearTimeout(t);
      } catch (e) { fail("NETWORK", e); }
      const text = await res.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
      if (!res.ok) fail(errCode(data || text), data || text);
      return data;
    }

    return {
      mode: "supabase",
      async getSnapshot() {
        const d = await rpc("get_snapshot");
        return { state: d.state, couplets: d.couplets || [] };
      },
      subscribe() { return () => {}; },
      submitCouplet: (p) => rpc("submit_couplet", {
        p_table: p.table, p_hengpi: p.hengpi, p_shang: p.shang, p_xia: p.xia,
        p_ja_hengpi: p.ja_hengpi || null, p_ja_shang: p.ja_shang || null, p_ja_xia: p.ja_xia || null,
      }),
      castVote: (voter, table) => rpc("cast_vote", { p_voter: voter, p_table: table }),
      myVote: (voter) => rpc("my_vote", { p_voter: voter }),
      async getVoteCounts() {
        const rows = (await rpc("get_vote_counts")) || [];
        const out = {}; rows.forEach((r) => { out[r.table_no] = Number(r.votes); }); return out;
      },
      admin: {
        check: (pin) => rpc("admin_check", { p_pin: String(pin) }),
        setPhase: (pin, phase) => rpc("admin_set_phase", { p_pin: String(pin), p_phase: phase }),
        setTableCount: (pin, n) => rpc("admin_set_table_count", { p_pin: String(pin), p_count: n }),
        newRound: (pin) => rpc("admin_new_round", { p_pin: String(pin) }),
        setTranslation: (pin, table, t) => rpc("admin_set_translation", {
          p_pin: String(pin), p_table: table, p_ja_hengpi: t.ja_hengpi || "", p_ja_shang: t.ja_shang || "", p_ja_xia: t.ja_xia || "",
        }),
        deleteCouplet: (pin, table) => rpc("admin_delete_couplet", { p_pin: String(pin), p_table: table }),
      },
      demo: null,
      async translate(pin, c) {
        if (!CFG.AUTO_TRANSLATE) return null;
        const res = await fetch(`${BASE}/functions/v1/translate`, {
          method: "POST", headers,
          body: JSON.stringify({ pin: String(pin), hengpi: c.hengpi, shang: c.shang, xia: c.xia }),
        });
        if (!res.ok) throw new Error("TRANSLATE_FAILED");
        return res.json();
      },
    };
  }

  const api = IS_DEMO ? makeDemo() : makeSupabase();

  /* 统一的“状态变化”监听：定时轮询（演示模式另有本机事件推送），回调做去重 */
  api.watch = function (cb, pollMs) {
    let pending = false, last = "";
    const run = async () => {
      if (pending) return; pending = true;
      try {
        const snap = await api.getSnapshot();
        const sig = JSON.stringify(snap);
        if (sig !== last) { last = sig; cb(snap); }
      } catch (e) { console.warn("snapshot failed", e); }
      finally { pending = false; }
    };
    run();
    api.subscribe(() => setTimeout(run, 80));
    const jitter = Math.floor(Math.random() * 1000);
    setInterval(run, (pollMs || 5000) + jitter);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) run(); });
    return run;
  };
  api.errCode = errCode;
  window.API = api;
})();
