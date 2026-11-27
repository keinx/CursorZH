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

  // On-demand lightweight translation via Electron's net.fetch (inherits system proxy automatically).
  // Includes a circuit breaker so offline / blocked environments never stall on repeated 6s timeouts.
  let electronNet = null;
  const inflight = new Map();
  let consecutiveNetErrors = 0;
  let netBlockedUntil = 0;
  const NET_CB_THRESHOLD = 3;
  const NET_CB_COOLDOWN_MS = 60000;

  async function translateOne(text) {
    if (autoCache[text]) return autoCache[text];
    if (inflight.has(text)) return inflight.get(text);
    if (netBlockedUntil > 0) {
      if (Date.now() < netBlockedUntil) return null;
      netBlockedUntil = 0;
      consecutiveNetErrors = 0;
    }

    const p = (async () => {
      let timer = null;
      try {
        if (!electronNet || typeof electronNet.fetch !== 'function') return null;
        const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=' + encodeURIComponent(text);
        const controller = new AbortController();
        timer = setTimeout(() => controller.abort(), 6000);
        const resp = await electronNet.fetch(url, { signal: controller.signal });
        if (!resp.ok) {
          consecutiveNetErrors++;
          if (consecutiveNetErrors >= NET_CB_THRESHOLD) {
            netBlockedUntil = Date.now() + NET_CB_COOLDOWN_MS;
          }
          return null;
        }
        consecutiveNetErrors = 0;
        const data = await resp.json();
        if (Array.isArray(data) && Array.isArray(data[0])) {
          const translated = data[0].map((seg) => (Array.isArray(seg) ? seg[0] : '')).join('').trim();
          if (translated && translated !== text) {
            setAutoCacheEntry(text, translated);
            return translated;
          }
        }
      } catch (e) {
        consecutiveNetErrors++;
        if (consecutiveNetErrors >= NET_CB_THRESHOLD) {
          netBlockedUntil = Date.now() + NET_CB_COOLDOWN_MS;
        }
        logDebug('translateOne error: ' + String(e));
      } finally {
        if (timer) clearTimeout(timer);
        inflight.delete(text);
      }
      return null;
    })();

    inflight.set(text, p);
    return p;
  }

  async function translateBatch(texts) {
    const out = {};
    const failed = [];
    const missing = [];
    const limit = Math.min(texts.length, 30);
    for (let i = 0; i < limit; i++) {
      const t = texts[i];
      if (typeof t !== 'string' || !t || t.length > 500) continue;
      if (autoCache[t]) {
        out[t] = autoCache[t];
      } else {
        missing.push(t);
      }
    }
    if (missing.length === 0) return { out, failed };
    if (netBlockedUntil > 0 && Date.now() < netBlockedUntil) {
      for (let i = 0; i < missing.length; i++) failed.push(missing[i]);
      return { out, failed };
    }

    const concurrency = 4;
    let idx = 0;
    async function worker() {
      while (idx < missing.length) {
        const item = missing[idx++];
        const res = await translateOne(item);
        if (res) out[item] = res;
        else failed.push(item);
      }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, missing.length) }, worker));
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

  function translateMenuTemplate(items) {
    if (!Array.isArray(items)) return items;
    const out = new Array(items.length);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object') {
        out[i] = item;
        continue;
      }
      let newLabel = item.label;
      if (typeof item.label === 'string') {
        const clean = cleanMenuLabel(item.label);
        const versionMatch = /^Version\s+([\d.]+)$/i.exec(clean);
        if (versionMatch) {
          newLabel = '版本 ' + versionMatch[1];
        } else if (menuMap[item.label]) {
          newLabel = menuMap[item.label];
        } else if (menuMap[clean]) {
          newLabel = menuMap[clean];
        }
      }
      const newToolTip = (typeof item.toolTip === 'string' && menuMap[item.toolTip]) ? menuMap[item.toolTip] : item.toolTip;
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
        const clean = cleanMenuLabel(item.label);
        const versionMatch = /^Version\s+([\d.]+)$/i.exec(clean);
        if (versionMatch) {
          try { item.label = '版本 ' + versionMatch[1]; } catch (_) {}
        } else if (menuMap[item.label]) {
          try { item.label = menuMap[item.label]; } catch (_) {}
        } else if (menuMap[clean]) {
          try { item.label = menuMap[clean]; } catch (_) {}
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
    if (cacheJsonDirty) {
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
      app.on('will-quit', flushCacheSync);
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
