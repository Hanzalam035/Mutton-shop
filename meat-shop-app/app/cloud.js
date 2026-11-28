/*
 * Gulzar Mutton Shop — Supabase cloud layer (optional, fail-safe).
 *
 * Design notes
 * ------------
 *  - The APK only ever holds the *publishable* key (it is public by design).
 *    The secret/service key never ships with the app.
 *  - Rows are grouped per shop; every read/write is authorised by RLS on the
 *    server using the signed-in user's JWT. The client cannot widen that.
 *  - The app keeps working offline: localStorage stays the source of truth
 *    while there is no connection, and the queue is pushed on reconnect.
 *  - Everything is wrapped so a cloud failure can never break the local app.
 */
(function () {
  'use strict';

  var CONFIG_KEY = 'gulzar.cloud.config.v1';
  function readStoredConfig() {
    try { return JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null'); } catch (e) { return null; }
  }
  var cfg = window.GULZAR_SUPABASE || readStoredConfig() || null;
  var SESSION_KEY = 'gulzar.cloud.session.v1';
  var META_KEY = 'gulzar.cloud.meta.v1';
  var COLLECTIONS = ['sales', 'customers', 'purchases', 'slaughter', 'expenses',
    'creditRecoveries', 'staff', 'attendance', 'rates', 'reportFilter', 'broadcastConfig'];

  // Staff may only write these (mirrors the RLS policies in supabase/setup.sql).
  // One forbidden row would make the whole upsert fail, so every push filters
  // by the signed-in role instead of relying on the server to reject the batch.
  var STAFF_WRITE = ['sales', 'customers', 'creditRecoveries', 'slaughter'];
  function canWrite(collection) {
    var s = session();
    return !s || s.role !== 'staff' || STAFF_WRITE.indexOf(collection) !== -1;
  }

  var state = {
    dirty: {},
    timer: null,
    syncing: false,
    shopId: null,
    lastError: null
  };

  function enabled() {
    return !!(cfg && cfg.url && cfg.publishableKey && cfg.adminEmail && cfg.staffEmail);
  }

  // On-device setup: an admin can paste the public project URL + publishable
  // (anon) key once; they are stored locally and never leave the device except
  // as normal requests to the project itself. No secret key is ever needed.
  function setConfig(url, key, adminEmail, staffEmail) {
    var cleanUrl = String(url || '').trim().replace(/\/+$/, '');
    var cleanKey = String(key || '').trim();
    if (!/^https?:\/\//i.test(cleanUrl) || cleanKey.length < 20) {
      return { ok: false, enabled: enabled() };
    }
    cfg = {
      url: cleanUrl,
      publishableKey: cleanKey,
      adminEmail: String(adminEmail || '').trim() || (cfg && cfg.adminEmail) || 'admin@gulzar.shop',
      staffEmail: String(staffEmail || '').trim() || (cfg && cfg.staffEmail) || 'staff@gulzar.shop'
    };
    writeJson(CONFIG_KEY, cfg);
    setPillIdle();
    var s = session();
    if (s) setTimeout(function () { syncNow(window.__gulzarAppState || null); }, 600);
    return { ok: true, enabled: enabled() };
  }

  function clearConfig() {
    try { localStorage.removeItem(CONFIG_KEY); } catch (e) {}
    cfg = null;
    setPillIdle();
    return { ok: true };
  }

  function configInfo() {
    return {
      url: cfg ? cfg.url : '',
      publishableKey: cfg ? cfg.publishableKey : '',
      adminEmail: cfg ? cfg.adminEmail : '',
      staffEmail: cfg ? cfg.staffEmail : '',
      enabled: enabled(),
      signedIn: !!session()
    };
  }

  function baseUrl() {
    return String(cfg.url).replace(/\/+$/, '');
  }

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function session() {
    var s = readJson(SESSION_KEY);
    if (!s || !s.access_token) return null;
    return s;
  }

  function meta() {
    return readJson(META_KEY) || { shopId: null, revs: {}, queued: {} };
  }

  function saveMeta(m) {
    writeJson(META_KEY, m);
  }

  // ------------------------------------------------------------------ status
  function setPill(text, tone) {
    var pill = document.getElementById('cloudStatusPill');
    if (!pill) return;
    pill.classList.remove('hidden');
    pill.textContent = text;
    pill.style.color = tone === 'ok' ? '#37B26C' : tone === 'warn' ? '#E68A3E' : '#A89C96';
  }

  function setPillIdle() {
    var pill = document.getElementById('cloudStatusPill');
    if (!enabled()) {
      // No cloud project configured: hide the status chip instead of showing a
      // label nobody understands.
      if (pill) pill.classList.add('hidden');
      return;
    }
    setPill(session() ? 'آن لائن ✓' : 'آف لائن', 'muted');
  }

  // ------------------------------------------------------------------- fetch
  function request(path, options, timeoutMs) {
    var opts = options || {};
    var controller = null;
    var timer = null;
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      timer = setTimeout(function () { controller.abort(); }, timeoutMs || 15000);
      opts.signal = controller.signal;
    }
    return fetch(baseUrl() + path, opts).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.text().then(function (body) {
        var data = null;
        try { data = body ? JSON.parse(body) : null; } catch (e) { data = body; }
        return { status: res.status, ok: res.ok, data: data };
      });
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      return { status: 0, ok: false, offline: true, error: err };
    });
  }

  function authHeaders(token) {
    return {
      'apikey': cfg.publishableKey,
      'Authorization': 'Bearer ' + (token || cfg.publishableKey),
      'Content-Type': 'application/json'
    };
  }

  // -------------------------------------------------------------------- auth
  function signIn(role, password) {
    if (!enabled()) return Promise.resolve({ ok: false, offline: true });
    var email = role === 'staff' ? cfg.staffEmail : cfg.adminEmail;
    return request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ email: email, password: password })
    }, 12000).then(function (res) {
      if (res.offline) return { ok: false, offline: true };
      if (!res.ok || !res.data || !res.data.access_token) {
        var msg = 'غلط پاس ورڈ! دوبارہ کوشش کریں۔';
        if (res.data && res.data.error_description) msg = 'لاگ ان ناکام: ' + res.data.error_description;
        else if (res.data && res.data.msg) msg = 'لاگ ان ناکام: ' + res.data.msg;
        return { ok: false, offline: false, message: msg, status: res.status };
      }
      var user = res.data.user || {};
      var claims = (user.app_metadata && user.app_metadata.role) ||
        (user.user_metadata && user.user_metadata.role) || role;
      var expiresIn = Number(res.data.expires_in || 3600);
      writeJson(SESSION_KEY, {
        access_token: res.data.access_token,
        refresh_token: res.data.refresh_token,
        expires_at: Date.now() + Math.max(60, expiresIn - 60) * 1000,
        user_id: user.id || null,
        email: user.email || email,
        role: claims === 'staff' ? 'staff' : 'admin'
      });
      setPill('آن لائن ✓', 'ok');
      return { ok: true, role: claims === 'staff' ? 'staff' : 'admin' };
    });
  }

  function refresh() {
    var s = session();
    if (!s || !s.refresh_token) return Promise.resolve(null);
    return request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }, 12000).then(function (res) {
      if (!res.ok || !res.data || !res.data.access_token) {
        if (!res.offline) {
          try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
          setPill('آف لائن', 'warn');
        }
        return null;
      }
      var expiresIn = Number(res.data.expires_in || 3600);
      var next = {
        access_token: res.data.access_token,
        refresh_token: res.data.refresh_token || s.refresh_token,
        expires_at: Date.now() + Math.max(60, expiresIn - 60) * 1000,
        user_id: s.user_id,
        email: s.email,
        role: s.role
      };
      writeJson(SESSION_KEY, next);
      return next;
    });
  }

  function validToken() {
    var s = session();
    if (!s) return Promise.resolve(null);
    if (s.expires_at && s.expires_at > Date.now()) return Promise.resolve(s.access_token);
    return refresh().then(function (next) { return next ? next.access_token : null; });
  }

  // Change the signed-in account password. Supabase requires the current
  // password, so this signs in first, then updates the user.
  function changePassword(role, currentPass, newPass) {
    if (!enabled()) return Promise.resolve({ ok: false, offline: true });
    return signIn(role, currentPass).then(function (res) {
      if (!res || res.offline) return { ok: false, offline: true };
      if (!res.ok) return { ok: false, message: 'موجودہ پاس ورڈ غلط ہے۔' };
      var s = session();
      if (!s) return { ok: false, message: 'دوبارہ لاگ ان کریں۔' };
      return request('/auth/v1/user', {
        method: 'PUT',
        headers: authHeaders(s.access_token),
        body: JSON.stringify({ password: newPass })
      }, 15000).then(function (upd) {
        if (upd.offline) return { ok: false, offline: true };
        if (!upd.ok) return { ok: false, message: 'کلاؤڈ پر پاس ورڈ تبدیل نہیں ہو سکا۔' };
        return { ok: true };
      });
    }).catch(function () { return { ok: false, offline: true }; });
  }

  function signOut() {
    var s = session();
    if (s && s.access_token) {
      // Best effort server-side revoke; never block the local logout.
      request('/auth/v1/logout', { method: 'POST', headers: authHeaders(s.access_token) }, 6000);
    }
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    setPillIdle();
  }

  // --------------------------------------------------------------- shop + row
  function resolveShop(token) {
    var m = meta();
    if (m.shopId) return Promise.resolve(m.shopId);
    return request('/rest/v1/shop_members?select=shop_id&limit=1', {
      headers: authHeaders(token)
    }).then(function (res) {
      if (!res.ok || !Array.isArray(res.data) || !res.data.length) return null;
      var id = res.data[0].shop_id;
      m.shopId = id;
      saveMeta(m);
      return id;
    });
  }

  function pull(token, shopId) {
    return request('/rest/v1/app_collections?select=collection,data,revision&shop_id=eq.' +
      encodeURIComponent(shopId), { headers: authHeaders(token) }).then(function (res) {
      if (!res.ok || !Array.isArray(res.data)) return { applied: 0 };
      var m = meta();
      var patch = {};
      var applied = 0;
      res.data.forEach(function (row) {
        var collection = row.collection;
        if (COLLECTIONS.indexOf(collection) === -1) return;
        if (m.revs[collection] === row.revision) return;
        patch[collection] = row.data;
        m.revs[collection] = row.revision;
        applied++;
      });
      if (applied && typeof window.__gulzarApplyRemote === 'function') {
        window.__gulzarApplyRemote(patch);
      }
      saveMeta(m);
      return { applied: applied, total: res.data.length };
    });
  }

  function push(token, shopId, appState) {
    var m = meta();
    var rows = [];
    Object.keys(state.dirty).forEach(function (collection) {
      if (COLLECTIONS.indexOf(collection) === -1) return;
      if (!canWrite(collection)) return;
      if (!appState || appState[collection] === undefined) return;
      rows.push({
        shop_id: shopId,
        collection: collection,
        data: appState[collection],
        revision: (m.revs[collection] || 0) + 1
      });
    });
    if (!rows.length) return Promise.resolve({ pushed: 0 });

    return request('/rest/v1/app_collections?on_conflict=shop_id,collection', {
      method: 'POST',
      headers: Object.assign(authHeaders(token), {
        'Prefer': 'resolution=merge-duplicates,return=representation'
      }),
      body: JSON.stringify(rows)
    }).then(function (res) {
      if (!res.ok) {
        state.lastError = res.data;
        return { pushed: 0, error: res.status };
      }
      (Array.isArray(res.data) ? res.data : []).forEach(function (row) {
        m.revs[row.collection] = row.revision;
        delete state.dirty[row.collection];
      });
      saveMeta(m);
      return { pushed: rows.length };
    });
  }

  // ------------------------------------------------------------------- public
  function syncNow(appState) {
    if (!enabled() || state.syncing) return Promise.resolve({ skipped: true });
    state.syncing = true;
    setPill('محفوظ ہو رہا ہے…', 'warn');
    return validToken().then(function (token) {
      if (!token) {
        setPill('آف لائن', 'muted');
        return { skipped: true };
      }
      return resolveShop(token).then(function (shopId) {
        if (!shopId) {
          setPill('آف لائن', 'warn');
          return { skipped: true };
        }
        state.shopId = shopId;
        return pull(token, shopId).then(function (pulled) {
          // First connection to an empty project: upload the whole local database
          // so the tables are not left blank.
          if (!pulled || !pulled.total) {
            COLLECTIONS.forEach(function (c) { if (canWrite(c)) state.dirty[c] = true; });
          }
          return push(token, shopId, appState);
        }).then(function (result) {
          setPill('محفوظ ✓', 'ok');
          return result;
        });
      });
    }).catch(function (err) {
      state.lastError = err;
      setPill('آف لائن', 'warn');
      return { error: String(err) };
    }).then(function (result) {
      state.syncing = false;
      return result;
    });
  }

  function markDirty(appState) {
    if (!enabled() || !session()) return;
    COLLECTIONS.forEach(function (collection) {
      if (!canWrite(collection)) return;
      if (appState && appState[collection] !== undefined) state.dirty[collection] = true;
    });
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function () { syncNow(appState); }, 2500);
  }

  function afterLogin(appState) {
    var stateRef = appState || window.__gulzarAppState || null;
    return syncNow(stateRef);
  }

  function boot() {
    setPillIdle();
    if (!enabled()) return;
    window.addEventListener('online', function () {
      var s = session();
      if (s) syncNow(window.__gulzarAppState || null);
    });
    window.addEventListener('offline', function () { setPill('آف لائن', 'muted'); });
    if (session()) setTimeout(function () { syncNow(window.__gulzarAppState || null); }, 1200);
  }

  window.GulzarCloud = {
    enabled: function () { return enabled(); },
    setConfig: setConfig,
    clearConfig: clearConfig,
    config: configInfo,
    refreshStatus: setPillIdle,
    signIn: signIn,
    changePassword: changePassword,
    signOut: signOut,
    afterLogin: afterLogin,
    markDirty: markDirty,
    syncNow: syncNow,
    boot: boot,
    status: function () { return { enabled: enabled(), session: !!session(), shopId: state.shopId, error: state.lastError }; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
