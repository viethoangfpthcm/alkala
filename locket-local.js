/* Shadowrocket request/response hook, v10.4. Runs locally; no network calls.
 * Diagnostic logs contain fixed labels only, never request/response data.
 * Experimental client-side response override, not an App Store subscription.
 * Keep the private CA key on your device. See HUONG-DAN.txt.
 */
(function () {
  "use strict";
  var VIDEO_SECONDS = 30;
  // Native preset IDs cross-checked against the reference in NGUON.txt.
  // The app supplies their assets and performs generation through its service.
  var AI_FILTER_GROUPS = [
    { id: "alkala_ai_cute", title: { en: "AI · Dễ thương", vi: "AI · Dễ thương" },
      filter_ids: ["cutesy", "sticker_face", "flower_crown", "love_bug"] },
    { id: "alkala_ai_appearance", title: { en: "AI · Đổi diện mạo", vi: "AI · Đổi diện mạo" },
      filter_ids: ["bowling_ball", "blonde_bleached", "beard", "bob_cut", "buns", "mohawk", "braces", "bye_brows"] }
  ];
  // Edit this list to personalize captions. IDs must stay unique and stable.
  var PERSONAL_CAPTIONS = [
    ["low_battery", "Đã có mặt, chưa có pin", "🔋", "#243B55", "#141E30"],
    ["beta_self", "Bản thân hôm nay vẫn đang chạy thử", "🛠️", "#5B247A", "#1B1464"],
    ["life_plan", "Ảnh nét, kế hoạch cuộc đời thì chưa", "📸", "#134E5E", "#286B57"],
    ["loading", "Não đang tải, mặt đã lên hình", "🧠", "#403B4A", "#5B4968"],
    ["deadline", "Deadline đang đợi, tôi đang tạo dáng", "⏳", "#7B1E3C", "#B33752"],
    ["achievement", "Thành tựu hôm nay: có ảnh mới", "🏆", "#674100", "#946300"],
    ["check_in", "Đăng cho có mặt trong ngày của bạn", "💌", "#873B72", "#55305D"],
    ["pause_drama", "Tạm gác drama, đăng tấm đã", "🍿", "#7A2F16", "#A74423"],
    ["tiny_joy", "Niềm vui bé xíu, chiếm trọn khung hình", "🌱", "#1B5E45", "#287A59"],
    ["snack", "Đang tiết kiệm, trừ khoản ăn vặt", "🍟", "#8C3A10", "#B45B16"],
    ["sleepy", "Mắt mở cho đủ thủ tục", "😴", "#37316B", "#514684"],
    ["weekend", "Tâm hồn cuối tuần, lịch vẫn thứ hai", "🛋️", "#1C4E80", "#356D9B"],
    ["many_thoughts", "Trông bình thường, nghĩ đủ thứ", "💭", "#455A64", "#263238"],
    ["little_miss", "Một chút nhảm, một chút nhớ", "🫶", "#8E3153", "#B04C70"],
    ["no_plot", "Không có nội dung, chỉ có tôi", "🪄", "#5E2587", "#8738A6"],
    ["side_quest", "Nhiệm vụ phụ: làm bạn bật cười", "🎮", "#174C56", "#24747D"]
  ];
  var DIAGNOSTIC_PREFIX = "locket-local.v10.event.";
  var DIAGNOSTIC_EVENTS = [
    "hook request", "hook response", "revenuecat request ready",
    "revenuecat patched", "media patched", "revenuecat skipped identity",
    "revenuecat skipped identity or subscriber", "revenuecat skipped schema",
    "revenuecat skipped status or body", "media skipped schema",
    "media skipped status or body", "skipped route", "error invalid body or schema",
    "media request cache cleared", "media state NO_CHANGE", "media state EMPTY_CONFIG",
    "media state NO_TEMPLATE", "media missing state", "media unsupported state",
    "media invalid root", "media missing entries", "media invalid entries",
    "media invalid recording", "media response without full update",
    "captions patched", "captions skipped schema", "widget gates patched",
    "filters patched", "filters skipped schema", "filter theme gate patched",
    "account hook response", "account profile gold patched",
    "account profile skipped identity", "account profile skipped schema",
    "account profile skipped status or body"
  ];
  // Append only: retain v10's event indexes and counters for this diagnostic update.
  var AI_PROBE_PREFIXES = ["AI catalog", "AI generation"];
  var AI_PROBE_SIGNALS = [
    "response observed", "HTTP 200", "HTTP 400", "HTTP 401", "HTTP 403",
    "HTTP 404", "HTTP 409", "HTTP 429", "HTTP 500", "HTTP 502", "HTTP 503",
    "HTTP other", "HTTP unavailable", "body missing", "body not JSON",
    "JSON unexpected shape", "result present", "error present",
    "error unauthenticated", "error permission denied", "error failed precondition",
    "error resource exhausted", "error invalid argument", "error not found",
    "error internal", "error unavailable", "error unknown",
    "error mentions subscription", "error mentions preset"
  ];
  AI_PROBE_PREFIXES.forEach(function (prefix) {
    AI_PROBE_SIGNALS.forEach(function (signal) { DIAGNOSTIC_EVENTS.push(prefix + " " + signal); });
  });
  var AI_WRAPPER_SIGNALS = ["wrapped status present", "wrapped status 2xx", "wrapped status non-2xx", "wrapped error list present"];
  AI_PROBE_PREFIXES.forEach(function (prefix) {
    AI_WRAPPER_SIGNALS.forEach(function (signal) { DIAGNOSTIC_EVENTS.push(prefix + " " + signal); });
  });
  var AI_SHAPE_FIELDS = [
    "result", "data", "results", "success", "status", "state", "code", "message", "error", "details",
    "errors", "errorMessages", "error_messages", "messages", "validation_errors", "validationErrors", "non_field_errors",
    "reason", "detail", "status_code", "statusCode",
    "is_gold", "isGold", "gold", "Gold", "has_gold", "hasGold", "is_subscribed", "isSubscribed",
    "premium", "isPremium", "is_premium", "requiresGold", "requires_gold", "gold_required",
    "requires_subscription", "requiresSubscription", "is_locked", "isLocked", "locked",
    "can_view", "canView", "can_generate", "canGenerate", "is_preview", "isPreview", "preview",
    "is_paid", "isPaid", "is_blurred", "isBlurred", "blurred", "watermark", "subscription",
    "subscription_status", "subscriptionStatus", "entitlements", "account", "user", "profile",
    "image", "images", "url", "image_url", "imageUrl", "filtered_image_url", "filteredImageUrl",
    "filteredImage", "output", "output_url", "outputUrl", "output_image_url", "outputImageUrl",
    "image_path", "imagePath", "filtered_image_path", "filteredImagePath", "download_url", "downloadUrl",
    "original_url", "originalUrl", "generated_image_url", "generatedImageUrl", "blurred_image_url", "blurredImageUrl",
    "id", "uid", "task_id", "taskId", "job_id", "jobId", "filter", "filter_id", "filterId",
    "preset", "preset_id", "presetId", "filters", "items", "expiration", "expires_at", "expiresAt"
  ];
  var AI_SAFE_STATES = ["success", "completed", "complete", "pending", "processing", "failed", "locked",
    "requires_subscription", "gold_required", "free", "gold", "active", "inactive", "expired", "ready"];
  var AI_SHAPE_TYPES = ["object", "array", "string hidden", "URL hidden", "number hidden", "true", "false", "null", "unavailable"];
  AI_SAFE_STATES.forEach(function (state) { AI_SHAPE_TYPES.push("state " + state); });
  var AI_ERROR_WORDS = ("gold premium subscription subscribed subscriber not no is user required requires require missing invalid expired " +
    "unauthorized unauthenticated forbidden denied permission unavailable limit quota reached exceeded filter preset image generation generate " +
    "failed failure error token auth authentication authorization request unknown internal unsupported argument access account paid free trial " +
    "feature disabled enabled busy try again later too many requests rate exhausted blocked has have does do cannot needs need to be a an the " +
    "this for with and or only please you are must your of on in payment credits balance enough insufficient minimum maximum app check " +
    "appcheck attestation validation verification device integrity client version outdated unverified state precondition resource found bad " +
    "valid authenticate service subscriptionrequired goldrequired notgold notsubscribed locket").split(" ");

  function errorWordsKey(prefix) { return "locket-local.v10.errorwords." + (prefix === "AI catalog" ? "catalog" : "generation"); }

  function saveAiWords(prefix, messages) {
    try {
      if (typeof $persistentStore === "undefined" || typeof $persistentStore.write !== "function") return;
      var rows = messages.slice(0, 3).map(function (message) {
        var clean = message.replace(/(?:https?:\/\/|gs:\/\/|www\.)\S+|\S+@\S+/gi, " REDACTED ")
          .replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
        var tokens = clean.match(/[a-z]+/g) || [];
        var output = [];
        tokens.slice(0, 80).forEach(function (word) {
          var safe = AI_ERROR_WORDS.indexOf(word) >= 0 ? word : "[hidden]";
          if (safe !== "[hidden]" || output[output.length - 1] !== safe) output.push(safe);
        });
        return output.slice(0, 40);
      });
      $persistentStore.write(JSON.stringify({ last: new Date().toISOString(), rows: rows }), errorWordsKey(prefix));
    } catch (error) {}
  }

  function readAiWords(prefix) {
    try {
      if (typeof $persistentStore === "undefined" || typeof $persistentStore.read !== "function") return null;
      var value = JSON.parse($persistentStore.read(errorWordsKey(prefix)) || "null");
      if (!isObject(value) || typeof value.last !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.last) ||
          !Array.isArray(value.rows) || value.rows.length > 3 || value.rows.some(function (row) {
            return !Array.isArray(row) || row.length > 40 || row.some(function (word) {
              return AI_ERROR_WORDS.indexOf(word) < 0 && word !== "[hidden]";
            });
          })) return null;
      return value;
    } catch (error) { return null; }
  }

  function protocolStatusPath(path) {
    var parent = path.slice(0, -1).join(".");
    return ["$", "$.result", "$.data", "$.result.data"].indexOf(parent) >= 0 &&
      ["status", "code", "status_code", "statusCode"].indexOf(path[path.length - 1]) >= 0;
  }

  function protocolNumber(value) {
    if (typeof value !== "number" && typeof value !== "string") return null;
    var text = String(value);
    if (!/^(?:0|[1-9][0-9]{0,3})$/.test(text)) return null;
    return Number(text);
  }

  function shapeKey(prefix) { return "locket-local.v10.shape." + (prefix === "AI catalog" ? "catalog" : "generation"); }

  function saveAiShape(prefix, body) {
    try {
      if (typeof $persistentStore === "undefined" || typeof $persistentStore.write !== "function") return;
      var rows = [], seen = {}, visited = 0;
      function visit(value, path, depth) {
        if (++visited > 256 || rows.length >= 80 || depth > 6) return;
        var type = value === undefined ? "unavailable" : value === null ? "null" : Array.isArray(value) ? "array" :
          typeof value === "object" ? "object" : typeof value === "boolean" ? String(value) :
          typeof value === "number" ? "number hidden" : /^https?:\/\//i.test(String(value)) ? "URL hidden" : "string hidden";
        var field = path[path.length - 1];
        if (typeof value === "string" && ["status", "state", "subscription_status", "subscriptionStatus"].indexOf(field) >= 0 &&
            AI_SAFE_STATES.indexOf(value.toLowerCase()) >= 0) type = "state " + value.toLowerCase();
        if (protocolStatusPath(path) && protocolNumber(value) !== null) type = "protocol status " + protocolNumber(value);
        var signature = path.join(".") + ":" + type;
        if (!seen[signature]) { rows.push({ path: path, type: type }); seen[signature] = true; }
        if (Array.isArray(value)) {
          value.slice(0, 3).forEach(function (child) { visit(child, path.concat(["[]"]), depth + 1); });
        } else if (isObject(value)) {
          Object.keys(value).slice(0, 64).forEach(function (key) {
            // Unknown keys may themselves be user IDs. Never save their spelling.
            visit(value[key], path.concat([AI_SHAPE_FIELDS.indexOf(key) >= 0 ? key : "[other]"]), depth + 1);
          });
        }
      }
      visit(body, ["$"], 0);
      $persistentStore.write(JSON.stringify({ last: new Date().toISOString(), rows: rows }), shapeKey(prefix));
    } catch (error) {}
  }

  function readAiShape(prefix) {
    try {
      if (typeof $persistentStore === "undefined" || typeof $persistentStore.read !== "function") return null;
      var value = JSON.parse($persistentStore.read(shapeKey(prefix)) || "null");
      if (!isObject(value) || typeof value.last !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.last) ||
          !Array.isArray(value.rows) || value.rows.length > 80 || value.rows.some(function (row) {
            return !isObject(row) || !Array.isArray(row.path) || !row.path.length || row.path.length > 7 ||
              row.path.some(function (key) { return AI_SHAPE_FIELDS.indexOf(key) < 0 && ["$", "[]", "[other]"].indexOf(key) < 0; }) ||
              (AI_SHAPE_TYPES.indexOf(row.type) < 0 && !(typeof row.type === "string" &&
                /^protocol status (?:0|[1-9][0-9]{0,3})$/.test(row.type) && protocolStatusPath(row.path)));
          })) return null;
      return value;
    } catch (error) { return null; }
  }

  function readDiagnostic(index) {
    try {
      if (typeof $persistentStore === "undefined" || typeof $persistentStore.read !== "function") return null;
      var value = JSON.parse($persistentStore.read(DIAGNOSTIC_PREFIX + index) || "null");
      if (isObject(value) && typeof value.count === "number" && isFinite(value.count) &&
          value.count >= 0 && value.count <= 1000000 && Math.floor(value.count) === value.count &&
          typeof value.last === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.last)) {
        return value;
      }
    } catch (error) {}
    return null;
  }

  function diagnostic(label) {
    if (typeof console !== "undefined" && typeof console.log === "function") {
      console.log("[LL10.4] " + label);
    }
    // One bounded key per fixed event; never store URLs, headers, IDs or bodies.
    try {
      var index = DIAGNOSTIC_EVENTS.indexOf(label);
      if (index < 0 || typeof $persistentStore === "undefined" || typeof $persistentStore.write !== "function") return;
      var previous = readDiagnostic(index);
      $persistentStore.write(JSON.stringify({
        count: previous ? Math.min(previous.count + 1, 1000000) : 1,
        last: new Date().toISOString()
      }), DIAGNOSTIC_PREFIX + index);
    } catch (error) {
      // Diagnostic storage must never change the intercepted request/response.
    }
  }

  function diagnosticPage() {
    var storageAvailable = typeof $persistentStore !== "undefined" && typeof $persistentStore.read === "function";
    var html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">' +
      '<title>Locket Local Diagnostic v10.4</title><style>body{font:16px system-ui;margin:20px;background:#111;color:#eee}' +
      'h1{font-size:23px}article{border:1px solid #444;border-radius:10px;padding:12px;margin:10px 0}' +
      'small{color:#aaa}b{color:#7fe6a6}a{color:#86c6ff}</style><h1>Locket Local Diagnostic v10.4</h1>' +
      '<p>This page confirms the local status hook ran. It does not prove Gold works.</p>' +
      '<p>Recording target: 30 seconds for both default and gold branches when media is patched.</p>' +
      '<p>Filter status confirms picker configuration only. Image generation still depends on Locket and its preset catalog.</p>' +
      '<p>Storage: ' + (storageAvailable ? 'read API available' : 'UNAVAILABLE') + '</p>' +
      '<p>Open Locket, try the feature, then <a href="http://locket-local.test/status">refresh this page</a>.</p>';
    function eventCard(label, index) {
      var value = readDiagnostic(index);
      return '<article>' + label + '<br><b>' + (value ? 'OBSERVED ' + value.count : 'NOT OBSERVED') + '</b>' +
        (value ? '<br><small>Last seen (UTC): ' + value.last + '</small>' : '') + '</article>';
    }
    html += '<h2>AI endpoint diagnostics</h2><p>Observed HTTP/error categories only. These are not proof of successful generation. v10 counters are retained.</p>';
    AI_PROBE_PREFIXES.forEach(function (prefix) {
      html += '<h3>' + prefix + '</h3>';
      var observed = 0;
      AI_PROBE_SIGNALS.concat(AI_WRAPPER_SIGNALS).forEach(function (signal) {
        var label = prefix + " " + signal, index = DIAGNOSTIC_EVENTS.indexOf(label);
        if (readDiagnostic(index)) { html += eventCard(label, index); observed++; }
      });
      if (!observed) html += '<p>No response observed by this probe yet.</p>';
      var shape = readAiShape(prefix);
      html += '<h4>' + prefix + ' result shape</h4>';
      if (shape) {
        html += '<small>Latest response (UTC): ' + shape.last + '</small><pre style="white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid #444;padding:12px">' +
          shape.rows.map(function (row) { return row.path.join(".") + ": " + row.type; }).join("\n") + '</pre>';
      } else html += '<p>No redacted shape saved yet.</p>';
      var words = readAiWords(prefix);
      html += '<h4>' + prefix + ' error words</h4><p>Only words from a fixed vocabulary are shown. [hidden] replaces other text; this is not the full message.</p>';
      if (words && words.rows.length) html += '<small>Latest response (UTC): ' + words.last + '</small><pre style="white-space:pre-wrap">' +
        words.rows.map(function (row) { return row.join(" "); }).join("\n") + '</pre>';
      else html += '<p>No error words saved for the latest observed response.</p>';
    });
    html += '<details><summary>Configuration and account counters</summary>';
    ["revenuecat patched", "account hook response", "account profile gold patched", "account profile skipped identity", "account profile skipped schema", "media request cache cleared", "media patched", "captions patched", "widget gates patched", "filters patched", "filter theme gate patched", "filters skipped schema"].forEach(function (label) {
      html += eventCard(label, DIAGNOSTIC_EVENTS.indexOf(label));
    });
    html += '</details><h2>Media response details</h2>';
    var detailCount = 0;
    DIAGNOSTIC_EVENTS.forEach(function (label, index) {
      if (/^media (state |missing |invalid |unsupported )/.test(label) && readDiagnostic(index)) {
        html += eventCard(label, index);
        detailCount++;
      }
    });
    if (!detailCount) html += '<p>No detailed media rejection recorded.</p>';
    html += '<details><summary>All diagnostic events</summary>';
    DIAGNOSTIC_EVENTS.forEach(function (label, index) {
      html += eventCard(label, index);
    });
    html += '</details><p>Only fixed event labels, counts, timestamps, redacted response shapes and fixed-vocabulary error words are kept on this device. IDs, URLs and original messages are hidden. Unknown field names are hidden too.</p></html>';
    return { response: {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
      body: html
    } };
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function getHeader(headers, name) {
    var names = Object.keys(headers || {});
    for (var i = 0; i < names.length; i++) {
      if (names[i].toLowerCase() === name.toLowerCase()) {
        return String(headers[names[i]]);
      }
    }
    return "";
  }

  function hasLocketAgent(headers) {
    return /\bLocket(?:\b|%20)|com\.locket\.Locket/i.test(getHeader(headers, "User-Agent"));
  }

  function hasLocketIdentity(headers) {
    // RevenueCat's iOS SDK supplies this even if User-Agent is generic.
    var bundle = getHeader(headers, "X-Client-Bundle-ID").toLowerCase();
    if (bundle) return bundle === "com.locket.locket";
    return hasLocketAgent(headers);
  }

  function accountSubject(headers) {
    // Decode only to scope a local response edit. This does not verify a JWT or
    // authorize any server operation. Never persist or log the token/subject.
    try {
      var bearer = getHeader(headers, "Authorization").match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i);
      if (!bearer) return "";
      var encoded = bearer[1].split(".")[1];
      if (encoded.length > 16384 || encoded.length % 4 === 1) return "";
      var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      var bits = 0, value = 0, escaped = "";
      for (var i = 0; i < encoded.length; i++) {
        value = (value << 6) | alphabet.indexOf(encoded.charAt(i));
        bits += 6;
        if (bits >= 8) {
          bits -= 8;
          escaped += "%" + ("0" + ((value >> bits) & 255).toString(16)).slice(-2);
        }
      }
      var claims = JSON.parse(decodeURIComponent(escaped));
      if (!isObject(claims) || claims.aud !== "locket-4252a" ||
          claims.iss !== "https://securetoken.google.com/locket-4252a" ||
          typeof claims.sub !== "string" || !claims.sub.length || claims.sub.length > 128) return "";
      return claims.sub;
    } catch (error) { return ""; }
  }

  function accountProfile(body, subject) {
    if (!isObject(body) || body.error) return false;
    var targets = [], pending = [{ value: body, depth: 0 }], count = 0;
    while (pending.length) {
      var item = pending.pop(), object = item.value;
      if (++count > 4096 || item.depth > 24) return false;
      if (!object || typeof object !== "object") continue;
      // An explicit conflicting UID wins; do not edit friends or other users.
      var hasUid = Object.prototype.hasOwnProperty.call(object, "uid");
      var hasUserUid = Object.prototype.hasOwnProperty.call(object, "user_uid");
      var own = (hasUid || hasUserUid) && (!hasUid || object.uid === subject) &&
        (!hasUserUid || object.user_uid === subject);
      if (!Array.isArray(object) && own && ["is_gold", "badge", "badge_tier", "username", "first_name", "phone_number"].some(function (key) {
        return Object.prototype.hasOwnProperty.call(object, key);
      })) targets.push(object);
      Object.keys(object).forEach(function (key) {
        if (object[key] && typeof object[key] === "object") pending.push({ value: object[key], depth: item.depth + 1 });
      });
    }
    // Finish validation before changing any object, including deeply nested data.
    targets.forEach(function (profile) {
      profile.is_gold = true;
      profile.badge = "locket_gold";
      profile.badge_tier = "gold";
      profile.show_badge = true;
    });
    return targets.length > 0;
  }

  function hasLocketProduct(subscriber) {
    var subscriptions = subscriber.subscriptions;
    if (isObject(subscriptions) && Object.keys(subscriptions).some(function (key) {
      return /^locket_[A-Za-z0-9_]+$/.test(key);
    })) {
      return true;
    }
    var entitlements = subscriber.entitlements;
    return isObject(entitlements) && Object.keys(entitlements).some(function (key) {
      var entitlement = entitlements[key];
      return isObject(entitlement) && /^locket_[A-Za-z0-9_]+$/.test(entitlement.product_identifier || "");
    });
  }

  function successful(response) {
    return response && (response.status === undefined || /^(?:HTTP\/\S+\s+)?200(?:\s|$)/.test(String(response.status)));
  }

  function aiProbe(prefix, response) {
    function record(signal) { diagnostic(prefix + " " + signal); }
    record("response observed");
    var status = String(response.status === undefined ? "" : response.status).match(/^(?:HTTP\/\S+\s+)?(\d{3})(?:\s|$)/);
    var code = status ? status[1] : "";
    record(code ? (["200", "400", "401", "403", "404", "409", "429", "500", "502", "503"].indexOf(code) >= 0 ? "HTTP " + code : "HTTP other") : "HTTP unavailable");
    if (typeof response.body !== "string" || !response.body.length) { saveAiWords(prefix, []); saveAiShape(prefix, undefined); record("body missing"); return; }
    var body;
    try { body = JSON.parse(response.body); }
    catch (error) { saveAiWords(prefix, []); saveAiShape(prefix, undefined); record("body not JSON"); return; }
    saveAiShape(prefix, body);
    if (!isObject(body)) { saveAiWords(prefix, []); record("JSON unexpected shape"); return; }
    // Locket can wrap its own status/errors inside an HTTP 200 result.
    // Inspect only protocol envelopes; never persist any error/message content.
    var envelopes = [body, body.result, body.data, isObject(body.result) ? body.result.data : null];
    var failure = null, errorList = false, applicationStatuses = [], messages = [];
    function collectMessages(value, depth) {
      if (depth > 3 || messages.length >= 20 || !value) return;
      if (typeof value === "string") messages.push(value.slice(0, 4096));
      else if (Array.isArray(value)) value.slice(0, 10).forEach(function (item) { collectMessages(item, depth + 1); });
      else if (isObject(value)) {
        if (typeof value.message === "string") collectMessages(value.message, depth + 1);
        else Object.keys(value).slice(0, 10).forEach(function (key) { collectMessages(value[key], depth + 1); });
      }
    }
    envelopes.forEach(function (envelope) {
      if (!isObject(envelope)) return;
      var applicationStatus = protocolNumber(envelope.status);
      if (applicationStatus !== null && applicationStatuses.indexOf(applicationStatus) < 0) applicationStatuses.push(applicationStatus);
      if (envelope.error && (!Array.isArray(envelope.error) || envelope.error.length)) {
        if (!failure) failure = envelope.error;
        collectMessages(envelope.error, 0);
      }
      ["errors", "errorMessages", "error_messages", "validation_errors", "validationErrors", "non_field_errors"].forEach(function (key) {
        var value = envelope[key];
        if ((Array.isArray(value) && value.length) || (isObject(value) && Object.keys(value).length) || (typeof value === "string" && value.length)) {
          errorList = true;
          collectMessages(value, 0);
        }
      });
    });
    saveAiWords(prefix, messages);
    if (applicationStatuses.length) {
      record("wrapped status present");
      if (applicationStatuses.some(function (status) { return status >= 200 && status < 300; })) record("wrapped status 2xx");
      if (applicationStatuses.some(function (status) { return status >= 100 && status < 600 && (status < 200 || status >= 300); })) record("wrapped status non-2xx");
    }
    if (errorList) record("wrapped error list present");
    if (failure || errorList || applicationStatuses.some(function (status) { return status >= 400 && status < 600; })) {
      record("error present");
      var errorCode = isObject(failure) ? failure.status || failure.code : "";
      var normalized = typeof errorCode === "string" ? errorCode.toLowerCase().replace(/[_-]/g, " ") : "";
      var recognized = ["unauthenticated", "permission denied", "failed precondition", "resource exhausted", "invalid argument", "not found", "internal", "unavailable"];
      record("error " + (recognized.indexOf(normalized) >= 0 ? normalized : "unknown"));
      var message = messages.join("\n").replace(/(?:https?:\/\/|gs:\/\/|www\.)\S+|\S+@\S+/gi, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
      if (/\bgold\b|subscription|premium|subscribe|đăng ký|trả phí/i.test(message)) record("error mentions subscription");
      if (/preset|\bfilter\b|hiệu ứng/i.test(message)) record("error mentions preset");
    } else if (Object.prototype.hasOwnProperty.call(body, "result") || Object.prototype.hasOwnProperty.call(body, "data")) {
      record("result present");
    }
  }

  function configObject(entries, key) {
    if (entries[key] === undefined || entries[key] === "") return {};
    var value = typeof entries[key] === "string" ? JSON.parse(entries[key]) : entries[key];
    if (!isObject(value)) throw new Error("Unexpected Remote Config object");
    return value;
  }

  function recordingBranch(branch) {
    branch = branch || {};
    // The known-working reference supplies these fields in both branches.
    // Keep existing format/quality choices; fill fields that are not supplied.
    if (branch.size === undefined || branch.size === null) branch.size = 1080;
    if (branch.file_type === undefined || branch.file_type === null) branch.file_type = "mp4";
    if (branch.video_codec === undefined || branch.video_codec === null) branch.video_codec = "h265";
    branch.maximum_duration = VIDEO_SECONDS * 1000;
    return branch;
  }

  function personalCaptions(entries) {
    // Optional caption data must not break the working media/Gold patch.
    try {
      var groups = entries.overlay_items;
      if (groups === undefined || groups === "") {
        // Seed known local controls only when there is no remote list to keep.
        groups = [{ section: "Chú thích có sẵn", items: [
          "standard", "poll", "color_palette", "review", "music", "location",
          "weather", "time", "streak", "star_sign", "quote", "breaking_news"
        ].map(function (type, index) {
          return { overlay_id: "caption:" + type, source: "local", caption: { type: type }, sort_order: index };
        }) }];
      }
      else if (typeof groups === "string") groups = JSON.parse(groups);
      if (!Array.isArray(groups) || groups.some(function (group) {
        return !isObject(group) || !Array.isArray(group.items) || group.items.some(function (item) {
          return !isObject(item);
        });
      })) throw new Error("Unexpected caption groups");
      var overlays = configObject(entries, "overlays_v2_config");
      var ownSection = "✨ Chú thích riêng";
      var prefix = "caption:alkala_personal_";
      var preserved = [];
      groups.forEach(function (group) {
        var remaining = group.items.filter(function (item) {
          return typeof item.overlay_id !== "string" || item.overlay_id.indexOf(prefix) !== 0;
        });
        if (remaining.length !== group.items.length) {
          // Only remove our own IDs, retaining every other field and item.
          if (!remaining.length && group.section === ownSection) return;
          var copy = {};
          Object.keys(group).forEach(function (key) { copy[key] = group[key]; });
          copy.items = remaining;
          preserved.push(copy);
        } else preserved.push(group);
      });
      var own = { section: ownSection, items: PERSONAL_CAPTIONS.map(function (row, index) {
        return {
          overlay_id: prefix + row[0], source: "remote", sort_order: index,
          caption: {
            type: "static_content", text: row[1],
            background: { colors: [row[3], row[4]] },
            icon: { type: "emoji", data: row[2] }, max_lines: 2, text_color: "#FFFFFF"
          }
        };
      }) };
      overlays.suggestions_enabled = true;
      entries.overlay_items = JSON.stringify([own].concat(preserved));
      entries.overlays_v2_config = JSON.stringify(overlays);
      entries.overlay_navigator_enabled = "true";
      entries.captions_enabled = "true";
      diagnostic("captions patched");
    } catch (error) {
      diagnostic("captions skipped schema");
    }
  }

  function aiFilters(entries) {
    try {
      var config = configObject(entries, "camera_filter_config");
      var gates = configObject(entries, "feature_gates");
      var upsell = configObject(entries, "upsell_features");
      var groupKeys = ["sheet_filters", "filter_groups"];
      // Validate both layouts before changing anything; preserve unfamiliar data.
      groupKeys.forEach(function (key) {
        var value = config[key];
        if (value !== undefined && (!Array.isArray(value) || value.some(function (group) {
          return !isObject(group) || (group.filter_ids !== undefined &&
            (!Array.isArray(group.filter_ids) || group.filter_ids.some(function (id) { return typeof id !== "string"; })));
        }))) throw new Error("Unexpected filter groups");
      });
      if (config.picker_filters !== undefined && (!Array.isArray(config.picker_filters) ||
          config.picker_filters.some(function (id) { return typeof id !== "string"; }))) {
        throw new Error("Unexpected filter picker");
      }
      var ownIds = AI_FILTER_GROUPS.map(function (group) { return group.id; });
      var merged = {};
      Object.keys(config).forEach(function (key) { merged[key] = config[key]; });
      groupKeys.forEach(function (key) {
        merged[key] = AI_FILTER_GROUPS.concat((config[key] || []).filter(function (group) {
          return ownIds.indexOf(group.id) < 0;
        }));
      });
      merged.picker_filters = (config.picker_filters || []).slice();
      AI_FILTER_GROUPS.forEach(function (group) {
        group.filter_ids.forEach(function (id) {
          if (merged.picker_filters.indexOf(id) < 0) merged.picker_filters.push(id);
        });
      });
      merged.allows_custom_filters = true;
      merged.show_filter_button = true;
      merged.sheet_enabled = true;
      // Match the original module's picker presentation and theme feature flags.
      merged.open_sheet_immediately = true;
      gates.camera_filter_sheet = "enabled";
      gates.camera_theme = "enabled";
      upsell.camera_theme = true;
      entries.camera_filter_config = JSON.stringify(merged);
      entries.feature_gates = JSON.stringify(gates);
      entries.upsell_features = JSON.stringify(upsell);
      // This cache controls preset fetching, not Firebase's minimumFetchInterval.
      entries.camera_filter_fetch_cache_max_age_seconds = "0";
      diagnostic("filters patched");
      diagnostic("filter theme gate patched");
    } catch (error) {
      diagnostic("filters skipped schema");
    }
  }

  function mediaConfig(body) {
    if (!isObject(body)) {
      diagnostic("media invalid root");
      return false;
    }
    // Firebase NO_CHANGE deliberately omits the full template. Do not turn it
    // into a partial UPDATE, which could discard unrelated cached parameters.
    if (body.state !== "UPDATE") {
      if (["NO_CHANGE", "EMPTY_CONFIG", "NO_TEMPLATE"].indexOf(body.state) >= 0) {
        diagnostic("media state " + body.state);
      } else {
        diagnostic(body.state === undefined ? "media missing state" : "media unsupported state");
      }
      return false;
    }
    if (!isObject(body.entries)) {
      diagnostic(body.entries === undefined ? "media missing entries" : "media invalid entries");
      return false;
    }
    var entries = body.entries;
    // Read all nested values before writing; invalid schemas pass through.
    var gates = configObject(entries, "feature_gates");
    var upsell = configObject(entries, "upsell_features");
    var camera = configObject(entries, "camera");
    var roll = configObject(entries, "camera_roll");
    var recording = configObject(entries, "camera_video_recording");
    if ((recording.gold !== undefined && recording.gold !== null && !isObject(recording.gold)) ||
        (recording.default !== undefined && recording.default !== null && !isObject(recording.default))) {
      diagnostic("media invalid recording");
      return false;
    }

    ["camera_roll", "longer_video", "video", "custom_widget_frames"].forEach(function (key) {
      gates[key] = "enabled";
    });
    upsell.camera_roll = true;
    upsell.custom_widget_frames = true;
    ["gold_max_duration", "goldMaxDuration", "max_duration", "maxDuration"].forEach(function (key) {
      camera[key] = VIDEO_SECONDS;
      roll[key] = VIDEO_SECONDS;
    });
    ["video_max_duration", "videoMaxDuration", "trim_max_duration", "trimMaxDuration", "camera_roll_max_duration"].forEach(function (key) {
      roll[key] = VIDEO_SECONDS;
    });
    // This field is in milliseconds; camera/camera_roll use seconds.
    recording.default = recordingBranch(recording.default);
    recording.gold = recordingBranch(recording.gold);
    entries.feature_gates = JSON.stringify(gates);
    entries.upsell_features = JSON.stringify(upsell);
    entries.camera = JSON.stringify(camera);
    entries.camera_roll = JSON.stringify(roll);
    entries.camera_video_recording = JSON.stringify(recording);
    ["camera_roll_preview_enabled", "camera_roll_video_enabled", "camera_roll_video_upload_enabled", "internal_camera_roll_video_upload_enabled", "longer_camera_roll_videos_enabled", "video_sound_enabled", "microphone_enabled", "camera_microphone_enabled"].forEach(function (key) {
      entries[key] = "true";
    });
    ["camera_roll_video_max_duration", "camera_roll_max_duration", "camera_roll_duration", "max_video_duration", "video_max_duration", "video_trim_max_duration", "trim_max_duration", "gold_max_duration", "goldMaxDuration"].forEach(function (key) {
      entries[key] = String(VIDEO_SECONDS) + ".0";
    });
    personalCaptions(entries);
    aiFilters(entries);
    diagnostic("widget gates patched");
    return true;
  }

  var result = {};
  try {
    var request = typeof $request === "undefined" ? null : $request;
    var response = typeof $response === "undefined" ? null : $response;
    if (request && /^http:\/\/locket-local\.test\/status(?:\?[^#]*)?$/.test(request.url || "")) {
      $done(diagnosticPage());
      return;
    }
    diagnostic(response ? "hook response" : "hook request");
    var aiEndpoint = request && (request.url || "").match(/^https:\/\/api\.locketcamera\.com\/(getFilters|generateFilteredImage)\/?(?:\?[^#]*)?$/);
    if (aiEndpoint && response) {
      aiProbe(aiEndpoint[1] === "getFilters" ? "AI catalog" : "AI generation", response);
      // Observe these two responses unchanged, including denials and errors.
    } else if (request && /^https:\/\/api\.locketcamera\.com\/[^#]+$/.test(request.url || "")) {
      if (response) {
        diagnostic("account hook response");
        var subject = accountSubject(request.headers);
        if (!subject) diagnostic("account profile skipped identity");
        else if (successful(response) && typeof response.body === "string") {
          var accountBody = JSON.parse(response.body);
          if (accountProfile(accountBody, subject)) {
            result = { body: JSON.stringify(accountBody) };
            diagnostic("account profile gold patched");
          } else diagnostic("account profile skipped schema");
        } else diagnostic("account profile skipped status or body");
      }
    } else if (request && /^https:\/\/firebaseremoteconfig\.googleapis\.com\/v1\/projects\/locket-4252a\/[^#]+$/.test(request.url || "")) {
      if (!response) {
        var mediaHeaders = {};
        Object.keys(request.headers || {}).forEach(function (key) {
          if (!/^(if-none-match|if-modified-since)$/i.test(key)) mediaHeaders[key] = request.headers[key];
        });
        result = { headers: mediaHeaders };
        diagnostic("media request cache cleared");
      } else if (successful(response) && typeof response.body === "string") {
        var remoteBody = JSON.parse(response.body);
        if (mediaConfig(remoteBody)) {
          result = { body: JSON.stringify(remoteBody) };
          diagnostic("media patched");
        } else if (isObject(remoteBody) && ["NO_CHANGE", "EMPTY_CONFIG", "NO_TEMPLATE"].indexOf(remoteBody.state) >= 0) {
          diagnostic("media response without full update");
        } else {
          diagnostic("media skipped schema");
        }
      } else {
        diagnostic("media skipped status or body");
      }
    } else if (request && /^https:\/\/api\.(?:revenuecat|rc-backup)\.com\/v1\/(?:receipts|subscribers\/[^/?#]+)\/?(?:\?[^#]*)?$/.test(request.url || "")) {
      if (!response) {
        if (hasLocketIdentity(request.headers)) {
          var requestHeaders = {};
          Object.keys(request.headers || {}).forEach(function (key) {
            if (!/^(x-revenuecat-etag|if-none-match|if-modified-since)$/i.test(key)) {
              requestHeaders[key] = request.headers[key];
            }
          });
          result = { headers: requestHeaders };
          diagnostic("revenuecat request ready");
        } else {
          diagnostic("revenuecat skipped identity");
        }
      } else if (successful(response) && typeof response.body === "string") {
        var body = JSON.parse(response.body);
        var subscriber = isObject(body) && body.subscriber;
        if (isObject(subscriber) && (hasLocketIdentity(request.headers) || (!getHeader(request.headers, "X-Client-Bundle-ID") && hasLocketProduct(subscriber)))) {
          // Refuse an unexpected schema rather than replacing existing data.
          if ((subscriber.subscriptions === undefined || isObject(subscriber.subscriptions)) &&
              (subscriber.entitlements === undefined || isObject(subscriber.entitlements))) {
            var product = "locket_1600_1y";
            var purchased = "2020-01-01T00:00:00Z";
            var expires = "2099-01-01T00:00:00Z";
            subscriber.subscriptions = subscriber.subscriptions || {};
            subscriber.entitlements = subscriber.entitlements || {};
            subscriber.subscriptions[product] = {
              purchase_date: purchased,
              original_purchase_date: purchased,
              expires_date: expires,
              grace_period_expires_date: null,
              billing_issues_detected_at: null,
              unsubscribe_detected_at: null,
              refunded_at: null,
              auto_resume_date: null,
              period_type: "normal",
              store: "app_store",
              ownership_type: "PURCHASED",
              is_sandbox: false
            };
            subscriber.entitlements.Gold = {
              product_identifier: product,
              purchase_date: purchased,
              original_purchase_date: purchased,
              expires_date: expires,
              grace_period_expires_date: null,
              ownership_type: "PURCHASED",
              store: "app_store"
            };
            result = { body: JSON.stringify(body) };
            diagnostic("revenuecat patched");
          } else {
            diagnostic("revenuecat skipped schema");
          }
        } else {
          diagnostic("revenuecat skipped identity or subscriber");
        }
      } else {
        diagnostic("revenuecat skipped status or body");
      }
    } else {
      diagnostic("skipped route");
    }
  } catch (error) {
    // Invalid JSON, error responses and unsupported shapes pass through unchanged.
    result = {};
    diagnostic("error invalid body or schema");
  }
  $done(result);
}());
