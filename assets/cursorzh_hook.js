'use strict';

// CursorZH Electron Main-Process Runtime Localization Hook
// Loaded on demand by the single-line conditional boot hook in out/main.js when CURSORZH_HOOK is set.
// Supports both Cursor IDE mode (vscode-file://) and Agent/Molten mode (cursor-file://).

(function initCursorZH() {
  // Immediately strip our own --require token from NODE_OPTIONS so no child process
  // (Extension Host, PTY terminal, MCP server, Node debugger) ever inherits this hook.
  try {
    const hookArg = process.env.CURSORZH_HOOK_ARG || '';
    const rawOpts = process.env.NODE_OPTIONS || '';
    if (rawOpts) {
      let cleaned = rawOpts;
      if (hookArg && cleaned.includes(hookArg)) {
        cleaned = cleaned.split(hookArg).join(' ');
      }
      cleaned = cleaned.replace(/--require=(?:"[^"]*cursorzh_hook\.js"|'[^']*cursorzh_hook\.js'|\S*cursorzh_hook\.js)/gi, ' ');
      cleaned = cleaned.replace(/\s+/g, ' ').trim();
      if (cleaned) {
        process.env.NODE_OPTIONS = cleaned;
      } else {
        delete process.env.NODE_OPTIONS;
      }
    }
  } catch (_) {}

  const debug = process.env.CURSORZH_DEBUG === '1';
  const dictPath = process.env.CURSORZH_DICT || '';
  const rendererPath = process.env.CURSORZH_RENDERER || '';
  delete process.env.CURSORZH_HOOK;
  delete process.env.CURSORZH_HOOK_ARG;
  delete process.env.CURSORZH_DICT;
  delete process.env.CURSORZH_RENDERER;
  delete process.env.CURSORZH_DEBUG;

  // Only activate inside Electron's browser (main) process.
  if (!process.versions || !process.versions.electron) return;
  if (process.type && process.type !== 'browser') return;
  if (global.__CURSORZH_MAIN_HOOKED__) return;
  global.__CURSORZH_MAIN_HOOKED__ = true;

  const fs = require('fs');
  const path = require('path');
  const Module = require('module');

  const runtimeDir = dictPath ? path.dirname(dictPath) : '';
  const cachePath = runtimeDir ? path.join(runtimeDir, 'plugin_cache_zh.json') : '';
  const activePath = runtimeDir ? path.join(runtimeDir, 'active.json') : '';
  const logFile = debug && runtimeDir ? path.join(runtimeDir, 'debug.log') : '';

  function logDebug(msg) {
    if (!debug) return;
    try {
      if (logFile) fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${msg}\n`, 'utf8');
    } catch (_) {}
  }

  logDebug('cursorzh_hook.js loaded in Electron main process (NODE_OPTIONS cleaned)');

  let dictJsonStr = '{}';
  let rendererCode = '';
  let autoCache = Object.create(null);
  let menuMap = Object.create(null);
  const MAX_CACHE_ENTRIES = 2000;
  try {
    if (dictPath && fs.existsSync(dictPath)) {
      const rawDict = fs.readFileSync(dictPath, 'utf8').trim();
      const parsed = JSON.parse(rawDict);
      if (parsed && parsed.menus && typeof parsed.menus === 'object') {
        Object.assign(menuMap, parsed.menus);
      }
      // Reuse raw compact JSON text directly without re-stringifying 7,800+ entries.
      dictJsonStr = rawDict;
    }
    if (rendererPath && fs.existsSync(rendererPath)) {
      rendererCode = fs.readFileSync(rendererPath, 'utf8');
    }
  } catch (err) {
    logDebug('Failed to load core assets: ' + String(err));
    return;
  }

  // Load optional auto-translation cache in isolated try/catch so corruption never breaks core localization.
  try {
    if (cachePath && fs.existsSync(cachePath)) {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.assign(autoCache, parsed);
      }
    }
  } catch (err) {
    logDebug('Auto-cache corrupted, resetting: ' + String(err));
    autoCache = Object.create(null);
  }

  let autoCacheSize = Object.keys(autoCache).length;
  let cacheJsonStr = JSON.stringify(autoCache);
  let cacheJsonDirty = false;
  let cacheDiskRev = 0;
  let savedDiskRev = 0;
  let cacheSaving = false;
  let cacheSaveTimer = null;
  let dataPayloadCache = '';
  const payloadCache = new Map();
  let payloadEvictTimer = null;

  function schedulePayloadCacheEvict() {
    if (payloadEvictTimer) clearTimeout(payloadEvictTimer);
    payloadEvictTimer = setTimeout(() => {
      payloadEvictTimer = null;
      dataPayloadCache = '';
      cacheJsonStr = '';
      cacheJsonDirty = true;
      payloadCache.clear();
    }, 30000);
    if (payloadEvictTimer && typeof payloadEvictTimer.unref === 'function') {
      payloadEvictTimer.unref();
    }
  }

  function setAutoCacheEntry(key, val) {
    if (!Object.prototype.hasOwnProperty.call(autoCache, key)) {
      if (autoCacheSize >= MAX_CACHE_ENTRIES) {
        for (const oldest in autoCache) {
          if (Object.prototype.hasOwnProperty.call(autoCache, oldest)) {
            delete autoCache[oldest];
            autoCacheSize--;
            break;
          }
        }
      }
      autoCacheSize++;
    }
    autoCache[key] = val;
    cacheJsonDirty = true;
    cacheDiskRev++;
    scheduleSaveCache();
  }

  function scheduleSaveCache() {
    if (!cachePath || cacheSaveTimer) return;
    cacheSaveTimer = setTimeout(() => {
      cacheSaveTimer = null;
      if (cacheSaving) {
        scheduleSaveCache();
        return;
      }
      const savingRev = cacheDiskRev;
      if (savingRev <= savedDiskRev) return;
      cacheSaving = true;
      const serialized = JSON.stringify(autoCache);
      cacheJsonStr = serialized;
      cacheJsonDirty = false;
      dataPayloadCache = '';
      const tmp = cachePath + '.tmp';
      fs.promises.writeFile(tmp, serialized, 'utf8')
        .then(() => fs.promises.rename(tmp, cachePath))
        .then(() => {
          if (savingRev > savedDiskRev) savedDiskRev = savingRev;
        })
        .catch((e) => {
          logDebug('Cache save failed: ' + String(e));
          fs.promises.unlink(tmp).catch(() => {});
        })
        .finally(() => {
          cacheSaving = false;
          if (cacheDiskRev > savedDiskRev) scheduleSaveCache();
        });
    }, 1000);
    if (cacheSaveTimer && typeof cacheSaveTimer.unref === 'function') {
      cacheSaveTimer.unref();
    }
  }

  function flushCacheSync() {
    if (cacheSaveTimer) {
      clearTimeout(cacheSaveTimer);
      cacheSaveTimer = null;
    }
    if (cacheDiskRev <= savedDiskRev || !cachePath) return;
    const savingRev = cacheDiskRev;
    const tmp = cachePath + '.sync.tmp';
    try {
      const serialized = JSON.stringify(autoCache);
      fs.writeFileSync(tmp, serialized, 'utf8');
      fs.renameSync(tmp, cachePath);
      savedDiskRev = savingRev;
      cacheJsonStr = serialized;
      cacheJsonDirty = false;
      dataPayloadCache = '';
    } catch (e) {
      logDebug('Sync cache flush failed: ' + String(e));
      try { fs.unlinkSync(tmp); } catch (_) {}
    }
  }

  // Lets CursorZH skip the restart prompt when the running Cursor is already localized.
  // Written on first window creation (never by a forwarding second instance, which opens no windows).
  function markActiveInstance() {
    if (!activePath) return;
    try {
      fs.writeFileSync(activePath, JSON.stringify({ pid: process.pid }), 'utf8');
    } catch (e) {
      logDebug('Write active marker failed: ' + String(e));
    }
  }

  function clearActiveInstance() {
    if (!activePath) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(activePath, 'utf8'));
      if (parsed && parsed.pid === process.pid) fs.unlinkSync(activePath);
    } catch (_) {}
  }

  // On-demand lightweight translation via Electron's net.fetch (inherits system proxy automatically).
  // Uses Microsoft Edge Translate (native JSON batching, accessible directly in China & globally)
  // as primary engine, with Google Translate as automatic fallback and independent circuit breakers.
  let electronNet = null;
  const inflight = new Map();
  let edgeToken = '';
  let edgeTokenExp = 0;
  let edgeTokenPromise = null;
  let edgeErrors = 0;
  let edgeBlockedUntil = 0;
  let googleErrors = 0;
  let googleBlockedUntil = 0;
  const NET_CB_THRESHOLD = 3;
  const NET_CB_COOLDOWN_MS = 45000;
  const MAX_AUTO_TEXT_LEN = 1600;
  const EDGE_BATCH_SIZE = 20;
  const EDGE_BATCH_MAX_CHARS = 7500;

  async function fetchEdgeToken() {
    const now = Date.now();
    if (edgeToken && now < edgeTokenExp) return edgeToken;
    if (edgeTokenPromise) return edgeTokenPromise;
    edgeTokenPromise = (async () => {
      let timer = null;
      try {
        if (!electronNet || typeof electronNet.fetch !== 'function') return '';
        const controller = new AbortController();
        timer = setTimeout(() => controller.abort(), 5000);
        const resp = await electronNet.fetch('https://edge.microsoft.com/translate/auth', {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0' }
        });
        if (!resp.ok) return '';
        const tok = (await resp.text()).trim();
        if (tok && tok.length > 20) {
          edgeToken = tok;
          edgeTokenExp = Date.now() + 8 * 60 * 1000;
          return tok;
        }
      } catch (e) {
        logDebug('fetchEdgeToken error: ' + String(e));
      } finally {
        if (timer) clearTimeout(timer);
        edgeTokenPromise = null;
      }
      return '';
    })();
    return edgeTokenPromise;
  }

  async function translateChunkEdge(items, isRetry) {
    if (!items.length || !electronNet || typeof electronNet.fetch !== 'function') return null;
    if (edgeBlockedUntil > 0) {
      if (Date.now() < edgeBlockedUntil) return null;
      edgeBlockedUntil = 0;
      edgeErrors = 0;
    }
    const tok = await fetchEdgeToken();
    if (!tok) {
      edgeErrors++;
      if (edgeErrors >= NET_CB_THRESHOLD) edgeBlockedUntil = Date.now() + NET_CB_COOLDOWN_MS;
      return null;
    }
    let timer = null;
    try {
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), 8000);
      const resp = await electronNet.fetch(
        'https://api-edge.cognitive.microsofttranslator.com/translate?from=en&to=zh-Hans&api-version=3.0',
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Authorization': 'Bearer ' + tok,
            'Content-Type': 'application/json; charset=UTF-8',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
          },
          body: JSON.stringify(items.map((t) => ({ Text: t })))
        }
      );
      if (resp.status === 401 || resp.status === 403) {
        edgeToken = '';
        edgeTokenExp = 0;
        if (!isRetry) {
          if (timer) { clearTimeout(timer); timer = null; }
          return translateChunkEdge(items, true);
        }
      }
      if (!resp.ok) {
        edgeErrors++;
        if (edgeErrors >= NET_CB_THRESHOLD) edgeBlockedUntil = Date.now() + NET_CB_COOLDOWN_MS;
        logDebug('translateChunkEdge HTTP ' + resp.status);
        return null;
      }
      const data = await resp.json();
      if (!Array.isArray(data) || data.length !== items.length) return null;
      edgeErrors = 0;
      const resMap = Object.create(null);
      for (let i = 0; i < items.length; i++) {
        const entry = data[i];
        const tr = entry && Array.isArray(entry.translations) && entry.translations[0] && typeof entry.translations[0].text === 'string'
          ? entry.translations[0].text.trim()
          : '';
        if (tr && tr !== items[i]) {
          setAutoCacheEntry(items[i], tr);
          resMap[items[i]] = tr;
        }
      }
      return resMap;
    } catch (e) {
      edgeErrors++;
      if (edgeErrors >= NET_CB_THRESHOLD) edgeBlockedUntil = Date.now() + NET_CB_COOLDOWN_MS;
      logDebug('translateChunkEdge error: ' + String(e));
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function translateOneGoogleRaw(text) {
    if (autoCache[text]) return autoCache[text];
    if (googleBlockedUntil > 0) {
      if (Date.now() < googleBlockedUntil) return null;
      googleBlockedUntil = 0;
      googleErrors = 0;
    }

    let timer = null;
    try {
      if (!electronNet || typeof electronNet.fetch !== 'function') return null;
      const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=' + encodeURIComponent(text);
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), 5000);
      const resp = await electronNet.fetch(url, { signal: controller.signal });
      if (!resp.ok) {
        googleErrors++;
        if (googleErrors >= NET_CB_THRESHOLD) {
          googleBlockedUntil = Date.now() + NET_CB_COOLDOWN_MS;
        }
        return null;
      }
      googleErrors = 0;
      const data = await resp.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const translated = data[0].map((seg) => (Array.isArray(seg) ? seg[0] : '')).join('').trim();
        if (translated && translated !== text) {
          setAutoCacheEntry(text, translated);
          return translated;
        }
      }
    } catch (e) {
      googleErrors++;
      if (googleErrors >= NET_CB_THRESHOLD) {
        googleBlockedUntil = Date.now() + NET_CB_COOLDOWN_MS;
      }
      logDebug('translateOneGoogle error: ' + String(e));
    } finally {
      if (timer) clearTimeout(timer);
    }
    return null;
  }

  async function translateBatch(texts) {
    const out = {};
    const failed = [];
    const missing = [];
    const awaiting = [];
    const seen = new Set();
    const limit = Math.min(texts.length, 40);
    for (let i = 0; i < limit; i++) {
      const t = texts[i];
      if (typeof t !== 'string' || !t || seen.has(t)) continue;
      seen.add(t);
      if (t.length > MAX_AUTO_TEXT_LEN) {
        failed.push(t);
        continue;
      }
      if (autoCache[t]) {
        out[t] = autoCache[t];
      } else if (inflight.has(t)) {
        awaiting.push({ text: t, promise: inflight.get(t) });
      } else {
        missing.push(t);
      }
    }

    const workPromises = [];
    if (awaiting.length > 0) {
      workPromises.push(Promise.all(awaiting.map(async (entry) => {
        const res = await entry.promise;
        if (res) out[entry.text] = res;
        else failed.push(entry.text);
      })));
    }

    if (missing.length > 0) {
      // Register deferred promises in inflight so concurrent batches reuse results without duplicate POSTs.
      const resolvers = new Map();
      for (let i = 0; i < missing.length; i++) {
        const item = missing[i];
        let resFn;
        const p = new Promise((resolve) => { resFn = resolve; });
        inflight.set(item, p);
        resolvers.set(item, resFn);
      }
      const finishItem = (item, val) => {
        const fn = resolvers.get(item);
        if (fn) {
          resolvers.delete(item);
          inflight.delete(item);
          fn(val || null);
        }
        if (val) out[item] = val;
        else failed.push(item);
      };

      workPromises.push((async () => {
        try {
          // 1. Primary: Microsoft Edge Translate (batched JSON POST, up to 2 chunks in parallel).
          const remaining = [];
          const edgeAllowed = !(edgeBlockedUntil > 0 && Date.now() < edgeBlockedUntil);
          if (edgeAllowed) {
            let chunk = [];
            let chunkChars = 0;
            const chunks = [];
            for (let i = 0; i < missing.length; i++) {
              const s = missing[i];
              if (chunk.length >= EDGE_BATCH_SIZE || (chunk.length > 0 && chunkChars + s.length > EDGE_BATCH_MAX_CHARS)) {
                chunks.push(chunk);
                chunk = [];
                chunkChars = 0;
              }
              chunk.push(s);
              chunkChars += s.length;
            }
            if (chunk.length > 0) chunks.push(chunk);

            // Pre-warm Edge token once before launching parallel chunks.
            await fetchEdgeToken();
            let cIdx = 0;
            const chunkConc = Math.min(2, chunks.length);
            await Promise.all(Array.from({ length: chunkConc }, async () => {
              while (cIdx < chunks.length) {
                const curChunk = chunks[cIdx++];
                const resMap = await translateChunkEdge(curChunk, false);
                for (let k = 0; k < curChunk.length; k++) {
                  const item = curChunk[k];
                  if (resMap && resMap[item]) {
                    finishItem(item, resMap[item]);
                  } else {
                    remaining.push(item);
                  }
                }
              }
            }));
          } else {
            for (let i = 0; i < missing.length; i++) remaining.push(missing[i]);
          }

          if (remaining.length === 0) return;

          // 2. Fallback: Google Translate for any items Edge could not translate.
          if (googleBlockedUntil > 0 && Date.now() < googleBlockedUntil) {
            for (let i = 0; i < remaining.length; i++) finishItem(remaining[i], null);
            return;
          }

          const concurrency = 3;
          let idx = 0;
          async function worker() {
            while (idx < remaining.length) {
              const item = remaining[idx++];
              // Temporarily clear batch inflight entry before translateOneGoogle's own fetch.
              const res = await translateOneGoogleRaw(item);
              finishItem(item, res);
            }
          }
          await Promise.all(Array.from({ length: Math.min(concurrency, remaining.length) }, worker));
        } finally {
          for (const [item, fn] of resolvers.entries()) {
            inflight.delete(item);
            fn(null);
            failed.push(item);
          }
          resolvers.clear();
        }
      })());
    }

    if (workPromises.length > 0) {
      await Promise.all(workPromises);
    }
    return { out, failed };
  }

  const ZH_HOMEPAGE_URL = 'https://github.com/keinx/CursorZH';
  let electronShell = null;

  function openZhHomepage() {
    try {
      if (electronShell && typeof electronShell.openExternal === 'function') {
        electronShell.openExternal(ZH_HOMEPAGE_URL);
      }
    } catch (_) {}
  }

  function cleanMenuLabel(raw) {
    return raw.replace(/&&/g, '\u0000').replace(/&/g, '').replace(/\u0000/g, '&').replace(/\u2026/g, '...').trim();
  }

  function lookupMenuLabel(raw) {
    const clean = cleanMenuLabel(raw);
    const versionMatch = /^Version\s+([\d.]+)$/i.exec(clean);
    if (versionMatch) return '版本 ' + versionMatch[1];
    if (menuMap[raw]) return menuMap[raw];
    if (menuMap[clean]) return menuMap[clean];
    if (clean.includes('Grok Build')) {
      const alias = clean.replace(/Grok Build/g, 'Cursor');
      if (menuMap[alias]) return menuMap[alias].replace(/Cursor/g, 'Grok Build');
    }
    return raw;
  }

  function translateMenuTemplate(items) {
    if (!Array.isArray(items)) return items;
    const out = new Array(items.length);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object') {
        out[i] = item;
        continue;
      }
      const newLabel = typeof item.label === 'string' ? lookupMenuLabel(item.label) : item.label;
      const newToolTip = typeof item.toolTip === 'string' ? lookupMenuLabel(item.toolTip) : item.toolTip;
      const newSubmenu = Array.isArray(item.submenu) ? translateMenuTemplate(item.submenu) : item.submenu;
      if (newLabel !== item.label || newToolTip !== item.toolTip || newSubmenu !== item.submenu) {
        const cloned = Object.assign({}, item);
        if (newLabel !== item.label) cloned.label = newLabel;
        if (newToolTip !== item.toolTip) cloned.toolTip = newToolTip;
        if (newSubmenu !== item.submenu) cloned.submenu = newSubmenu;
        out[i] = cloned;
      } else {
        out[i] = item;
      }
    }
    return out;
  }

  function translateLiveMenu(menu) {
    if (!menu || !Array.isArray(menu.items)) return;
    for (const item of menu.items) {
      if (!item) continue;
      if (typeof item.label === 'string') {
        const translated = lookupMenuLabel(item.label);
        if (translated !== item.label) {
          try { item.label = translated; } catch (_) {}
        }
      }
      if (item.submenu) {
        translateLiveMenu(item.submenu);
      }
    }
  }

  // Split ephemeral dictionary/cache injection (Stage 1, zero surviving closures so V8 GCs its
  // ~500 KB Script.source immediately) from the ~58 KB renderer engine script (Stage 2).
  function buildDataPayload() {
    if (cacheJsonDirty || !cacheJsonStr) {
      cacheJsonStr = JSON.stringify(autoCache);
      cacheJsonDirty = false;
      dataPayloadCache = '';
    }
    if (!dataPayloadCache) {
      dataPayloadCache = `if(!window.__CURSORZH_INSTALLED__){window.__CURSORZH_DICT__=${dictJsonStr};window.__CURSORZH_CACHE__=${cacheJsonStr};}`;
    }
    schedulePayloadCacheEvict();
    return dataPayloadCache;
  }

  function buildRendererPayload(mode, allowFrame) {
    if (!rendererCode) return '';
    const cacheKey = mode + ':' + (allowFrame ? '1' : '0');
    let cached = payloadCache.get(cacheKey);
    if (!cached) {
      cached = `(function(){try{var __CURSORZH_DEBUG__=${debug ? 'true' : 'false'};var __CURSORZH_MODE__=${JSON.stringify(mode)};var __CURSORZH_ALLOW_FRAME__=${allowFrame ? 'true' : 'false'};\n${rendererCode}\n}catch(e){}})();`;
      payloadCache.set(cacheKey, cached);
    }
    schedulePayloadCacheEvict();
    return cached;
  }

  function injectTarget(target, mode, allowFrame) {
    if (!rendererCode) return Promise.resolve();
    return target.executeJavaScript(buildDataPayload(), true).then(() => {
      if (typeof target.isDestroyed === 'function' && target.isDestroyed()) return;
      return target.executeJavaScript(buildRendererPayload(mode, allowFrame), true);
    });
  }

  // Identify Cursor UI windows for both Agent (Molten) mode and IDE (VS Code Workbench) mode.
  // Intentionally excludes vscode-webview: so Markdown previews, extension READMEs, and third-party
  // extension panels are never mistranslated and do not incur extra per-webview V8 heap overhead.
  function detectCursorUiMode(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    try {
      const u = new URL(rawUrl);
      if (u.protocol === 'cursor-file:' || u.protocol === 'mg-canvas:') {
        return 'agent';
      }
      if (u.protocol === 'vscode-file:') {
        return 'ide';
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  // Restrict child-frame injection strictly to Cursor/Workbench UI protocols (cursor-file:, mg-canvas:,
  // vscode-file:) so vscode-webview:, about:blank, about:srcdoc, blob:, and data:text/html frames are skipped.
  function isLocalUiFrameUrl(rawUrl) {
    return detectCursorUiMode(rawUrl) !== null;
  }

  function attachElectronHooks(electron) {
    if (!electron || electron.__CURSORZH_PATCHED__) return;
    electron.__CURSORZH_PATCHED__ = true;
    logDebug('Attaching Electron hooks (Menu + web-contents-created + dual-mode IDE/Agent)');

    const { app, Menu, net, webFrameMain, shell } = electron;
    if (net) electronNet = net;
    if (shell) electronShell = shell;

    // Ensure Electron's app.getLocale() reports zh-CN for this localized session so built-in
    // Molten/Lingui resources default to Simplified Chinese without touching disk config.
    if (app && typeof app.getLocale === 'function') {
      try {
        app.getLocale = function patchedGetLocale() { return 'zh-CN'; };
      } catch (_) {}
    }

    if (app && typeof app.on === 'function') {
      app.once('browser-window-created', markActiveInstance);
      app.on('will-quit', () => {
        flushCacheSync();
        clearActiveInstance();
      });
    }

    if (Menu && typeof Menu.buildFromTemplate === 'function') {
      const origBuild = Menu.buildFromTemplate.bind(Menu);
      Menu.buildFromTemplate = function patchedBuildFromTemplate(template) {
        try {
          return origBuild(translateMenuTemplate(template));
        } catch (_) {
          return origBuild(template);
        }
      };
    }

    if (Menu && typeof Menu.setApplicationMenu === 'function') {
      const origSetAppMenu = Menu.setApplicationMenu.bind(Menu);
      Menu.setApplicationMenu = function patchedSetApplicationMenu(menu) {
        try {
          translateLiveMenu(menu);
        } catch (_) {}
        return origSetAppMenu(menu);
      };
    }

    if (app && rendererCode) {
      app.on('web-contents-created', (_event, wc) => {
        if (!wc || wc.isDestroyed()) return;
        const wcType = typeof wc.getType === 'function' ? wc.getType() : '';
        if (wcType === 'devtools') return;

        // Listen for on-demand plugin/extension/MCP translation requests and homepage open signal.
        wc.on('console-message', (ev, _level, message) => {
          const msg = typeof message === 'string'
            ? message
            : (ev && typeof ev.message === 'string' ? ev.message : '');
          if (!msg || msg.charCodeAt(0) !== 95 || !msg.startsWith('__CURSORZH_')) return;
          const isOpenSignal = msg === '__CURSORZH_OPEN_HOMEPAGE__';
          const isTxSignal = msg.startsWith('__CURSORZH_TX__');
          if (!isOpenSignal && !isTxSignal) return;
          if (wc.isDestroyed()) return;
          const curUrl = typeof wc.getURL === 'function' ? wc.getURL() : '';
          const isAboutBlankWindow = curUrl === 'about:blank' && wcType === 'window';
          if (!detectCursorUiMode(curUrl) && !isAboutBlankWindow) return;
          if (isOpenSignal) {
            openZhHomepage();
            return;
          }
          try {
            const texts = JSON.parse(msg.slice('__CURSORZH_TX__'.length));
            if (!Array.isArray(texts) || texts.length === 0) return;
            translateBatch(texts).then(({ out, failed }) => {
              if (wc.isDestroyed() || (Object.keys(out).length === 0 && failed.length === 0)) return;
              const applyScript = `window.__CURSORZH_APPLY_TX__ && window.__CURSORZH_APPLY_TX__(${JSON.stringify(out)},${JSON.stringify(failed)});`;
              wc.executeJavaScript(applyScript, true).catch(() => {});
              if (wc.mainFrame && Array.isArray(wc.mainFrame.framesInSubtree)) {
                for (const f of wc.mainFrame.framesInSubtree) {
                  if (f !== wc.mainFrame && (!f.isDestroyed || !f.isDestroyed()) && isLocalUiFrameUrl(f.url || '')) {
                    f.executeJavaScript(applyScript, true).catch(() => {});
                  }
                }
              }
            }).catch(() => {});
          } catch (_) {}
        });

        const injectedChildFrames = new WeakMap();

        const injectChildFrame = (frame) => {
          if (!frame || (typeof frame.isDestroyed === 'function' && frame.isDestroyed())) return;
          const fUrl = frame.url || '';
          const frameMode = detectCursorUiMode(fUrl);
          if (!frameMode) return;
          if (injectedChildFrames.get(frame) === fUrl) return;
          injectedChildFrames.set(frame, fUrl);
          logDebug(`wc child-frame mode=${frameMode} url=${fUrl.slice(0, 96)}`);
          injectTarget(frame, frameMode, true).catch((e) => {
            if (injectedChildFrames.get(frame) === fUrl) injectedChildFrames.delete(frame);
            logDebug('child frame executeJavaScript failed: ' + String(e));
          });
        };

        wc.on('did-frame-navigate', (ev, _url, _code, _status, isMainFrame, frameProcessId, frameRoutingId) => {
          if (isMainFrame) return;
          const frame = (ev && ev.senderFrame) ||
            (webFrameMain && typeof webFrameMain.fromId === 'function'
              ? webFrameMain.fromId(frameProcessId, frameRoutingId)
              : null);
          if (frame) injectedChildFrames.delete(frame);
        });

        let lastInjectedMainUrl = '';
        let mainNavSeq = 0;

        wc.on('did-start-navigation', (_ev, _url, isInPlace, isMainFrame) => {
          if (isMainFrame && !isInPlace) {
            mainNavSeq++;
            lastInjectedMainUrl = '';
          }
        });

        const injectIfCursorUi = (evName) => {
          if (wc.isDestroyed()) return;
          const url = typeof wc.getURL === 'function' ? wc.getURL() : '';
          const isAboutBlankWindow = url === 'about:blank' && wcType === 'window';
          const mode = detectCursorUiMode(url) || (isAboutBlankWindow ? 'agent' : null);
          logDebug(`wc event=${evName} type=${wcType} mode=${mode || 'skip'} url=${url.slice(0, 96)}`);
          if (!mode) return;
          if (lastInjectedMainUrl !== url) {
            lastInjectedMainUrl = url;
            const seq = ++mainNavSeq;
            injectTarget(wc, mode, wcType === 'webview' || isAboutBlankWindow).catch((e) => {
              if (mainNavSeq === seq) lastInjectedMainUrl = '';
              logDebug('executeJavaScript failed: ' + String(e));
            });
          }
          if (wc.mainFrame && Array.isArray(wc.mainFrame.framesInSubtree)) {
            for (const f of wc.mainFrame.framesInSubtree) {
              if (f !== wc.mainFrame) injectChildFrame(f);
            }
          }
        };

        wc.on('dom-ready', () => injectIfCursorUi('dom-ready'));
        wc.on('did-finish-load', () => injectIfCursorUi('did-finish-load'));

        wc.on('did-frame-finish-load', (ev, isMainFrame, frameProcessId, frameRoutingId) => {
          if (isMainFrame || wc.isDestroyed()) return;
          const mainUrl = typeof wc.getURL === 'function' ? wc.getURL() : '';
          if (!detectCursorUiMode(mainUrl)) return;
          const frame = (ev && ev.senderFrame) ||
            (webFrameMain && typeof webFrameMain.fromId === 'function'
              ? webFrameMain.fromId(frameProcessId, frameRoutingId)
              : null);
          injectChildFrame(frame);
        });
      });
    }
  }

  let hooksAttached = false;
  try {
    const elec = require('electron');
    if (elec && typeof elec === 'object') {
      attachElectronHooks(elec);
      hooksAttached = Boolean(elec.__CURSORZH_PATCHED__);
    }
  } catch (err) {
    logDebug('Initial require(electron) deferred: ' + String(err));
  }

  // Only intercept Module._load when electron wasn't ready yet, and restore immediately once attached.
  if (!hooksAttached) {
    const origLoad = Module._load;
    Module._load = function patchedLoad(request) {
      const exported = origLoad.apply(this, arguments);
      if (request === 'electron' && exported && typeof exported === 'object') {
        try {
          attachElectronHooks(exported);
          if (exported.__CURSORZH_PATCHED__) {
            Module._load = origLoad;
          }
        } catch (err) {
          logDebug('Hook error: ' + String(err));
        }
      }
      return exported;
    };
  }
})();
