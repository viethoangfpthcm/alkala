/* Locket Local v11: 30-second video, camera roll, captions and opt-in self-only posts.
 * No AI backend, image generation hooks, account profile rewriting or network calls.
 */
(function () {
  "use strict";
  var VIDEO_SECONDS = 30;
  var DEFAULT_CAPTIONS = /*CAPTIONS_JSON*/[];
  var SETTINGS_HTML = /*SETTINGS_HTML*/"";
  var PREF_KEY = "locket-local.preferences.v1";
  var CSRF_KEY = "locket-local.v11.csrf";
  var DIAGNOSTIC_PREFIX = "locket-local.v11.event.";
  var EVENTS = ["hook request", "hook response", "revenuecat request ready", "revenuecat patched",
    "revenuecat skipped identity", "revenuecat skipped identity or subscriber", "revenuecat skipped schema",
    "revenuecat skipped status or body", "media request cache cleared", "media patched", "media skipped schema",
    "media skipped status or body", "media state NO_CHANGE", "media state EMPTY_CONFIG", "media state NO_TEMPLATE",
    "media missing state", "media unsupported state", "media invalid root", "media missing entries", "media invalid entries",
    "media invalid recording", "media response without full update", "captions patched", "captions skipped schema",
    "private request prepared", "private request blocked", "private request accepted", "private server confirmed",
    "private confirmation missing", "private server rejected", "settings saved", "error invalid body or schema", "skipped route"];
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
    if (typeof console !== "undefined") console.log("[LL11] " + label);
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
      if (!raw) return { privateMode: false, captions: DEFAULT_CAPTIONS };
      var p = JSON.parse(raw);
      if (isObject(p) && typeof p.privateMode === "boolean" && validCaptions(p.captions)) return p;
    } catch (error) {}
    // Ambiguous/corrupt settings must not silently turn a private post public.
    return { privateMode: null, captions: DEFAULT_CAPTIONS, invalid: true };
  }
  function response(status, body, contentType) {
    return { response: { status: status, headers: { "Content-Type": contentType || "text/html; charset=utf-8", "Cache-Control": "no-store" }, body: body } };
  }
  function settingsPage(notice) {
    var nonce = Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    if ($persistentStore.write(JSON.stringify({ value: nonce, expires: Date.now() + 600000 }), CSRF_KEY) === false) throw new Error("Storage unavailable");
    var prefs = readPreferences();
    var safeJSON = JSON.stringify(prefs).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    var message = prefs.invalid ? "Cấu hình lưu bị lỗi. Các yêu cầu gửi bài sẽ bị chặn cho đến khi bạn lưu lại tùy chỉnh." : notice;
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
      if (!isObject(prefs) || typeof prefs.privateMode !== "boolean" || !validCaptions(prefs.captions)) return response(400, "Chú thích chưa hợp lệ. Giữ tối đa 32 câu, mỗi câu tối đa 100 ký tự, màu dạng #RRGGBB.");
      if ($persistentStore.write(JSON.stringify({ privateMode: prefs.privateMode, captions: prefs.captions }), PREF_KEY) === false) throw new Error("Write failed");
      $persistentStore.write("", CSRF_KEY);
      diagnostic("settings saved");
      return settingsPage("Đã lưu. Chế độ người xem có hiệu lực với lần gửi tiếp theo. Chú thích trong Locket đổi khi ứng dụng tải cấu hình mới.");
    } catch (error) { return response(400, "Chưa lưu được. Mở lại trang tùy chỉnh và kiểm tra nội dung."); }
  }
  function statusPage() {
    var p = readPreferences();
    var html = '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Locket Local v11</title>' +
      '<style>body{font:16px system-ui;background:#111;color:#eee;margin:22px}article{border:1px solid #444;padding:12px;border-radius:12px;margin:10px 0}a{color:#9cc8ff}small{color:#aaa}</style>' +
      '<h1>Locket Local v11</h1><p>Quay 30 giây · ảnh thư viện · chú thích</p><p><a href="/custom">Chỉnh chú thích và chế độ chỉ mình tôi</a></p>' +
      '<p>Chỉ mình tôi: <b>' + (p.privateMode === true ? 'BẬT' : p.privateMode === false ? 'TẮT — dùng người nhận trong Locket' : 'CẤU HÌNH LỖI — chặn gửi') + '</b></p>' +
      '<p>Số chú thích riêng: ' + p.captions.length + '</p><p>OBSERVED chỉ xác nhận nhánh script đã chạy. Chế độ riêng tư và việc giữ chuỗi cần kiểm tra trên Locket; chuỗi do máy chủ quyết định.</p>';
    EVENTS.forEach(function (label, index) {
      var e = readEvent(index);
      if (e) html += '<article>' + label + '<br><b>OBSERVED ' + e.count + '</b><br><small>' + e.last + '</small></article>';
    });
    return response(200, html + '<p>Chỉ lưu tùy chỉnh của bạn và nhãn/bộ đếm/thời điểm. Không lưu ảnh, URL ảnh, token hay nội dung bài gửi.</p></html>');
  }
  function blockPrivate() {
    diagnostic("private request blocked");
    return response(409, JSON.stringify({ error: { status: "FAILED_PRECONDITION", message: "Private mode blocked an unsupported post. Open http://locket-local.test/custom" },
      result: { status: 409, errors: ["PRIVATE_MODE_BLOCKED"] } }), "application/json; charset=utf-8");
  }
  function todayVietnam() {
    var d = new Date(Date.now() + 7 * 3600000);
    return String(d.getUTCFullYear()) + ("0" + (d.getUTCMonth() + 1)).slice(-2) + ("0" + d.getUTCDate()).slice(-2);
  }
  function privatePost(request, prefs) {
    if (prefs.privateMode === false) return {};
    try {
      if (prefs.privateMode !== true || !/^https:\/\/(?:api\.locketcamera\.com|us-central1-locket-4252a\.cloudfunctions\.net)\/postMomentV2\/?$/.test(request.url || "") ||
          String(request.method || "").toUpperCase() !== "POST" || typeof request.body !== "string" || request.body.length > 1048576) return blockPrivate();
      var encoding = getHeader(request.headers, "Content-Encoding");
      if (encoding && encoding.toLowerCase() !== "identity") return blockPrivate();
      var contentType = getHeader(request.headers, "Content-Type");
      if (contentType && !/^application\/json(?:\s*;|$)/i.test(contentType)) return blockPrivate();
      var body = JSON.parse(request.body), data = isObject(body) && body.data;
      if (!isObject(data) || typeof data.thumbnail_url !== "string" || !/^https:\/\//.test(data.thumbnail_url) ||
          (data.recipients !== undefined && !Array.isArray(data.recipients)) ||
          (data.sent_to_all !== undefined && typeof data.sent_to_all !== "boolean") ||
          (data.sent_to_self_only !== undefined && typeof data.sent_to_self_only !== "boolean")) return blockPrivate();
      var known = ["sent_to_all", "sent_to_self_only", "recipients"];
      var audience = /recipient|audience|sent.?to|group|visibility|private|privacy|receiver|friend|share|public|destination|target|channel/i;
      var unknownAudience = Object.keys(body).some(function (key) { return audience.test(key); }) ||
        Object.keys(data).some(function (key) { return audience.test(key) && known.indexOf(key) < 0; });
      if (unknownAudience) return blockPrivate();
      data.sent_to_self_only = true;
      data.sent_to_all = false;
      data.recipients = [];
      // Request today's real server-side update; never edit streak responses/counters.
      if (data.update_streak_for_yyyymmdd === undefined && data.restore_streak_for_yyyymmdd === undefined) {
        data.update_streak_for_yyyymmdd = { value: todayVietnam(), "@type": "type.googleapis.com/google.protobuf.Int64Value" };
      }
      var headers = {};
      Object.keys(request.headers || {}).forEach(function (key) { if (key.toLowerCase() !== "content-length") headers[key] = request.headers[key]; });
      diagnostic("private request prepared");
      return { body: JSON.stringify(body), headers: headers };
    } catch (error) { return blockPrivate(); }
  }
  function observePrivate(responseValue) {
    try {
      var b = JSON.parse(responseValue.body);
      if (!successful(responseValue) || !isObject(b) || !isObject(b.result) || b.result.status !== 200 || b.error || b.result.error ||
          (Array.isArray(b.result.errors) ? b.result.errors.length : b.result.errors)) { diagnostic("private server rejected"); return; }
      diagnostic("private request accepted");
      var d = b.result.data;
      if (isObject(d) && d.sent_to_self_only === true && d.sent_to_all === false && Array.isArray(d.recipients) && !d.recipients.length) diagnostic("private server confirmed");
      else diagnostic("private confirmation missing");
    } catch (error) { diagnostic("private server rejected"); }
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
  var prefs, post = request && /^https:\/\/(?:api\.locketcamera\.com|us-central1-locket-4252a\.cloudfunctions\.net)\/postMoment[^/?#]*\/?(?:\?[^#]*)?$/.test(request.url || "");
  try {
    if (request && /^http:\/\/locket-local\.test\/custom\/?$/.test(request.url || "")) return finish(settingsPage("Các tùy chỉnh chỉ lưu trên iPhone của bạn."));
    if (request && request.url === "http://locket-local.test/custom/save") return finish(savePreferences(request));
    if (request && /^http:\/\/locket-local\.test\/status(?:\?[^#]*)?$/.test(request.url || "")) return finish(statusPage());
    diagnostic(reply ? "hook response" : "hook request");
    if (post) {
      prefs = readPreferences();
      if (!reply) return finish(privatePost(request, prefs));
      if (prefs.privateMode === true) observePrivate(reply);
      return finish({});
    }
    if (request && /^https:\/\/firebaseremoteconfig\.googleapis\.com\/v1\/projects\/locket-4252a\/[^#]+$/.test(request.url || "")) {
      if (!reply) {
        var headers = {};
        Object.keys(request.headers || {}).forEach(function (key) { if (!/^(if-none-match|if-modified-since)$/i.test(key)) headers[key] = request.headers[key]; });
        diagnostic("media request cache cleared"); return finish({ headers: headers });
      }
      if (!successful(reply) || typeof reply.body !== "string") { diagnostic("media skipped status or body"); return finish({}); }
      var body = JSON.parse(reply.body);
      if (mediaConfig(body)) { diagnostic("media patched"); return finish({ body: JSON.stringify(body) }); }
      if (isObject(body) && ["NO_CHANGE", "EMPTY_CONFIG", "NO_TEMPLATE"].indexOf(body.state) >= 0) diagnostic("media response without full update");
      else diagnostic("media skipped schema");
      return finish({});
    }
    if (request && /^https:\/\/api\.(?:revenuecat|rc-backup)\.com\/v1\/(?:receipts|subscribers\/[^/?#]+)\/?(?:\?[^#]*)?$/.test(request.url || "")) return finish(revenueCat(request, reply));
    diagnostic("skipped route"); finish({});
  } catch (error) {
    diagnostic("error invalid body or schema");
    if (post && !reply) return finish(blockPrivate());
    if (request && /^http:\/\/locket-local\.test\//.test(request.url || "")) return finish(response(500, "Chưa đọc/lưu được tùy chỉnh. Kiểm tra module và mở lại trang."));
    finish({});
  }
}());
