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
   * Relay.open({ linkToken, fallback? }) -> Promise<{ status: "granted", grant_id } | { status: "declined" } | { status: "closed" }>
   * The page only ever receives an opaque grant id. Create link tokens on your server, never in the browser.
   */
  function open(opts) {
    return new Promise(function (resolve, reject) {
      if (!opts || typeof opts.linkToken !== "string") return reject(new Error("linkToken is required"));
      var origin = opts.baseUrl ? new URL(opts.baseUrl).origin : base;
      var w = 460, h = 780;
      var left = Math.max(0, (window.screen.width - w) / 2), top = Math.max(0, (window.screen.height - h) / 2);
      var popup = window.open(origin + "/connect/" + encodeURIComponent(opts.linkToken), "relay-connect", "popup=yes,width=" + w + ",height=" + h + ",left=" + left + ",top=" + top);
      if (!popup) {
        // Pop-ups are blocked (common in in-app browsers). With fallback "redirect" the consent screen opens as a full page
        // and Relay sends the person back to the link token's return_url; read the outcome there with Relay.completed().
        if (opts.fallback === "redirect") { window.location.assign(origin + "/connect/" + encodeURIComponent(opts.linkToken)); return; }
        return reject(new Error("popup_blocked"));
      }
      var done = false;
      function finish(result) {
        if (done) return;
        done = true;
        window.removeEventListener("message", onMessage);
        clearInterval(timer);
        resolve(result);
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
