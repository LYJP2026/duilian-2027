/* =========================================================
   投票数据层：Supabase 后端 / 本机演示后端（接口一致）
   VoteAPI.create({url, key}) → api
   ========================================================= */
(function () {
  "use strict";

  function errCode(e) {
    const m = String((e && (e.message || e.details || e.hint)) || e || "").match(/[A-Z][A-Z_]{4,}/);
    return m ? m[0] : "NETWORK";
  }

  function makeRemote(url, key) {
    const BASE = url.replace(/\/+$/, "");
    const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
    async function rpc(fn, args) {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
      let res;
      try {
        res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args || {}), signal: ctl.signal });
      } catch (e) { const er = new Error("NETWORK"); er.code = "NETWORK"; throw er; }
      finally { clearTimeout(tm); }
      const txt = await res.text(); let data = null;
      try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
      if (!res.ok) { const er = new Error((data && data.message) || txt || res.status); er.code = errCode(data || txt); throw er; }
      return data;
    }
    return {
      mode: "remote",
      getState: (token) => rpc("award_get_state", { p_token: token || null }),
      castVote: (token, session, device, optionId, name) => rpc("award_cast_vote", { p_token: token || null, p_session: session, p_device: device, p_option: optionId, p_name: name || null }),
      myVote: (token, session, device) => rpc("award_my_vote", { p_token: token || null, p_session: session, p_device: device }),
      admin: {
        check: (pin) => rpc("award_admin_check", { p_pin: String(pin) }),
        open: (pin, o) => rpc("award_admin_open", { p_pin: String(pin), p_mode: o.mode, p_title: o.title || "", p_options: o.options || [], p_voters: o.voters || [] }),
        setPhase: (pin, phase) => rpc("award_admin_set_phase", { p_pin: String(pin), p_phase: phase }),
        results: (pin) => rpc("award_admin_results", { p_pin: String(pin) }),
      },
    };
  }

  /* ---------- 演示后端：数据存在本机 localStorage（同一浏览器的手机页也能用来彩排） ---------- */
  function makeDemo() {
    const KEY = "cybozu-award-demo-vote";
    const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.state) return d; } catch (e) {} return { state: { session: 0, phase: "idle", mode: "public", title: "", options: [], voters: [] }, votes: [] }; };
    const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));
    const fail = (c) => { const e = new Error(c); e.code = c; throw e; };
    const cur = (d) => d.votes.filter((v) => v.session === d.state.session);
    const api = {
      mode: "demo",
      async getState(token) {
        const d = load(), vs = cur(d);
        if (!d.state.token || token !== d.state.token) return { locked: true, session: d.state.session, phase: d.state.phase };
        return Object.assign({}, d.state, { locked: false, voters: d.state.mode === "leader" ? d.state.voters : [],
          usedNames: vs.filter((v) => v.voter_name).map((v) => v.voter_name), total: vs.length });
      },
      async castVote(token, session, device, optionId, name) {
        const d = load(), s = d.state;
        if (!s.token || token !== s.token) fail("BAD_TOKEN");
        if (s.phase !== "open" || s.session !== session) fail("NOT_OPEN");
        if (!s.options.some((o) => o.id === optionId)) fail("BAD_OPTION");
        let points = 1, vn = null;
        if (s.mode === "leader") {
          const p = s.voters.find((x) => x.name === name); if (!p) fail("BAD_NAME");
          if (cur(d).some((v) => v.voter_name === name)) fail("NAME_USED");
          points = p.role === "manager" ? 2 : 1; vn = name;
        }
        if (cur(d).some((v) => v.device === device)) fail("ALREADY_VOTED");
        d.votes.push({ session, device, voter_name: vn, option_id: optionId, points, created_at: new Date().toISOString() });
        save(d); return "ok";
      },
      async myVote(token, session, device) {
        const d0 = load(); if (token !== d0.state.token) return null;
        const v = d0.votes.find((x) => x.session === session && x.device === device);
        return v ? { option_id: v.option_id, voter_name: v.voter_name } : null;
      },
      admin: {
        async check() { return true; },
        async open(pin, o) {
          const d = load();
          const token = Math.random().toString(36).slice(2, 14);
          d.state = { session: d.state.session + 1, phase: "open", mode: o.mode, title: o.title || "", options: o.options || [], voters: o.voters || [], token };
          save(d); return { session: d.state.session, token };
        },
        async setPhase(pin, phase) { const d = load(); d.state.phase = phase; save(d); return "ok"; },
        async results() {
          const d = load(), vs = cur(d), tally = {};
          vs.forEach((v) => { const t = (tally[v.option_id] = tally[v.option_id] || { option_id: v.option_id, votes: 0, points: 0 }); t.votes++; t.points += v.points; });
          return { session: d.state.session, phase: d.state.phase, mode: d.state.mode, total: vs.length, tally: Object.values(tally),
            ballots: vs.map((v) => ({ voter_name: v.voter_name, option_id: v.option_id, points: v.points, created_at: v.created_at })) };
        },
      },
      // 仅演示模式：模拟投票
      async simulate(optionId, name) {
        const d = load();
        const dev = "sim-" + Math.random().toString(36).slice(2, 12);
        return api.castVote(d.state.token, d.state.session, dev, optionId, name);
      },
    };
    return api;
  }

  window.VoteAPI = {
    create(o) { return o && o.url && o.key ? makeRemote(o.url, o.key) : makeDemo(); },
    errCode,
  };
})();
