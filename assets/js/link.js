/* =========================================================
   操作台 ⇄ 大屏 窗口通信
   同一台电脑、同一个浏览器配置里的两个窗口之间实时传消息：
   · BroadcastChannel（主通道）
   · window.postMessage（兜底：操作台打开的大屏窗口 / 大屏的 opener）
   同一条消息可能从两条通道到达，按 id 去重。
   ========================================================= */
(function () {
  const CH = "duilian-link-v1";
  const ROLE = (document.body && document.body.dataset.role) || "page";
  let bc = null;
  try { bc = new BroadcastChannel(CH); } catch (e) {}
  const handlers = [];
  const seen = new Set(), order = [];
  const peers = new Set(); // 直接打开的窗口

  function deliver(m) {
    if (!m || m.__dl !== 1 || m.from === ROLE) return;
    if (seen.has(m.id)) return;
    seen.add(m.id); order.push(m.id);
    if (order.length > 300) seen.delete(order.shift());
    handlers.forEach((h) => { try { h(m); } catch (e) { console.warn(e); } });
  }
  if (bc) bc.onmessage = (e) => deliver(e.data);
  window.addEventListener("message", (e) => deliver(e.data));

  function send(type, data) {
    const m = Object.assign({ __dl: 1, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), from: ROLE, type }, data || {});
    if (bc) { try { bc.postMessage(m); } catch (e) {} }
    peers.forEach((w) => { try { if (w && !w.closed) w.postMessage(m, "*"); else peers.delete(w); } catch (e) {} });
    if (window.opener) { try { window.opener.postMessage(m, "*"); } catch (e) {} }
  }

  window.LINK = { send, on: (h) => handlers.push(h), peers, role: ROLE };
})();
