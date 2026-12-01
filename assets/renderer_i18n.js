// CursorZH Lightweight Dual-Mode Renderer DOM Localization Engine
// Supports both Cursor IDE mode (vscode-file://) and Agent/Molten mode (cursor-file://).
// Expects __CURSORZH_DICT__, __CURSORZH_CACHE__, __CURSORZH_DEBUG__, and __CURSORZH_MODE__ in scope
// (or module.exports for Node.js unit tests).

(function initRendererI18n(globalScope) {
  const NEEDS_NORM_RE = /[\u00A0\u200B\u2018\u2019\u201C\u201D\u2026\u202F]/;
  const CJK_CHAR_RE = /[\u4e00-\u9fff]/;

  function normalizeKey(str) {
    if (!NEEDS_NORM_RE.test(str)) return str;
    return str
      .replace(/\u2026/g, '...')       // Unicode ellipsis … -> ...
      .replace(/[\u2018\u2019]/g, "'") // Smart single quotes -> '
      .replace(/[\u201C\u201D]/g, '"') // Smart double quotes -> "
      .replace(/[\u00A0\u202F]/g, ' ') // Non-breaking / narrow space -> space
      .replace(/\u200B/g, '');         // Zero-width space -> empty
  }

  function createTranslator(dict, initialCache) {
    const exactMap = new Map();
    const hasOwn = Object.prototype.hasOwnProperty;
    const addExact = (obj) => {
      if (!obj) return;
      for (const k in obj) {
        if (!hasOwn.call(obj, k)) continue;
        const v = obj[k];
        if (k && v) exactMap.set(normalizeKey(k), v);
      }
    };
    addExact(dict && dict.menus);
    addExact(dict && dict.exact);

    const autoCache = new Map();
    if (initialCache && typeof initialCache === 'object') {
      for (const k in initialCache) {
        if (!hasOwn.call(initialCache, k)) continue;
        const v = initialCache[k];
        if (k && v) autoCache.set(normalizeKey(k), v);
      }
    }

    const attrOnlyMap = new Map();
    if (dict && dict.attributes) {
      const attrs = dict.attributes;
      for (const k in attrs) {
        if (!hasOwn.call(attrs, k)) continue;
        const v = attrs[k];
        if (!k || !v) continue;
        const nk = normalizeKey(k);
        if (exactMap.get(nk) !== v) {
          attrOnlyMap.set(nk, v);
        }
      }
    }

    const patterns = [];
    const patternsByChar = new Map();
    const digitPatterns = [];
    const fallbackPatterns = [];
    const mixedCjkPatterns = [];
    const CJK_RE = /[\u4e00-\u9fff]/;

    function tryExtractLiteralPrefix(regexStr, flags, replaceStr) {
      if (flags || replaceStr.includes('$')) return null;
      if (!regexStr.startsWith('^') || !regexStr.endsWith('.*$')) return null;
      const body = regexStr.slice(1, -3);
      if (!body) return null;
      let out = '';
      for (let i = 0; i < body.length; i++) {
        const ch = body[i];
        if (ch === '\\') {
          if (i + 1 >= body.length) return null;
          const next = body[++i];
          if (/[A-Za-z0-9]/.test(next)) return null;
          out += next;
        } else if ('[](){}*+?|.^$'.includes(ch)) {
          return null;
        } else {
          out += ch;
        }
      }
      return out;
    }

    function hasUnescapedPipe(regexStr) {
      for (let i = 0; i < regexStr.length; i++) {
        if (regexStr[i] === '\\') { i++; continue; }
        if (regexStr[i] === '|') return true;
      }
      return false;
    }

    function hasTopLevelPipe(regexStr) {
      let depth = 0;
      let inClass = false;
      for (let i = 0; i < regexStr.length; i++) {
        const ch = regexStr[i];
        if (ch === '\\') { i++; continue; }
        if (inClass) {
          if (ch === ']') inClass = false;
          continue;
        }
        if (ch === '[') { inClass = true; continue; }
        if (ch === '(') { depth++; continue; }
        if (ch === ')') { if (depth > 0) depth--; continue; }
        if (ch === '|' && depth === 0) return true;
      }
      return false;
    }

    function extractLiteralSuffix(regexStr, flags) {
      if (flags || !regexStr.endsWith('$') || regexStr.endsWith('\\$') || hasTopLevelPipe(regexStr)) return null;
      const body = regexStr.slice(0, -1);
      const tokens = [];
      for (let i = 0; i < body.length; i++) {
        const ch = body[i];
        if (ch === '\\') {
          if (i + 1 >= body.length) return null;
          const next = body[++i];
          if (/[A-Za-z0-9]/.test(next)) {
            tokens.push({ lit: null });
          } else {
            tokens.push({ lit: next });
          }
        } else if ('[](){}*+?|.^$'.includes(ch)) {
          if ((ch === '?' || ch === '*' || ch === '+') && tokens.length > 0) {
            tokens[tokens.length - 1].lit = null;
          }
          tokens.push({ lit: null });
        } else {
          tokens.push({ lit: ch });
        }
      }
      let out = '';
      for (let i = tokens.length - 1; i >= 0; i--) {
        if (tokens[i].lit === null) break;
        out = tokens[i].lit + out;
      }
      return out.length >= 1 ? out : null;
    }

    function extractLiteralContains(regexStr, flags) {
      if (flags || hasUnescapedPipe(regexStr)) return null;
      let depth = 0;
      let inClass = false;
      let cur = '';
      let best = '';
      const flush = () => {
        if (cur.length > best.length) best = cur;
        cur = '';
      };
      for (let i = 0; i < regexStr.length; i++) {
        const ch = regexStr[i];
        if (ch === '\\') {
          if (i + 1 >= regexStr.length) break;
          const next = regexStr[++i];
          if (depth === 0 && !inClass && !/[A-Za-z0-9]/.test(next)) {
            const after = regexStr[i + 1] || '';
            if (after === '?' || after === '*' || after === '{') {
              flush();
            } else {
              cur += next;
            }
          } else {
            flush();
          }
          continue;
        }
        if (inClass) {
          if (ch === ']') inClass = false;
          continue;
        }
        if (ch === '[') { flush(); inClass = true; continue; }
        if (ch === '(') { flush(); depth++; continue; }
        if (ch === ')') { flush(); if (depth > 0) depth--; continue; }
        if (depth > 0) continue;
        if ('{}*+?|.^$'.includes(ch)) {
          flush();
          continue;
        }
        const after = regexStr[i + 1] || '';
        if (after === '?' || after === '*' || after === '{') {
          flush();
          continue;
        }
        cur += ch;
      }
      flush();
      return best.length >= 4 ? best : null;
    }

    function extractBucket(regexStr, literalPrefix, topPipe) {
      if (literalPrefix && literalPrefix.length > 0) {
        const ch = literalPrefix[0];
        if (CJK_RE.test(ch)) return { kind: 'cjk-only' };
        if (ch >= '0' && ch <= '9') return { kind: 'digit' };
        return { kind: 'char', ch: ch.toLowerCase() };
      }
      if (topPipe) return { kind: 'fallback' };
      if (!regexStr || regexStr[0] !== '^') return { kind: 'fallback' };
      const next = regexStr[1];
      if (!next) return { kind: 'fallback' };
      if (CJK_RE.test(next)) return { kind: 'cjk-only' };
      if (next === '\\' && regexStr.length >= 3 && !/[A-Za-z0-9]/.test(regexStr[2])) {
        const after = regexStr[3] || '';
        if (after !== '?' && after !== '*' && after !== '|') {
          return { kind: 'char', ch: regexStr[2] };
        }
      }
      if (/^[A-Za-z]$/.test(next)) {
        const after = regexStr[2] || '';
        if (after !== '?' && after !== '*' && after !== '|') {
          return { kind: 'char', ch: next.toLowerCase() };
        }
      }
      if (regexStr.startsWith('^(\\d') || regexStr.startsWith('^\\d')) {
        return { kind: 'digit' };
      }
      return { kind: 'fallback' };
    }

    if (dict && Array.isArray(dict.patterns)) {
      for (let i = 0; i < dict.patterns.length; i++) {
        const p = dict.patterns[i];
        if (!p || !p.regex || typeof p.replace !== 'string') continue;
        try {
          const literalPrefix = tryExtractLiteralPrefix(p.regex, p.flags || '', p.replace);
          const topPipe = literalPrefix === null && hasTopLevelPipe(p.regex);
          let compiled;
          if (literalPrefix !== null) {
            compiled = {
              idx: i,
              prefix: literalPrefix,
              rep: p.replace,
              allowMixedCJK: Boolean(p.allowMixedCJK),
              fullMatch: true
            };
          } else {
            const suffix = extractLiteralSuffix(p.regex, p.flags || '');
            let contains = extractLiteralContains(p.regex, p.flags || '');
            if (contains && suffix && suffix.includes(contains)) {
              contains = null;
            }
            compiled = {
              idx: i,
              re: new RegExp(p.regex, p.flags || ''),
              rep: p.replace,
              allowMixedCJK: Boolean(p.allowMixedCJK),
              fullMatch: p.regex.startsWith('^') && p.regex.endsWith('$') && !topPipe,
              suffix: suffix !== null ? suffix : undefined,
              contains: contains !== null ? contains : undefined
            };
          }
          patterns.push(compiled);
          if (compiled.allowMixedCJK) {
            mixedCjkPatterns.push(compiled);
          }
          const b = extractBucket(p.regex, literalPrefix, topPipe);
          if (b.kind === 'cjk-only') {
            // Only matches strings with CJK; already in mixedCjkPatterns if allowMixedCJK.
          } else if (b.kind === 'char') {
            let list = patternsByChar.get(b.ch);
            if (!list) {
              list = [];
              patternsByChar.set(b.ch, list);
            }
            list.push(compiled);
          } else if (b.kind === 'digit') {
            digitPatterns.push(compiled);
          } else {
            fallbackPatterns.push(compiled);
          }
        } catch (_) {}
      }
    }

    const mergedByChar = new Map();
    for (const [ch, list] of patternsByChar.entries()) {
      mergedByChar.set(ch, list.concat(fallbackPatterns).sort((a, b) => a.idx - b.idx));
    }
    const mergedDigits = digitPatterns.concat(fallbackPatterns).sort((a, b) => a.idx - b.idx);

    function getCandidatePatterns(norm, hasCJK) {
      if (hasCJK) return mixedCjkPatterns;
      const code = norm.charCodeAt(0);
      if (code >= 65 && code <= 90) {
        return mergedByChar.get(String.fromCharCode(code + 32)) || fallbackPatterns;
      }
      if (code >= 48 && code <= 57) {
        return mergedDigits;
      }
      return mergedByChar.get(norm[0]) || fallbackPatterns;
    }

    const ASCII_LETTER_RE = /[A-Za-z]/;
    const MAX_LEN = 640;

    function lookupTable(normKey, useAttrMap) {
      if (useAttrMap) {
        const attrHit = attrOnlyMap.get(normKey);
        if (attrHit !== undefined) return attrHit;
      }
      return exactMap.get(normKey);
    }

    function translateLine(trimmed, useAttrMap, allowAutoCache) {
      const norm = normalizeKey(trimmed);
      const hasCJK = CJK_RE.test(norm);

      let hit;
      if (!hasCJK) {
        hit = lookupTable(norm, useAttrMap);
        if (hit === undefined && allowAutoCache) {
          hit = autoCache.get(norm);
        }
        if (hit === undefined && norm.includes('\n')) {
          const collapsed = norm.replace(/\s+/g, ' ');
          hit = lookupTable(collapsed, useAttrMap) || (allowAutoCache ? autoCache.get(collapsed) : undefined);
        }
      }
      if (hit === undefined && patterns.length > 0) {
        const candidates = getCandidatePatterns(norm, hasCJK);
        let current = norm;
        let changed = false;
        for (let i = 0; i < candidates.length; i++) {
          const p = candidates[i];
          if (p.prefix !== undefined) {
            if (current.startsWith(p.prefix)) {
              current = p.rep;
              changed = true;
              break;
            }
          } else {
            if (p.suffix !== undefined && !current.endsWith(p.suffix)) continue;
            if (p.contains !== undefined && !current.includes(p.contains)) continue;
            if (p.re.test(current)) {
              const replaced = current.replace(p.re, p.rep);
              if (replaced !== current) {
                current = replaced;
                changed = true;
                if (p.fullMatch) {
                  break;
                }
              }
            }
          }
        }
        if (changed) hit = current;
      }
      if (hit === undefined && norm.includes('Grok Build')) {
        const cursorHit = translateLine(norm.replace(/Grok Build/g, 'Cursor'), useAttrMap, allowAutoCache);
        if (cursorHit !== undefined) {
          hit = cursorHit.replace(/Cursor/g, 'Grok Build');
        }
      }
      return hit;
    }

    function translateString(raw, useAttrMap, allowAutoCache) {
      if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_LEN) return null;
      if (!ASCII_LETTER_RE.test(raw)) return null;

      const trimmed = raw.trim();
      if (!trimmed) return null;

      let hit = translateLine(trimmed, useAttrMap, allowAutoCache);

      if (hit === undefined && trimmed.includes('\n')) {
        const lines = trimmed.split('\n');
        let anyChanged = false;
        const out = lines.map((line) => {
          const lt = line.trim();
          if (!lt || !ASCII_LETTER_RE.test(lt)) return line;
          const lh = translateLine(lt, useAttrMap, allowAutoCache);
          if (lh !== undefined && lh !== lt) {
            anyChanged = true;
            return lh;
          }
          return line;
        });
        if (anyChanged) hit = out.join('\n');
      }

      if (hit === undefined) return null;

      const startIdx = raw.indexOf(trimmed);
      const prefix = startIdx > 0 ? raw.slice(0, startIdx) : '';
      const suffix = startIdx + trimmed.length < raw.length ? raw.slice(startIdx + trimmed.length) : '';
      return prefix + hit + suffix;
    }

    return { translateString, exactMap, attrOnlyMap, autoCache, patterns };
  }

  // Split a translated tip string around inline pill tokens (e.g. /add-plugin, /loop, @docs)
  // while ensuring clean spacing next to pill badges. Returns null if any pill is missing.
  function splitTipTranslation(translated, pillTexts) {
    if (typeof translated !== 'string' || !translated) return null;
    if (!Array.isArray(pillTexts) || pillTexts.length === 0) {
      return [translated];
    }
    const parts = [];
    let cursor = 0;
    let lower = null;
    for (let i = 0; i < pillTexts.length; i++) {
      const pill = pillTexts[i];
      if (!pill) return null;
      let matchLen = pill.length;
      let idx = translated.indexOf(pill, cursor);
      if (idx < 0) {
        if (lower === null) lower = translated.toLowerCase();
        idx = lower.indexOf(pill.toLowerCase(), cursor);
      }
      if (idx < 0 && (pill.charCodeAt(0) === 47 || pill.charCodeAt(0) === 64)) {
        // Tolerate machine translators inserting a space after '/' or '@' or converting trailing ASCII punctuation.
        const core = pill.slice(1).replace(/[.,!?:;]+$/, '');
        if (core) {
          const escPrefix = pill.charAt(0) === '/' ? '\\/' : '@';
          const escCore = core.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(escPrefix + '\\s*' + escCore + '[.,!?:;。，！？：；]?', 'i');
          const m = re.exec(translated.slice(cursor));
          if (m) {
            idx = cursor + m.index;
            matchLen = m[0].length;
          }
        }
      }
      if (idx < 0) return null;
      parts.push(translated.slice(cursor, idx));
      cursor = idx + matchLen;
    }
    parts.push(translated.slice(cursor));
    for (let i = 0; i < parts.length; i++) {
      let seg = parts[i];
      if (!seg) continue;
      if (i > 0 && !/^\s/.test(seg) && !/^[，。、；：！？）】》,.;:!?)}\]]/.test(seg)) {
        seg = ' ' + seg;
      }
      if (i < parts.length - 1 && !/\s$/.test(seg) && !/[（【《({[]$/.test(seg)) {
        seg = seg + ' ';
      }
      parts[i] = seg;
    }
    return parts;
  }

  // Export for Node.js unit testing.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createTranslator, splitTipTranslation };
    return;
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__CURSORZH_INSTALLED__) return;

  const allowFrame = typeof __CURSORZH_ALLOW_FRAME__ !== 'undefined' && __CURSORZH_ALLOW_FRAME__;
  const mode = typeof __CURSORZH_MODE__ !== 'undefined' ? __CURSORZH_MODE__ : 'ide';
  const proto = (location && location.protocol) || '';
  const isCursorProto = proto === 'cursor-file:' || proto === 'mg-canvas:' || proto === 'vscode-file:';
  if (!allowFrame && !isCursorProto) {
    try { delete window.__CURSORZH_DICT__; } catch (_) {}
    try { delete window.__CURSORZH_CACHE__; } catch (_) {}
    return;
  }

  let dict = (typeof __CURSORZH_DICT__ !== 'undefined' && __CURSORZH_DICT__) || window.__CURSORZH_DICT__;
  if (!dict || typeof dict !== 'object') {
    return;
  }
  let initCache = (typeof __CURSORZH_CACHE__ !== 'undefined' && __CURSORZH_CACHE__) || window.__CURSORZH_CACHE__ || {};

  window.__CURSORZH_INSTALLED__ = true;
  window.__CURSORZH_MODE__ = mode;

  const debug = typeof __CURSORZH_DEBUG__ !== 'undefined' && __CURSORZH_DEBUG__;
  const zhVersion = (dict && typeof dict.version === 'string' && dict.version.trim()) || '3.32.24.0';

  const sharedContentSkipSelectors = [
    '[data-message-kind="assistant"]',
    '[data-message-content]',
    '[data-diff-line]',
    '.diff-line-content',
    '[data-component="file-tab-markdown-preview"]'
  ];
  const modeSkipSelectors = mode === 'ide'
    ? [
        '.explorer-folders-view .label-name',
        '.tabs-container .tab-label',
        '.monaco-breadcrumbs',
        '.monaco-editor .monaco-hover',
        '.monaco-editor-hover',
        '.suggest-widget',
        '.suggest-details',
        '.parameter-hints-widget',
        '.scm-view .resource .label-name',
        '.output-view',
        '.repl-tree .value',
        '.debug-pane .value'
      ]
    : [];

  const ANCESTOR_REDUNDANT_SKIP = new Set(['.view-lines', '.xterm-screen']);
  const SELF_HOT_CLASS_SKIP = new Set(['.view-lines', '.xterm', '.xterm-screen', '.monaco-editor']);
  const baseSkip = Array.isArray(dict.skipSelectors) ? dict.skipSelectors : [];
  const uniqueSkipSelectors = Array.from(new Set(baseSkip.concat(sharedContentSkipSelectors, modeSkipSelectors).filter(Boolean)));
  const skipSelector = uniqueSkipSelectors.filter((s) => !ANCESTOR_REDUNDANT_SKIP.has(s)).join(',');
  const selfSkipSelector = uniqueSkipSelectors.filter((s) => !SELF_HOT_CLASS_SKIP.has(s)).join(',');

  const { translateString, autoCache } = createTranslator(dict, initCache);
  dict = null;
  initCache = null;
  if (typeof __CURSORZH_DICT__ !== 'undefined') { try { __CURSORZH_DICT__ = null; } catch (_) {} }
  if (typeof __CURSORZH_CACHE__ !== 'undefined') { try { __CURSORZH_CACHE__ = null; } catch (_) {} }
  try { delete window.__CURSORZH_DICT__; } catch (_) {}
  try { delete window.__CURSORZH_CACHE__; } catch (_) {}

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA',
    'SVG', 'PATH', 'MATH', 'CANVAS', 'IFRAME', 'VIDEO', 'AUDIO'
  ]);
  const ATTR_SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH', 'MATH', 'CANVAS', 'IFRAME', 'VIDEO', 'AUDIO'
  ]);
  const ATTRS = ['placeholder', 'data-placeholder', 'aria-placeholder', 'title', 'aria-label'];

  const lastProcessed = new WeakMap();
  const attrCache = new WeakMap();
  const untranslatedSet = debug ? new Set() : null;
  const ATTR_ASCII_RE = /[A-Za-z]/;
  const MAX_AUTO_REQUESTED = 2000;

  // --- On-demand auto-translation ONLY for Marketplace / Plugin / MCP Store descriptions & rotating tips ---
  const pendingAutoTexts = new Set();
  const requestedAutoTexts = new Set();
  const failedAutoUntil = new Map();
  const AUTO_FAIL_COOLDOWN_MS = 60000;
  const autoNodeBindings = new Map();
  const autoTipBindings = new Map();
  const tipLastApplied = new WeakMap();
  let autoFlushTimer = null;

  function pruneDisconnectedBindings() {
    for (const [key, set] of autoNodeBindings.entries()) {
      for (const node of set) {
        if (!node || !node.isConnected) set.delete(node);
      }
      if (set.size === 0) autoNodeBindings.delete(key);
    }
    for (const [key, set] of autoTipBindings.entries()) {
      for (const el of set) {
        if (!el || !el.isConnected) set.delete(el);
      }
      if (set.size === 0) autoTipBindings.delete(key);
    }
  }

  let currentPassId = 1;
  let cachedPageKindTs = 0;
  let cachedPageKindHref = '';
  let cachedPageKindVal = 0;
  const PLUGIN_PAGE_TTL_MS = 1000;
  const SIDEBAR_NAV_SEL = 'nav, aside, [role="navigation"], [data-component*="sidebar" i]';

  function getHeadText(root, maxChars) {
    if (!root) return '';
    let out = '';
    try {
      const w = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        {
          acceptNode(n) {
            if (n.nodeType === 1) {
              const tag = n.tagName;
              if (tag === 'NAV' || tag === 'ASIDE' || SKIP_TAGS.has(tag)) {
                return NodeFilter.FILTER_REJECT;
              }
              if (n.hasAttributes && n.hasAttributes()) {
                const role = n.getAttribute('role');
                if (role === 'navigation') return NodeFilter.FILTER_REJECT;
                const dc = n.getAttribute('data-component');
                if (dc && dc.toLowerCase().includes('sidebar')) return NodeFilter.FILTER_REJECT;
              }
              return NodeFilter.FILTER_SKIP;
            }
            return NodeFilter.FILTER_ACCEPT;
          }
        }
      );
      let n;
      while (out.length < maxChars && (n = w.nextNode())) {
        const v = n.nodeValue;
        if (v && v.trim()) out += v.trim() + ' ';
      }
    } catch (_) {}
    return out.slice(0, maxChars);
  }

  // Returns: 0 = normal page, 1 = plugin/marketplace/MCP page, 3 = automations page.
  function getPageAutoKindCached() {
    if (mode !== 'agent') return 0;
    const href = (location && location.href) || '';
    const now = Date.now();
    if (cachedPageKindHref === href && now - cachedPageKindTs < PLUGIN_PAGE_TTL_MS) {
      return cachedPageKindVal;
    }
    cachedPageKindHref = href;
    cachedPageKindTs = now;
    const locPath = (location.pathname || '') + (location.hash || '');
    if (/\/automations?\b/i.test(locPath)) {
      cachedPageKindVal = 3;
      return 3;
    }
    if (/\/(customize|marketplace|plugins|mcp|skills|extensions|tools)/i.test(locPath)) {
      cachedPageKindVal = 1;
      return 1;
    }
    const mainEl = document.querySelector('main, [role="main"]') || document.body;
    const head = getHeadText(mainEl, 1200);
    if (
      head.includes('使用始终在线的智能体') ||
      head.includes('使用常驻智能体自动化') ||
      head.includes('Automate repetitive tasks') ||
      head.includes('PR 已创建') ||
      head.includes('PR 已推送') ||
      head.includes('PR 审查评论') ||
      head.includes('发送到 Slack') ||
      head.includes('Send to Slack') ||
      head.includes('PR created')
    ) {
      cachedPageKindVal = 3;
      return 3;
    }
    if (
      head.includes('Cursor 插件市场') ||
      head.includes('Cursor Marketplace') ||
      head.includes('Grok Build 插件市场') ||
      head.includes('Grok Build Marketplace') ||
      head.includes('浏览 MCP') ||
      head.includes('Browse MCP') ||
      head.includes('MCP Servers') ||
      head.includes('MCP 服务') ||
      head.includes('From the Cursor Marketplace') ||
      head.includes('来自 Cursor 插件市场') ||
      head.includes('From the Grok Build Marketplace') ||
      head.includes('来自 Grok Build 插件市场') ||
      head.includes('已由 Grok Build 验证') ||
      head.includes('已由 Cursor 验证') ||
      head.includes('Verified by') ||
      head.includes('添加到 Grok Build') ||
      head.includes('添加到 Cursor') ||
      head.includes('Claude 官方插件') ||
      head.includes('Official Plugins') ||
      head.includes('精选推荐') ||
      head.includes('Featured') ||
      head.includes('打开配置') ||
      head.includes('Open config')
    ) {
      cachedPageKindVal = 1;
      return 1;
    }
    cachedPageKindVal = 0;
    return 0;
  }

  function isBottomSlashTip(el) {
    if (!el || el.nodeType !== 1) return false;
    // Restrict heuristic to footer / empty-state / onboarding regions so ordinary paths or error logs never auto-translate.
    if (!el.closest('footer, [data-empty-state-footer-region], [data-component*="empty-state"], [data-component*="onboarding"]')) {
      return false;
    }
    let tipBlock = el.closest('p, footer') || el.closest('div');
    if (tipBlock && tipBlock.childElementCount === 0 && tipBlock.parentElement) {
      tipBlock = tipBlock.parentElement;
    }
    if (!tipBlock || !tipBlock.textContent || tipBlock.textContent.length > 260) return false;
    const txt = tipBlock.textContent;
    if (/\/[a-z][a-z0-9-]{2,}/i.test(txt)) return true;
    if (tipBlock.querySelector && tipBlock.querySelector('kbd, code')) return true;
    if (/\b(Ctrl|Cmd|Shift|Alt|Tab|Esc)\b|[⌘⇧⌥⌃]/i.test(txt) && txt.length >= 16) return true;
    return false;
  }

  function isInEmptyStateTip(el) {
    if (!el || el.nodeType !== 1) return false;
    const inTips = isInsideRotatingTips(el);
    if (!inTips && !el.closest('[data-component="agent-panel-empty-state"]')) return false;
    return !el.closest('[data-composer-editor], [role="menu"], [role="listbox"], [role="option"]');
  }

  const PLUGIN_CTX_DENY_FULL_SEL = '[data-message-id], [data-message-content], [data-message-kind="assistant"], .chat-message, .monaco-editor, .monaco-editor .monaco-hover, .monaco-editor-hover, .suggest-widget, .suggest-details, .parameter-hints-widget, .xterm, [data-diff-line], [data-component="file-tab-markdown-preview"]';
  const PLUGIN_CTX_DENY_CHECKED_SEL = '[data-message-id], .chat-message, .monaco-editor .monaco-hover, .monaco-editor-hover, .suggest-widget, .suggest-details, .parameter-hints-widget';
  let ctxCachePassId = 0;
  let ctxKindCache = new WeakMap();

  // Returns: 0 = not eligible, 1 = plugin/marketplace/modal description, 2 = empty-state / bottom tip prose, 3 = automations page.
  function getPluginPageContextKind(el, skipChecked) {
    if (!el || el.nodeType !== 1) return 0;
    if (ctxCachePassId !== currentPassId) {
      ctxCachePassId = currentPassId;
      ctxKindCache = new WeakMap();
    } else {
      const cached = ctxKindCache.get(el);
      if (cached !== undefined) return cached;
    }
    let kind = 0;
    const denySel = skipChecked ? PLUGIN_CTX_DENY_CHECKED_SEL : PLUGIN_CTX_DENY_FULL_SEL;
    if (!el.closest(denySel)) {
      if (isInEmptyStateTip(el) || isBottomSlashTip(el)) {
        kind = 2;
      } else if (el.closest('[data-component="customize-panel"], [data-component="add-plugin-flow"], [data-component="add-plugin-body"], [class*="ui-plugin-detail-view"], [role="tooltip"], [role="dialog"], [aria-modal="true"], dialog, [data-radix-popper-content-wrapper], [class*="modal" i], [class*="dialog" i]')) {
        kind = 1;
      } else if (el.closest('[role="listbox"], [role="option"], [role="menu"], [role="menuitem"]') && !el.closest('[data-component="glass-quick-input-pick-list"]')) {
        kind = 1;
      } else if (!el.closest(SIDEBAR_NAV_SEL)) {
        kind = getPageAutoKindCached();
      }
    }
    ctxKindCache.set(el, kind);
    return kind;
  }

  const EXPLICIT_DESC_SEL = '[data-component="add-plugin-description"], [data-component="add-plugin-subtitle"], .ui-plugin-detail-view__description, .ui-plugin-detail-view__component-description';

  function isPluginTitleElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest(EXPLICIT_DESC_SEL)) return false;
    if (el.closest('h1, h2, h3, h4, h5, h6, [role="heading"], header, nav')) return true;
    // Only check el itself (not ancestors) so a card wrapper like "plugin-name-desc" never skips its description.
    const cls = typeof el.className === 'string' ? el.className : '';
    if (/\b(title|heading|brand)\b/i.test(cls)) return true;
    return false;
  }

  function isInlineCodeProse(el) {
    if (!el || el.nodeType !== 1) return false;
    const block = el.closest('p, li');
    return Boolean(block && block.querySelector && block.querySelector('code'));
  }

  const AUTO_PROSE_SKIP_RE = /^(https?:\/\/|\/[a-z0-9_:-]+|[A-Za-z]:\\|~\/|--?[a-z0-9-]+|v?\d+\.\d+|@[a-z0-9_-]+)/i;
  const WHITESPACE_RE = /\s/;
  const MAX_AUTO_DESC_LEN = 1600;

  function looksLikePluginDescription(text, el, ctxKind) {
    if (!text || text.length > MAX_AUTO_DESC_LEN) return false;
    if (CJK_CHAR_RE.test(text)) return false;
    // Skip URLs, file paths, slash commands, CLI flags, version strings, and pure identifiers
    if (AUTO_PROSE_SKIP_RE.test(text)) return false;
    if (/^[a-z0-9_.-]+$/i.test(text)) return false;
    const words = text.split(/\s+/).filter(Boolean);
    const endsWithPunct = /[.!?:。！？：…]$/.test(text);
    const inExplicitDesc = Boolean(el && el.closest && el.closest(EXPLICIT_DESC_SEL));
    const inCodeProse = ctxKind === 2 || inExplicitDesc || isInlineCodeProse(el);

    if (ctxKind === 3) {
      // Automations page: translate both card titles ("Find vulnerabilities") and descriptions,
      // while skipping pure brand names / short single-word labels.
      if (text.length < 8 || words.length < 2) return false;
      let hasLowerWord = false;
      for (let i = 0; i < words.length; i++) {
        if (/^[a-z]/.test(words[i])) { hasLowerWord = true; break; }
      }
      if (!hasLowerWord && !endsWithPunct && words.length <= 3) return false;
      const letters = (text.match(/[A-Za-z]/g) || []).length;
      return letters >= 6 && letters / text.length >= 0.4;
    }

    if (inCodeProse) {
      if (text.length < 6) return false;
      // Still skip short Title Case model/button labels inside empty state (e.g. "Grok 4.7", "Claude Sonnet")
      if (!inExplicitDesc && !endsWithPunct && words.length <= 3 && text.length < 28) {
        let capCount = 0;
        for (let i = 0; i < words.length; i++) {
          if (/^[A-Z0-9(]/.test(words[i])) capCount++;
        }
        if (capCount / words.length >= 0.8) return false;
      }
      const letters = (text.match(/[A-Za-z]/g) || []).length;
      return words.length >= 2 && letters >= 5 && letters / text.length >= 0.4;
    }

    if (text.length < 10) return false;
    if (words.length < 3 && !(endsWithPunct && words.length >= 2)) return false;
    // Skip short Title Case proper-noun plugin/MCP/model names (e.g. "Claude Code", "Computer Use", "Atlassian Jira")
    if (!endsWithPunct && words.length <= 3 && text.length < 36) {
      let capCount = 0;
      for (let i = 0; i < words.length; i++) {
        if (/^[A-Z(]/.test(words[i])) capCount++;
      }
      if (capCount / words.length >= 0.7) return false;
    }
    const letters = (text.match(/[A-Za-z]/g) || []).length;
    return letters >= 7 && letters / text.length >= 0.42;
  }

  function flushAutoBatch() {
    autoFlushTimer = null;
    if (pendingAutoTexts.size === 0) return;
    const batch = Array.from(pendingAutoTexts).slice(0, 40);
    for (const item of batch) pendingAutoTexts.delete(item);
    console.debug('__CURSORZH_TX__' + JSON.stringify(batch));
    if (pendingAutoTexts.size > 0) {
      autoFlushTimer = setTimeout(flushAutoBatch, 120);
    }
  }

  function applySingleNode(node, raw, trimmed, hit) {
    if (!node || !node.isConnected) return;
    const startIdx = raw.indexOf(trimmed);
    const prefix = startIdx > 0 ? raw.slice(0, startIdx) : '';
    const suffix = startIdx + trimmed.length < raw.length ? raw.slice(startIdx + trimmed.length) : '';
    const out = prefix + hit + suffix;
    lastProcessed.set(node, out);
    node.nodeValue = out;
  }

  function scheduleAutoTranslate(node, rawText) {
    const trimmed = rawText.trim();
    const norm = normalizeKey(trimmed);

    let hit = autoCache.get(norm);
    if (hit === undefined && norm.includes('\n')) {
      hit = autoCache.get(norm.replace(/\s+/g, ' '));
    }
    if (hit !== undefined) {
      applySingleNode(node, rawText, trimmed, hit);
      return;
    }

    const retryAfter = failedAutoUntil.get(norm);
    if (retryAfter !== undefined) {
      if (Date.now() < retryAfter) return;
      failedAutoUntil.delete(norm);
    }

    let set = autoNodeBindings.get(norm);
    if (!set) {
      set = new Set();
      autoNodeBindings.set(norm, set);
    }
    set.add(node);

    if (requestedAutoTexts.has(norm)) return;
    if (requestedAutoTexts.size >= MAX_AUTO_REQUESTED) {
      const first = requestedAutoTexts.values().next().value;
      if (first !== undefined) requestedAutoTexts.delete(first);
    }
    requestedAutoTexts.add(norm);
    pendingAutoTexts.add(norm);
    if (autoNodeBindings.size > 120) {
      pruneDisconnectedBindings();
    }

    if (!autoFlushTimer) {
      autoFlushTimer = setTimeout(flushAutoBatch, 150);
    }
  }

  function scheduleAutoTipTranslate(el, fullPlain) {
    const trimmed = fullPlain.trim();
    const norm = normalizeKey(trimmed);
    if (!norm) return;

    const hit = autoCache.get(norm);
    if (hit !== undefined) {
      applyTranslatedTipToElement(el, hit);
      return;
    }

    const retryAfter = failedAutoUntil.get(norm);
    if (retryAfter !== undefined) {
      if (Date.now() < retryAfter) return;
      failedAutoUntil.delete(norm);
    }

    let set = autoTipBindings.get(norm);
    if (!set) {
      set = new Set();
      autoTipBindings.set(norm, set);
    }
    set.add(el);

    if (requestedAutoTexts.has(norm)) return;
    if (requestedAutoTexts.size >= MAX_AUTO_REQUESTED) {
      const first = requestedAutoTexts.values().next().value;
      if (first !== undefined) requestedAutoTexts.delete(first);
    }
    requestedAutoTexts.add(norm);
    pendingAutoTexts.add(norm);
    if (autoNodeBindings.size + autoTipBindings.size > 120) {
      pruneDisconnectedBindings();
    }

    if (!autoFlushTimer) {
      autoFlushTimer = setTimeout(flushAutoBatch, 150);
    }
  }

  window.__CURSORZH_APPLY_TX__ = function (resultMap, failedKeys) {
    if (resultMap && typeof resultMap === 'object') {
      for (const [k, v] of Object.entries(resultMap)) {
        if (!k || !v) continue;
        const norm = normalizeKey(k);
        failedAutoUntil.delete(norm);
        requestedAutoTexts.delete(norm);
        if (!autoCache.has(norm) && autoCache.size >= MAX_AUTO_REQUESTED) {
          const oldest = autoCache.keys().next().value;
          if (oldest !== undefined) autoCache.delete(oldest);
        }
        autoCache.set(norm, v);
        const nodes = autoNodeBindings.get(norm);
        if (nodes) {
          for (const node of nodes) {
            if (!node.isConnected) continue;
            const cur = node.nodeValue || '';
            const trimmed = cur.trim();
            if (normalizeKey(trimmed) === norm) {
              applySingleNode(node, cur, trimmed, v);
            }
          }
          autoNodeBindings.delete(norm);
        }
        const tipEls = autoTipBindings.get(norm);
        if (tipEls) {
          for (const el of tipEls) {
            if (!el || !el.isConnected) continue;
            applyTranslatedTipToElement(el, v);
          }
          autoTipBindings.delete(norm);
        }
      }
    }
    if (Array.isArray(failedKeys) && failedKeys.length > 0) {
      const until = Date.now() + AUTO_FAIL_COOLDOWN_MS;
      for (let i = 0; i < failedKeys.length; i++) {
        const nk = normalizeKey(failedKeys[i]);
        autoNodeBindings.delete(nk);
        autoTipBindings.delete(nk);
        requestedAutoTexts.delete(nk);
        if (!failedAutoUntil.has(nk) && failedAutoUntil.size >= MAX_AUTO_REQUESTED) {
          const oldest = failedAutoUntil.keys().next().value;
          if (oldest !== undefined) failedAutoUntil.delete(oldest);
        }
        failedAutoUntil.set(nk, until);
      }
    }
    if (autoNodeBindings.size + autoTipBindings.size > 60) {
      pruneDisconnectedBindings();
    }
  };

  const origSetAttr = Element.prototype.setAttribute;

  const isAboutBlank = Boolean(typeof location !== 'undefined' && location && location.href === 'about:blank');
  let aboutVersionEl = null;

  function isAboutVersionAttached() {
    return Boolean(aboutVersionEl && aboutVersionEl.isConnected);
  }

  // Inject clickable "汉化助手版本 <ver>" into the About Cursor dialog right below the Cursor version line.
  function maybeInjectAboutZhVersion(anchorNode) {
    try {
      if (isAboutVersionAttached()) return;
      if (document.querySelector && document.querySelector('[data-cursorzh-about-ver]')) return;
      const anchorEl = anchorNode && (anchorNode.nodeType === 1 ? anchorNode : anchorNode.parentElement);
      // Only ever target the real About Cursor dialog ([data-component="molten-about"] or about:blank popup),
      // never an arbitrary [role="dialog"] modal such as Settings or Model Info.
      const aboutDialog = (anchorEl && anchorEl.closest && anchorEl.closest('[data-component="molten-about"]'))
        || (document.querySelector && document.querySelector('[data-component="molten-about"]'))
        || (isAboutBlank ? document.body : null);
      if (!aboutDialog) return;

      let versionEl = null;
      const candidates = aboutDialog.querySelectorAll('p, div, span');
      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        const t = (el.textContent || '').trim();
        if (t.length <= 64 && /^(版本|Version)\s+[\d.]+/i.test(t)) {
          // Prefer the deepest matching element (e.g. <p> over its wrapper <div>).
          versionEl = el;
        }
      }

      let versionRow = null;
      if (versionEl) {
        let cur = versionEl;
        while (cur && cur.parentElement && cur.parentElement !== aboutDialog) {
          if (cur.parentElement.querySelector('h1, h2, h3')) {
            versionRow = cur;
            break;
          }
          cur = cur.parentElement;
        }
        if (!versionRow) versionRow = versionEl.parentElement || versionEl;
      }
      if (!versionRow) {
        const heading = aboutDialog.querySelector('h1, h2, h3');
        if (heading && heading.nextElementSibling) versionRow = heading.nextElementSibling;
      }
      if (!versionRow || !versionRow.parentElement) return;

      const row = document.createElement('div');
      row.setAttribute('data-cursorzh-about-ver', '1');
      row.setAttribute('data-cursorzh-skip', '1');
      row.style.cssText = 'display:flex;justify-content:center;align-items:center;margin:0;font-size:13px;line-height:1.35;';

      const link = document.createElement('a');
      link.href = 'https://github.com/keinx/CursorZH';
      link.textContent = '汉化助手版本 ' + zhVersion;
      link.title = '点击访问 CursorZH 项目主页';
      link.style.cssText = 'color:#2563eb;text-decoration:none;cursor:pointer;font-weight:500;';
      link.addEventListener('mouseenter', () => { link.style.textDecoration = 'underline'; });
      link.addEventListener('mouseleave', () => { link.style.textDecoration = 'none'; });
      link.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        console.debug('__CURSORZH_OPEN_HOMEPAGE__');
      });

      row.appendChild(link);
      versionRow.parentElement.insertBefore(row, versionRow.nextSibling);
      aboutVersionEl = row;
    } catch (_) {}
  }

  const IDE_TAB_LABEL_ALLOW = new Set([
    'New Agent', 'New Chat', 'Cursor Settings', 'Grok Build Settings', 'Settings',
    'Keyboard Shortcuts', 'Welcome', 'Release Notes', 'Browser'
  ]);

  function translateAllowedIdeTabLabels(el, verified) {
    if (mode !== 'ide' || !el || el.nodeType !== 1) return;
    try {
      if (!verified) {
        const isTabLabel = (el.classList && el.classList.contains('tab-label'))
          ? Boolean(el.closest('.tabs-container'))
          : Boolean(el.closest('.tabs-container .tab-label'));
        if (!isTabLabel) return;
      }
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let tn;
      while ((tn = tw.nextNode())) {
        const val = tn.nodeValue;
        if (!val || lastProcessed.get(tn) === val) continue;
        if (!IDE_TAB_LABEL_ALLOW.has(val.trim())) continue;
        const translated = translateString(val, false, false);
        if (translated !== null && translated !== val) {
          lastProcessed.set(tn, translated);
          tn.nodeValue = translated;
        }
      }
    } catch (_) {}
  }

  const HOVER_ACTION_ALLOW = new Set([
    'Add to Chat', 'Edit', 'Quick Edit', 'Ask', 'Fix in Chat'
  ]);

  function translateHoverActionWidget(el) {
    if (!el || el.nodeType !== 1) return;
    try {
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let tn;
      while ((tn = tw.nextNode())) {
        const val = tn.nodeValue;
        if (!val || lastProcessed.get(tn) === val) continue;
        if (!HOVER_ACTION_ALLOW.has(val.trim())) continue;
        const translated = translateString(val, false, false);
        if (translated !== null && translated !== val) {
          lastProcessed.set(tn, translated);
          tn.nodeValue = translated;
        }
      }
    } catch (_) {}
  }

  function processTextNode(node, skipChecked) {
    if (!node || node.nodeType !== 3) return;
    const val = node.nodeValue;
    if (!val || val.length > MAX_AUTO_DESC_LEN || !ATTR_ASCII_RE.test(val)) return;
    if (lastProcessed.get(node) === val) return;
    const parent = node.parentElement;

    if (val.length <= 640) {
      const translated = translateString(val, false, false);
      if (translated !== null && translated !== val) {
        lastProcessed.set(node, translated);
        node.nodeValue = translated;
        if (!isAboutVersionAttached() && (isAboutBlank || translated.startsWith('版权所有 ©')) && (translated.startsWith('版本 ') || translated.startsWith('版权所有 ©'))) {
          maybeInjectAboutZhVersion(node);
        }
        return;
      }
    }

    const trimmed = val.trim();
    if (
      parent &&
      trimmed.length >= 6 &&
      WHITESPACE_RE.test(trimmed) &&
      !CJK_CHAR_RE.test(trimmed) &&
      !AUTO_PROSE_SKIP_RE.test(trimmed)
    ) {
      const ctxKind = getPluginPageContextKind(parent, skipChecked);
      if (ctxKind > 0 && (ctxKind === 3 || !isPluginTitleElement(parent)) && looksLikePluginDescription(trimmed, parent, ctxKind)) {
        lastProcessed.set(node, val);
        scheduleAutoTranslate(node, val);
        return;
      }
    }

    lastProcessed.set(node, val);
    if (untranslatedSet && untranslatedSet.size < MAX_AUTO_REQUESTED && trimmed.length >= 2 && trimmed.length <= 160) {
      untranslatedSet.add(trimmed);
    }
  }

  const COMMON_ATTRS = ['title', 'aria-label'];

  function processAttributes(el, includePlaceholders) {
    if (!el || el.nodeType !== 1) return;
    if (ATTR_SKIP_TAGS.has(el.tagName)) return;
    if (!el.hasAttributes || !el.hasAttributes()) return;
    const isFormInput = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
    const attrsList = (includePlaceholders || isFormInput) ? ATTRS : COMMON_ATTRS;
    let seen;
    let seenLoaded = false;
    for (let i = 0; i < attrsList.length; i++) {
      const attr = attrsList[i];
      if (attr === 'placeholder' && !isFormInput) continue;
      const val = el.getAttribute(attr);
      if (!val || !ATTR_ASCII_RE.test(val)) continue;
      if (!seenLoaded) {
        seen = attrCache.get(el);
        seenLoaded = true;
      }
      if (seen && seen[attr] === val) continue;
      const translated = translateString(val, true, false);
      if (!seen) {
        seen = Object.create(null);
        attrCache.set(el, seen);
      }
      if (translated !== null && translated !== val) {
        seen[attr] = translated;
        origSetAttr.call(el, attr, translated);
      } else {
        seen[attr] = val;
      }
    }
  }

  function tryTranslateConsecutiveTextRuns(el) {
    if (!el || el.nodeType !== 1) return false;
    const childLen = el.childNodes.length;
    if (childLen <= 1 || childLen > 24) return false;

    let anyTranslated = false;
    let i = 0;
    const nodes = el.childNodes;
    while (i < nodes.length) {
      if (nodes[i].nodeType !== 3) {
        i++;
        continue;
      }
      const runStart = i;
      let combined = '';
      while (i < nodes.length && nodes[i].nodeType === 3) {
        combined += nodes[i].nodeValue || '';
        i++;
      }
      if (i - runStart <= 1) continue;
      if (!combined || lastProcessed.get(nodes[runStart]) === combined) continue;

      const translated = translateString(combined, false, false);
      if (translated !== null && translated !== combined) {
        lastProcessed.set(nodes[runStart], translated);
        nodes[runStart].nodeValue = translated;
        for (let k = runStart + 1; k < i; k++) {
          lastProcessed.set(nodes[k], '');
          nodes[k].nodeValue = '';
        }
        if (!isAboutVersionAttached() && (isAboutBlank || translated.startsWith('版权所有 ©')) && (translated.startsWith('版本 ') || translated.startsWith('版权所有 ©'))) {
          maybeInjectAboutZhVersion(el);
        }
        anyTranslated = true;
      }
    }
    return anyTranslated;
  }

  // Handle Windows/Electron custom dropdown menu labels split around an underlined mnemonic letter,
  // e.g. "New <u>A</u>gent", "<u>S</u>ettings", "View <u>L</u>icense", "Check for <u>U</u>pdates...".
  // IMPORTANT: Never mutate el.textContent or remove child elements (breaks React fiber removeChild!).
  // Instead, update existing Text nodes' nodeValue in-place while keeping every element attached.
  const MNEMONIC_TAGS = new Set(['U', 'SPAN', 'INS']);
  function tryTranslateMnemonicLabel(el) {
    if (!el || el.nodeType !== 1) return false;
    const childLen = el.childNodes.length;
    if (childLen < 2 || childLen > 6) return false;

    let hasMnemonicEl = false;
    let combined = '';
    const textNodes = [];
    let bareTextTarget = null;

    for (let i = 0; i < childLen; i++) {
      const ch = el.childNodes[i];
      if (ch.nodeType === 3) {
        combined += ch.nodeValue || '';
        textNodes.push(ch);
        if (!bareTextTarget) bareTextTarget = ch;
      } else if (ch.nodeType === 1 && MNEMONIC_TAGS.has(ch.tagName) && ch.childElementCount === 0 && ch.childNodes.length === 1 && ch.firstChild.nodeType === 3) {
        const txt = ch.firstChild.nodeValue || '';
        if (txt.length !== 1 || !ATTR_ASCII_RE.test(txt)) return false;
        hasMnemonicEl = true;
        combined += txt;
        textNodes.push(ch.firstChild);
      } else {
        return false;
      }
    }
    if (!hasMnemonicEl || !combined || combined.length > 80 || textNodes.length === 0) return false;

    const targetNode = bareTextTarget || textNodes[0];
    if (lastProcessed.get(targetNode) === combined) return false;

    const translated = translateString(combined, false, false);
    if (translated !== null && translated !== combined) {
      for (let i = 0; i < textNodes.length; i++) {
        const tn = textNodes[i];
        if (tn === targetNode) {
          lastProcessed.set(tn, translated);
          tn.nodeValue = translated;
        } else {
          lastProcessed.set(tn, '');
          tn.nodeValue = '';
        }
      }
      return true;
    }
    return false;
  }

  function translateNestedPlaceholders(el) {
    if (!el || el.nodeType !== 1 || !el.isContentEditable) return;
    try {
      const holders = el.querySelectorAll('[data-placeholder], [placeholder], [aria-placeholder]');
      for (let i = 0; i < holders.length; i++) {
        processAttributes(holders[i], true);
      }
    } catch (_) {}
  }

  const ROTATING_TIPS_ATTR_VAL = 'glass-empty-state-rotating-tips';
  const rotatingTipsRoots = new Set();

  function isInsideRotatingTips(el) {
    if (!el || el.nodeType !== 1 || rotatingTipsRoots.size === 0) return false;
    for (const root of rotatingTipsRoots) {
      if (!root.isConnected) {
        rotatingTipsRoots.delete(root);
        continue;
      }
      if (root.contains(el)) return true;
    }
    return false;
  }

  function trackRotatingTipsEl(el) {
    if (
      el &&
      el.nodeType === 1 &&
      el.hasAttributes &&
      el.hasAttributes() &&
      el.getAttribute('data-component') === ROTATING_TIPS_ATTR_VAL
    ) {
      rotatingTipsRoots.add(el);
      return true;
    }
    return false;
  }

  function isInlineTipPill(node) {
    if (!node || node.nodeType !== 1) return false;
    const tag = node.tagName;
    if (tag !== 'SPAN' && tag !== 'CODE' && tag !== 'KBD') return false;
    if (node.childElementCount > 0) return false;
    const txt = (node.textContent || '').trim();
    if (!txt || txt.length > 40) return false;
    if (tag === 'CODE' || tag === 'KBD') return true;
    return (txt.charCodeAt(0) === 47 || txt.charCodeAt(0) === 64) && !/\s/.test(txt);
  }

  function extractRotatingTipInfo(el) {
    if (!el || el.nodeType !== 1 || el.tagName === 'BUTTON') return null;
    if (el.closest && el.closest('button')) return null;
    const nodes = el.childNodes;
    const len = nodes.length;
    if (len === 0 || len > 160) return null;

    const slots = [[]];
    const pills = [];
    const pillTexts = [];
    let rawFull = '';
    let nonPillText = '';
    let hasTextNode = false;

    for (let i = 0; i < len; i++) {
      const ch = nodes[i];
      if (ch.nodeType === 3) {
        const v = ch.nodeValue || '';
        slots[slots.length - 1].push(ch);
        rawFull += v;
        nonPillText += v;
        hasTextNode = true;
      } else if (isInlineTipPill(ch)) {
        const pt = (ch.textContent || '').trim();
        pills.push(ch);
        pillTexts.push(pt);
        rawFull += pt;
        slots.push([]);
      } else {
        return null;
      }
    }

    if (!hasTextNode) return null;
    const trimmed = rawFull.trim();
    if (!trimmed || trimmed.length > 360) return null;
    // Skip a pill element itself (e.g. <span>/add-plugin</span>) when inspected directly.
    if (pills.length === 0 && (trimmed.charCodeAt(0) === 47 || trimmed.charCodeAt(0) === 64) && !/\s/.test(trimmed)) {
      return null;
    }
    return { slots, pills, pillTexts, rawFull, trimmed, nonPillText };
  }

  function findRotatingTipLeaf(el) {
    let cur = el;
    for (let depth = 0; cur && depth < 3; depth++) {
      if (cur.nodeType === 1 && extractRotatingTipInfo(cur)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function applyTranslatedTipToElement(el, translated) {
    const info = extractRotatingTipInfo(el);
    if (!info || !translated) return false;
    const parts = splitTipTranslation(translated, info.pillTexts);
    if (parts) {
      const assigned = new Array(info.slots.length).fill('');
      let placedAny = false;
      for (let s = 0; s < parts.length; s++) {
        const seg = parts[s] || '';
        if (!seg) continue;
        if (info.slots[s].length > 0) {
          assigned[s] += seg;
          placedAny = true;
        } else {
          // Edge pill (e.g. tip starts or ends with /cmd) has no Text node on this side:
          // fold into nearest existing text slot so React's DOM structure stays untouched.
          let targetIdx = -1;
          for (let d = 1; d < info.slots.length; d++) {
            if (s - d >= 0 && info.slots[s - d].length > 0) { targetIdx = s - d; break; }
            if (s + d < info.slots.length && info.slots[s + d].length > 0) { targetIdx = s + d; break; }
          }
          if (targetIdx >= 0) {
            const cleanSeg = seg.trim();
            if (targetIdx < s) {
              assigned[targetIdx] = (assigned[targetIdx].trim() + (assigned[targetIdx].trim() && cleanSeg ? ' ' : '') + cleanSeg).trim() + ' ';
            } else {
              assigned[targetIdx] = ' ' + (cleanSeg + (cleanSeg && assigned[targetIdx].trim() ? ' ' : '') + assigned[targetIdx].trim()).trim();
            }
            placedAny = true;
          }
        }
      }
      if (placedAny) {
        for (let s = 0; s < info.slots.length; s++) {
          const textNodes = info.slots[s];
          if (textNodes.length === 0) continue;
          const part = assigned[s];
          lastProcessed.set(textNodes[0], part);
          textNodes[0].nodeValue = part;
          for (let k = 1; k < textNodes.length; k++) {
            lastProcessed.set(textNodes[k], '');
            textNodes[k].nodeValue = '';
          }
        }
        tipLastApplied.set(el, el.textContent || '');
        return true;
      }
    }
    // Safe fallback if machine translation dropped or altered a pill token:
    // try per-slot translation first, otherwise place the full translation into the first non-empty text slot.
    if (info.pills.length > 0) {
      let anyChanged = false;
      for (let s = 0; s < info.slots.length; s++) {
        const textNodes = info.slots[s];
        if (textNodes.length === 0) continue;
        let slotRaw = '';
        for (let k = 0; k < textNodes.length; k++) slotRaw += textNodes[k].nodeValue || '';
        const st = slotRaw.trim();
        if (st.length < 6 || !ATTR_ASCII_RE.test(st)) continue;
        const hit = translateString(st, false, true);
        if (hit && hit !== st) {
          const out = (s > 0 && !/^\s/.test(hit) ? ' ' : '') + hit + (s < info.slots.length - 1 && !/\s$/.test(hit) ? ' ' : '');
          lastProcessed.set(textNodes[0], out);
          textNodes[0].nodeValue = out;
          for (let k = 1; k < textNodes.length; k++) {
            lastProcessed.set(textNodes[k], '');
            textNodes[k].nodeValue = '';
          }
          anyChanged = true;
        }
      }
      if (anyChanged) {
        tipLastApplied.set(el, el.textContent || '');
        return true;
      }
      // Last-resort fallback: place translated text into the first non-empty text slot and clear other text slots.
      let firstSlot = -1;
      for (let s = 0; s < info.slots.length; s++) {
        if (info.slots[s].length > 0) { firstSlot = s; break; }
      }
      if (firstSlot >= 0) {
        let stripped = translated;
        for (let p = 0; p < info.pillTexts.length; p++) {
          stripped = stripped.split(info.pillTexts[p]).join('');
        }
        stripped = stripped.replace(/\s{2,}/g, ' ').trim();
        const out = (firstSlot > 0 ? ' ' : '') + (stripped || translated) + (firstSlot < info.slots.length - 1 ? ' ' : '');
        for (let s = 0; s < info.slots.length; s++) {
          const textNodes = info.slots[s];
          if (textNodes.length === 0) continue;
          const val = s === firstSlot ? out : '';
          lastProcessed.set(textNodes[0], val);
          textNodes[0].nodeValue = val;
          for (let k = 1; k < textNodes.length; k++) {
            lastProcessed.set(textNodes[k], '');
            textNodes[k].nodeValue = '';
          }
        }
        tipLastApplied.set(el, el.textContent || '');
        return true;
      }
    }
    return false;
  }

  // Atomically handle Cursor's rotating-tips leaf containers (which split every word/space into
  // separate Text nodes interspersed with /cmd or @tag pill spans). Returning true prevents TreeWalker
  // from descending into individual word nodes and producing partial Chinglish fragments.
  function tryTranslateRotatingTip(el, insideVerified) {
    if (!insideVerified && !isInsideRotatingTips(el)) return false;
    if (isInlineTipPill(el)) {
      const leaf = findRotatingTipLeaf(el.parentElement);
      if (leaf) tryTranslateRotatingTip(leaf, true);
      return true;
    }
    const info = extractRotatingTipInfo(el);
    if (!info) return false;
    if (tipLastApplied.get(el) === info.rawFull) return true;
    if (!ATTR_ASCII_RE.test(info.nonPillText)) {
      tipLastApplied.set(el, info.rawFull);
      return true;
    }

    const staticHit = translateString(info.trimmed, false, false);
    if (staticHit !== null && staticHit !== info.trimmed) {
      applyTranslatedTipToElement(el, staticHit);
      return true;
    }

    const norm = normalizeKey(info.trimmed);
    const cacheHit = autoCache.get(norm);
    if (cacheHit !== undefined && cacheHit !== info.trimmed) {
      applyTranslatedTipToElement(el, cacheHit);
      return true;
    }

    if (info.trimmed.length >= 6 && !CJK_CHAR_RE.test(info.nonPillText)) {
      scheduleAutoTipTranslate(el, info.trimmed);
    }
    return true;
  }

  function walkAndTranslate(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      const parent = root.parentElement;
      if (parent) {
        const pKind = getHotSkipKind(parent);
        if (pKind === 1 || pKind === 2) {
          lastProcessed.set(root, root.nodeValue || '');
          return;
        }
        if (pKind === 3) {
          const val = root.nodeValue;
          if (val && IDE_TAB_LABEL_ALLOW.has(val.trim())) {
            processTextNode(root, true);
          } else if (val) {
            lastProcessed.set(root, val);
          }
          return;
        }
        if (isInsideRotatingTips(parent)) {
          const tipLeaf = findRotatingTipLeaf(parent);
          if (tipLeaf) tryTranslateRotatingTip(tipLeaf, true);
          return;
        }
        if (tryTranslateMnemonicLabel(parent)) return;
        if (tryTranslateConsecutiveTextRuns(parent)) return;
      }
      processTextNode(root, true);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 11 && root.nodeType !== 9) return;
    let inTipsRoot = false;
    if (root.nodeType === 1) {
      const rootSkip = getHotSkipKind(root);
      if (rootSkip !== 0) {
        if (rootSkip === 1) {
          processAttributes(root, true);
          translateNestedPlaceholders(root);
        } else if (root.tagName === 'TEXTAREA') {
          processAttributes(root, true);
        } else if (rootSkip === 3) {
          translateAllowedIdeTabLabels(root, true);
        } else if (rootSkip === 2 && root.querySelectorAll) {
          const rCls = typeof root.className === 'string' ? root.className : '';
          if (rCls && (rCls.includes('monaco-editor') || rCls.includes('xterm'))) {
            const hw = root.querySelectorAll('.cursorHoverWidget, .cursor-debug-hint');
            for (let hi = 0; hi < hw.length; hi++) translateHoverActionWidget(hw[hi]);
          }
        }
        return;
      }
      processAttributes(root);
      inTipsRoot = trackRotatingTipsEl(root) || isInsideRotatingTips(root);
      if (inTipsRoot && tryTranslateRotatingTip(root, true)) return;
      if (root.childNodes.length > 1) {
        if (tryTranslateMnemonicLabel(root)) return;
        tryTranslateConsecutiveTextRuns(root);
      }
      // Fast path for leaf elements (>70% of React incremental mutations): avoid TreeWalker & closure allocation.
      if (root.childElementCount === 0) {
        const fc = root.firstChild;
        if (fc) {
          if (!fc.nextSibling) {
            if (fc.nodeType === 3) processTextNode(fc, true);
          } else {
            for (let ch = fc; ch; ch = ch.nextSibling) {
              if (ch.nodeType === 3) processTextNode(ch, true);
            }
          }
        }
        return;
      }
    }

    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(n) {
          if (n.nodeType === 1) {
            const skipKind = getHotSkipSelfKind(n);
            if (skipKind !== 0) {
              if (skipKind === 1) {
                processAttributes(n, true);
                translateNestedPlaceholders(n);
              } else if (n.tagName === 'TEXTAREA') {
                processAttributes(n, true);
              } else if (skipKind === 3) {
                translateAllowedIdeTabLabels(n, true);
              } else if (skipKind === 2 && n.querySelectorAll) {
                const nCls = typeof n.className === 'string' ? n.className : '';
                if (nCls && (nCls.includes('monaco-editor') || nCls.includes('xterm'))) {
                  const hw = n.querySelectorAll('.cursorHoverWidget, .cursor-debug-hint');
                  for (let hi = 0; hi < hw.length; hi++) translateHoverActionWidget(hw[hi]);
                }
              }
              return NodeFilter.FILTER_REJECT;
            }
            processAttributes(n);
            if (inTipsRoot || trackRotatingTipsEl(n) || (rotatingTipsRoots.size > 0 && isInsideRotatingTips(n))) {
              if (tryTranslateRotatingTip(n, true)) {
                return NodeFilter.FILTER_REJECT;
              }
            }
            if (n.childNodes.length > 1) {
              if (tryTranslateMnemonicLabel(n)) {
                return NodeFilter.FILTER_REJECT;
              }
              tryTranslateConsecutiveTextRuns(n);
            }
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let curr;
    while ((curr = walker.nextNode())) {
      if (curr.nodeType === 3) {
        processTextNode(curr, true);
      }
    }
  }

  const pendingNodes = new Set();
  const pendingAttrEls = new Set();
  let rafScheduled = false;
  const FRAME_BUDGET_MS = 8;
  const nowMs = (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? () => performance.now()
    : () => Date.now();

  function hasAncestorInSet(node, set) {
    let p = node.parentNode;
    while (p) {
      if (set.has(p)) return true;
      p = p.parentNode;
    }
    return false;
  }

  function scheduleFlush() {
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(flushPending);
    }
  }

  function flushPending() {
    rafScheduled = false;
    currentPassId++;
    const startTs = nowMs();

    if (pendingAttrEls.size > 0) {
      const attrBatch = Array.from(pendingAttrEls);
      pendingAttrEls.clear();
      for (let i = 0; i < attrBatch.length; i++) {
        const el = attrBatch[i];
        if (!el || !el.isConnected) continue;
        processAttributes(el, true);
        if ((i & 15) === 15 && nowMs() - startTs >= FRAME_BUDGET_MS) {
          for (let k = i + 1; k < attrBatch.length; k++) pendingAttrEls.add(attrBatch[k]);
          scheduleFlush();
          return;
        }
      }
    }

    if (pendingNodes.size === 0) return;
    const snapshot = new Set(pendingNodes);
    pendingNodes.clear();
    let hasElement = false;
    if (snapshot.size > 1) {
      for (const n of snapshot) {
        if (n && n.nodeType === 1) {
          hasElement = true;
          break;
        }
      }
    }
    const dedup = hasElement;
    let processed = 0;
    const iter = snapshot.values();
    let step;
    while (!(step = iter.next()).done) {
      const node = step.value;
      if (!node || !node.isConnected) continue;
      if (dedup && hasAncestorInSet(node, snapshot)) continue;
      walkAndTranslate(node);
      processed++;
      if ((node.nodeType === 1 || (processed & 7) === 0) && nowMs() - startTs >= FRAME_BUDGET_MS) {
        let rest;
        while (!(rest = iter.next()).done) {
          pendingNodes.add(rest.value);
        }
        scheduleFlush();
        return;
      }
    }
    if (isAboutBlank && !isAboutVersionAttached()) {
      maybeInjectAboutZhVersion(document.body);
    }
  }

  function enqueue(node) {
    if (!node || pendingNodes.has(document.body)) return;
    pendingNodes.add(node);
    scheduleFlush();
  }

  function enqueueAttr(el) {
    if (!el) return;
    pendingAttrEls.add(el);
    scheduleFlush();
  }

  const HOT_ATTR_SKIP_SEL = '.monaco-editor, .monaco-editor-hover, .suggest-widget, .suggest-details, .parameter-hints-widget, .xterm, [data-message-kind="assistant"], [data-message-content], [data-diff-line], .diff-line-content, [data-component="file-tab-markdown-preview"], [data-cursorzh-skip]';

  const hardSkipEls = new WeakSet();
  const attrSkipEls = new WeakSet();

  // Skip classification:
  //   0 = not skipped
  //   1 = contentEditable (only translate nested placeholders)
  //   2 = hard skip (code/editor/terminal/AI-message/diff/svg/etc. — never check .tab-label)
  //   3 = IDE .tabs-container .tab-label (only translate IDE_TAB_LABEL_ALLOW)
  function getHotSkipSelfKind(el) {
    if (!el || el.nodeType !== 1) return 0;
    if (hardSkipEls.has(el)) return 2;
    if (SKIP_TAGS.has(el.tagName)) return 2;
    if (el.isContentEditable) return 1;
    const cls = typeof el.className === 'string' ? el.className : '';
    if (cls && (cls.includes('view-line') || cls.includes('mtk') || cls.includes('xterm') || cls.includes('monaco-editor'))) {
      hardSkipEls.add(el);
      return 2;
    }
    if (selfSkipSelector) {
      try {
        if (el.matches(selfSkipSelector)) {
          if (mode === 'ide' && el.classList && el.classList.contains('tab-label')) return 3;
          hardSkipEls.add(el);
          return 2;
        }
      } catch (_) {}
    }
    return 0;
  }

  function getHotSkipKind(el) {
    if (!el || el.nodeType !== 1) return 0;
    if (hardSkipEls.has(el)) return 2;
    if (SKIP_TAGS.has(el.tagName)) return 2;
    if (el.isContentEditable) return 1;
    if (el.parentElement && hardSkipEls.has(el.parentElement)) {
      hardSkipEls.add(el);
      return 2;
    }
    const cls = typeof el.className === 'string' ? el.className : '';
    if (cls && (cls.includes('view-line') || cls.includes('mtk') || cls.includes('xterm') || cls.includes('monaco-editor'))) {
      hardSkipEls.add(el);
      return 2;
    }
    if (skipSelector) {
      try {
        const hit = el.closest(skipSelector);
        if (hit) {
          if (mode === 'ide' && hit.classList && hit.classList.contains('tab-label')) return 3;
          hardSkipEls.add(el);
          hardSkipEls.add(hit);
          return 2;
        }
      } catch (_) {}
    }
    return 0;
  }

  function isHotAttrSkipTarget(el) {
    if (!el || el.nodeType !== 1) return true;
    if (attrSkipEls.has(el)) return true;
    if (ATTR_SKIP_TAGS.has(el.tagName)) return true;
    if (el.parentElement && attrSkipEls.has(el.parentElement)) {
      attrSkipEls.add(el);
      return true;
    }
    const cls = typeof el.className === 'string' ? el.className : '';
    if (cls && (cls.includes('view-line') || cls.includes('mtk') || cls.includes('xterm') || cls.includes('monaco-editor'))) {
      attrSkipEls.add(el);
      return true;
    }
    try {
      const hit = el.closest(HOT_ATTR_SKIP_SEL);
      if (hit) {
        attrSkipEls.add(el);
        attrSkipEls.add(hit);
        return true;
      }
    } catch (_) {}
    return false;
  }

  const observer = new MutationObserver((mutations) => {
    let lastSkipEl = null;
    let lastSkipKind = 0;
    let lastEditableTarget = null;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'characterData') {
        const val = m.target && m.target.nodeValue;
        if (!val || val.length > MAX_AUTO_DESC_LEN || !ATTR_ASCII_RE.test(val)) continue;
        if (lastProcessed.get(m.target) === val) continue;
        const parent = m.target.parentElement;
        let kind;
        if (parent === lastSkipEl) {
          kind = lastSkipKind;
        } else {
          kind = getHotSkipKind(parent);
          lastSkipEl = parent;
          lastSkipKind = kind;
        }
        if (kind === 0 || (kind === 3 && IDE_TAB_LABEL_ALLOW.has(val.trim()))) {
          enqueue(m.target);
        } else if (kind === 2 && parent && parent.tagName === 'SPAN' && HOVER_ACTION_ALLOW.has(val.trim())) {
          const gp = parent.parentElement;
          const gpCls = gp && typeof gp.className === 'string' ? gp.className : '';
          if (gpCls && (gpCls.includes('hoverButton') || gpCls.includes('terminalButton'))) {
            translateHoverActionWidget(parent);
          }
        }
      } else if (m.type === 'attributes') {
        const target = m.target;
        if (!target || target.nodeType !== 1) continue;
        const attrName = m.attributeName;
        if (attrName === 'placeholder' && target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') continue;
        if (attrName) {
          const val = target.getAttribute(attrName);
          if (!val || !ATTR_ASCII_RE.test(val)) continue;
          const seen = attrCache.get(target);
          if (seen && seen[attrName] === val) continue;
        }
        if (!isHotAttrSkipTarget(target)) {
          enqueueAttr(target);
        }
      } else if (m.type === 'childList') {
        if (m.addedNodes.length === 0) continue;
        let targetKind;
        if (m.target === lastSkipEl) {
          targetKind = lastSkipKind;
        } else {
          targetKind = getHotSkipKind(m.target);
          lastSkipEl = m.target;
          lastSkipKind = targetKind;
        }
        if (targetKind !== 0) {
          if (targetKind === 1 && m.target !== lastEditableTarget) {
            // Pure text keystrokes inside contentEditable cannot introduce new [data-placeholder] elements.
            for (let k = 0; k < m.addedNodes.length; k++) {
              if (m.addedNodes[k] && m.addedNodes[k].nodeType === 1) {
                lastEditableTarget = m.target;
                translateNestedPlaceholders(m.target);
                break;
              }
            }
          } else if (targetKind === 3) {
            translateAllowedIdeTabLabels(m.target, true);
          } else if (targetKind === 2) {
            // Translate Cursor's floating "Add to Chat" action widget inside .monaco-editor / .xterm
            // without descending into editor code lines or terminal cells.
            const tTag = m.target.tagName;
            if (tTag === 'SPAN' && m.target.parentElement) {
              const pCls = typeof m.target.parentElement.className === 'string' ? m.target.parentElement.className : '';
              if (pCls && (pCls.includes('hoverButton') || pCls.includes('terminalButton'))) {
                translateHoverActionWidget(m.target);
              }
            } else {
              for (let k = 0; k < m.addedNodes.length; k++) {
                const an = m.addedNodes[k];
                if (!an || an.nodeType !== 1) continue;
                const aCls = typeof an.className === 'string' ? an.className : '';
                if (aCls && (aCls.includes('cursorHoverWidget') || aCls.includes('cursor-debug-hint') || aCls.includes('blocks-overlay') || aCls.includes('contentWidgets') || aCls.includes('overlayWidgets'))) {
                  translateHoverActionWidget(an);
                }
              }
            }
          }
          continue;
        }
        for (let j = 0; j < m.addedNodes.length; j++) {
          const added = m.addedNodes[j];
          const nt = added && added.nodeType;
          if (nt !== 1 && nt !== 3) continue;
          if (nt === 1) {
            if (ATTR_SKIP_TAGS.has(added.tagName)) continue;
            // Parent m.target is already proven non-skipped, so O(1) self check suffices for added.
            const addedKind = getHotSkipSelfKind(added);
            if (addedKind !== 0) {
              if (addedKind === 1) {
                processAttributes(added, true);
                translateNestedPlaceholders(added);
              } else if (added.tagName === 'TEXTAREA') {
                processAttributes(added, true);
              } else if (addedKind === 3) {
                translateAllowedIdeTabLabels(added, true);
              }
              continue;
            }
          }
          enqueue(added);
        }
      }
    }
  });

  // Intercept setAttribute for placeholder attributes so React/ProseMirror re-renders
  // can never overwrite translated placeholders (e.g. data-placeholder on composer editor) back to English.
  try {
    Element.prototype.setAttribute = function patchedSetAttribute(name, value) {
      if (
        (name === 'data-placeholder' || name === 'placeholder' || name === 'aria-placeholder') &&
        typeof value === 'string' &&
        value.length > 0 &&
        value.length <= 240 &&
        ATTR_ASCII_RE.test(value)
      ) {
        const tx = translateString(value, true, false);
        let seen = attrCache.get(this);
        if (!seen) {
          seen = Object.create(null);
          attrCache.set(this, seen);
        }
        if (tx !== null && tx !== value) {
          seen[name] = tx;
          return origSetAttr.call(this, name, tx);
        }
        seen[name] = value;
      }
      return origSetAttr.call(this, name, value);
    };
  } catch (_) {}

  function start() {
    if (!document.body) {
      setTimeout(start, 50);
      return;
    }
    walkAndTranslate(document.body);
    if (isAboutBlank) {
      maybeInjectAboutZhVersion(document.body);
      setTimeout(() => maybeInjectAboutZhVersion(document.body), 120);
      setTimeout(() => maybeInjectAboutZhVersion(document.body), 450);
      setTimeout(() => maybeInjectAboutZhVersion(document.body), 1000);
    }
    try {
      const allHolders = document.querySelectorAll('[data-placeholder], [placeholder], [aria-placeholder]');
      for (let i = 0; i < allHolders.length; i++) {
        processAttributes(allHolders[i], true);
      }
    } catch (_) {}
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  if (debug) {
    window.__CURSORZH_DUMP_UNTRANSLATED__ = function () {
      return Array.from(untranslatedSet).sort();
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
