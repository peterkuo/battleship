'use strict';

// Active-game guard for site.js canApplyUpdate(): 0 when idle/finished, >0 during battle.
let count = 0;

(() => {
  const E = BattleshipEngine;
  const AI = BattleshipAI;
  const P2P = BattleshipP2P;
  const CL = typeof BattleshipClassics !== 'undefined' ? BattleshipClassics : { CATEGORIES: [], PUZZLES: [], getById: () => null };
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const GAME_ID = 'battleship';
  const CELL = 30;
  const PAD = 24;

  const $ = id => document.getElementById(id);

  // Versioned preferences storage (schemaVersion: 1) with legacy key migration & safe fallback
  const PREFS_KEY = 'bs_prefs';
  const PREFS_SCHEMA_VERSION = 1;
  function loadPrefs() {
    let parsed = null;
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object' && obj.schemaVersion === PREFS_SCHEMA_VERSION) {
          parsed = obj;
        }
      }
    } catch { parsed = null; }
    let lang = parsed && typeof parsed.lang === 'string' ? parsed.lang : null;
    let aiLevel = parsed && Number.isInteger(parsed.aiLevel) && parsed.aiLevel >= 1 && parsed.aiLevel <= 6
      ? parsed.aiLevel : null;
    const bgTheme = parsed && typeof parsed.bgTheme === 'string' && (parsed.bgTheme === 'custom' || ['warm','parchment','sage','slate','walnut','charcoal'].includes(parsed.bgTheme))
      ? parsed.bgTheme : 'warm';
    const bgCustom = parsed && typeof parsed.bgCustom === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.bgCustom)
      ? parsed.bgCustom.toLowerCase() : '#f4f1e8';
    if (!lang) {
      try {
        const legacyLang = localStorage.getItem('bs_lang');
        if (legacyLang) lang = legacyLang;
      } catch {}
    }
    if (aiLevel === null) {
      try {
        const legacyLvl = Number(localStorage.getItem('bs_ai_level'));
        if (Number.isInteger(legacyLvl) && legacyLvl >= 1 && legacyLvl <= 6) aiLevel = legacyLvl;
      } catch {}
    }
    return { schemaVersion: PREFS_SCHEMA_VERSION, lang, aiLevel: aiLevel ?? 4, bgTheme, bgCustom };
  }
  const prefs = loadPrefs();
  const BG_PRESETS = {
    warm: { bg: '#f4f1e8', surface: '#fbf9f3', btn: '#e7e2d5', btnActive: '#dcd5c4', ink: '#2c2a26', soft: '#595348', line: '#d6cfc0', accent: '#38574a', accentStrong: '#2b4439', accentInk: '#ffffff', warn: '#b3261e', warnBg: '#fdecea', ok: '#216148', okBg: '#e4f3ec', bannerBg: '#fef6e4', bannerBorder: '#e6c67c', dark: false },
    parchment: { bg: '#dfd9cb', surface: '#e8e2d5', btn: '#d5cebe', btnActive: '#c8c0ae', ink: '#27231e', soft: '#524b41', line: '#c4bba8', accent: '#355245', accentStrong: '#284036', accentInk: '#ffffff', warn: '#a82622', warnBg: '#ebd6d2', ok: '#1f543e', okBg: '#cfe0d6', bannerBg: '#e4dac5', bannerBorder: '#bba982', dark: false },
    sage: { bg: '#d3dfd4', surface: '#dfe9e0', btn: '#c8d6c9', btnActive: '#bacab9', ink: '#1e2820', soft: '#465448', line: '#b4c6b6', accent: '#2c5540', accentStrong: '#214231', accentInk: '#ffffff', warn: '#a42622', warnBg: '#e6d6d2', ok: '#1e5038', okBg: '#c5dacb', bannerBg: '#dce4d2', bannerBorder: '#aab99b', dark: false },
    slate: { bg: '#d4dce3', surface: '#e0e7ed', btn: '#c8d2dc', btnActive: '#b9c5d1', ink: '#1d252d', soft: '#47535f', line: '#b2beca', accent: '#2b4f6e', accentStrong: '#203d57', accentInk: '#ffffff', warn: '#a42622', warnBg: '#e7d7d5', ok: '#1f4f44', okBg: '#c8d8e6', bannerBg: '#dce2e8', bannerBorder: '#a9b8c7', dark: false },
    walnut: { bg: '#231f1b', surface: '#2e2923', btn: '#3a332b', btnActive: '#473e34', ink: '#f3ece0', soft: '#c2b6a3', line: '#4d443a', accent: '#7da68d', accentStrong: '#91b8a0', accentInk: '#141c17', warn: '#ff8c82', warnBg: '#422624', ok: '#8dd0a8', okBg: '#22382c', bannerBg: '#3d301d', bannerBorder: '#695232', dark: true },
    charcoal: { bg: '#161918', surface: '#202523', btn: '#2a312e', btnActive: '#353e3a', ink: '#eef1ed', soft: '#b1bbb5', line: '#3b4440', accent: '#7bb396', accentStrong: '#8fc2a8', accentInk: '#111814', warn: '#ff8c82', warnBg: '#3a2220', ok: '#8dd0a8', okBg: '#20362b', bannerBg: '#2e2b21', bannerBorder: '#5d5336', dark: true }
  };
  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  }
  function relLum([r, g, b]) {
    const f = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function deriveCustomPalette(hex) {
    const rgb = hexToRgb(hex) || [244, 241, 232];
    const dark = relLum(rgb) < 0.32;
    const s = d => rgbToHex(rgb[0] + d, rgb[1] + d, rgb[2] + d);
    return {
      bg: rgbToHex(...rgb), surface: s(dark ? 14 : 11), btn: s(dark ? 26 : -14), btnActive: s(dark ? 38 : -26),
      ink: dark ? '#f2f0eb' : '#1f1d1a', soft: dark ? '#c2beb5' : '#4a4640', line: s(dark ? 42 : -30),
      accent: dark ? '#7cb396' : '#2f5242', accentStrong: dark ? '#90c4a9' : '#234033', accentInk: dark ? '#101814' : '#ffffff',
      warn: dark ? '#ff8c82' : '#a82622', warnBg: dark ? '#3d2422' : '#f5ddd9',
      ok: dark ? '#8dd0a8' : '#1f543e', okBg: dark ? '#21362b' : '#d2e2d8',
      bannerBg: dark ? '#3a301e' : '#f3ead6', bannerBorder: dark ? '#695332' : '#ccb88c', dark
    };
  }
  function applyBgTheme(key, customHex) {
    const p = key === 'custom' ? deriveCustomPalette(customHex) : (BG_PRESETS[key] || BG_PRESETS.warm);
    const rs = document.documentElement.style;
    rs.setProperty('--bg', p.bg);
    rs.setProperty('--surface', p.surface);
    rs.setProperty('--card', p.surface);
    rs.setProperty('--btn', p.btn);
    rs.setProperty('--btn-active', p.btnActive);
    rs.setProperty('--ink', p.ink);
    rs.setProperty('--soft', p.soft);
    rs.setProperty('--line', p.line);
    rs.setProperty('--accent', p.accent);
    rs.setProperty('--accent-strong', p.accentStrong);
    rs.setProperty('--accent-ink', p.accentInk);
    rs.setProperty('--warn', p.warn);
    rs.setProperty('--warn-bg', p.warnBg);
    rs.setProperty('--ok', p.ok);
    rs.setProperty('--ok-bg', p.okBg);
    rs.setProperty('--banner-bg', p.bannerBg);
    rs.setProperty('--banner-border', p.bannerBorder);
    document.body.dataset.bgDark = p.dark ? '1' : '0';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', p.bg);
    for (const sw of document.querySelectorAll('.bg-swatch')) {
      sw.setAttribute('aria-checked', String(sw.dataset.bgTheme === key));
    }
    if ($('bgColorPicker')) {
      $('bgColorPicker').value = key === 'custom' && /^#[0-9a-f]{6}$/i.test(customHex || '') ? customHex : p.bg;
    }
  }
  function isAnyDialogOpen() {
    for (const id of ['helpDialog', 'modesDialog', 'studyDialog', 'ioDialog', 'shareDialog', 'qrDialog', 'p2pDialog']) {
      const d = $(id);
      if (d && d.open) return true;
    }
    return false;
  }
  function savePrefs(patch) {
    Object.assign(prefs, patch, { schemaVersion: PREFS_SCHEMA_VERSION });
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {}
    if (Object.hasOwn(patch, 'lang')) {
      try {
        if (patch.lang) localStorage.setItem('bs_lang', patch.lang);
        else localStorage.removeItem('bs_lang');
      } catch {}
    }
    if (Object.hasOwn(patch, 'aiLevel')) {
      try { localStorage.setItem('bs_ai_level', String(patch.aiLevel)); } catch {}
    }
  }
  function clearSavedPrefs() {
    try { localStorage.removeItem(PREFS_KEY); } catch {}
    try { localStorage.removeItem('bs_lang'); } catch {}
    try { localStorage.removeItem('bs_ai_level'); } catch {}
  }

  // Global error escape hatch (non-intrusive banner with reset & reload actions)
  let errorBannerShown = false;
  function showErrorBanner() {
    if (errorBannerShown) return;
    const banner = $('errorRecoveryBanner');
    if (!banner) return;
    errorBannerShown = true;
    const txt = $('errorRecoveryText');
    if (txt) {
      const msg = (typeof messages !== 'undefined' && messages[currentLang]?.errorRecoveryMsg)
        || (typeof messages !== 'undefined' && messages.en?.errorRecoveryMsg)
        || 'Something went wrong. You can reload or reset saved settings.';
      txt.textContent = msg;
    }
    banner.hidden = false;
  }
  function shouldIgnoreRuntimeError(reason) {
    const msg = String(reason?.message || reason || '');
    const name = String(reason?.name || '');
    return name === 'AbortError' || msg.includes('ResizeObserver loop');
  }
  window.addEventListener('error', event => {
    if (shouldIgnoreRuntimeError(event.error || event.message)) return;
    showErrorBanner();
  });
  window.addEventListener('unhandledrejection', event => {
    if (shouldIgnoreRuntimeError(event.reason)) return;
    showErrorBanner();
  });

  // Language & I18N
  let currentLang = 'en';
  const savedLang = prefs.lang;
  const t = (key, vars) => {
    const dict = messages[currentLang] || messages.en;
    let s = dict[key] || messages.en[key] || '';
    if (vars) {
      for (const [k, v] of Object.entries(vars)) s = s.replaceAll('{' + k + '}', String(v));
    }
    return s;
  };

  function setupLanguage() {
    const sel = $('language');
    const urlLang = matchLanguage(new URLSearchParams(location.search).get('lang'));
    const autoLang = detectLanguage(navigator.languages, navigator.language);
    currentLang = urlLang || (savedLang && messages[savedLang] ? savedLang : autoLang);

    sel.textContent = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = messages[currentLang].auto;
    sel.appendChild(autoOpt);
    for (const [code, dict] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = dict.name;
      sel.appendChild(opt);
    }
    sel.value = savedLang && messages[savedLang] ? savedLang : 'auto';
    sel.addEventListener('change', () => {
      if (sel.value === 'auto') {
        savePrefs({ lang: null });
        currentLang = detectLanguage(navigator.languages, navigator.language);
      } else {
        currentLang = sel.value;
        savePrefs({ lang: currentLang });
      }
      applyTranslations();
      renderAll();
    });
    applyTranslations();
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('appTitle');
    const sel = $('language');
    if (sel && sel.options[0]) sel.options[0].textContent = t('auto');
    for (const el of document.querySelectorAll('[data-text]')) {
      const key = el.dataset.text;
      if (messages[currentLang]?.[key] || messages.en[key]) el.textContent = t(key);
    }
    $('help').setAttribute('aria-label', t('help'));
    $('close').setAttribute('aria-label', t('close'));
    $('p2pClose').setAttribute('aria-label', t('close'));
    $('modesClose').setAttribute('aria-label', t('close'));
    $('shareClose').setAttribute('aria-label', t('close'));
    $('qrClose').setAttribute('aria-label', t('close'));
    $('studyClose').setAttribute('aria-label', t('close'));
    $('ioClose').setAttribute('aria-label', t('close'));
    if ($('errorDismissBtn')) $('errorDismissBtn').setAttribute('aria-label', t('close'));
    $('language').setAttribute('aria-label', t('language'));
    $('aiLevelSelect').setAttribute('aria-label', t('aiLevel'));
    $('assistSelect').setAttribute('aria-label', t('assistLabel'));
    $('quickShareBtn').setAttribute('aria-label', t('share'));
    $('quickShareBtn').setAttribute('title', t('share'));
    $('shotLog').setAttribute('aria-label', t('shotLogLabel'));
    syncConfirmButtons();
  }

  // Top-layer Anchored Toast (#appToast popover="manual")
  let toastTimer = null;
  let toastHideTimer = null;
  function showToast(message, anchorEl) {
    const toast = $('appToast');
    if (!toast) return;
    toast.textContent = message;
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (toastHideTimer) { clearTimeout(toastHideTimer); toastHideTimer = null; }
    toast.classList.remove('is-visible');
    try {
      if (typeof toast.showPopover === 'function') {
        try { toast.hidePopover(); } catch {}
        toast.showPopover();
      } else {
        toast.classList.add('is-open');
      }
    } catch {
      toast.classList.add('is-open');
    }
    // Position near anchor button (or bottom center fallback)
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;
    const tw = toast.offsetWidth || 160;
    const th = toast.offsetHeight || 36;
    let left = (vw - tw) / 2;
    let top = vh - th - 24;
    if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
      const rect = anchorEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        left = rect.left + rect.width / 2 - tw / 2;
        top = rect.top - th - 10;
        if (top < 12) top = rect.bottom + 10;
      }
    }
    left = Math.max(10, Math.min(vw - tw - 10, left));
    top = Math.max(10, Math.min(vh - th - 10, top));
    toast.style.left = Math.round(left) + 'px';
    toast.style.top = Math.round(top) + 'px';
    requestAnimationFrame(() => toast.classList.add('is-visible'));

    toastTimer = setTimeout(() => {
      toastTimer = null;
      toast.classList.remove('is-visible');
      toastHideTimer = setTimeout(() => {
        toastHideTimer = null;
        try {
          if (typeof toast.hidePopover === 'function') toast.hidePopover();
        } catch {}
        toast.classList.remove('is-open');
      }, 180);
    }, 1800);
  }

  const CANONICAL_URL = 'https://peterkuo.github.io/battleship/';
  async function shareWithFallback(payload, anchorEl) {
    const shareUrl = payload.url || cleanPageUrl();
    const shareData = { title: payload.title || t('appTitle'), url: shareUrl };
    if (payload.text) shareData.text = payload.text;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return true;
      } catch (err) {
        if (err && err.name === 'AbortError') return false;
      }
    }
    return copyTextWithToast(shareUrl, anchorEl);
  }

  async function copyTextWithToast(text, anchorEl) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(t('copied'), anchorEl);
        return true;
      }
    } catch {}
    // Fallback textarea copy
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(t('copied'), anchorEl);
      return true;
    } catch {
      return false;
    }
  }

  // Application State
  const state = {
    mode: 'solo', // 'solo' | 'local' | 'online' | 'study' | 'setup'
    phase: 'placement', // 'placement' | 'battle' | 'finished'
    aiLevel: 4,
    assistMode: 'off', // 'off' | 'both' | 'p1' | 'p2'
    showEval: false,
    // Placement state (pre-populated with a valid random fleet for instant Solo start)
    draftShips: E.generateRandomFleet(),
    selectedShipId: 'carrier',
    draftDir: 'H',
    mobileView: 'radar', // 'radar' | 'own' on mobile (< 760px)
    // Study & Custom Setup state
    studyIndex: 0,
    studyCustom: null, // null | { title, desc, ships, shots, bestShots }
    studyPresetCount: 0,
    studyFeedback: null, // null | { kind: 'best'|'good'|'miss', text }
    studyTakenOver: false,
    setupTool: 'ship', // 'ship' | 'shot'
    setupShots: [], // [{ r, c }]
    // Match & cryptographic state
    roomCode: 'SOLO',
    matchId: E.generateMatchId(),
    turn: 'p1', // Solo: 'p1'|'ai'; Local: 'p1'|'p2'; Online: 'host'|'guest'
    localPlacing: 'p1', // Local 2P: 'p1' | 'p2'
    shieldNext: null, // null | { labelKey, onReady }
    // Boards & commitments
    p1Board: null,
    p1Nonce: '',
    p1Commit: '',
    p2Board: null,
    p2Nonce: '',
    p2Commit: '',
    // Unified shot history & undo/redo stacks
    shotHistory: [], // [{ shooter, r, c, hit, sunk, shipId, sunkShip }]
    redoHistory: [], // array of shot-arrays: [[shot]] or [[p1Shot, aiShot]]
    pendingUndoReq: null, // null | 'sent' | 'received'
    pendingAssistReq: null, // null | { dir: 'sent'|'received', assistMode }
    // Online P2P specific
    p2p: null,
    p2pRole: null, // 'host' | 'guest' | 'spectator'
    p2pConnected: false,
    p2pStatusKey: '',
    p2pStatusVars: null,
    spectatorCount: 0,
    myLocked: false,
    oppLocked: false,
    oppCommit: '',
    myShotsFired: [], // shots I fired at opponent (with opponent-reported results)
    oppShotsFired: [], // shots opponent fired at me
    pendingShot: null, // { r, c, seq } awaiting result
    shotSeq: 0,
    // Reveal & audit
    revealedOppFleet: null,
    auditResult: null, // output of E.verifyFleetReveal
    winner: null, // 'p1'|'p2'|'ai'|'host'|'guest'
    finishReason: null, // 'all_sunk'|'forfeit'
    // Spectator state
    specSnap: null
  };

  let aiTimer = null;
  function clearAiTimer() { if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } }

  // 2-step confirmation for destructive mid-game actions (New Game / Forfeit)
  let confirmPending = null; // null | { kind: 'newGame'|'forfeit', timer }
  function syncConfirmButtons() {
    const newBtn = $('newGameBtn');
    const forfBtn = $('forfeitBtn');
    if (newBtn) {
      const active = confirmPending?.kind === 'newGame';
      newBtn.classList.toggle('is-confirming', active);
      const lbl = newBtn.querySelector('.btn-label');
      if (lbl) lbl.textContent = active ? t('confirmNewGame') : t('newGame');
    }
    if (forfBtn) {
      const active = confirmPending?.kind === 'forfeit';
      forfBtn.classList.toggle('is-confirming', active);
      const lbl = forfBtn.querySelector('.btn-label');
      if (lbl) lbl.textContent = active ? t('confirmForfeit') : t('forfeit');
    }
  }
  function clearConfirmPending() {
    if (!confirmPending) return;
    clearTimeout(confirmPending.timer);
    confirmPending = null;
    syncConfirmButtons();
  }
  function armConfirm(kind) {
    clearConfirmPending();
    const timer = setTimeout(() => {
      confirmPending = null;
      syncConfirmButtons();
    }, 3000);
    confirmPending = { kind, timer };
    syncConfirmButtons();
  }

  let ownHitPulseTimer = null;
  function pulseOwnFleetTab() {
    const tab = $('tabOwnBtn');
    if (!tab) return;
    tab.classList.remove('is-hit-pulse');
    void tab.offsetWidth;
    tab.classList.add('is-hit-pulse');
    if (ownHitPulseTimer) clearTimeout(ownHitPulseTimer);
    ownHitPulseTimer = setTimeout(() => {
      ownHitPulseTimer = null;
      tab.classList.remove('is-hit-pulse');
    }, 1350);
  }

  // Restore saved AI level from versioned prefs
  if (prefs.aiLevel >= 1 && prefs.aiLevel <= 6) state.aiLevel = prefs.aiLevel;

  function shipLabel(id) {
    const map = {
      carrier: 'shipCarrier',
      battleship: 'shipBattleship',
      cruiser: 'shipCruiser',
      submarine: 'shipSubmarine',
      destroyer: 'shipDestroyer'
    };
    return t(map[id] || id);
  }

  function shipShortLabel(id) {
    const map = {
      carrier: 'shipShortCarrier',
      battleship: 'shipShortBattleship',
      cruiser: 'shipShortCruiser',
      submarine: 'shipShortSubmarine',
      destroyer: 'shipShortDestroyer'
    };
    return t(map[id] || id);
  }

  function clearHistoryStacks() {
    state.shotHistory = [];
    state.redoHistory = [];
    state.pendingUndoReq = null;
    state.pendingAssistReq = null;
  }

  function localizedField(obj) {
    if (!obj || typeof obj !== 'object') return String(obj || '');
    return obj[currentLang] || (currentLang.startsWith('zh') ? obj['zh-TW'] : null) || obj.en || '';
  }

  function assistModeLabel(val) {
    const map = { off: 'assistOff', both: 'assistBoth', p1: 'assistP1', p2: 'assistP2' };
    return t(map[val] || 'assistOff');
  }

  function startStudyPuzzle(index) {
    if (!CL.PUZZLES.length) return;
    clearAiTimer();
    closeP2P();
    const idx = ((index % CL.PUZZLES.length) + CL.PUZZLES.length) % CL.PUZZLES.length;
    const p = CL.PUZZLES[idx];
    const board = E.createBoard(p.ships);
    for (const [r, c] of p.shots) E.resolveShot(board, r, c);

    state.mode = 'study';
    state.phase = 'battle';
    state.studyIndex = idx;
    state.studyCustom = null;
    state.studyPresetCount = board.shots.length;
    state.studyFeedback = null;
    state.studyTakenOver = false;
    state.roomCode = 'STUDY';
    state.matchId = E.generateMatchId();
    state.turn = 'p1';
    state.p1Board = null;
    state.p2Board = board;
    state.p2Nonce = E.generateNonce();
    state.p2Commit = E.computeFleetCommit(state.roomCode, state.matchId, 'puzzle', board.ships, state.p2Nonce);
    state.p1Commit = '';
    state.myShotsFired = board.shots.map(s => ({ ...s }));
    state.oppShotsFired = [];
    state.shotHistory = board.shots.map(s => ({ shooter: 'p1', ...s }));
    state.redoHistory = [];
    state.revealedOppFleet = null;
    state.auditResult = null;
    state.winner = null;
    state.finishReason = null;
    state.shieldNext = null;
    count = 1;
    renderAll();
  }

  function startCustomPuzzle(ships, shots, titleText) {
    const v = E.validateFleet(ships);
    if (!v.valid) return false;
    const board = E.createBoard(v.fleet);
    for (const sh of (shots || [])) {
      const r = Array.isArray(sh) ? sh[0] : sh.r;
      const c = Array.isArray(sh) ? sh[1] : sh.c;
      E.resolveShot(board, r, c);
    }
    if (board.allSunk) return false;
    clearAiTimer();
    closeP2P();
    state.mode = 'study';
    state.phase = 'battle';
    state.studyIndex = -1;
    state.studyCustom = {
      title: titleText || t('customPuzzleTitle'),
      desc: t('customPuzzleDesc'),
      ships: v.fleet,
      shots: board.shots.map(s => [s.r, s.c]),
      bestShots: null
    };
    state.studyPresetCount = board.shots.length;
    state.studyFeedback = null;
    state.studyTakenOver = true;
    state.roomCode = 'CUSTOM';
    state.matchId = E.generateMatchId();
    state.turn = 'p1';
    state.p1Board = null;
    state.p2Board = board;
    state.p2Nonce = E.generateNonce();
    state.p2Commit = E.computeFleetCommit(state.roomCode, state.matchId, 'puzzle', board.ships, state.p2Nonce);
    state.p1Commit = '';
    state.myShotsFired = board.shots.map(s => ({ ...s }));
    state.oppShotsFired = [];
    state.shotHistory = board.shots.map(s => ({ shooter: 'p1', ...s }));
    state.redoHistory = [];
    state.revealedOppFleet = null;
    state.auditResult = null;
    state.winner = null;
    state.finishReason = null;
    state.shieldNext = null;
    count = 1;
    renderAll();
    return true;
  }

  function startSetupMode() {
    clearAiTimer();
    closeP2P();
    state.mode = 'setup';
    state.phase = 'placement';
    state.setupTool = 'ship';
    state.setupShots = [];
    state.draftShips = [];
    state.selectedShipId = 'carrier';
    state.draftDir = 'H';
    state.p1Board = null;
    state.p2Board = null;
    state.p1Commit = '';
    state.p2Commit = '';
    state.myShotsFired = [];
    state.oppShotsFired = [];
    state.revealedOppFleet = null;
    state.auditResult = null;
    state.winner = null;
    state.finishReason = null;
    state.shieldNext = null;
    clearHistoryStacks();
    count = 0;
    renderAll();
  }

  function finishStudy() {
    state.phase = 'finished';
    state.winner = 'p1';
    state.finishReason = 'all_sunk';
    state.revealedOppFleet = state.p2Board.ships;
    state.auditResult = E.verifyFleetReveal({
      expectedCommit: state.p2Commit,
      roomCode: state.roomCode,
      matchId: state.matchId,
      role: 'puzzle',
      ships: state.p2Board.ships,
      nonce: state.p2Nonce,
      reportedShots: state.myShotsFired
    });
    count = 0;
    renderAll();
  }

  function resetSolo() {
    clearAiTimer();
    clearConfirmPending();
    closeP2P();
    state.mode = 'solo';
    state.phase = 'placement';
    state.mobileView = 'radar';
    state.roomCode = 'SOLO';
    state.matchId = E.generateMatchId();
    state.turn = 'p1';
    state.draftShips = E.generateRandomFleet();
    state.selectedShipId = 'carrier';
    state.draftDir = 'H';
    state.p1Board = null;
    state.p2Board = null;
    state.p1Commit = '';
    state.p2Commit = '';
    state.myShotsFired = [];
    state.oppShotsFired = [];
    state.revealedOppFleet = null;
    state.auditResult = null;
    state.winner = null;
    state.finishReason = null;
    state.shieldNext = null;
    clearHistoryStacks();
    count = 0;
    renderAll();
  }

  function resetLocal() {
    clearAiTimer();
    clearConfirmPending();
    closeP2P();
    state.mode = 'local';
    state.phase = 'placement';
    state.mobileView = 'radar';
    state.localPlacing = 'p1';
    state.roomCode = 'LOCAL';
    state.matchId = E.generateMatchId();
    state.turn = 'p1';
    state.draftShips = [];
    state.selectedShipId = 'carrier';
    state.draftDir = 'H';
    state.p1Board = null;
    state.p2Board = null;
    state.p1Commit = '';
    state.p2Commit = '';
    state.myShotsFired = [];
    state.oppShotsFired = [];
    state.revealedOppFleet = null;
    state.auditResult = null;
    state.winner = null;
    state.finishReason = null;
    state.shieldNext = null;
    clearHistoryStacks();
    count = 0;
    renderAll();
  }

  function resetOnlineRound(newMatchId) {
    clearAiTimer();
    clearConfirmPending();
    state.phase = 'placement';
    state.mobileView = 'radar';
    state.matchId = newMatchId || E.generateMatchId();
    state.turn = 'host';
    state.draftShips = [];
    state.selectedShipId = 'carrier';
    state.draftDir = 'H';
    state.p1Board = null;
    state.p1Nonce = '';
    state.p1Commit = '';
    state.myLocked = false;
    state.oppLocked = false;
    state.oppCommit = '';
    state.myShotsFired = [];
    state.oppShotsFired = [];
    state.pendingShot = null;
    state.shotSeq = 0;
    state.revealedOppFleet = null;
    state.auditResult = null;
    state.winner = null;
    state.finishReason = null;
    state.specSnap = null;
    clearHistoryStacks();
    count = 0;
    broadcastSpectators();
    renderAll();
  }

  // Placement Interactions (direct click-to-select/rotate, drag-and-drop, and ghost preview)
  let placeDrag = null;
  let placeHover = null;

  function isPlaceInteractive() {
    if (state.phase !== 'placement') return false;
    if (state.mode === 'online' && (state.myLocked || state.p2pRole === 'spectator')) return false;
    return true;
  }

  function findShipAt(ships, r, c) {
    for (const s of ships) {
      const cells = E.getShipCells(s);
      if (cells && cells.some(p => p.r === r && p.c === c)) return s;
    }
    return null;
  }

  function clampAnchor(r, c, size, dir) {
    const cr = dir === 'V' ? Math.max(0, Math.min(10 - size, r)) : Math.max(0, Math.min(9, r));
    const cc = dir === 'H' ? Math.max(0, Math.min(10 - size, c)) : Math.max(0, Math.min(9, c));
    return { r: cr, c: cc };
  }

  function tryRotateShipInPlace(shipId) {
    const ship = state.draftShips.find(s => s.id === shipId);
    if (!ship) return false;
    const nextDir = ship.dir === 'H' ? 'V' : 'H';
    const others = state.draftShips.filter(s => s.id !== shipId);
    const size = E.SHIP_SIZES[ship.id] || ship.size;
    // Try rotating at same anchor first, then smart clamped/shifted offsets along the ship
    const candidates = [
      { r: ship.r, c: ship.c },
      clampAnchor(ship.r, ship.c, size, nextDir)
    ];
    for (let shift = 1; shift < size; shift++) {
      candidates.push(clampAnchor(ship.r - shift, ship.c, size, nextDir));
      candidates.push(clampAnchor(ship.r, ship.c - shift, size, nextDir));
      candidates.push(clampAnchor(ship.r + shift, ship.c, size, nextDir));
      candidates.push(clampAnchor(ship.r, ship.c + shift, size, nextDir));
    }
    for (const pos of candidates) {
      const cand = { id: ship.id, size, r: pos.r, c: pos.c, dir: nextDir };
      if (E.canPlaceShip(others, cand)) {
        state.draftShips = [...others, cand];
        state.draftDir = nextDir;
        return true;
      }
    }
    return false;
  }

  function svgEventToCell(svg, e) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const sx = ((e.clientX - rect.left) / rect.width) * 330;
    const sy = ((e.clientY - rect.top) / rect.height) * 330;
    const c = Math.floor((sx - PAD) / CELL);
    const r = Math.floor((sy - PAD) / CELL);
    if (r < 0 || r >= 10 || c < 0 || c >= 10) return null;
    return { r, c };
  }

  function buildPlacePreview() {
    if (!isPlaceInteractive()) return { previewCells: null, previewValid: false };
    if (state.mode === 'setup' && state.setupTool === 'shot') return { previewCells: null, previewValid: false };
    if (placeDrag) {
      const size = E.SHIP_SIZES[placeDrag.shipId];
      const others = state.draftShips.filter(s => s.id !== placeDrag.shipId);
      const cand = { id: placeDrag.shipId, size, r: placeDrag.curR, c: placeDrag.curC, dir: placeDrag.dir };
      const valid = E.canPlaceShip(others, cand);
      const cells = [];
      for (let i = 0; i < size; i++) {
        const rr = placeDrag.dir === 'V' ? placeDrag.curR + i : placeDrag.curR;
        const cc = placeDrag.dir === 'H' ? placeDrag.curC + i : placeDrag.curC;
        if (rr >= 0 && rr < 10 && cc >= 0 && cc < 10) cells.push({ r: rr, c: cc });
      }
      return { previewCells: cells, previewValid: valid };
    }
    if (placeHover && state.selectedShipId) {
      const size = E.SHIP_SIZES[state.selectedShipId];
      const pos = clampAnchor(placeHover.r, placeHover.c, size, state.draftDir);
      const others = state.draftShips.filter(s => s.id !== state.selectedShipId);
      const cand = { id: state.selectedShipId, size, r: pos.r, c: pos.c, dir: state.draftDir };
      const valid = E.canPlaceShip(others, cand);
      const cells = E.getShipCells(cand) || [];
      return { previewCells: cells, previewValid: valid };
    }
    return { previewCells: null, previewValid: false };
  }

  function placeDraftShip(r, c) {
    if (!isPlaceInteractive()) return;
    if (state.mode === 'setup' && state.setupTool === 'shot') {
      const idx = state.setupShots.findIndex(s => s.r === r && s.c === c);
      if (idx >= 0) state.setupShots.splice(idx, 1);
      else state.setupShots.push({ r, c });
      renderAll();
      return;
    }
    const shipId = state.selectedShipId;
    if (!shipId) return;
    const size = E.SHIP_SIZES[shipId];
    const pos = clampAnchor(r, c, size, state.draftDir);
    const others = state.draftShips.filter(s => s.id !== shipId);
    const cand = { id: shipId, size, r: pos.r, c: pos.c, dir: state.draftDir };
    if (!E.canPlaceShip(others, cand)) return;
    state.draftShips = [...others, cand];
    const nextUnplaced = E.FLEET_SPEC.find(sp => !state.draftShips.some(s => s.id === sp.id));
    if (nextUnplaced) state.selectedShipId = nextUnplaced.id;
    renderAll();
  }

  function bindPlaceBoardGestures() {
    const svg = $('placeBoard');
    if (!svg || svg.dataset.gesturesBound) return;
    svg.dataset.gesturesBound = '1';

    svg.addEventListener('pointerdown', (e) => {
      if (e.button === 2) return;
      if (!isPlaceInteractive()) return;
      const cell = svgEventToCell(svg, e);
      if (!cell) return;
      if (state.mode === 'setup' && state.setupTool === 'shot') {
        placeDraftShip(cell.r, cell.c);
        return;
      }
      const hitShip = findShipAt(state.draftShips, cell.r, cell.c);
      if (hitShip) {
        const wasSelected = state.selectedShipId === hitShip.id;
        state.selectedShipId = hitShip.id;
        state.draftDir = hitShip.dir;
        const grabOffset = hitShip.dir === 'H' ? cell.c - hitShip.c : cell.r - hitShip.r;
        placeDrag = {
          pointerId: e.pointerId,
          shipId: hitShip.id,
          orig: { ...hitShip },
          dir: hitShip.dir,
          grabOffset,
          curR: hitShip.r,
          curC: hitShip.c,
          moved: false,
          wasSelected
        };
        try { svg.setPointerCapture(e.pointerId); } catch {}
        e.preventDefault();
        renderPlacement();
      } else {
        placeDraftShip(cell.r, cell.c);
      }
    });

    svg.addEventListener('pointermove', (e) => {
      if (!isPlaceInteractive()) return;
      const cell = svgEventToCell(svg, e);
      if (placeDrag) {
        if (!cell) return;
        const size = E.SHIP_SIZES[placeDrag.shipId];
        const rawR = placeDrag.dir === 'V' ? cell.r - placeDrag.grabOffset : cell.r;
        const rawC = placeDrag.dir === 'H' ? cell.c - placeDrag.grabOffset : cell.c;
        const clamped = clampAnchor(rawR, rawC, size, placeDrag.dir);
        if (clamped.r !== placeDrag.curR || clamped.c !== placeDrag.curC) {
          placeDrag.curR = clamped.r;
          placeDrag.curC = clamped.c;
          placeDrag.moved = true;
          renderPlacement();
        }
        return;
      }
      if (e.pointerType === 'mouse') {
        if (cell && (!placeHover || placeHover.r !== cell.r || placeHover.c !== cell.c)) {
          placeHover = cell;
          renderPlacement();
        } else if (!cell && placeHover) {
          placeHover = null;
          renderPlacement();
        }
      }
    });

    const finishDrag = (e) => {
      if (!placeDrag) return;
      const drag = placeDrag;
      placeDrag = null;
      try { if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId); } catch {}
      if (drag.moved) {
        const size = E.SHIP_SIZES[drag.shipId];
        const others = state.draftShips.filter(s => s.id !== drag.shipId);
        const cand = { id: drag.shipId, size, r: drag.curR, c: drag.curC, dir: drag.dir };
        if (E.canPlaceShip(others, cand)) {
          state.draftShips = [...others, cand];
        }
      } else if (drag.wasSelected) {
        tryRotateShipInPlace(drag.shipId);
      }
      renderAll();
    };

    svg.addEventListener('pointerup', finishDrag);
    svg.addEventListener('pointercancel', (e) => {
      if (!placeDrag) return;
      placeDrag = null;
      try { if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId); } catch {}
      renderPlacement();
    });
    svg.addEventListener('pointerleave', () => {
      if (placeHover && !placeDrag) {
        placeHover = null;
        renderPlacement();
      }
    });
    svg.addEventListener('contextmenu', (e) => {
      if (!isPlaceInteractive()) return;
      e.preventDefault();
      if (state.selectedShipId && tryRotateShipInPlace(state.selectedShipId)) {
        renderAll();
      } else {
        state.draftDir = state.draftDir === 'H' ? 'V' : 'H';
        renderPlacement();
      }
    });
  }

  function randomizeDraft() {
    if (state.phase !== 'placement' || (state.mode === 'online' && state.myLocked)) return;
    state.draftShips = E.generateRandomFleet();
    renderAll();
  }

  function clearDraft() {
    if (state.phase !== 'placement' || (state.mode === 'online' && state.myLocked)) return;
    if (state.mode === 'setup' && state.setupTool === 'shot') {
      state.setupShots = [];
    } else {
      state.draftShips = [];
      state.selectedShipId = 'carrier';
      if (state.mode === 'setup') state.setupShots = [];
    }
    renderAll();
  }

  function lockCurrentFleet() {
    const v = E.validateFleet(state.draftShips);
    if (!v.valid) return;

    if (state.mode === 'solo') {
      state.p1Board = E.createBoard(v.fleet);
      state.p1Nonce = E.generateNonce();
      state.p1Commit = E.computeFleetCommit(state.roomCode, state.matchId, 'p1', v.fleet, state.p1Nonce);

      const aiFleet = E.generateRandomFleet();
      state.p2Board = E.createBoard(aiFleet);
      state.p2Nonce = E.generateNonce();
      state.p2Commit = E.computeFleetCommit(state.roomCode, state.matchId, 'ai', aiFleet, state.p2Nonce);

      state.phase = 'battle';
      state.turn = 'p1';
      state.mobileView = 'radar';
      clearHistoryStacks();
      count = 1;
      renderAll();
      return;
    }

    if (state.mode === 'local') {
      if (state.localPlacing === 'p1') {
        state.p1Board = E.createBoard(v.fleet);
        state.p1Nonce = E.generateNonce();
        state.p1Commit = E.computeFleetCommit(state.roomCode, state.matchId, 'p1', v.fleet, state.p1Nonce);
        state.localPlacing = 'p2';
        state.draftShips = [];
        state.selectedShipId = 'carrier';
        state.shieldNext = {
          labelKey: 'passToP2',
          onReady: () => { state.shieldNext = null; renderAll(); }
        };
        renderAll();
      } else {
        state.p2Board = E.createBoard(v.fleet);
        state.p2Nonce = E.generateNonce();
        state.p2Commit = E.computeFleetCommit(state.roomCode, state.matchId, 'p2', v.fleet, state.p2Nonce);
        state.phase = 'battle';
        state.turn = 'p1';
        clearHistoryStacks();
        count = 1;
        state.shieldNext = {
          labelKey: 'passToP1',
          onReady: () => { state.shieldNext = null; renderAll(); }
        };
        renderAll();
      }
      return;
    }

    if (state.mode === 'online' && state.p2p && state.p2pRole !== 'spectator') {
      state.p1Board = E.createBoard(v.fleet);
      state.p1Nonce = E.generateNonce();
      state.p1Commit = E.computeFleetCommit(state.roomCode, state.matchId, state.p2pRole, v.fleet, state.p1Nonce);
      state.myLocked = true;
      state.p2p.send({ type: 'commit', matchId: state.matchId, commit: state.p1Commit });
      checkOnlineBattleStart();
      broadcastSpectators();
      renderAll();
    }
  }

  function checkOnlineBattleStart() {
    if (state.mode === 'online' && state.phase === 'placement' && state.myLocked && state.oppLocked) {
      state.phase = 'battle';
      state.turn = 'host';
      count = 1;
      broadcastSpectators();
    }
  }

  // Firing logic
  function handleRadarTap(r, c) {
    if (state.phase !== 'battle' || state.shieldNext) return;
    clearConfirmPending();

    if (state.mode === 'study') {
      const p = state.studyIndex >= 0 ? CL.PUZZLES[state.studyIndex] : null;
      const res = E.resolveShot(state.p2Board, r, c);
      if (!res.valid) return;
      state.redoHistory = [];
      state.myShotsFired.push(res);
      state.shotHistory.push({ shooter: 'p1', ...res });
      if (p && !state.studyTakenOver && Array.isArray(p.bestShots) && p.bestShots.length > 0) {
        const coord = E.formatCoord(r, c);
        const isBest = p.bestShots.some(([br, bc]) => br === r && bc === c);
        const bestCoords = p.bestShots.map(([br, bc]) => E.formatCoord(br, bc)).join(' / ');
        if (isBest) {
          state.studyFeedback = { kind: 'best', text: t('studyBestShot', { coord }) };
        } else if (res.hit) {
          state.studyFeedback = { kind: 'good', text: t('studyHitNotBest', { coord, best: bestCoords }) };
        } else {
          state.studyFeedback = { kind: 'miss', text: t('studyMissHint', { coord, best: bestCoords }) };
        }
        state.studyTakenOver = true;
      }
      if (res.allSunk) {
        finishStudy();
        return;
      }
      renderAll();
      return;
    }

    if (state.mode === 'solo') {
      if (state.turn !== 'p1') return;
      const res = E.resolveShot(state.p2Board, r, c);
      if (!res.valid) return;
      state.redoHistory = [];
      if (state.p1Board && state.p1Board.redoStack) state.p1Board.redoStack.length = 0;
      state.myShotsFired.push(res);
      state.shotHistory.push({ shooter: 'p1', ...res });
      if (res.allSunk) {
        finishSolo('p1', 'all_sunk');
        return;
      }
      state.turn = 'ai';
      renderAll();
      aiTimer = setTimeout(runAiTurn, 360);
      return;
    }

    if (state.mode === 'local') {
      const shooter = state.turn;
      const targetBoard = shooter === 'p1' ? state.p2Board : state.p1Board;
      const res = E.resolveShot(targetBoard, r, c);
      if (!res.valid) return;
      state.redoHistory = [];
      if (state.p1Board && state.p1Board.redoStack) state.p1Board.redoStack.length = 0;
      if (state.p2Board && state.p2Board.redoStack) state.p2Board.redoStack.length = 0;
      state.shotHistory.push({ shooter, ...res });
      if (res.allSunk) {
        finishLocal(shooter, 'all_sunk');
        return;
      }
      const nextPlayer = shooter === 'p1' ? 'p2' : 'p1';
      state.turn = nextPlayer;
      state.shieldNext = {
        labelKey: nextPlayer === 'p1' ? 'passToP1' : 'passToP2',
        onReady: () => { state.shieldNext = null; renderAll(); }
      };
      renderAll();
      return;
    }

    if (state.mode === 'online' && state.p2pRole !== 'spectator') {
      if (state.turn !== state.p2pRole || state.pendingShot || state.pendingUndoReq) return;
      if (state.myShotsFired.some(s => s.r === r && s.c === c)) return;
      const seq = ++state.shotSeq;
      state.pendingShot = { r, c, seq };
      state.p2p.send({ type: 'fire', matchId: state.matchId, seq, r, c });
      renderAll();
    }
  }

  function runAiTurn() {
    aiTimer = null;
    if (state.mode !== 'solo' || state.phase !== 'battle' || state.turn !== 'ai') return;
    const sunkIds = new Set(state.p1Board.sunkIds);
    const remainingSizes = E.FLEET_SPEC.filter(s => !sunkIds.has(s.id)).map(s => s.size);
    const pick = AI.chooseShot(state.oppShotsFired, remainingSizes, state.aiLevel);
    if (!pick) return;
    const res = E.resolveShot(state.p1Board, pick.r, pick.c);
    if (!res.valid) return;
    state.oppShotsFired.push(res);
    state.shotHistory.push({ shooter: 'ai', ...res });
    if (res.hit) pulseOwnFleetTab();
    if (res.allSunk) {
      finishSolo('ai', 'all_sunk');
      return;
    }
    state.turn = 'p1';
    renderAll();
  }

  // Undo & Forward Logic (Solo, Study, Local 2P, and Online P2P consent)
  function canUndo() {
    if (state.phase === 'placement' || state.shieldNext) return false;
    if (state.mode === 'study') return state.shotHistory.length > state.studyPresetCount;
    if (state.shotHistory.length === 0) return false;
    if (state.mode === 'online') {
      return state.p2pRole !== 'spectator'
        && state.p2pConnected
        && state.phase === 'battle'
        && !state.pendingShot
        && !state.pendingUndoReq;
    }
    return true;
  }

  function canRedo() {
    if (state.phase === 'placement' || state.shieldNext) return false;
    if (state.mode === 'online') return false;
    return state.redoHistory.length > 0;
  }

  function reopenBattleFromFinished() {
    if (state.phase !== 'finished') return;
    state.phase = 'battle';
    state.winner = null;
    state.finishReason = null;
    state.revealedOppFleet = null;
    state.auditResult = null;
    count = 1;
  }

  // Never switch the rendered fleet while the device is changing hands.
  function requestLocalHistory(action) {
    const opponent = state.turn === 'p1' ? 'p2' : 'p1';
    state.shieldNext = { labelKey: opponent === 'p1' ? 'passToP1' : 'passToP2', action };
    renderAll();
  }

  function resolveLocalHistory(accept) {
    const action = state.shieldNext?.action;
    if (state.mode !== 'local' || !action) return;
    if (accept) {
      const undo = action === 'undo';
      const shot = undo ? state.shotHistory.at(-1) : state.redoHistory.at(-1)?.[0];
      if (!shot) return;
      const board = shot.shooter === 'p1' ? state.p2Board : state.p1Board;
      const res = undo ? E.undoShot(board) : E.redoShot(board);
      if (res.valid && undo) {
        reopenBattleFromFinished();
        state.redoHistory.push([state.shotHistory.pop()]);
        state.turn = shot.shooter;
      } else if (res.valid) {
        state.redoHistory.pop();
        state.shotHistory.push({ shooter: shot.shooter, ...res });
        if (res.allSunk) {
          state.shieldNext = null;
          finishLocal(shot.shooter, 'all_sunk');
          return;
        }
        state.turn = shot.shooter === 'p1' ? 'p2' : 'p1';
      }
    }
    state.shieldNext = {
      labelKey: state.turn === 'p1' ? 'passToP1' : 'passToP2',
      onReady: () => { state.shieldNext = null; renderAll(); }
    };
    renderAll();
  }

  function handleUndo() {
    if (!canUndo()) return;

    if (state.mode === 'study') {
      reopenBattleFromFinished();
      const u = E.undoShot(state.p2Board);
      if (!u.valid) return;
      state.myShotsFired.pop();
      const popped = state.shotHistory.pop();
      state.redoHistory.push([popped]);
      if (state.shotHistory.length <= state.studyPresetCount) {
        state.studyFeedback = null;
        if (state.studyIndex >= 0) state.studyTakenOver = false;
      }
      renderAll();
      return;
    }

    if (state.mode === 'solo') {
      clearAiTimer();
      reopenBattleFromFinished();
      const last = state.shotHistory[state.shotHistory.length - 1];
      if (!last) return;
      if (last.shooter === 'p1') {
        const u = E.undoShot(state.p2Board);
        if (!u.valid) return;
        state.myShotsFired.pop();
        const popped = state.shotHistory.pop();
        state.redoHistory.push([popped]);
      } else {
        // Undo AI shot + preceding Player shot pair
        const uAi = E.undoShot(state.p1Board);
        if (!uAi.valid) return;
        state.oppShotsFired.pop();
        const aiPop = state.shotHistory.pop();
        const bundle = [aiPop];
        if (state.shotHistory.length > 0 && state.shotHistory[state.shotHistory.length - 1].shooter === 'p1') {
          const uP1 = E.undoShot(state.p2Board);
          if (uP1.valid) {
            state.myShotsFired.pop();
            bundle.unshift(state.shotHistory.pop());
          }
        }
        state.redoHistory.push(bundle);
      }
      state.turn = 'p1';
      renderAll();
      return;
    }

    if (state.mode === 'local') return requestLocalHistory('undo');

    if (state.mode === 'online' && state.p2p && state.p2pRole !== 'spectator') {
      state.pendingUndoReq = 'sent';
      state.p2p.send({ type: 'req_undo', matchId: state.matchId });
      showToast(t('pvpUndoReqSent'), $('undoBtn'));
      renderAll();
    }
  }

  function handleRedo() {
    if (!canRedo()) return;

    if (state.mode === 'study') {
      const bundle = state.redoHistory.pop();
      if (!bundle || bundle.length === 0) return;
      const res = E.redoShot(state.p2Board);
      if (!res.valid) return;
      state.myShotsFired.push(res);
      state.shotHistory.push({ shooter: 'p1', ...res });
      if (res.allSunk) {
        finishStudy();
        return;
      }
      renderAll();
      return;
    }

    if (state.mode === 'solo') {
      clearAiTimer();
      const bundle = state.redoHistory.pop();
      if (!bundle || bundle.length === 0) return;
      for (const entry of bundle) {
        if (entry.shooter === 'p1') {
          const res = E.redoShot(state.p2Board);
          if (!res.valid) break;
          state.myShotsFired.push(res);
          state.shotHistory.push({ shooter: 'p1', ...res });
          if (res.allSunk) {
            finishSolo('p1', 'all_sunk');
            return;
          }
        } else {
          const res = E.redoShot(state.p1Board);
          if (!res.valid) break;
          state.oppShotsFired.push(res);
          state.shotHistory.push({ shooter: 'ai', ...res });
          if (res.allSunk) {
            finishSolo('ai', 'all_sunk');
            return;
          }
        }
      }
      state.turn = 'p1';
      renderAll();
      return;
    }

    if (state.mode === 'local') return requestLocalHistory('redo');
  }

  function applyOnlineUndo() {
    if (state.shotHistory.length === 0) return;
    const last = state.shotHistory.pop();
    if (last.shooter === state.p2pRole) {
      state.myShotsFired.pop();
    } else {
      if (state.p1Board) E.undoShot(state.p1Board);
      state.oppShotsFired.pop();
    }
    state.turn = last.shooter;
    state.pendingUndoReq = null;
    broadcastSpectators();
    renderAll();
  }

  function finishSolo(winner, reason) {
    clearAiTimer();
    clearConfirmPending();
    state.phase = 'finished';
    state.winner = winner;
    state.finishReason = reason;
    state.revealedOppFleet = state.p2Board.ships;
    state.auditResult = E.verifyFleetReveal({
      expectedCommit: state.p2Commit,
      roomCode: state.roomCode,
      matchId: state.matchId,
      role: 'ai',
      ships: state.p2Board.ships,
      nonce: state.p2Nonce,
      reportedShots: state.myShotsFired
    });
    count = 0;
    renderAll();
  }

  function finishLocal(winner, reason) {
    clearConfirmPending();
    state.phase = 'finished';
    state.winner = winner;
    state.finishReason = reason;
    const a1 = E.verifyFleetReveal({
      expectedCommit: state.p1Commit,
      roomCode: state.roomCode,
      matchId: state.matchId,
      role: 'p1',
      ships: state.p1Board.ships,
      nonce: state.p1Nonce,
      reportedShots: state.p1Board.shots
    });
    const a2 = E.verifyFleetReveal({
      expectedCommit: state.p2Commit,
      roomCode: state.roomCode,
      matchId: state.matchId,
      role: 'p2',
      ships: state.p2Board.ships,
      nonce: state.p2Nonce,
      reportedShots: state.p2Board.shots
    });
    state.auditResult = a1.verified && a2.verified
      ? { verified: true, reason: 'ok', commitPrefix: state.p2Commit.slice(0, 12), totalShotsChecked: state.p1Board.shots.length + state.p2Board.shots.length }
      : (!a1.verified ? a1 : a2);
    state.revealedOppFleet = state.p2Board.ships;
    count = 0;
    renderAll();
  }

  function finishOnline(winner, reason, sendReveal = true) {
    clearConfirmPending();
    state.phase = 'finished';
    state.winner = winner;
    state.finishReason = reason;
    state.pendingShot = null;
    state.pendingUndoReq = null;
    count = 0;
    if (sendReveal && state.p2p && state.p1Board) {
      state.p2p.send({
        type: 'reveal',
        matchId: state.matchId,
        ships: state.p1Board.ships,
        nonce: state.p1Nonce
      });
    }
    broadcastSpectators();
    renderAll();
  }

  function handleForfeit() {
    if (state.phase !== 'battle') return;
    if (state.mode === 'solo') {
      finishSolo('ai', 'forfeit');
    } else if (state.mode === 'local') {
      finishLocal(state.turn === 'p1' ? 'p2' : 'p1', 'forfeit');
    } else if (state.mode === 'online' && state.p2p && state.p2pRole !== 'spectator') {
      const oppRole = state.p2pRole === 'host' ? 'guest' : 'host';
      state.p2p.send({ type: 'forfeit', matchId: state.matchId });
      finishOnline(oppRole, 'forfeit', true);
    }
  }

  // Online P2P & Spectator handling
  function closeP2P() {
    if (state.p2p) { state.p2p.close(); state.p2p = null; }
    state.p2pRole = null;
    state.p2pConnected = false;
    state.spectatorCount = 0;
    state.specSnap = null;
    state.pendingUndoReq = null;
    state.pendingAssistReq = null;
  }

  function buildHostSpectatorPayload() {
    const isFin = state.phase === 'finished';
    return E.buildSpectatorSnapshot({
      roomCode: state.roomCode,
      matchId: state.matchId,
      phase: state.phase,
      turn: state.turn,
      status: isFin ? 'finished' : 'playing',
      winner: state.winner,
      finishReason: state.finishReason,
      hostReady: state.myLocked,
      guestReady: state.oppLocked,
      hostCommit: state.p1Commit,
      guestCommit: state.oppCommit,
      hostShots: state.myShotsFired,
      guestShots: state.oppShotsFired,
      hostHits: state.myShotsFired.filter(s => s.hit).length,
      guestHits: state.oppShotsFired.filter(s => s.hit).length,
      spectatorCount: state.spectatorCount,
      revealedHostFleet: isFin && state.p1Board ? state.p1Board.ships : null,
      revealedGuestFleet: isFin ? state.revealedOppFleet : null,
      auditHost: isFin ? { verified: true, reason: 'ok' } : null,
      auditGuest: isFin ? state.auditResult : null
    });
  }

  function broadcastSpectators() {
    if (state.mode === 'online' && state.p2p && state.p2pRole === 'host') {
      state.p2p.sendToSpectators(buildHostSpectatorPayload());
    }
  }

  function handleP2PMessage(msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'spectator_sync') {
      state.p2pRole = 'spectator';
      state.specSnap = msg;
      state.phase = msg.status === 'finished' ? 'finished' : (msg.phase || 'placement');
      state.spectatorCount = msg.spectatorCount || 1;
      count = 0;
      renderAll();
      return;
    }

    if (msg.type === 'hello') {
      if (state.p2pRole === 'guest' && typeof msg.matchId === 'string' && msg.matchId.length >= 8) {
        if (['off', 'both', 'p1', 'p2'].includes(msg.assistMode)) {
          state.assistMode = msg.assistMode;
        }
        resetOnlineRound(msg.matchId);
      }
      return;
    }

    if (msg.matchId && msg.matchId !== state.matchId && msg.type !== 'rematch') return;

    if (msg.type === 'commit') {
      if (typeof msg.commit === 'string' && /^[0-9a-f]{64}$/.test(msg.commit)) {
        state.oppCommit = msg.commit;
        state.oppLocked = true;
        checkOnlineBattleStart();
        broadcastSpectators();
        renderAll();
      }
      return;
    }

    if (msg.type === 'fire') {
      if (state.phase !== 'battle' || !state.p1Board) return;
      const oppRole = state.p2pRole === 'host' ? 'guest' : 'host';
      if (state.turn !== oppRole) return;
      const res = E.resolveShot(state.p1Board, msg.r, msg.c);
      if (!res.valid) return;
      state.oppShotsFired.push(res);
      state.shotHistory.push({ shooter: oppRole, ...res });
      if (res.hit) pulseOwnFleetTab();
      state.p2p.send({
        type: 'result',
        matchId: state.matchId,
        seq: msg.seq,
        r: res.r,
        c: res.c,
        hit: res.hit,
        sunk: res.sunk,
        shipId: res.shipId,
        sunkShip: res.sunkShip,
        allSunk: res.allSunk
      });
      if (res.allSunk) {
        finishOnline(oppRole, 'all_sunk', true);
      } else {
        state.turn = state.p2pRole;
        broadcastSpectators();
        renderAll();
      }
      return;
    }

    if (msg.type === 'result') {
      if (!state.pendingShot || msg.r !== state.pendingShot.r || msg.c !== state.pendingShot.c) return;
      state.pendingShot = null;
      const shotObj = {
        r: msg.r,
        c: msg.c,
        hit: Boolean(msg.hit),
        sunk: Boolean(msg.sunk),
        shipId: msg.sunk ? (msg.shipId || null) : null,
        sunkShip: msg.sunk ? (msg.sunkShip || null) : null
      };
      state.myShotsFired.push(shotObj);
      state.shotHistory.push({ shooter: state.p2pRole, ...shotObj });
      if (msg.allSunk) {
        finishOnline(state.p2pRole, 'all_sunk', true);
      } else {
        state.turn = state.p2pRole === 'host' ? 'guest' : 'host';
        broadcastSpectators();
        renderAll();
      }
      return;
    }

    if (msg.type === 'req_undo') {
      if (state.phase !== 'battle' || state.shotHistory.length === 0 || state.pendingShot) {
        state.p2p.send({ type: 'res_undo', matchId: state.matchId, accept: false });
        return;
      }
      state.pendingUndoReq = 'received';
      renderAll();
      return;
    }

    if (msg.type === 'res_undo') {
      if (state.pendingUndoReq !== 'sent') return;
      state.pendingUndoReq = null;
      if (msg.accept) {
        applyOnlineUndo();
        showToast(t('pvpUndoAccepted'), $('undoBtn'));
      } else {
        showToast(t('pvpUndoDeclined'), $('undoBtn'));
        renderAll();
      }
      return;
    }

    if (msg.type === 'assist_req') {
      if (!['off', 'both', 'p1', 'p2'].includes(msg.assistMode)) return;
      state.pendingAssistReq = { dir: 'received', assistMode: msg.assistMode };
      renderAll();
      return;
    }

    if (msg.type === 'assist_res') {
      if (!state.pendingAssistReq || state.pendingAssistReq.dir !== 'sent') return;
      const requested = state.pendingAssistReq.assistMode;
      state.pendingAssistReq = null;
      if (msg.accept) {
        state.assistMode = ['off', 'both', 'p1', 'p2'].includes(msg.assistMode) ? msg.assistMode : requested;
        if (!E.canUseAssist(state.mode, state.assistMode, state.turn, state.p2pRole)) state.showEval = false;
        if ($('modesDialog').open) $('modesDialog').close();
        if ($('p2pDialog').open) $('p2pDialog').close();
        showToast(t('pvpAssistAccepted', { mode: assistModeLabel(state.assistMode) }), $('assistSelect'));
      } else {
        showToast(t('pvpAssistDeclined'), $('assistSelect'));
      }
      renderAll();
      return;
    }

    if (msg.type === 'forfeit') {
      if (state.phase === 'battle') {
        finishOnline(state.p2pRole, 'forfeit', true);
      }
      return;
    }

    if (msg.type === 'reveal') {
      const oppRole = state.p2pRole === 'host' ? 'guest' : 'host';
      state.revealedOppFleet = Array.isArray(msg.ships) ? msg.ships : null;
      state.auditResult = E.verifyFleetReveal({
        expectedCommit: state.oppCommit,
        roomCode: state.roomCode,
        matchId: state.matchId,
        role: oppRole,
        ships: msg.ships,
        nonce: msg.nonce,
        reportedShots: state.myShotsFired
      });
      if (state.phase !== 'finished') {
        finishOnline(state.winner || state.p2pRole, 'all_sunk', true);
      } else {
        broadcastSpectators();
        renderAll();
      }
      return;
    }

    if (msg.type === 'rematch' && typeof msg.matchId === 'string') {
      resetOnlineRound(msg.matchId);
    }
  }

  function startOnlineRoom(role, code) {
    clearAiTimer();
    closeP2P();
    state.mode = 'online';
    state.p2pRole = role;
    state.roomCode = code;
    state.p2pConnected = false;
    resetOnlineRound(E.generateMatchId());

    const callbacks = {
      onStatus(s, detail) {
        if (s === 'signaling') { state.p2pStatusKey = 'p2pSignaling'; state.p2pStatusVars = null; }
        else if (s === 'waiting') { state.p2pStatusKey = 'p2pWaiting'; state.p2pStatusVars = { code }; }
        else if (s === 'connecting') { state.p2pStatusKey = 'p2pConnecting'; state.p2pStatusVars = { code }; }
        else if (s === 'connected') {
          state.p2pConnected = true;
          state.p2pStatusKey = 'p2pConnected';
          state.p2pStatusVars = { code };
          if (state.p2pRole === 'host') {
            state.p2p.send({ type: 'hello', matchId: state.matchId, assistMode: state.assistMode });
          }
          if ($('p2pDialog').open) $('p2pDialog').close();
        } else if (s === 'disconnected') {
          state.p2pConnected = false;
          state.p2pStatusKey = 'p2pDisconnected';
          state.p2pStatusVars = null;
        } else if (s === 'error') {
          state.p2pConnected = false;
          state.p2pStatusKey = 'p2pError';
          state.p2pStatusVars = { detail: detail || 'error' };
        }
        renderAll();
      },
      onMessage: handleP2PMessage,
      onSpectator(ev, n, sendOne) {
        state.spectatorCount = n;
        if (ev === 'joined' && sendOne) sendOne(buildHostSpectatorPayload());
        renderAll();
      }
    };

    state.p2p = role === 'host'
      ? P2P.createRoom(GAME_ID, code, callbacks)
      : P2P.joinRoom(GAME_ID, code, callbacks);

    renderQRInto($('qrBox'), inviteUrlFor(code));
    renderAll();
  }

  function cleanPageUrl() {
    if (location.protocol === 'file:') return CANONICAL_URL;
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    return u.toString();
  }

  function inviteUrlFor(code) {
    const u = new URL(location.href);
    u.searchParams.delete('puzzle');
    u.searchParams.set('room', code);
    return u.toString();
  }

  function puzzleUrlFor(code) {
    const u = new URL(location.href);
    u.searchParams.delete('room');
    u.searchParams.set('puzzle', code);
    return u.toString();
  }

  function buildExportCode() {
    if (state.mode === 'setup' && E.validateFleet(state.draftShips).valid) {
      return E.encodePuzzle(state.draftShips, state.setupShots);
    }
    if (state.mode === 'study' && state.p2Board) {
      return E.encodePuzzle(state.p2Board.ships, state.myShotsFired);
    }
    if (state.phase === 'finished' && state.revealedOppFleet && E.validateFleet(state.revealedOppFleet).valid) {
      return E.encodePuzzle(state.revealedOppFleet, state.myShotsFired);
    }
    if (state.p1Board) {
      return E.encodePuzzle(state.p1Board.ships, state.oppShotsFired);
    }
    return '';
  }

  function renderQRInto(container, url) {
    if (!container) return false;
    container.textContent = '';
    if (typeof QrEncode !== 'function' || !url) { container.hidden = true; return false; }
    try {
      const svgStr = QrEncode(url, 'svg', { border: 2, scale: 1 });
      const doc = new DOMParser().parseFromString(svgStr, 'image/svg+xml');
      const svgElNode = doc.documentElement;
      if (svgElNode && svgElNode.tagName.toLowerCase() === 'svg') {
        container.appendChild(document.importNode(svgElNode, true));
        container.hidden = false;
        return true;
      }
    } catch {}
    container.hidden = true;
    return false;
  }

  function openQrDialog(url) {
    if (renderQRInto($('qrDialogBox'), url)) {
      $('qrDialog').showModal();
    }
  }

  function formatShotEntry(sh, index) {
    const coord = E.formatCoord(sh.r, sh.c);
    let outcome = t('shotMiss');
    if (sh.sunk && sh.shipId) outcome = t('shotSunk', { ship: shipShortLabel(sh.shipId) });
    else if (sh.hit) outcome = t('shotHit');
    return `${index + 1}. ${coord} ${outcome}`;
  }

  function buildBattleSummary() {
    const modeLabel = getModeBadgeInfo().text;
    const lines = [`${t('appTitle')} · ${modeLabel}`];
    if (state.mode === 'online' && state.p2p) {
      lines.push(`${t('roomCode')}: ${state.roomCode}`);
    }
    if (state.phase === 'finished' && $('resultHeadline').textContent) {
      lines.push($('resultHeadline').textContent);
      if (state.auditResult && state.auditResult.verified) {
        lines.push(t('verifiedFair'));
      }
    }
    const shots = getActiveLogShots();
    if (shots.length > 0) {
      lines.push(shots.map((sh, i) => formatShotEntry(sh, i)).join(' | '));
    }
    lines.push(state.mode === 'online' && state.p2p ? inviteUrlFor(state.roomCode) : cleanPageUrl());
    return lines.join('\n');
  }

  // SVG Board Renderer
  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
    return el;
  }

  function renderGridSVG(svg, opts) {
    svg.textContent = '';
    const { ships, shots, heatmap, maxProb, interactive, onCellClick, previewCells, previewValid } = opts;

    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 330, height: 330, rx: 10, fill: '#e7eff2' }));

    for (let i = 0; i < 10; i++) {
      const cx = PAD + i * CELL + CELL / 2;
      const colTxt = svgEl('text', {
        x: cx, y: 16, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#4b636e'
      });
      colTxt.textContent = E.COL_LABELS[i];
      svg.appendChild(colTxt);

      const ry = PAD + i * CELL + CELL / 2 + 4;
      const rowTxt = svgEl('text', {
        x: 12, y: ry, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: '#4b636e'
      });
      rowTxt.textContent = String(i + 1);
      svg.appendChild(rowTxt);
    }

    const shotMap = new Map();
    for (const sh of (shots || [])) shotMap.set(E.coordKey(sh.r, sh.c), sh);

    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const x = PAD + c * CELL;
        const y = PAD + r * CELL;
        let fill = (r + c) % 2 === 0 ? '#eff5f7' : '#e4eef2';
        if (heatmap && maxProb > 0 && !shotMap.has(E.coordKey(r, c))) {
          const val = heatmap[r][c] / maxProb;
          if (val > 0.05) {
            const alpha = (0.12 + val * 0.55).toFixed(2);
            fill = `rgba(217, 119, 6, ${alpha})`;
          }
        }
        const rect = svgEl('rect', {
          x, y, width: CELL, height: CELL, fill, stroke: '#bfd0d8', 'stroke-width': 1
        });
        if (interactive && onCellClick) {
          rect.style.cursor = 'pointer';
          rect.addEventListener('click', () => onCellClick(r, c));
        }
        svg.appendChild(rect);
      }
    }

    for (const ship of (ships || [])) {
      const len = E.SHIP_SIZES[ship.id] || ship.size || 2;
      const x = PAD + ship.c * CELL + 3;
      const y = PAD + ship.r * CELL + 3;
      const w = ship.dir === 'H' ? len * CELL - 6 : CELL - 6;
      const h = ship.dir === 'V' ? len * CELL - 6 : CELL - 6;
      const isSunk = Boolean(ship._sunk);
      const isSelected = Boolean(opts.selectedShipId && ship.id === opts.selectedShipId);
      const isDragging = Boolean(opts.draggingShipId && ship.id === opts.draggingShipId);
      svg.appendChild(svgEl('rect', {
        x, y, width: w, height: h, rx: 7,
        fill: isSunk ? '#8f2920' : (isSelected ? '#3f6e7f' : '#355a68'),
        stroke: isSunk ? '#5c140e' : (isSelected ? '#e5b94c' : '#1b3844'),
        'stroke-width': isSelected ? 2.6 : 1.8,
        opacity: isDragging ? 0.35 : 1,
        'pointer-events': 'none'
      }));
    }

    if (previewCells && previewCells.length > 0) {
      for (const p of previewCells) {
        svg.appendChild(svgEl('rect', {
          x: PAD + p.c * CELL + 2, y: PAD + p.r * CELL + 2,
          width: CELL - 4, height: CELL - 4, rx: 5,
          fill: previewValid ? 'rgba(56, 87, 74, 0.35)' : 'rgba(179, 38, 30, 0.35)',
          stroke: previewValid ? '#38574a' : '#b3261e',
          'stroke-width': 1.5,
          'pointer-events': 'none'
        }));
      }
    }

    const lastShot = shots && shots.length > 0 ? shots[shots.length - 1] : null;
    for (const sh of (shots || [])) {
      const cx = PAD + sh.c * CELL + CELL / 2;
      const cy = PAD + sh.r * CELL + CELL / 2;
      if (sh.hit) {
        svg.appendChild(svgEl('circle', {
          cx, cy, r: 9, fill: sh.sunk ? '#7e1f17' : '#c93b2b', 'pointer-events': 'none'
        }));
        svg.appendChild(svgEl('path', {
          d: `M${cx - 4.5} ${cy - 4.5} L${cx + 4.5} ${cy + 4.5} M${cx + 4.5} ${cy - 4.5} L${cx - 4.5} ${cy + 4.5}`,
          stroke: '#fff', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'pointer-events': 'none'
        }));
      } else {
        svg.appendChild(svgEl('circle', {
          cx, cy, r: 4.5, fill: '#7f9aa6', 'pointer-events': 'none'
        }));
      }
      if (lastShot && sh === lastShot) {
        svg.appendChild(svgEl('rect', {
          x: PAD + sh.c * CELL + 1.5, y: PAD + sh.r * CELL + 1.5,
          width: CELL - 3, height: CELL - 3, rx: 4,
          fill: 'none', stroke: '#d97706', 'stroke-width': 2.2, 'pointer-events': 'none'
        }));
      }
    }
  }

  function renderFleetBar(container, sunkIds) {
    container.textContent = '';
    const sunkSet = new Set(sunkIds || []);
    for (const sp of E.FLEET_SPEC) {
      const pill = document.createElement('span');
      pill.className = 'fleet-pip' + (sunkSet.has(sp.id) ? ' sunk' : '');
      for (let i = 0; i < sp.size; i++) {
        const d = document.createElement('i');
        d.className = 'pip-dot';
        pill.appendChild(d);
      }
      container.appendChild(pill);
    }
  }

  function getActiveLogShots() {
    if (state.mode === 'online' && state.p2pRole === 'spectator' && state.specSnap) {
      const h = state.specSnap.hostShots || [];
      const g = state.specSnap.guestShots || [];
      const merged = [];
      const max = Math.max(h.length, g.length);
      for (let i = 0; i < max; i++) {
        if (i < h.length) merged.push({ shooter: 'host', ...h[i] });
        if (i < g.length) merged.push({ shooter: 'guest', ...g[i] });
      }
      return merged;
    }
    return state.shotHistory;
  }

  function renderShotLog() {
    const logEl = $('shotLog');
    const isSpec = state.mode === 'online' && state.p2pRole === 'spectator';
    const show = isSpec || state.phase !== 'placement';
    logEl.hidden = !show;
    if (!show) return;

    const shots = getActiveLogShots();
    logEl.textContent = '';
    if (shots.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'shot-log-empty';
      empty.textContent = t('shotLogEmpty');
      logEl.appendChild(empty);
      return;
    }

    const myTag = state.mode === 'online' ? (state.p2pRole === 'spectator' ? 'host' : state.p2pRole) : 'p1';
    for (let i = 0; i < shots.length; i++) {
      const sh = shots[i];
      const chip = document.createElement('span');
      const isOpp = sh.shooter !== myTag;
      chip.className = 'shot-chip'
        + (sh.sunk ? ' is-sunk' : sh.hit ? ' is-hit' : ' is-miss')
        + (isOpp ? ' is-opp' : '');
      const dot = document.createElement('i');
      dot.className = 'who-dot';
      dot.setAttribute('aria-hidden', 'true');
      chip.appendChild(dot);
      chip.appendChild(document.createTextNode(formatShotEntry(sh, i)));
      logEl.appendChild(chip);
    }
    logEl.scrollLeft = logEl.scrollWidth;
  }

  function renderStudyList() {
    const box = $('studyListBox');
    box.textContent = '';
    for (const cat of CL.CATEGORIES) {
      const grp = document.createElement('div');
      grp.className = 'study-group';
      const h = document.createElement('h3');
      h.textContent = t(cat.labelKey);
      grp.appendChild(h);
      const list = document.createElement('div');
      list.className = 'study-group-items';
      CL.PUZZLES.forEach((p, idx) => {
        if (p.category !== cat.id) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-item' + (state.mode === 'study' && state.studyIndex === idx ? ' active' : '');
        const st = document.createElement('strong');
        st.textContent = `${idx + 1}. ${localizedField(p.title)}`;
        const sp = document.createElement('span');
        sp.textContent = localizedField(p.desc);
        btn.appendChild(st);
        btn.appendChild(sp);
        btn.addEventListener('click', () => {
          $('studyDialog').close();
          startStudyPuzzle(idx);
        });
        list.appendChild(btn);
      });
      grp.appendChild(list);
      box.appendChild(grp);
    }
  }

  function renderStudyBar() {
    const bar = $('studyBar');
    if (state.mode !== 'study') { bar.hidden = true; return; }
    bar.hidden = false;
    const isClassic = state.studyIndex >= 0 && CL.PUZZLES[state.studyIndex];
    const p = isClassic ? CL.PUZZLES[state.studyIndex] : state.studyCustom;
    $('studyTitle').textContent = isClassic
      ? `${state.studyIndex + 1}/${CL.PUZZLES.length} · ${localizedField(p.title)}`
      : (p?.title || t('customPuzzleTitle'));
    $('studyDesc').textContent = isClassic ? localizedField(p.desc) : (p?.desc || '');
    $('studyPrevBtn').hidden = !isClassic;
    $('studyNextBtn').hidden = !isClassic;
    $('studyTakeoverBtn').hidden = state.studyTakenOver || state.phase === 'finished';

    const fb = $('studyFeedback');
    if (state.studyFeedback) {
      fb.hidden = false;
      fb.className = 'study-feedback is-' + state.studyFeedback.kind;
      fb.textContent = state.studyFeedback.text;
    } else {
      fb.hidden = true;
    }
  }

  function isSetupPlayable() {
    const v = E.validateFleet(state.draftShips);
    if (!v.valid) return false;
    const b = E.createBoard(v.fleet);
    for (const sh of state.setupShots) E.resolveShot(b, sh.r, sh.c);
    return !b.allSunk;
  }

  function renderSetupBar() {
    const bar = $('setupBar');
    if (state.mode !== 'setup') { bar.hidden = true; return; }
    bar.hidden = false;
    $('setupToolShip').setAttribute('aria-pressed', String(state.setupTool === 'ship'));
    $('setupToolShot').setAttribute('aria-pressed', String(state.setupTool === 'shot'));
    const playable = isSetupPlayable();
    $('setupPlayBtn').disabled = !playable;
    $('setupShareBtn').disabled = !playable;
    $('setupQrBtn').disabled = !playable;
  }

  function renderPlacement() {
    const palette = $('shipPalette');
    palette.textContent = '';
    for (const sp of E.FLEET_SPEC) {
      const placed = state.draftShips.some(s => s.id === sp.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ship-btn' + (state.selectedShipId === sp.id ? ' selected' : '') + (placed ? ' placed' : '');
      const lbl = document.createElement('span');
      lbl.textContent = shipLabel(sp.id);
      const pips = document.createElement('span');
      pips.className = 'ship-pips';
      for (let i = 0; i < sp.size; i++) pips.appendChild(document.createElement('i'));
      btn.appendChild(lbl);
      btn.appendChild(pips);
      btn.addEventListener('click', () => {
        state.selectedShipId = sp.id;
        if (state.mode === 'setup') state.setupTool = 'ship';
        renderPlacement();
        renderSetupBar();
      });
      palette.appendChild(btn);
    }

    $('rotateBtn').textContent = `${t('rotate')}: ${state.draftDir === 'H' ? t('horiz') : t('vert')}`;
    const valid = E.validateFleet(state.draftShips).valid;
    const locked = state.mode === 'online' && state.myLocked;
    $('lockBtn').hidden = state.mode === 'setup';
    $('lockBtn').disabled = !valid || locked;
    $('randomBtn').disabled = locked;
    $('clearBtn').disabled = locked;
    $('rotateBtn').disabled = locked;

    $('placeTitle').textContent = state.mode === 'setup'
      ? t('setupBoardTitle')
      : state.mode === 'local'
        ? (state.localPlacing === 'p1' ? t('p1Place') : t('p2Place'))
        : t('placeFleet');

    let previewShots = [];
    if (state.mode === 'setup' && state.setupShots.length > 0) {
      const occ = new Set();
      for (const s of state.draftShips) {
        const cells = E.getShipCells(s);
        if (cells) for (const p of cells) occ.add(E.coordKey(p.r, p.c));
      }
      previewShots = state.setupShots.map(sh => ({
        r: sh.r,
        c: sh.c,
        hit: occ.has(E.coordKey(sh.r, sh.c)),
        sunk: false
      }));
    }

    const { previewCells, previewValid } = buildPlacePreview();
    renderGridSVG($('placeBoard'), {
      ships: state.draftShips,
      shots: previewShots,
      interactive: !locked,
      selectedShipId: (state.mode === 'setup' && state.setupTool === 'shot') ? null : state.selectedShipId,
      draggingShipId: placeDrag ? placeDrag.shipId : null,
      previewCells,
      previewValid
    });
    bindPlaceBoardGestures();
  }

  function renderBattle() {
    const isStudy = state.mode === 'study';
    $('ownBoardCard').hidden = isStudy;
    $('boardsGrid').classList.toggle('is-single', isStudy);
    $('boardsGrid').dataset.mobileView = isStudy ? 'radar' : state.mobileView;
    const tabsEl = $('mobileBoardTabs');
    if (tabsEl) {
      tabsEl.hidden = isStudy;
      $('tabRadarBtn').classList.toggle('is-active', state.mobileView === 'radar');
      $('tabRadarBtn').setAttribute('aria-selected', String(state.mobileView === 'radar'));
      $('tabOwnBtn').classList.toggle('is-active', state.mobileView === 'own');
      $('tabOwnBtn').setAttribute('aria-selected', String(state.mobileView === 'own'));
    }

    if (state.mode === 'online' && state.p2pRole === 'spectator' && state.specSnap) {
      const snap = state.specSnap;
      $('radarTitle').textContent = t('guestBoard');
      $('ownTitle').textContent = t('hostBoard');
      if (tabsEl) {
        $('tabRadarLabel').textContent = t('guestBoard');
        $('tabOwnLabel').textContent = t('hostBoard');
      }
      $('evalHint').hidden = true;
      const guestSunk = snap.hostShots.filter(s => s.sunk && s.sunkShip).map(s => ({ ...s.sunkShip, _sunk: true }));
      const hostSunk = snap.guestShots.filter(s => s.sunk && s.sunkShip).map(s => ({ ...s.sunkShip, _sunk: true }));
      if (tabsEl) {
        $('tabRadarCount').textContent = `${5 - guestSunk.length}/5`;
        $('tabOwnCount').textContent = `${5 - hostSunk.length}/5`;
      }
      const guestShipsToDraw = snap.status === 'finished' && snap.revealedGuestFleet
        ? snap.revealedGuestFleet.map(sh => ({ ...sh, _sunk: guestSunk.some(x => x.id === sh.id) }))
        : guestSunk;
      const hostShipsToDraw = snap.status === 'finished' && snap.revealedHostFleet
        ? snap.revealedHostFleet.map(sh => ({ ...sh, _sunk: hostSunk.some(x => x.id === sh.id) }))
        : hostSunk;
      renderFleetBar($('enemyFleetBar'), guestSunk.map(s => s.id));
      renderFleetBar($('ownFleetBar'), hostSunk.map(s => s.id));
      renderGridSVG($('radarBoard'), { ships: guestShipsToDraw, shots: snap.hostShots, interactive: false });
      renderGridSVG($('ownBoard'), { ships: hostShipsToDraw, shots: snap.guestShots, interactive: false });
      return;
    }

    $('radarTitle').textContent = t('enemyRadar');
    $('ownTitle').textContent = t('yourFleet');
    if (tabsEl) {
      $('tabRadarLabel').textContent = t('enemyRadar');
      $('tabOwnLabel').textContent = t('yourFleet');
    }

    let myShots, oppShots, ownShips, ownSunkIds, enemySunkShips, canFire;

    if (state.mode === 'local') {
      const viewingP1 = state.phase === 'finished' ? true : state.turn === 'p1';
      const myBoard = viewingP1 ? state.p1Board : state.p2Board;
      const enemyBoard = viewingP1 ? state.p2Board : state.p1Board;
      myShots = enemyBoard.shots;
      oppShots = myBoard.shots;
      ownShips = myBoard.ships.map(s => ({ ...s, _sunk: myBoard.sunkIds.includes(s.id) }));
      ownSunkIds = myBoard.sunkIds;
      enemySunkShips = state.phase === 'finished'
        ? enemyBoard.ships.map(s => ({ ...s, _sunk: enemyBoard.sunkIds.includes(s.id) }))
        : enemyBoard.ships.filter(s => enemyBoard.sunkIds.includes(s.id)).map(s => ({ ...s, _sunk: true }));
      canFire = state.phase === 'battle';
    } else {
      myShots = state.myShotsFired;
      oppShots = state.oppShotsFired;
      ownSunkIds = state.p1Board ? state.p1Board.sunkIds : [];
      ownShips = state.p1Board
        ? state.p1Board.ships.map(s => ({ ...s, _sunk: ownSunkIds.includes(s.id) }))
        : [];
      const sunkFromShots = myShots.filter(s => s.sunk && s.sunkShip).map(s => ({ ...s.sunkShip, _sunk: true }));
      const sunkIds = sunkFromShots.map(s => s.id);
      enemySunkShips = state.phase === 'finished' && state.revealedOppFleet
        ? state.revealedOppFleet.map(s => ({ ...s, _sunk: sunkIds.includes(s.id) }))
        : sunkFromShots;
      canFire = state.phase === 'battle' && (
        state.mode === 'study' ||
        (state.mode === 'solo' && state.turn === 'p1') ||
        (state.mode === 'online' && state.turn === state.p2pRole && !state.pendingShot && !state.pendingUndoReq)
      );
    }

    const enemySunkIds = myShots.filter(s => s.sunk && s.shipId).map(s => s.shipId);
    renderFleetBar($('enemyFleetBar'), enemySunkIds);
    renderFleetBar($('ownFleetBar'), ownSunkIds);
    if (tabsEl) {
      $('tabRadarCount').textContent = `${5 - enemySunkIds.length}/5`;
      $('tabOwnCount').textContent = `${5 - ownSunkIds.length}/5`;
    }

    // CRITICAL Anti-Cheat Invariant:
    // Computer Assist heatmap uses ONLY public myShots and enemySunkIds — NEVER reads hidden opponent ship coordinates!
    let heatmap = null;
    let maxProb = 0;
    const evalHint = $('evalHint');
    const assistAllowed = E.canUseAssist(state.mode, state.assistMode, state.turn, state.p2pRole);
    if (assistAllowed && state.showEval && state.phase === 'battle') {
      const remSizes = E.FLEET_SPEC.filter(sp => !enemySunkIds.includes(sp.id)).map(sp => sp.size);
      const ev = AI.evaluateBoard(myShots, remSizes);
      heatmap = ev.prob;
      maxProb = ev.maxProb;
      if (ev.topTargets.length > 0) {
        evalHint.textContent = t('topTarget', { coord: ev.topTargets[0].coord });
        evalHint.hidden = false;
      } else {
        evalHint.hidden = true;
      }
    } else {
      evalHint.hidden = true;
    }

    renderGridSVG($('radarBoard'), {
      ships: enemySunkShips,
      shots: myShots,
      heatmap,
      maxProb,
      interactive: canFire,
      onCellClick: handleRadarTap
    });

    renderGridSVG($('ownBoard'), {
      ships: ownShips,
      shots: oppShots,
      interactive: false
    });
  }

  function renderResultCard() {
    const card = $('resultCard');
    if (state.phase !== 'finished') { card.hidden = true; return; }
    card.hidden = false;

    let headline = '';
    if (state.mode === 'study') {
      headline = t('studyCleared');
    } else if (state.mode === 'solo') {
      if (state.finishReason === 'forfeit') headline = t('forfeitLose');
      else headline = state.winner === 'p1' ? t('youWin') : t('youLose');
    } else if (state.mode === 'local') {
      headline = state.winner === 'p1' ? t('p1Wins') : t('p2Wins');
    } else if (state.p2pRole === 'spectator' && state.specSnap) {
      headline = state.specSnap.winner === 'host' ? t('p1Wins') : t('p2Wins');
    } else {
      if (state.finishReason === 'forfeit') {
        headline = state.winner === state.p2pRole ? t('forfeitWin') : t('forfeitLose');
      } else {
        headline = state.winner === state.p2pRole ? t('youWin') : t('youLose');
      }
    }
    $('resultHeadline').textContent = headline;
    const isWinOutcome = state.mode === 'study'
      || (state.mode === 'solo' && state.finishReason !== 'forfeit' && state.winner === 'p1')
      || (state.mode === 'online' && state.p2pRole !== 'spectator' && state.winner === state.p2pRole);
    const isLoseOutcome = (state.mode === 'solo' && (state.finishReason === 'forfeit' || state.winner !== 'p1'))
      || (state.mode === 'online' && state.p2pRole !== 'spectator' && state.winner !== state.p2pRole);
    card.classList.toggle('is-win', isWinOutcome);
    card.classList.toggle('is-lose', isLoseOutcome);

    const badge = $('auditBadge');
    const detail = $('auditDetail');
    const aud = state.p2pRole === 'spectator' ? state.specSnap?.auditGuest : state.auditResult;

    if (!aud) {
      badge.className = 'audit-badge pending';
      badge.textContent = t('auditWaiting');
      detail.textContent = '';
    } else if (aud.verified) {
      badge.className = 'audit-badge ok';
      badge.textContent = t('verifiedFair');
      const shotsN = aud.totalShotsChecked ?? state.myShotsFired.length;
      const prefix = aud.commitPrefix ? `#${aud.commitPrefix} · ` : '';
      detail.textContent = prefix + t('auditShots', { n: shotsN });
    } else {
      badge.className = 'audit-badge fail';
      badge.textContent = t('tamperAlert');
      if (aud.reason === 'shot_lie') detail.textContent = t('auditShotLie', { coord: aud.coord || '?' });
      else detail.textContent = t('auditCommitMismatch');
    }
    $('rematchBtn').hidden = state.p2pRole === 'spectator';
  }

  function getModeBadgeInfo() {
    if (state.mode === 'study') {
      return { text: t('modeStudy'), cls: 'mode-badge is-study' };
    }
    if (state.mode === 'setup') {
      return { text: t('modeSetup'), cls: 'mode-badge is-setup' };
    }
    if (state.mode === 'online' && state.p2pRole === 'spectator') {
      return { text: t('modeSpectator'), cls: 'mode-badge is-spec' };
    }
    if (state.mode === 'online') {
      return { text: t('modeOnline'), cls: 'mode-badge is-online' };
    }
    if (state.mode === 'local') {
      return { text: t('modeLocal'), cls: 'mode-badge is-local' };
    }
    return { text: t('modeSolo'), cls: 'mode-badge' };
  }

  function renderStatusAndChrome() {
    // Mode badge
    const badge = $('modeBadge');
    const badgeInfo = getModeBadgeInfo();
    badge.textContent = badgeInfo.text;
    badge.className = badgeInfo.cls;

    // Mode menu active states
    $('modeSolo').classList.toggle('active', state.mode === 'solo');
    $('modeLocal').classList.toggle('active', state.mode === 'local');
    $('modeOnline').classList.toggle('active', state.mode === 'online');
    $('modeStudy').classList.toggle('active', state.mode === 'study');
    $('modeSetup').classList.toggle('active', state.mode === 'setup');

    const isSpec = state.mode === 'online' && state.p2pRole === 'spectator';

    // Topbar AI level / 2P Assist select & Action bar slots
    $('aiLevelSelect').hidden = state.mode !== 'solo';
    $('aiLevelSelect').value = String(state.aiLevel);
    const showAssistSelect = state.mode === 'local' || (state.mode === 'online' && !isSpec);
    $('assistSelect').hidden = !showAssistSelect;
    $('assistSelect').value = state.assistMode;

    const assistAllowed = E.canUseAssist(state.mode, state.assistMode, state.turn, state.p2pRole);
    $('evalSlot').hidden = !assistAllowed || state.phase === 'placement';
    $('evalToggle').setAttribute('aria-pressed', String(state.showEval));

    $('moveSlot').hidden = isSpec || state.phase === 'placement';
    $('undoBtn').disabled = !canUndo();
    $('redoBtn').disabled = !canRedo();
    $('redoBtn').hidden = state.mode === 'online';
    $('forfeitBtn').hidden = isSpec || state.mode === 'study' || state.mode === 'setup' || state.phase !== 'battle';
    $('newGameBtn').hidden = isSpec || state.mode === 'study' || state.mode === 'setup';

    // P2P Consent Banner (Undo request or Computer Assist request)
    const banner = $('pvpConsentBanner');
    if (state.mode === 'online' && state.pendingUndoReq === 'received' && state.phase === 'battle') {
      $('pvpConsentText').textContent = t('pvpUndoReqRecv');
      banner.hidden = false;
    } else if (state.mode === 'online' && state.pendingAssistReq && state.pendingAssistReq.dir === 'received') {
      $('pvpConsentText').textContent = t('pvpAssistReqRecv', { mode: assistModeLabel(state.pendingAssistReq.assistMode) });
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }

    // Status message
    let msg = '';
    if (isSpec) {
      msg = t('spectating');
    } else if (state.mode === 'setup') {
      msg = state.setupTool === 'shot' ? t('setupStatusShot') : t('setupStatusShip');
    } else if (state.mode === 'study') {
      msg = state.phase === 'finished' ? t('studyCleared') : t('studyStatus');
    } else if (state.mode === 'online' && !state.p2pConnected) {
      msg = state.p2pStatusKey ? t(state.p2pStatusKey, state.p2pStatusVars) : t('waitingOpponent');
    } else if (state.phase === 'placement') {
      if (state.mode === 'online' && state.myLocked) msg = t('waitingLock');
      else if (state.mode === 'local') msg = state.localPlacing === 'p1' ? t('p1Place') : t('p2Place');
      else msg = t('placeFleet');
    } else if (state.phase === 'battle') {
      if (state.mode === 'solo') msg = state.turn === 'p1' ? t('yourTurn') : t('enemyTurn');
      else if (state.mode === 'local') msg = state.turn === 'p1' ? t('p1Turn') : t('p2Turn');
      else msg = state.turn === state.p2pRole ? t('yourTurn') : t('enemyTurn');
    } else {
      msg = $('resultHeadline').textContent || t('newGame');
    }
    $('statusText').textContent = msg;

    // SHA-256 Lock Fingerprint pill (shown only in Online P2P; Solo/Local verify at endgame)
    const lockEl = $('commitBadge');
    const fp = state.mode === 'online'
      ? (state.oppCommit || state.p1Commit)
      : '';
    if (fp) {
      lockEl.textContent = `🔒 ${t('commitLocked')} #${fp.slice(0, 8)}`;
      lockEl.hidden = false;
    } else {
      lockEl.hidden = true;
    }

    // Spectator pill
    const specEl = $('spectatorBadge');
    if (isSpec) {
      specEl.textContent = `👁 ${t('spectating')}`;
      specEl.hidden = false;
    } else if (state.mode === 'online' && state.spectatorCount > 0) {
      specEl.textContent = `👁 ${t('spectators', { n: state.spectatorCount })}`;
      specEl.hidden = false;
    } else {
      specEl.hidden = true;
    }

    // P2P Modal status
    $('p2pSetup').hidden = Boolean(state.p2p);
    $('p2pActive').hidden = !state.p2p;
    if (state.p2p) {
      $('activeRoomCode').textContent = state.roomCode;
      $('p2pStatusLine').textContent = state.p2pStatusKey ? t(state.p2pStatusKey, state.p2pStatusVars) : '';
    }

    // Share Dialog Online Room section
    const hasRoom = state.mode === 'online' && Boolean(state.p2p);
    $('shareRoomBox').hidden = !hasRoom;
    if (hasRoom) $('shareRoomCode').textContent = state.roomCode;
  }

  function renderAll() {
    const shielded = Boolean(state.shieldNext);
    $('shieldOverlay').hidden = !shielded;
    if (shielded) {
      const action = state.shieldNext.action;
      $('shieldText').textContent = t(state.shieldNext.labelKey);
      $('historyQuestion').hidden = !action;
      $('historyAction').textContent = action ? t(action) + '？' : '';
      $('shieldReadyBtn').hidden = Boolean(action);
      for (const id of ['ownBoard', 'radarBoard', 'placeBoard']) $(id).replaceChildren();
      $('placementPanel').hidden = true;
      $('battlePanel').hidden = true;
      $('resultCard').hidden = true;
      $('shotLog').hidden = true;
      renderStatusAndChrome();
      return;
    }

    const isSpec = state.mode === 'online' && state.p2pRole === 'spectator';
    $('placementPanel').hidden = isSpec || state.phase !== 'placement';
    $('battlePanel').hidden = !isSpec && state.phase === 'placement';

    if (!$('placementPanel').hidden) renderPlacement();
    if (!$('battlePanel').hidden) renderBattle();
    renderStudyBar();
    renderSetupBar();
    renderResultCard();
    renderShotLog();
    renderStatusAndChrome();
  }

  // Event Wiring
  function wireEvents() {
    $('version').textContent = typeof RELEASE !== 'undefined' ? RELEASE : 'v001';
    $('help').addEventListener('click', () => $('helpDialog').showModal());

    // Error recovery banner actions
    if ($('errorResetBtn')) {
      $('errorResetBtn').addEventListener('click', () => {
        clearSavedPrefs();
        location.replace(location.href.split('#')[0]);
      });
    }
    if ($('errorReloadBtn')) {
      $('errorReloadBtn').addEventListener('click', () => {
        location.replace(location.href.split('#')[0]);
      });
    }
    if ($('errorDismissBtn')) {
      $('errorDismissBtn').addEventListener('click', () => {
        errorBannerShown = false;
        $('errorRecoveryBanner').hidden = true;
      });
    }

    // Modes Dialog
    $('modesBtn').addEventListener('click', () => {
      renderStatusAndChrome();
      $('modesDialog').showModal();
    });
    $('modeSolo').addEventListener('click', () => {
      $('modesDialog').close();
      resetSolo();
    });
    $('modeLocal').addEventListener('click', () => {
      $('modesDialog').close();
      resetLocal();
    });
    $('modeOnline').addEventListener('click', () => {
      $('modesDialog').close();
      $('p2pDialog').showModal();
      renderStatusAndChrome();
    });
    $('modeStudy').addEventListener('click', () => {
      $('modesDialog').close();
      renderStudyList();
      $('studyDialog').showModal();
    });
    $('modeSetup').addEventListener('click', () => {
      $('modesDialog').close();
      startSetupMode();
    });
    $('modeIO').addEventListener('click', () => {
      $('modesDialog').close();
      $('ioExportText').value = buildExportCode();
      $('ioImportInput').value = '';
      $('ioError').hidden = true;
      $('ioDialog').showModal();
    });

    // Study Bar controls
    $('studyPrevBtn').addEventListener('click', () => {
      if (state.mode === 'study' && state.studyIndex >= 0) startStudyPuzzle(state.studyIndex - 1);
    });
    $('studyNextBtn').addEventListener('click', () => {
      if (state.mode === 'study' && state.studyIndex >= 0) startStudyPuzzle(state.studyIndex + 1);
    });
    $('studyListBtn').addEventListener('click', () => {
      renderStudyList();
      $('studyDialog').showModal();
    });
    $('studyResetBtn').addEventListener('click', () => {
      if (state.mode !== 'study') return;
      if (state.studyIndex >= 0) startStudyPuzzle(state.studyIndex);
      else if (state.studyCustom) startCustomPuzzle(state.studyCustom.ships, state.studyCustom.shots, state.studyCustom.title);
    });
    $('studyTakeoverBtn').addEventListener('click', () => {
      if (state.mode !== 'study') return;
      state.studyTakenOver = true;
      showToast(t('studyTakeoverReady'), $('studyTakeoverBtn'));
      renderAll();
    });
    $('studyExitBtn').addEventListener('click', resetSolo);

    // Custom Setup Bar controls
    $('setupToolShip').addEventListener('click', () => {
      state.setupTool = 'ship';
      renderAll();
    });
    $('setupToolShot').addEventListener('click', () => {
      state.setupTool = 'shot';
      renderAll();
    });
    $('setupPlayBtn').addEventListener('click', () => {
      if (!isSetupPlayable()) return;
      startCustomPuzzle(state.draftShips, state.setupShots, t('customPuzzleTitle'));
    });
    $('setupShareBtn').addEventListener('click', e => {
      if (!isSetupPlayable()) return;
      const code = E.encodePuzzle(state.draftShips, state.setupShots);
      copyTextWithToast(puzzleUrlFor(code), e.currentTarget);
    });
    $('setupQrBtn').addEventListener('click', () => {
      if (!isSetupPlayable()) return;
      const code = E.encodePuzzle(state.draftShips, state.setupShots);
      openQrDialog(puzzleUrlFor(code));
    });
    $('setupExitBtn').addEventListener('click', resetSolo);

    // Save / Load Battle Dialog
    $('ioCopyCodeBtn').addEventListener('click', e => {
      const code = $('ioExportText').value.trim();
      if (!code) { showToast(t('ioNothingToExport'), e.currentTarget); return; }
      copyTextWithToast(code, e.currentTarget);
    });
    $('ioCopySummaryBtn').addEventListener('click', e => {
      copyTextWithToast(buildBattleSummary(), e.currentTarget);
    });
    $('ioImportBtn').addEventListener('click', e => {
      const decoded = E.decodePuzzle($('ioImportInput').value);
      if (!decoded.valid) {
        $('ioError').textContent = t('ioInvalid');
        $('ioError').hidden = false;
        return;
      }
      const ok = startCustomPuzzle(decoded.ships, decoded.shots, t('ioLoadedTitle'));
      if (!ok) {
        $('ioError').textContent = t('ioAlreadyFinished');
        $('ioError').hidden = false;
        return;
      }
      $('ioError').hidden = true;
      $('ioDialog').close();
      showToast(t('ioLoaded'), e.currentTarget);
    });

    // Share Dialog & QR Popup
    $('quickShareBtn').addEventListener('click', () => {
      renderStatusAndChrome();
      $('shareDialog').showModal();
    });
    $('shareNativeBtn').addEventListener('click', e => {
      const headline = state.phase === 'finished' ? ($('resultHeadline').textContent || '') : '';
      const text = headline ? `${t('appTitle')} — ${headline}` : t('appTitle');
      shareWithFallback({ title: t('appTitle'), text, url: cleanPageUrl() }, e.currentTarget);
    });
    $('resultShareBtn').addEventListener('click', e => {
      const headline = $('resultHeadline').textContent || '';
      const shotsN = state.myShotsFired.length;
      const hitsN = state.myShotsFired.filter(s => s.hit).length;
      const statsSuffix = shotsN > 0 ? ` (${hitsN}/${shotsN})` : '';
      const verifiedSuffix = state.auditResult?.verified ? ` · ${t('verifiedFair')}` : '';
      const text = `${t('appTitle')} — ${headline}${statsSuffix}${verifiedSuffix}`;
      shareWithFallback({ title: t('appTitle'), text, url: cleanPageUrl() }, e.currentTarget);
    });
    $('shareUrlBtn').addEventListener('click', e => {
      copyTextWithToast(cleanPageUrl(), e.currentTarget);
    });
    $('shareSummaryBtn').addEventListener('click', e => {
      copyTextWithToast(buildBattleSummary(), e.currentTarget);
    });
    $('shareQrBtn').addEventListener('click', () => {
      $('shareDialog').close();
      openQrDialog(cleanPageUrl());
    });
    $('shareRoomLinkBtn').addEventListener('click', e => {
      copyTextWithToast(inviteUrlFor(state.roomCode), e.currentTarget);
    });
    $('shareRoomQrBtn').addEventListener('click', () => {
      $('shareDialog').close();
      openQrDialog(inviteUrlFor(state.roomCode));
    });

    // AI Level, 2P Assist & Evaluate
    $('aiLevelSelect').addEventListener('change', e => {
      state.aiLevel = Math.max(1, Math.min(6, Number(e.target.value) || 4));
      savePrefs({ aiLevel: state.aiLevel });
    });
    $('assistSelect').addEventListener('change', e => {
      const nextVal = e.target.value;
      if (!['off', 'both', 'p1', 'p2'].includes(nextVal)) return;
      if (state.mode === 'local') {
        state.assistMode = nextVal;
        if (!E.canUseAssist(state.mode, state.assistMode, state.turn, state.p2pRole)) state.showEval = false;
        renderAll();
      } else if (state.mode === 'online' && state.p2pRole !== 'spectator') {
        if (!state.p2pConnected || !state.p2p) {
          state.assistMode = nextVal;
          renderAll();
        } else {
          // Revert select visually until opponent consents
          e.target.value = state.assistMode;
          state.pendingAssistReq = { dir: 'sent', assistMode: nextVal };
          state.p2p.send({ type: 'assist_req', matchId: state.matchId, assistMode: nextVal });
          showToast(t('pvpAssistReqSent'), $('assistSelect'));
          renderAll();
        }
      }
    });
    $('evalToggle').addEventListener('click', () => {
      if (!E.canUseAssist(state.mode, state.assistMode, state.turn, state.p2pRole)) return;
      state.showEval = !state.showEval;
      renderAll();
    });

    // Undo / Forward & P2P Consent Banner (Undo + Assist)
    $('undoBtn').addEventListener('click', handleUndo);
    $('redoBtn').addEventListener('click', handleRedo);
    $('pvpAcceptBtn').addEventListener('click', () => {
      if (state.mode !== 'online' || !state.p2p) return;
      if (state.pendingUndoReq === 'received') {
        state.p2p.send({ type: 'res_undo', matchId: state.matchId, accept: true });
        applyOnlineUndo();
        showToast(t('pvpUndoAccepted'), $('undoBtn'));
      } else if (state.pendingAssistReq && state.pendingAssistReq.dir === 'received') {
        const nextVal = state.pendingAssistReq.assistMode;
        state.pendingAssistReq = null;
        state.assistMode = nextVal;
        if (!E.canUseAssist(state.mode, state.assistMode, state.turn, state.p2pRole)) state.showEval = false;
        state.p2p.send({ type: 'assist_res', matchId: state.matchId, accept: true, assistMode: nextVal });
        if ($('modesDialog').open) $('modesDialog').close();
        if ($('p2pDialog').open) $('p2pDialog').close();
        showToast(t('pvpAssistAccepted', { mode: assistModeLabel(nextVal) }), $('assistSelect'));
        renderAll();
      }
    });
    $('pvpDeclineBtn').addEventListener('click', () => {
      if (state.mode !== 'online' || !state.p2p) return;
      if (state.pendingUndoReq === 'received') {
        state.pendingUndoReq = null;
        state.p2p.send({ type: 'res_undo', matchId: state.matchId, accept: false });
        renderAll();
      } else if (state.pendingAssistReq && state.pendingAssistReq.dir === 'received') {
        const nextVal = state.pendingAssistReq.assistMode;
        state.pendingAssistReq = null;
        state.p2p.send({ type: 'assist_res', matchId: state.matchId, accept: false, assistMode: nextVal });
        renderAll();
      }
    });

    // Fleet Placement Controls
    $('rotateBtn').addEventListener('click', () => {
      if (state.selectedShipId && tryRotateShipInPlace(state.selectedShipId)) {
        renderAll();
      } else {
        state.draftDir = state.draftDir === 'H' ? 'V' : 'H';
        renderPlacement();
      }
    });
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement && document.activeElement.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const anyDialogOpen = isAnyDialogOpen();
      if (e.key === 'Escape' && !anyDialogOpen && $('errorRecoveryBanner') && !$('errorRecoveryBanner').hidden) {
        errorBannerShown = false;
        $('errorRecoveryBanner').hidden = true;
        return;
      }
      if (e.key === '?' && !inField && !e.ctrlKey && !e.metaKey && !e.altKey && !anyDialogOpen) {
        e.preventDefault();
        $('helpDialog').showModal();
        return;
      }
      if ((e.key === 'r' || e.key === 'R') && isPlaceInteractive() && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (inField) return;
        if (state.selectedShipId && tryRotateShipInPlace(state.selectedShipId)) renderAll();
        else {
          state.draftDir = state.draftDir === 'H' ? 'V' : 'H';
          renderPlacement();
        }
      }
    });
    $('randomBtn').addEventListener('click', randomizeDraft);
    applyBgTheme(prefs.bgTheme || 'warm', prefs.bgCustom || '#f4f1e8');
    for (const sw of document.querySelectorAll('.bg-swatch')) {
      sw.addEventListener('click', () => {
        savePrefs({ bgTheme: sw.dataset.bgTheme || 'warm' });
        applyBgTheme(prefs.bgTheme, prefs.bgCustom);
      });
    }
    if ($('bgColorPicker')) {
      $('bgColorPicker').addEventListener('input', e => {
        savePrefs({ bgTheme: 'custom', bgCustom: e.target.value });
        applyBgTheme('custom', prefs.bgCustom);
      });
    }
    $('clearBtn').addEventListener('click', clearDraft);
    $('lockBtn').addEventListener('click', lockCurrentFleet);

    // Mobile Battle Board Switcher
    if ($('tabRadarBtn')) {
      $('tabRadarBtn').addEventListener('click', () => {
        state.mobileView = 'radar';
        renderBattle();
      });
    }
    if ($('tabOwnBtn')) {
      $('tabOwnBtn').addEventListener('click', () => {
        state.mobileView = 'own';
        $('tabOwnBtn').classList.remove('is-hit-pulse');
        renderBattle();
      });
    }

    // New Game / Forfeit / Rematch (2-step confirm during active battle)
    function executeNewGame() {
      clearConfirmPending();
      if (state.mode === 'solo') resetSolo();
      else if (state.mode === 'local') resetLocal();
      else if (state.mode === 'online' && state.p2p && state.p2pRole !== 'spectator') {
        const nextId = E.generateMatchId();
        state.p2p.send({ type: 'rematch', matchId: nextId });
        resetOnlineRound(nextId);
      }
    }
    $('newGameBtn').addEventListener('click', () => {
      if (state.phase === 'battle') {
        if (confirmPending?.kind === 'newGame') {
          executeNewGame();
        } else {
          armConfirm('newGame');
        }
        return;
      }
      executeNewGame();
    });
    $('forfeitBtn').addEventListener('click', () => {
      if (state.phase !== 'battle') return;
      if (confirmPending?.kind === 'forfeit') {
        clearConfirmPending();
        handleForfeit();
      } else {
        armConfirm('forfeit');
      }
    });
    $('rematchBtn').addEventListener('click', () => {
      if (state.mode === 'study') {
        if (state.studyIndex >= 0) startStudyPuzzle(state.studyIndex + 1);
        else if (state.studyCustom) startCustomPuzzle(state.studyCustom.ships, state.studyCustom.shots, state.studyCustom.title);
      } else {
        executeNewGame();
      }
    });

    $('historyAccept').addEventListener('click', () => resolveLocalHistory(true));
    $('historyDecline').addEventListener('click', () => resolveLocalHistory(false));
    $('shieldReadyBtn').addEventListener('click', () => {
      if (state.shieldNext?.onReady) state.shieldNext.onReady();
    });

    // Online P2P Modal Controls
    $('createRoomBtn').addEventListener('click', () => {
      const code = P2P.generateRoomCode();
      startOnlineRoom('host', code);
    });
    $('joinRoomBtn').addEventListener('click', () => {
      const code = P2P.sanitizeRoomCode($('roomCodeInput').value);
      if (code.length < 4) return;
      startOnlineRoom('guest', code);
    });
    $('copyLinkBtn').addEventListener('click', e => {
      copyTextWithToast(inviteUrlFor(state.roomCode), e.currentTarget);
    });
    $('leaveRoomBtn').addEventListener('click', () => {
      $('p2pDialog').close();
      resetSolo();
    });

    // Auto-join ?room=XXXX or auto-load ?puzzle=... if present in URL
    const params = new URLSearchParams(location.search);
    const roomParam = P2P.sanitizeRoomCode(params.get('room'));
    const puzzleParam = params.get('puzzle');
    if (roomParam.length >= 4) {
      $('roomCodeInput').value = roomParam;
      startOnlineRoom('guest', roomParam);
    } else if (puzzleParam) {
      const decoded = E.decodePuzzle(puzzleParam);
      if (decoded.valid) {
        startCustomPuzzle(decoded.ships, decoded.shots, t('sharedPuzzleTitle'));
      }
    }
  }

  setupLanguage();
  wireEvents();
  renderAll();
})();
