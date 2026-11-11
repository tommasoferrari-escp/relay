/*! Relay browser SDK. Apache-2.0. Opens the Relay consent window and reports the outcome. */
(function () {
  "use strict";
  var script = document.currentScript;
  var base = script && script.src ? new URL(script.src).origin : window.location.origin;

  // Only messages that come from the Relay origin AND from the window we opened are trusted.
  function accept(event, relayOrigin, popup) {
    return !!event && event.origin === relayOrigin && event.source === popup && !!event.data &&
      typeof event.data === "object" && typeof event.data.type === "string" && event.data.type.indexOf("relay:") === 0;
  }

  /**
   * Relay.open({ linkToken, fallback?, display? }) where linkToken is a string or a promise of one.
   * On Relay's own origin the approval shows as a dialog in the page; everywhere else it is a separate pop-up window (display: "popup" forces that) -> Promise<{ status: "granted", grant_id } | { status: "declined" } | { status: "closed" }>
   * The page only ever receives an opaque grant id. Create link tokens on your server, never in the browser.
   */
  // The approval as a dialog inside the page. Only used when the page is on Relay's own origin: Relay refuses to be framed anywhere else.
  function openDialog(opts, origin, target) {
    return new Promise(function (resolve, reject) {
      var given = opts.linkToken;
      var prevOverflow = document.documentElement.style.overflow;
      var shade = document.createElement("div");
      shade.setAttribute("role", "dialog");
      shade.setAttribute("aria-modal", "true");
      shade.setAttribute("aria-label", "Relay approval");
      shade.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;background:rgba(20,18,16,.45);opacity:0;transition:opacity .22s ease";
      var box = document.createElement("div");
      box.style.cssText = "width:min(480px,100%);height:min(720px,100%);background:#fff;border-radius:24px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.28);transform:translateY(18px) scale(.98);transition:transform .32s cubic-bezier(.16,1,.3,1);display:grid;place-items:center;font:16px system-ui,sans-serif;color:#666";
      box.textContent = "Opening Relay\u2026";
      var frame = document.createElement("iframe");
      frame.title = "Relay approval";
      frame.style.cssText = "width:100%;height:100%;border:0;display:block";
      shade.appendChild(box);
      document.body.appendChild(shade);
      document.documentElement.style.overflow = "hidden";
      requestAnimationFrame(function () { shade.style.opacity = "1"; box.style.transform = "none"; });
      var settled = false, closed = false;
      function settle(result, error) { if (settled) return; settled = true; if (error) reject(error); else resolve(result); }
      function close() {
        if (closed) return;
        closed = true;
        window.removeEventListener("message", onMessage);
        document.removeEventListener("keydown", onKey);
        document.documentElement.style.overflow = prevOverflow;
        shade.style.opacity = "0";
        setTimeout(function () { shade.remove(); }, 240);
        settle({ status: "closed" });
      }
      function onMessage(event) {
        if (!accept(event, origin, frame.contentWindow)) return;
        if (event.data.type === "relay:granted" && typeof event.data.grant_id === "string") settle({ status: "granted", grant_id: event.data.grant_id });
        else if (event.data.type === "relay:declined") settle({ status: "declined" });
        else if (event.data.type === "relay:close") close();
      }
      function onKey(e) { if (e.key === "Escape") close(); }
      shade.addEventListener("mousedown", function (e) { if (e.target === shade) close(); });
      window.addEventListener("message", onMessage);
      document.addEventListener("keydown", onKey);
      Promise.resolve(given).then(function (t) {
        if (typeof t !== "string") throw new Error("linkToken is required");
        if (closed) return;
        frame.src = target(t);
        box.textContent = "";
        box.appendChild(frame);
      }).catch(function (e) { close(); settled = false; settle(null, e instanceof Error ? e : new Error("link_failed")); });
    });
  }

  function open(opts) {
    return new Promise(function (resolve, reject) {
      var given = opts && opts.linkToken;
      if (typeof given !== "string" && !(given && typeof given.then === "function")) return reject(new Error("linkToken is required"));
      var origin = opts.baseUrl ? new URL(opts.baseUrl).origin : base;
      var target0 = function (token) { return origin + "/connect/" + encodeURIComponent(token); };
      if (opts.display !== "popup" && origin === window.location.origin) return openDialog(opts, origin, target0).then(resolve, reject);
      var w = 480, h = 720;
      var left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2)), top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
      var features = "popup=yes,width=" + w + ",height=" + h + ",left=" + left + ",top=" + top + ",menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=no";
      var target = function (token) { return origin + "/connect/" + encodeURIComponent(token); };
      // Open the window in the same tick as the click. Browsers only allow a pop-up window straight from a user action,
      // so when the link token is still being fetched (a promise), the window opens empty first and is pointed at Relay after.
      var popup = window.open(typeof given === "string" ? target(given) : "about:blank", "relay-connect", features);
      var tokenReady = typeof given === "string" ? Promise.resolve(given) : Promise.resolve(given);
      if (!popup) {
        // Pop-ups are blocked (common in in-app browsers). With fallback "redirect" the consent screen opens as a full page
        // and Relay sends the person back to the link token's return_url; read the outcome there with Relay.completed().
        if (opts.fallback === "redirect") { tokenReady.then(function (t) { window.location.assign(target(t)); }, reject); return; }
        return reject(new Error("popup_blocked"));
      }
      if (typeof given !== "string") {
        try { popup.document.title = "Relay"; popup.document.body.style.cssText = "margin:0;display:grid;place-items:center;height:100vh;font:16px system-ui,sans-serif;color:#555"; popup.document.body.textContent = "Opening Relay\u2026"; } catch (e) { /* not writable: ignore */ }
        tokenReady.then(function (t) {
          if (typeof t !== "string") throw new Error("linkToken is required");
          popup.location.replace(target(t));
        }).catch(function (e) { try { popup.close(); } catch (x) { /* already closed */ } finish(null, e instanceof Error ? e : new Error("link_failed")); });
      }
      var done = false;
      function finish(result, error) {
        if (done) return;
        done = true;
        window.removeEventListener("message", onMessage);
        clearInterval(timer);
        if (error) reject(error); else resolve(result);
      }
      function onMessage(event) {
        if (!accept(event, origin, popup)) return;
        if (event.data.type === "relay:granted" && typeof event.data.grant_id === "string") finish({ status: "granted", grant_id: event.data.grant_id });
        else if (event.data.type === "relay:declined") finish({ status: "declined" });
      }
      window.addEventListener("message", onMessage);
      var timer = setInterval(function () { if (popup.closed) finish({ status: "closed" }); }, 400);
    });
  }

  /**
   * After a full-page consent, Relay returns the person to return_url with ?relay_status=granted&relay_grant=gr_...
   * Relay.completed() reads that once, removes it from the address bar, and returns the same shape Relay.open resolves to (or null).
   */
  function completed() {
    var q = new URLSearchParams(window.location.search);
    var status = q.get("relay_status");
    if (!status) return null;
    var grant = q.get("relay_grant");
    q.delete("relay_status"); q.delete("relay_grant");
    var rest = q.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? "?" + rest : "") + window.location.hash);
    if (status === "granted" && grant && /^gr_[A-Za-z0-9_-]{8,60}$/.test(grant)) return { status: "granted", grant_id: grant };
    return { status: "declined" };
  }

  window.Relay = { open: open, completed: completed, _accept: accept, origin: base };
})();
