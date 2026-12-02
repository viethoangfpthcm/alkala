/* Locket Local v11.3: 30-second video, camera roll, captions and native audience picker.
 * No AI backend, image generation hooks, account profile rewriting, posting rewrites or external network calls.
 */
(function () {
  "use strict";
  var VIDEO_SECONDS = 30;
  var DEFAULT_CAPTIONS = [["low_battery", "Đã có mặt, chưa có pin", "🔋", "#243B55", "#141E30"], ["beta_self", "Bản thân hôm nay vẫn đang chạy thử", "🛠️", "#5B247A", "#1B1464"], ["life_plan", "Ảnh nét, kế hoạch cuộc đời thì chưa", "📸", "#134E5E", "#286B57"], ["loading", "Não đang tải, mặt đã lên hình", "🧠", "#403B4A", "#5B4968"], ["deadline", "Deadline đang đợi, tôi đang tạo dáng", "⏳", "#7B1E3C", "#B33752"], ["achievement", "Thành tựu hôm nay: có ảnh mới", "🏆", "#674100", "#946300"], ["check_in", "Đăng cho có mặt trong ngày của bạn", "💌", "#873B72", "#55305D"], ["pause_drama", "Tạm gác drama, đăng tấm đã", "🍿", "#7A2F16", "#A74423"], ["tiny_joy", "Niềm vui bé xíu, chiếm trọn khung hình", "🌱", "#1B5E45", "#287A59"], ["snack", "Đang tiết kiệm, trừ khoản ăn vặt", "🍟", "#8C3A10", "#B45B16"], ["sleepy", "Mắt mở cho đủ thủ tục", "😴", "#37316B", "#514684"], ["weekend", "Tâm hồn cuối tuần, lịch vẫn thứ hai", "🛋️", "#1C4E80", "#356D9B"], ["many_thoughts", "Trông bình thường, nghĩ đủ thứ", "💭", "#455A64", "#263238"], ["little_miss", "Một chút nhảm, một chút nhớ", "🫶", "#8E3153", "#B04C70"], ["no_plot", "Không có nội dung, chỉ có tôi", "🪄", "#5E2587", "#8738A6"], ["side_quest", "Nhiệm vụ phụ: làm bạn bật cười", "🎮", "#174C56", "#24747D"]];
  var SETTINGS_HTML = "<!doctype html>\n<html lang=\"vi\">\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"referrer\" content=\"no-referrer\">\n<title>Locket riêng · Tùy chỉnh v11.3</title>\n<style>\nbody{font:16px system-ui;background:#101115;color:#f4f4f6;max-width:700px;margin:0 auto;padding:22px 16px 100px}h1{font-size:26px}p{line-height:1.55;color:#c9cbd5}.box,.row{border:1px solid #353843;border-radius:16px;padding:16px;margin:14px 0;background:#191b22}label{display:block;margin:10px 0}input[type=text],textarea{box-sizing:border-box;width:100%;border:1px solid #494d5b;border-radius:9px;background:#11131a;color:#fff;padding:11px;font:inherit}input[type=color]{width:54px;height:38px;border:0;background:transparent}button{border:0;border-radius:10px;background:#f6ce50;color:#151515;font:600 16px system-ui;padding:12px 16px;cursor:pointer}.muted{background:#303440;color:#f0f0f4}.remove{font-size:14px;padding:8px 12px;background:#40252d;color:#ffdce2}.colors{display:flex;align-items:center;gap:12px}.preview{border-radius:16px;text-align:center;padding:16px;margin-top:12px;color:#fff;overflow-wrap:anywhere}.bar{position:fixed;bottom:0;left:0;right:0;background:#101115ec;border-top:1px solid #353843;padding:13px;text-align:center}small{color:#acb0c0}a{color:#a5c8ff}.notice{background:#2b2819;border:1px solid #66542a;padding:14px;border-radius:12px}#status{white-space:pre-wrap}\n</style>\n<h1>Locket riêng</h1>\n<p>Quay 30 giây · ảnh từ thư viện · chú thích của bạn</p>\n<div class=\"notice\">__NOTICE__</div>\n<form id=\"editor\" method=\"post\" action=\"/custom/save\">\n<input type=\"hidden\" name=\"csrf\" value=\"__CSRF__\">\n<input type=\"hidden\" name=\"payload\" id=\"payload\">\n<section class=\"box\">\n<h2>Người xem bài mới</h2>\n<p>Từ v11.1, chọn <b>Riêng tư / Tất cả ngay trong Locket</b> trước khi gửi từng bài. Công tắc ép riêng tư trên trang web của v11 không còn áp dụng.</p>\n<small>Module bật cấu hình lựa chọn có sẵn của ứng dụng. Nút có xuất hiện hay không phụ thuộc phiên bản Locket và lần tải cấu hình mới. Kiểm tra đúng người xem trước khi gửi; việc tính chuỗi do máy chủ Locket quyết định.</small>\n</section>\n<h2>Chú thích riêng</h2>\n<p>Thêm, sửa câu chữ, emoji và hai màu nền. Giữ tối đa 32 câu. Nhóm trong Locket sẽ cập nhật khi ứng dụng tải lại cấu hình.</p>\n<div id=\"rows\"></div>\n<button type=\"button\" id=\"add\">＋ Thêm chú thích</button>\n<button type=\"button\" id=\"restoreDefaults\" class=\"muted\">Thêm lại các câu mẫu còn thiếu</button>\n<p id=\"restoreStatus\" role=\"status\"></p>\n<p><a href=\"/status\">Xem trạng thái module</a></p>\n<div class=\"bar\"><p id=\"saveStatus\" role=\"status\" aria-live=\"polite\"></p><button type=\"submit\" id=\"saveButton\">Lưu tùy chỉnh</button></div>\n</form>\n<script>\nconst initial=__SETTINGS_JSON__;\nconst rows=document.getElementById('rows');\nfunction addCaption(row){\n if(rows.children.length>=32){alert('Tối đa 32 chú thích.');return;}\n const box=document.createElement('section');box.className='row';box.dataset.id=row[0];\n box.innerHTML='<label>Câu chú thích<input class=\"text\" type=\"text\" maxlength=\"100\" required></label><label>Emoji<input class=\"emoji\" type=\"text\" maxlength=\"24\"></label><div class=\"colors\"><label>Màu đầu<input class=\"c1\" type=\"color\"></label><label>Màu cuối<input class=\"c2\" type=\"color\"></label><button class=\"remove\" type=\"button\">Xóa câu này</button></div><div class=\"preview\"></div>';\n box.querySelector('.text').value=row[1];box.querySelector('.emoji').value=row[2];box.querySelector('.c1').value=row[3];box.querySelector('.c2').value=row[4];\n function preview(){const p=box.querySelector('.preview');p.textContent=box.querySelector('.emoji').value+' '+box.querySelector('.text').value;p.style.background='linear-gradient(120deg,'+box.querySelector('.c1').value+','+box.querySelector('.c2').value+')';}\n box.addEventListener('input',preview);box.querySelector('.remove').onclick=()=>box.remove();rows.appendChild(box);preview();\n}\ninitial.captions.forEach(addCaption);\ndocument.getElementById('add').onclick=()=>addCaption(['user_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9),'','✨','#6846af','#302052']);\ndocument.getElementById('restoreDefaults').onclick=()=>{\n const ids=new Set([...rows.children].map(box=>box.dataset.id));let added=0;\n for(const row of initial.defaults){if(!ids.has(row[0])&&rows.children.length<32){addCaption(row);ids.add(row[0]);added++;}}\n document.getElementById('restoreStatus').textContent=added?'Đã thêm '+added+' câu mẫu. Bấm Lưu tùy chỉnh để áp dụng.':'Các câu mẫu đã có hoặc danh sách đã đủ 32 câu. Nội dung bạn sửa được giữ nguyên.';\n};\nasync function saveDraft(payload){\n const tokenResponse=await fetch('/custom/token',{cache:'no-store',credentials:'same-origin',headers:{Accept:'application/json'}});\n const token=await tokenResponse.json();\n if(!tokenResponse.ok||!token.ok||!token.csrf)throw new Error(token.message||'Chưa làm mới được biểu mẫu. Kiểm tra kết nối Shadowrocket rồi thử lại.');\n const result=await fetch('/custom/save',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:new URLSearchParams({csrf:token.csrf,payload}).toString()});\n const saved=await result.json();\n if(!result.ok||!saved.ok){const error=new Error(saved.message||'Chưa lưu được. Thử lại sau khi kiểm tra kết nối.');error.code=saved.code;throw error;}\n return saved;\n}\ndocument.getElementById('editor').onsubmit=async event=>{\n event.preventDefault();\n const captions=[...rows.children].map(box=>[box.dataset.id,box.querySelector('.text').value.trim(),box.querySelector('.emoji').value,box.querySelector('.c1').value,box.querySelector('.c2').value]);\n const payload=JSON.stringify({captions});document.getElementById('payload').value=payload;\n const status=document.getElementById('saveStatus'),button=document.getElementById('saveButton');\n if(button.disabled)return;button.disabled=true;status.textContent='Đang lưu…';\n try{\n  let saved;\n  try{saved=await saveDraft(payload);}catch(error){if(error.code!=='FORM_TOKEN_EXPIRED'&&error.code!=='FORM_TOKEN_INVALID')throw error;saved=await saveDraft(payload);}\n  status.textContent=saved.message;\n }catch(error){status.textContent=(error instanceof SyntaxError?'Chưa nhận được phản hồi của bản mới. Kiểm tra module và mở đúng link v11.3.':error.message)+' Nội dung bạn đang chỉnh vẫn ở trên trang.';}\n finally{button.disabled=false;}\n};\n</script>\n</html>\n";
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
      var own = { section: ownSection, items: readPreferences().captions.map(function (row, index) {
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
      entries.overlay_items = JSON.stringify(own.items.length ? [own].concat(preserved) : preserved);
      entries.overlays_v2_config = JSON.stringify(overlays);
      entries.overlay_navigator_enabled = "true";
      entries.captions_enabled = "true";
      diagnostic("captions patched");
    } catch (error) {
      diagnostic("captions skipped schema");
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

    ["camera_roll", "longer_video", "video"].forEach(function (key) {
      gates[key] = "enabled";
    });
    upsell.camera_roll = true;
    ["gold_max_duration", "goldMaxDuration", "max_duration", "maxDuration"].forEach(function (key) {
      camera[key] = VIDEO_SECONDS;
      roll[key] = VIDEO_SECONDS;
    });
    ["video_max_duration", "videoMaxDuration", "trim_max_duration", "trimMaxDuration", "camera_roll_max_duration"].forEach(function (key) {
      roll[key] = VIDEO_SECONDS;
    });
    // Expose Locket's own per-post audience picker; native code sends its choice.
    // Reference: duyvinh09/Module_IOS, 4c7066f, js/Locket_Unlocked.js.
    entries.send_to_self_only_mode = "always_enabled";
    diagnostic("self-only picker configured");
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
    return true;
  }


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
