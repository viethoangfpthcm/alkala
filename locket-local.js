/* Shadowrocket request/response hook, v6. Runs locally; no network calls.
 * Diagnostic logs contain fixed labels only, never request/response data.
 * Experimental client-side response override, not an App Store subscription.
 * Keep the private CA key on your device. See HUONG-DAN.txt.
 */
(function () {
  "use strict";
  var VIDEO_SECONDS = 30;
  var DIAGNOSTIC_PREFIX = "locket-local.v6.event.";
  var DIAGNOSTIC_EVENTS = [
    "hook request", "hook response", "revenuecat request ready",
    "revenuecat patched", "media patched", "revenuecat skipped identity",
    "revenuecat skipped identity or subscriber", "revenuecat skipped schema",
    "revenuecat skipped status or body", "media skipped schema",
    "media skipped status or body", "skipped route", "error invalid body or schema",
    "media request cache cleared", "media state NO_CHANGE", "media state EMPTY_CONFIG",
    "media state NO_TEMPLATE", "media missing state", "media unsupported state",
    "media invalid root", "media missing entries", "media invalid entries",
    "media invalid recording", "media response without full update"
  ];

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
      console.log("[LL6] " + label);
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
      '<title>Locket Local Diagnostic v6</title><style>body{font:16px system-ui;margin:20px;background:#111;color:#eee}' +
      'h1{font-size:23px}article{border:1px solid #444;border-radius:10px;padding:12px;margin:10px 0}' +
      'small{color:#aaa}b{color:#7fe6a6}a{color:#86c6ff}</style><h1>Locket Local Diagnostic v6</h1>' +
      '<p>This page confirms the local status hook ran. It does not prove Gold works.</p>' +
      '<p>Recording target: 30 seconds for both default and gold branches when media is patched.</p>' +
      '<p>Storage: ' + (storageAvailable ? 'read API available' : 'UNAVAILABLE') + '</p>' +
      '<p>Open Locket, try the feature, then <a href="http://locket-local.test/status">refresh this page</a>.</p>';
    function eventCard(label, index) {
      var value = readDiagnostic(index);
      return '<article>' + label + '<br><b>' + (value ? 'OBSERVED ' + value.count : 'NOT OBSERVED') + '</b>' +
        (value ? '<br><small>Last seen (UTC): ' + value.last + '</small>' : '') + '</article>';
    }
    ["revenuecat patched", "media request cache cleared", "media patched"].forEach(function (label) {
      html += eventCard(label, DIAGNOSTIC_EVENTS.indexOf(label));
    });
    html += '<h2>Media response details</h2>';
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
    html += '</details><p>Only fixed event labels, counts and timestamps are kept on this device. No request data is saved.</p></html>';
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
    if (request && /^https:\/\/firebaseremoteconfig\.googleapis\.com\/v1\/projects\/locket-4252a\/[^#]+$/.test(request.url || "")) {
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
              is_sandbox: true
            };
            subscriber.entitlements.Gold = {
              product_identifier: product,
              purchase_date: purchased,
              expires_date: expires,
              grace_period_expires_date: null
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
