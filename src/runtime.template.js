/* Locket Local v11.2: 30-second video, camera roll, captions and native audience picker.
 * No AI backend, image generation hooks, account profile rewriting, posting rewrites or network calls.
 */
(function () {
  "use strict";
  var VIDEO_SECONDS = 30;
  var DEFAULT_CAPTIONS = /*CAPTIONS_JSON*/[];
  var SETTINGS_HTML = /*SETTINGS_HTML*/"";
  var PREF_KEY = "locket-local.preferences.v1";
  var CSRF_KEY = "locket-local.v11.2.csrf";
  var DIAGNOSTIC_PREFIX = "locket-local.v11.2.event.";
  var EVENTS = ["hook request", "hook response", "revenuecat request ready", "revenuecat patched",
    "revenuecat skipped identity", "revenuecat skipped identity or subscriber", "revenuecat skipped schema",
    "revenuecat skipped status or body", "media request cache cleared", "media patched", "media skipped schema",
    "media skipped status or body", "media state NO_CHANGE", "media state EMPTY_CONFIG", "media state NO_TEMPLATE",
    "media missing state", "media unsupported state", "media invalid root", "media missing entries", "media invalid entries",
    "media invalid recording", "media response without full update", "captions patched", "captions skipped schema",
    "self-only picker configured", "media cache tag updated", "settings saved", "error invalid body or schema", "skipped route"];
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
    if (typeof console !== "undefined") console.log("[LL11.2] " + label);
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
    headers.etag = '"ll11.2-' + hash.toString(16) + '"';
    headers["Cache-Control"] = "no-store";
    diagnostic("media cache tag updated");
    return { body: serialized, headers: headers };
  }
  function settingsPage(notice) {
    var nonce = Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    if ($persistentStore.write(JSON.stringify({ value: nonce, expires: Date.now() + 600000 }), CSRF_KEY) === false) throw new Error("Storage unavailable");
    var prefs = readPreferences();
    var safeJSON = JSON.stringify({ captions: prefs.captions, defaults: DEFAULT_CAPTIONS }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    var message = prefs.invalid ? "Không đọc được chú thích đã lưu. Đang dùng bộ mặc định; bạn có thể chỉnh và lưu lại." : notice;
    return response(200, SETTINGS_HTML.replace("__SETTINGS_JSON__", function () { return safeJSON; })
      .replace("__CSRF__", function () { return nonce; }).replace("__NOTICE__", function () { return message; }));
  }
  function savePreferences(request) {
    if (String(request.method || "GET").toUpperCase() !== "POST") return response(405, "Cần gửi biểu mẫu từ trang tùy chỉnh.");
    var fields = {};
    try {
      if (typeof request.body !== "string" || request.body.length > 65536) throw new Error("Invalid form");
      request.body.split("&").forEach(function (part) {
        var pos = part.indexOf("=");
        if (pos < 0) return;
        var key = decodeURIComponent(part.slice(0, pos).replace(/\+/g, " "));
        if (key === "csrf" || key === "payload") fields[key] = decodeURIComponent(part.slice(pos + 1).replace(/\+/g, " "));
      });
      var origin = getHeader(request.headers, "Origin");
      var csrf = JSON.parse($persistentStore.read(CSRF_KEY) || "null");
      if (!isObject(csrf) || fields.csrf !== csrf.value || typeof csrf.expires !== "number" || Date.now() > csrf.expires ||
          (origin && origin !== "http://locket-local.test")) return response(403, "Biểu mẫu đã hết hạn. Mở lại http://locket-local.test/custom rồi lưu lại.");
      var prefs = JSON.parse(fields.payload);
      if (!isObject(prefs) || !validCaptions(prefs.captions)) return response(400, "Chú thích chưa hợp lệ. Giữ tối đa 32 câu, mỗi câu tối đa 100 ký tự, màu dạng #RRGGBB.");
      if ($persistentStore.write(JSON.stringify({ captions: prefs.captions }), PREF_KEY) === false) throw new Error("Write failed");
      $persistentStore.write("", CSRF_KEY);
      diagnostic("settings saved");
      return settingsPage("Đã lưu chú thích. Locket cập nhật khi ứng dụng tải cấu hình mới. Người xem được chọn trực tiếp trong Locket.");
    } catch (error) { return response(400, "Chưa lưu được. Mở lại trang tùy chỉnh và kiểm tra nội dung."); }
  }
  function statusPage() {
    var p = readPreferences();
    var html = '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Locket Local v11.2</title>' +
      '<style>body{font:16px system-ui;background:#111;color:#eee;margin:22px}article{border:1px solid #444;padding:12px;border-radius:12px;margin:10px 0}a{color:#9cc8ff}small{color:#aaa}</style>' +
      '<h1>Locket Local v11.2</h1><p>Quay 30 giây · ảnh thư viện · chú thích</p><p><a href="/custom">Chỉnh chú thích</a></p>' +
      '<p>Chọn <b>Riêng tư / Tất cả trực tiếp trong Locket</b>. Công tắc ép riêng tư trên web của v11 không còn áp dụng.</p>' +
      '<p>Số chú thích riêng: ' + p.captions.length + '</p><p>captions patched xác nhận đã tạo nhóm chú thích; media cache tag updated xác nhận đã cập nhật mã cache theo nội dung. Các mục này chưa chứng minh giao diện đã áp dụng. Số chú thích riêng bằng 0 nghĩa là danh sách lưu đang rỗng. Kiểm tra trên Locket.</p>';
    EVENTS.forEach(function (label, index) {
      var e = readEvent(index);
      if (e) html += '<article>' + label + '<br><b>OBSERVED ' + e.count + '</b><br><small>' + e.last + '</small></article>';
    });
    return response(200, html + '<p>Chỉ lưu tùy chỉnh chú thích và nhãn/bộ đếm/thời điểm. Không lưu ảnh, URL ảnh, token hay nội dung bài gửi.</p></html>');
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
    if (request && /^http:\/\/locket-local\.test\/custom\/?$/.test(request.url || "")) return finish(settingsPage("Các tùy chỉnh chỉ lưu trên iPhone của bạn."));
    if (request && request.url === "http://locket-local.test/custom/save") return finish(savePreferences(request));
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
