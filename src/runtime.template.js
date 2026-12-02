/* Locket Local v11.3: 30-second video, camera roll, captions and native audience picker.
 * No AI backend, image generation hooks, account profile rewriting, posting rewrites or external network calls.
 */
(function () {
  "use strict";
  var VIDEO_SECONDS = 30;
  var DEFAULT_CAPTIONS = /*CAPTIONS_JSON*/[];
  var SETTINGS_HTML = /*SETTINGS_HTML*/"";
  var PREF_KEY = "locket-local.preferences.v1";
  var CSRF_KEY = "locket-local.form-tokens.v1";
  var DIAGNOSTIC_PREFIX = "locket-local.v11.3.event.";
  var EVENTS = ["hook request", "hook response", "revenuecat request ready", "revenuecat patched",
    "revenuecat skipped identity", "revenuecat skipped identity or subscriber", "revenuecat skipped schema",
    "revenuecat skipped status or body", "media request cache cleared", "media patched", "media skipped schema",
    "media skipped status or body", "media state NO_CHANGE", "media state EMPTY_CONFIG", "media state NO_TEMPLATE",
    "media missing state", "media unsupported state", "media invalid root", "media missing entries", "media invalid entries",
    "media invalid recording", "media response without full update", "captions patched", "captions skipped schema",
    "self-only picker configured", "media cache tag updated", "settings saved", "form token issued", "settings form rejected", "settings save failed", "error invalid body or schema", "skipped route"];
  var done = false;

  function finish(value) { if (!done) { done = true; $done(value); } }
  function readEvent(index) {
    try {
      var e = JSON.parse($persistentStore.read(DIAGNOSTIC_PREFIX + index) || "null");
      if (isObject(e) && typeof e.count === "number" && e.count >= 0 && e.count <= 1000000 && Math.floor(e.count) === e.count &&
          typeof e.last === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(e.last)) return e;
    } catch (error) {}
    return null;
  }
  function diagnostic(label) {
    var index = EVENTS.indexOf(label);
    if (index < 0) return;
    if (typeof console !== "undefined") console.log("[LL11.3] " + label);
    try {
      var old = readEvent(index);
      $persistentStore.write(JSON.stringify({ count: old ? Math.min(old.count + 1, 1000000) : 1, last: new Date().toISOString() }), DIAGNOSTIC_PREFIX + index);
    } catch (error) {}
  }
  function validCaptions(rows) {
    if (!Array.isArray(rows) || rows.length > 32) return false;
    var ids = Object.create(null);
    return rows.every(function (row) {
      if (!Array.isArray(row) || row.length !== 5 || typeof row[0] !== "string" || !/^[a-z0-9_]{1,64}$/.test(row[0]) ||
          Object.prototype.hasOwnProperty.call(ids, row[0]) || typeof row[1] !== "string" || !row[1].trim() || row[1].length > 100 ||
          typeof row[2] !== "string" || row[2].length > 24 || typeof row[3] !== "string" || typeof row[4] !== "string" ||
          !/^#[a-f0-9]{6}$/i.test(row[3]) || !/^#[a-f0-9]{6}$/i.test(row[4])) return false;
      ids[row[0]] = true;
      return true;
    });
  }
  function readPreferences() {
    try {
      var raw = $persistentStore.read(PREF_KEY);
      if (!raw) return { captions: DEFAULT_CAPTIONS };
      var p = JSON.parse(raw);
      // Preserve v11 captions, but never carry its global audience override forward.
      if (isObject(p) && validCaptions(p.captions)) return { captions: p.captions };
    } catch (error) {}
    // Preferences now affect captions only; posting audiences belong to Locket.
    return { captions: DEFAULT_CAPTIONS, invalid: true };
  }
  function response(status, body, contentType) {
    return { response: { status: status, headers: { "Content-Type": contentType || "text/html; charset=utf-8", "Cache-Control": "no-store" }, body: body } };
  }
  function mediaReply(body, original) {
    var serialized = JSON.stringify(body), hash = 2166136261;
    // An upstream ETag describes the unmodified template. SDKs that compare
    // ETags before activate() must see a new tag when local settings change.
    // This is a content fingerprint, not an authentication/security token.
    for (var i = 0; i < serialized.length; i++) {
      hash ^= serialized.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    var headers = {};
    Object.keys(original.headers || {}).forEach(function (key) {
      if (!/^(etag|content-length|content-encoding|cache-control)$/i.test(key)) headers[key] = original.headers[key];
    });
    headers.etag = '"ll11.3-' + hash.toString(16) + '"';
    headers["Cache-Control"] = "no-store";
    diagnostic("media cache tag updated");
    return { body: serialized, headers: headers };
  }
  function readFormTokens() {
    try {
      var tokens = JSON.parse($persistentStore.read(CSRF_KEY) || "[]");
      if (Array.isArray(tokens)) return tokens.filter(function (t) {
        return isObject(t) && typeof t.value === "string" && t.value.length > 0 && t.value.length <= 128 &&
          typeof t.expires === "number" && isFinite(t.expires) && t.expires > 0;
      }).slice(-16);
    } catch (error) {}
    return [];
  }
  function issueFormToken() {
    var now = Date.now();
    var tokens = readFormTokens().filter(function (t) { return t.expires >= now; });
    var token = { value: now.toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2), expires: now + 7200000 };
    tokens.push(token);
    if ($persistentStore.write(JSON.stringify(tokens.slice(-16)), CSRF_KEY) === false) throw new Error("Storage unavailable");
    diagnostic("form token issued");
    return token;
  }
  function validFormOrigin(request) {
    var origin = getHeader(request.headers, "Origin");
    return !origin || /^http:\/\/locket-local\.test(?::80)?$/i.test(origin);
  }
  function formResult(request, status, code, message) {
    if (/application\/json/i.test(getHeader(request.headers, "Accept"))) {
      return response(status, JSON.stringify({ ok: status === 200, code: code, message: message }), "application/json; charset=utf-8");
    }
    if (status === 200) return settingsPage(message);
    return response(status, message + ' <a href="http://locket-local.test/custom?v=11.3">Mở lại trang tùy chỉnh</a>');
  }
  function formToken(request) {
    if (String(request.method || "GET").toUpperCase() !== "GET") return formResult(request, 405, "FORM_METHOD", "Mở trang tùy chỉnh để lưu.");
    if (!validFormOrigin(request)) return formResult(request, 403, "FORM_ORIGIN", "Hãy mở trang tùy chỉnh trực tiếp trong Safari trên iPhone.");
    try {
      var token = issueFormToken();
      return response(200, JSON.stringify({ ok: true, csrf: token.value, expires: token.expires }), "application/json; charset=utf-8");
    } catch (error) { return formResult(request, 500, "FORM_STORAGE", "Chưa đọc/ghi được tùy chỉnh trong Shadowrocket. Nội dung đang sửa vẫn được giữ trên trang."); }
  }
  function settingsPage(notice) {
    var token = issueFormToken(), prefs = readPreferences();
    var safeJSON = JSON.stringify({ captions: prefs.captions, defaults: DEFAULT_CAPTIONS }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    var message = prefs.invalid ? "Không đọc được chú thích đã lưu. Đang dùng bộ mặc định; bạn có thể chỉnh và lưu lại." : notice;
    return response(200, SETTINGS_HTML.replace("__SETTINGS_JSON__", function () { return safeJSON; })
      .replace("__CSRF__", function () { return token.value; }).replace("__NOTICE__", function () { return message; }));
  }
  function savePreferences(request) {
    if (String(request.method || "GET").toUpperCase() !== "POST") return formResult(request, 405, "FORM_METHOD", "Cần gửi biểu mẫu từ trang tùy chỉnh.");
    if (!validFormOrigin(request)) { diagnostic("settings form rejected"); return formResult(request, 403, "FORM_ORIGIN", "Hãy mở trang tùy chỉnh trực tiếp trong Safari trên iPhone."); }
    var fields = {};
    try {
      if (typeof request.body !== "string" || request.body.length > 65536) throw new Error("Invalid form");
      request.body.split("&").forEach(function (part) {
        var pos = part.indexOf("=");
        if (pos < 0) return;
        var key = decodeURIComponent(part.slice(0, pos).replace(/\+/g, " "));
        if (key === "csrf" || key === "payload") {
          if (Object.prototype.hasOwnProperty.call(fields, key)) throw new Error("Duplicate field");
          fields[key] = decodeURIComponent(part.slice(pos + 1).replace(/\+/g, " "));
        }
      });
      var tokens = readFormTokens(), token = null;
      tokens.some(function (t) { if (t.value === fields.csrf) { token = t; return true; } return false; });
      if (!token || Date.now() > token.expires) {
        diagnostic("settings form rejected");
        return formResult(request, 403, token ? "FORM_TOKEN_EXPIRED" : "FORM_TOKEN_INVALID", "Mã biểu mẫu cần làm mới. Nội dung bạn đang chỉnh vẫn được giữ; bấm Lưu để thử lại.");
      }
      var prefs = JSON.parse(fields.payload);
      if (!isObject(prefs) || !validCaptions(prefs.captions)) return formResult(request, 400, "FORM_DATA", "Chú thích chưa hợp lệ. Giữ tối đa 32 câu, mỗi câu tối đa 100 ký tự, màu dạng #RRGGBB.");
      if ($persistentStore.write(JSON.stringify({ captions: prefs.captions }), PREF_KEY) === false) {
        diagnostic("settings save failed");
        return formResult(request, 500, "FORM_STORAGE", "Chưa ghi được tùy chỉnh trong Shadowrocket. Nội dung bạn đang chỉnh vẫn được giữ; thử lưu lại.");
      }
      // Consume only the submitted form token. Other open tabs remain valid.
      try { $persistentStore.write(JSON.stringify(tokens.filter(function (t) { return t.value !== token.value && t.expires >= Date.now(); })), CSRF_KEY); } catch (error) {}
      diagnostic("settings saved");
      return formResult(request, 200, "SAVED", "Đã lưu chú thích. Locket cập nhật khi ứng dụng tải cấu hình mới. Người xem được chọn trực tiếp trong Locket.");
    } catch (error) { return formResult(request, 400, "FORM_DATA", "Chưa lưu được dữ liệu này. Nội dung đang chỉnh vẫn được giữ; kiểm tra lại chú thích."); }
  }
  function statusPage() {
    var p = readPreferences();
    var html = '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Locket Local v11.3</title>' +
      '<style>body{font:16px system-ui;background:#111;color:#eee;margin:22px}article{border:1px solid #444;padding:12px;border-radius:12px;margin:10px 0}a{color:#9cc8ff}small{color:#aaa}</style>' +
      '<h1>Locket Local v11.3</h1><p>Quay 30 giây · ảnh thư viện · chú thích</p><p><a href="/custom">Chỉnh chú thích</a></p>' +
      '<p>Chọn <b>Riêng tư / Tất cả trực tiếp trong Locket</b>. Công tắc ép riêng tư trên web của v11 không còn áp dụng.</p>' +
      '<p>Số chú thích riêng: ' + p.captions.length + '</p><p>captions patched xác nhận đã tạo nhóm chú thích; media cache tag updated xác nhận đã cập nhật mã cache theo nội dung. Các mục này chưa chứng minh giao diện đã áp dụng. Số chú thích riêng bằng 0 nghĩa là danh sách lưu đang rỗng. Kiểm tra trên Locket.</p>';
    EVENTS.forEach(function (label, index) {
      var e = readEvent(index);
      if (e) html += '<article>' + label + '<br><b>OBSERVED ' + e.count + '</b><br><small>' + e.last + '</small></article>';
    });
    return response(200, html + '<p>Chỉ lưu tùy chỉnh chú thích và nhãn/bộ đếm/thời điểm. Không lưu ảnh, URL ảnh, token đăng nhập hay nội dung bài gửi.</p></html>');
  }

/*CORE_FUNCTIONS*/

  function revenueCat(request, reply) {
    if (!reply) {
      if (!hasLocketIdentity(request.headers)) { diagnostic("revenuecat skipped identity"); return {}; }
      var headers = {};
      Object.keys(request.headers || {}).forEach(function (key) { if (!/^(x-revenuecat-etag|if-none-match|if-modified-since)$/i.test(key)) headers[key] = request.headers[key]; });
      diagnostic("revenuecat request ready"); return { headers: headers };
    }
    if (!successful(reply) || typeof reply.body !== "string") { diagnostic("revenuecat skipped status or body"); return {}; }
    var body = JSON.parse(reply.body), subscriber = isObject(body) && body.subscriber;
    if (!isObject(subscriber) || !(hasLocketIdentity(request.headers) || (!getHeader(request.headers, "X-Client-Bundle-ID") && hasLocketProduct(subscriber)))) {
      diagnostic("revenuecat skipped identity or subscriber"); return {};
    }
    if ((subscriber.subscriptions !== undefined && !isObject(subscriber.subscriptions)) || (subscriber.entitlements !== undefined && !isObject(subscriber.entitlements))) {
      diagnostic("revenuecat skipped schema"); return {};
    }
    var product = "locket_1600_1y", purchased = "2020-01-01T00:00:00Z", expires = "2099-01-01T00:00:00Z";
    subscriber.subscriptions = subscriber.subscriptions || {};
    subscriber.entitlements = subscriber.entitlements || {};
    subscriber.subscriptions[product] = { purchase_date: purchased, original_purchase_date: purchased, expires_date: expires,
      grace_period_expires_date: null, billing_issues_detected_at: null, unsubscribe_detected_at: null, refunded_at: null,
      auto_resume_date: null, period_type: "normal", store: "app_store", ownership_type: "PURCHASED", is_sandbox: false };
    subscriber.entitlements.Gold = { product_identifier: product, purchase_date: purchased, original_purchase_date: purchased,
      expires_date: expires, grace_period_expires_date: null, ownership_type: "PURCHASED", store: "app_store" };
    diagnostic("revenuecat patched"); return { body: JSON.stringify(body) };
  }

  var request = typeof $request === "undefined" ? null : $request;
  var reply = typeof $response === "undefined" ? null : $response;
  try {
    if (request && /^http:\/\/locket-local\.test\/custom\/?(?:\?[^#]*)?$/.test(request.url || "")) return finish(settingsPage("Bản v11.3 · Các tùy chỉnh chỉ lưu trên iPhone của bạn."));
    if (request && request.url === "http://locket-local.test/custom/save") return finish(savePreferences(request));
    if (request && request.url === "http://locket-local.test/custom/token") return finish(formToken(request));
    if (request && /^http:\/\/locket-local\.test\/status(?:\?[^#]*)?$/.test(request.url || "")) return finish(statusPage());
    diagnostic(reply ? "hook response" : "hook request");
    if (request && /^https:\/\/firebaseremoteconfig\.googleapis\.com\/v1\/projects\/locket-4252a\/[^#]+$/.test(request.url || "")) {
      if (!reply) {
        var headers = {};
        Object.keys(request.headers || {}).forEach(function (key) { if (!/^(if-none-match|if-modified-since)$/i.test(key)) headers[key] = request.headers[key]; });
        diagnostic("media request cache cleared"); return finish({ headers: headers });
      }
      if (!successful(reply) || typeof reply.body !== "string") { diagnostic("media skipped status or body"); return finish({}); }
      var body = JSON.parse(reply.body);
      if (mediaConfig(body)) { diagnostic("media patched"); return finish(mediaReply(body, reply)); }
      if (isObject(body) && ["NO_CHANGE", "EMPTY_CONFIG", "NO_TEMPLATE"].indexOf(body.state) >= 0) diagnostic("media response without full update");
      else diagnostic("media skipped schema");
      return finish({});
    }
    if (request && /^https:\/\/api\.(?:revenuecat|rc-backup)\.com\/v1\/(?:receipts|subscribers\/[^/?#]+)\/?(?:\?[^#]*)?$/.test(request.url || "")) return finish(revenueCat(request, reply));
    diagnostic("skipped route"); finish({});
  } catch (error) {
    diagnostic("error invalid body or schema");
    if (request && /^http:\/\/locket-local\.test\//.test(request.url || "")) return finish(response(500, "Chưa đọc/lưu được tùy chỉnh. Kiểm tra module và mở lại trang."));
    finish({});
  }
}());
