/* =========================================================
   扫码选桌 · 数据层：Supabase 后端 / 本机演示后端（接口一致）
   SeatAPI.create({url, key, demo}) → api
   ========================================================= */
(function () {
  "use strict";
  function errCode(e) {
    const m = String((e && (e.message || e.details || e.hint)) || e || "").match(/[A-Z][A-Z_]{4,}/);
    return m ? m[0] : "NETWORK";
  }
  const MSG = {
    BAD_TOKEN: "二维码已失效，请重新扫描主办方提供的最新二维码",
    NOT_OPEN: "选桌尚未开始或已经截止",
    BAD_NAME: "名单里没有这个名字，请联系年会工作人员",
    BAD_TABLE: "没有这张桌子",
    LOCKED_SEAT: "你的座位已由主办方安排好，无需选择",
    NAME_TAKEN: "这个名字已经在另一台手机上登记过了。如需更改，请联系年会工作人员",
    DEVICE_USED: "这台手机已经为另一个名字选过座位了（一台手机只能登记一人）",
    TABLE_FULL: "手慢了一步，这桌刚刚坐满了！请选择其他桌",
    BAD_DEVICE: "浏览器识别失败，请换个浏览器再试",
    BAD_PIN: "管理员 PIN 不正确",
    NETWORK: "网络连接失败，请稍后再试",
  };
  const message = (code) => MSG[code] || ("出错了：" + code);

  function makeRemote(url, key) {
    const BASE = url.replace(/\/+$/, "");
    const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
    async function rpc(fn, args) {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 10000);
      let res;
      try { res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args || {}), signal: ctl.signal }); }
      catch (e) { const er = new Error("NETWORK"); er.code = "NETWORK"; throw er; }
      finally { clearTimeout(tm); }
      const txt = await res.text(); let data = null;
      try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
      if (!res.ok) { const er = new Error((data && data.message) || txt || res.status); er.code = errCode(data || txt); throw er; }
      return data;
    }
    return {
      mode: "remote",
      get: (token) => rpc("lottery_seat_get", { p_token: token || null }),
      mine: (token, device) => rpc("lottery_seat_mine", { p_token: token || null, p_device: device }),
      pick: (token, device, name, table) => rpc("lottery_seat_pick", { p_token: token || null, p_device: device, p_name: name, p_table: table }),
      leave: (token, device) => rpc("lottery_seat_leave", { p_token: token || null, p_device: device }),
      admin: {
        check: (pin) => rpc("lottery_admin_check", { p_pin: String(pin) }),
        setup: (pin, o) => rpc("lottery_admin_setup", { p_pin: String(pin), p_title: o.title || "", p_deadline: o.deadline || "", p_tables: o.tables, p_roster: o.roster, p_vips: o.vips }),
        phase: (pin, ph) => rpc("lottery_admin_phase", { p_pin: String(pin), p_phase: ph }),
        newToken: (pin) => rpc("lottery_admin_new_token", { p_pin: String(pin) }),
        assign: (pin, name, table) => rpc("lottery_admin_assign", { p_pin: String(pin), p_name: name, p_table: table }),
        remove: (pin, name) => rpc("lottery_admin_remove", { p_pin: String(pin), p_name: name }),
        unbind: (pin, name) => rpc("lottery_admin_unbind", { p_pin: String(pin), p_name: name }),
        list: (pin) => rpc("lottery_admin_list", { p_pin: String(pin) }),
        reset: (pin, all) => rpc("lottery_admin_reset", { p_pin: String(pin), p_all: !!all }),
      },
    };
  }

  /* ---------- 演示后端：数据存在本机 localStorage（同一浏览器打开手机页即可彩排） ---------- */
  function makeDemo() {
    const KEY = "hy-seat-demo";
    const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.state) return d; } catch (e) {} return { state: { phase: "idle", token: null, title: "", deadline: "", tables: [], roster: [] }, seats: [] }; };
    const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));
    const fail = (c) => { const e = new Error(c); e.code = c; throw e; };
    const seatsJson = (d) => d.seats.slice().sort((a, b) => a.table_no - b.table_no || (b.locked - a.locked) || a.t - b.t)
      .map((x) => ({ name: x.name, table_no: x.table_no, locked: x.locked, tag: x.tag || null, bound: !!x.device }));
    const tok = () => Math.random().toString(36).slice(2, 14);
    const delay = (v) => new Promise((r) => setTimeout(() => r(v), 120));
    const PIN = () => localStorage.getItem("hy-seat-demo-pin") || "2027";
    const chk = (pin) => { if (String(pin) !== PIN()) fail("BAD_PIN"); };
    return {
      mode: "demo",
      async get(token) { const d = load(), s = d.state; if (!s.token || s.token !== token) return delay({ locked: true, phase: s.phase });
        return delay({ locked: false, phase: s.phase, title: s.title, deadline: s.deadline, tables: s.tables, roster: s.roster, seats: seatsJson(d) }); },
      async mine(token, device) { const d = load(); if (d.state.token !== token) return delay(null); const x = d.seats.find((z) => z.device === device); return delay(x ? { name: x.name, table_no: x.table_no } : null); },
      async pick(token, device, name, table) {
        await delay(); const d = load(), s = d.state; name = String(name || "").trim();
        if (!s.token || s.token !== token) fail("BAD_TOKEN");
        if (s.phase !== "open") fail("NOT_OPEN");
        if (!name || name.length > 40) fail("BAD_NAME");
        if (s.roster.length && !s.roster.some((r) => r.name === name)) fail("BAD_NAME");
        const t = s.tables.find((x) => +x.no === +table); if (!t) fail("BAD_TABLE");
        const r = d.seats.find((x) => x.name === name);
        if (r && r.locked) fail("LOCKED_SEAT");
        if (r && r.device && r.device !== device) fail("NAME_TAKEN");
        if (d.seats.some((x) => x.device === device && x.name !== name)) fail("DEVICE_USED");
        if (r && r.table_no === +table) { r.device = device; save(d); return { name, table_no: +table }; }
        if (d.seats.filter((x) => x.table_no === +table).length >= t.cap) fail("TABLE_FULL");
        if (r) { r.table_no = +table; r.device = device; r.t = Date.now(); } else d.seats.push({ name, table_no: +table, device, locked: false, t: Date.now() });
        save(d); return { name, table_no: +table };
      },
      async leave(token, device) { await delay(); const d = load(); if (d.state.token !== token) fail("BAD_TOKEN"); if (d.state.phase !== "open") fail("NOT_OPEN");
        d.seats = d.seats.filter((x) => x.locked || x.device !== device); save(d); return "ok"; },
      admin: {
        async check(pin) { return delay(String(pin) === PIN()); },
        async setup(pin, o) { chk(pin); const d = load(); Object.assign(d.state, { title: o.title || "", deadline: o.deadline || "", tables: o.tables || [], roster: o.roster || [] });
          d.seats = d.seats.filter((x) => !x.locked);
          (o.vips || []).forEach((v) => { d.seats = d.seats.filter((x) => x.name !== v.name); d.seats.push({ name: v.name, table_no: +v.table_no, device: null, locked: true, tag: v.tag, t: Date.now() }); });
          save(d); return delay(seatsJson(d)); },
        async phase(pin, ph) { chk(pin); const d = load(); d.state.phase = ph; d.state.token = d.state.token || tok(); save(d); return delay({ phase: ph, token: d.state.token }); },
        async newToken(pin) { chk(pin); const d = load(); d.state.token = tok(); save(d); return delay(d.state.token); },
        async assign(pin, name, table) { chk(pin); const d = load(); const r = d.seats.find((x) => x.name === name);
          if (r) { r.table_no = +table; r.t = Date.now(); } else d.seats.push({ name, table_no: +table, device: null, locked: false, t: Date.now() }); save(d); return delay("ok"); },
        async remove(pin, name) { chk(pin); const d = load(); d.seats = d.seats.filter((x) => x.name !== name); save(d); return delay("ok"); },
        async unbind(pin, name) { chk(pin); const d = load(); const r = d.seats.find((x) => x.name === name); if (r) r.device = null; save(d); return delay("ok"); },
        async list(pin) { chk(pin); const d = load(), s = d.state; return delay({ phase: s.phase, token: s.token, title: s.title, deadline: s.deadline, tables: s.tables, roster: s.roster, seats: seatsJson(d) }); },
        async reset(pin, all) { chk(pin); const d = load(); d.seats = all ? [] : d.seats.filter((x) => x.locked); save(d); return delay("ok"); },
      },
    };
  }

  window.SeatAPI = {
    create(o) { o = o || {}; return (!o.demo && o.url && o.key) ? makeRemote(o.url, o.key) : makeDemo(); },
    message,
  };
})();
