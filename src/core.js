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
