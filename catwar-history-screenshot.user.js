// ==UserScript==
// @name         CatWar — Скриншот истории
// @namespace    catwar-history-screenshot
// @version      1.1.8
// @description  Скриншот истории CatWar с бейджем времени по МСК. v1.1.8: кнопки вынесены из прокручиваемого блока — размещаются рядом с надписью «История», вне прокрутки.
// @author       кошечка
// @match        https://catwar.su/cw3/*
// @match        https://catwar.su/cw3
// @match        https://catwar.su/
// @match        https://*.catwar.su/cw3/*
// @match        https://*.catwar.su/cw3
// @match        http://catwar.su/cw3/*
// @match        http://catwar.su/
// @require      https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js
// @grant        none
// @run-at       document-idle
// @noframes
// @updateURL    https://raw.githubusercontent.com/cw-mod/catwar-history-screenshot/main/catwar-history-screenshot.user.js
// @downloadURL  https://raw.githubusercontent.com/cw-mod/catwar-history-screenshot/main/catwar-history-screenshot.user.js
// ==/UserScript==
(function () {
'use strict';

const GROUP_ID = 'cw-history-screenshot-group';
const GROUP_ID_FLAT = 'cw-history-screenshot-group-flat';
const CLOCK_BG = 'rgb(184, 170, 170)';
const CLOCK_TEXT = '#000000';
const TARGET_BG_COLOR = 'rgb(107, 86, 88)';

// Защита от параллельного запуска двух скриншотов.
let isCapturing = false;

// ===== Утилиты =====

// Возвращает Date, у которого getHours()/getMinutes()/... дают московское время.
// MSK = UTC+3 (без DST с 2014 года). Смещение через UTC-методы корректно работает
// в любой локальной зоне пользователя.
function getMoscowDate() {
  const now = new Date();
  return new Date(now.getTime() + (now.getTimezoneOffset() + 180) * 60000);
}

function pad(n) { return String(n).padStart(2, '0'); }

function waitForElement(selector, callback, maxAttempts = 100) {
  let attempts = 0;
  const tick = () => {
    const el = document.querySelector(selector);
    if (el) return callback(el);
    if (++attempts < maxAttempts) setTimeout(tick, 200);
  };
  tick();
}

// ===== UI кнопок =====

function styleButton(btn, variant) {
  const isPrimary = variant === 'primary';
  const baseBg = isPrimary ? '#d0b690' : 'rgba(255, 255, 255, 0.45)';
  const baseColor = isPrimary ? '#ffffff' : '#09060D';
  const hoverBg = isPrimary ? '#b89c70' : 'rgba(255, 255, 255, 0.7)';
  btn.style.cssText = [
    'margin-left: 6px', 'padding: 2px 10px', 'font-size: 0.85em',
    'font-weight: 600', 'line-height: 1.4', 'cursor: pointer',
    'background: ' + baseBg, 'color: ' + baseColor,
    'border: 1px solid rgba(0, 0, 0, 0.16)', 'border-radius: 6px',
    'vertical-align: middle', 'user-select: none',
    'transition: background-color 0.15s ease, transform 0.08s ease, opacity 0.15s ease',
    'white-space: nowrap'
  ].join(';') + ';';
  btn.addEventListener('mouseenter', () => { if (!btn.disabled) btn.style.background = hoverBg; });
  btn.addEventListener('mouseleave', () => { if (!btn.disabled) { btn.style.background = baseBg; btn.style.transform = ''; } });
  btn.addEventListener('mousedown', () => { if (!btn.disabled) btn.style.transform = 'translateY(1px)'; });
  btn.addEventListener('mouseup', () => { btn.style.transform = ''; });
}

// ===== Штамп времени МСК на canvas =====

function drawClockStampOnCanvas(ctx, scale, targetRect, h2Rect) {
  const msk = getMoscowDate();
  const timeStr = `${pad(msk.getHours())}:${pad(msk.getMinutes())}:${pad(msk.getSeconds())}`;
  const dateStr = `${pad(msk.getDate())}.${pad(msk.getMonth() + 1)}.${String(msk.getFullYear()).slice(-2)}`;
  const mainFont = Math.max(20, 28 * scale);
  const iconFont = Math.max(14, 14 * scale);
  const mskFont = Math.max(11, 14 * scale);
  const mainText = `${timeStr} ${dateStr}`;
  const iconChar = '\u{1F30D}\u{FE0E}';
  ctx.font = `${mainFont}px Arial`;
  const mainW = ctx.measureText(mainText).width;
  ctx.font = `${iconFont}px Arial`;
  const iconW = ctx.measureText(iconChar).width;
  ctx.font = `${mskFont}px Arial`;
  const mskW = ctx.measureText('MSK').width;
  const boxPad = 5 * scale;
  const gap = 6 * scale;
  const smallGap = 1 * scale;
  const rightColW = Math.max(iconW, mskW);
  const rightColH = iconFont + smallGap + mskFont;
  const contentH = Math.max(mainFont, rightColH);
  const boxW = boxPad + mainW + gap + rightColW + boxPad;
  const boxH = boxPad + contentH + boxPad;

  let boxX, boxY;
  // Естественная позиция — правее h2 (или ссылки внутри h2).
  // Если не помещается — fallback в правый верхний угол canvas.
  if (h2Rect) {
    const h2RightOnCanvas = (h2Rect.right - targetRect.left) * scale;
    const h2CenterYOnCanvas = ((h2Rect.top + h2Rect.bottom) / 2 - targetRect.top) * scale;
    const naturalX = h2RightOnCanvas + 8 * scale;
    const naturalY = h2CenterYOnCanvas - boxH / 2;
    if (naturalX + boxW <= ctx.canvas.width && naturalX >= 0 &&
        naturalY >= 4 * scale && naturalY + boxH <= ctx.canvas.height - 4 * scale) {
      boxX = naturalX;
      boxY = naturalY;
    } else {
      boxX = ctx.canvas.width - boxW - 10 * scale;
      boxY = 10 * scale;
    }
  } else {
    boxX = ctx.canvas.width - boxW - 10 * scale;
    boxY = 10 * scale;
  }
  // Защита от отрицательных/выходящих за canvas координат.
  if (boxX < 0) boxX = 4 * scale;
  if (boxX + boxW > ctx.canvas.width) boxX = Math.max(4 * scale, ctx.canvas.width - boxW - 4 * scale);

  const r = Math.min(10 * scale, boxW / 2, boxH / 2);
  ctx.fillStyle = CLOCK_BG;
  ctx.beginPath();
  ctx.moveTo(boxX + r, boxY);
  ctx.lineTo(boxX + boxW - r, boxY);
  ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
  ctx.lineTo(boxX + boxW, boxY + boxH - r);
  ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
  ctx.lineTo(boxX + r, boxY + boxH);
  ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
  ctx.lineTo(boxX, boxY + r);
  ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = CLOCK_TEXT;
  const contentTop = boxY + boxPad;
  const contentCenterY = contentTop + contentH / 2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `${mainFont}px Arial`;
  ctx.fillText(mainText, boxX + boxPad, contentCenterY);
  const rightColX = boxX + boxPad + mainW + gap;
  const rightColCenterX = rightColX + rightColW / 2;
  const rightColTop = contentTop + (contentH - rightColH) / 2;
  ctx.textAlign = 'center';
  ctx.font = `${iconFont}px Arial`;
  ctx.fillText(iconChar, rightColCenterX, rightColTop + iconFont / 2);
  ctx.font = `${mskFont}px Arial`;
  ctx.fillText('MSK', rightColCenterX, rightColTop + iconFont + smallGap + mskFont / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// ===== Совместимость с расширением multi-find =====
// Расширение подсветки поиска использует кастомный элемент <multi-find-1-extension>,
// который html2canvas не умеет рендерить. Перед захватом заменяем его на <span>
// с сохранением всех inline-стилей оригинала (display, padding, border-radius, box-shadow),
// чтобы подсветка сохраняла прямоугольную форму. После захвата — восстанавливаем.

function swapMultiFind(root) {
  const targets = Array.from(root.querySelectorAll('multi-find-1-extension'));
  const saved = [];
  targets.forEach(original => {
    const parent = original.parentNode;
    const next = original.nextSibling;
    const span = document.createElement('span');
    let inlineCss = original.style.cssText || '';
    // Берём цвета из getComputedStyle, чтобы захватить стили из CSS-классов расширения.
    const cs = getComputedStyle(original);
    const bg = original.style.backgroundColor || cs.backgroundColor || 'transparent';
    const color = original.style.color || cs.color || 'inherit';
    // Без display:inline-block подсветка расплывается по строкам.
    if (!/display\s*:/.test(inlineCss)) {
      inlineCss += (inlineCss && !/;\s*$/.test(inlineCss) ? ';' : '') + 'display:inline-block';
    }
    inlineCss += ';background-color:' + bg + ';color:' + color;
    span.style.cssText = inlineCss;
    span.textContent = original.textContent;
    parent.replaceChild(span, original);
    saved.push({ parent: parent, original: original, span: span, next: next });
  });
  return { saved: saved };
}

function restoreMultiFind(data) {
  if (!data || !data.saved) return;
  data.saved.forEach(item => {
    try {
      if (item.span.parentNode === item.parent) {
        item.parent.replaceChild(item.original, item.span);
      } else if (item.next && item.next.parentNode === item.parent) {
        item.parent.insertBefore(item.original, item.next);
      } else {
        item.parent.appendChild(item.original);
      }
    } catch (e) {}
  });
}

// ===== Sanitize clone =====
// html2canvas не поддерживает современные CSS color functions (oklch, oklab, color(), ...).
// В клоне документа заменяем их на безопасные значения, иначе рендер падает.

const UNSUPPORTED_COLOR_FUNCS = ['color(', 'oklch(', 'oklab(', 'lab(', 'lch(', 'hwb('];
const COLOR_PROPS_KEBAB = ['background-color','color','border-top-color','border-right-color','border-bottom-color','border-left-color','border-color','outline-color','text-decoration-color','fill','stroke','box-shadow','caret-color'];

function sanitizeClone(clonedDoc, rootEl) {
  const win = clonedDoc.defaultView;
  rootEl.style.setProperty('background-color', TARGET_BG_COLOR, 'important');
  if (!win) return;
  // Проверяем только элементы с inline-стилем — getComputedStyle на тысячах узлов дорого.
  const candidates = [];
  if (rootEl.hasAttribute && rootEl.hasAttribute('style')) candidates.push(rootEl);
  candidates.push(...rootEl.querySelectorAll('[style]'));
  candidates.forEach(el => {
    let cs;
    try { cs = win.getComputedStyle(el); } catch (e) { return; }
    COLOR_PROPS_KEBAB.forEach(prop => {
      let val;
      try { val = cs.getPropertyValue(prop); } catch (e) { return; }
      if (!val) return;
      const lower = val.toLowerCase();
      if (!UNSUPPORTED_COLOR_FUNCS.some(p => lower.includes(p))) return;
      let safe;
      if (prop === 'background-color') safe = 'rgba(184, 170, 170, 0.55)';
      else if (prop === 'box-shadow') safe = 'none';
      else safe = CLOCK_BG;
      el.style.setProperty(prop, safe, 'important');
    });
  });
}

// ===== File System Access API + IndexedDB persist =====

let _dirHandle = null;

function idbGet(key) {
  return new Promise((resolve) => {
    const req = indexedDB.open('cw_screenshot', 1);
    req.onupgradeneeded = (e) => { e.target.result.createObjectStore('store'); };
    req.onsuccess = (e) => { const db = e.target.result; const tx = db.transaction('store', 'readonly'); const r = tx.objectStore('store').get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(null); };
    req.onerror = () => resolve(null);
  });
}

function idbSet(key, value) {
  return new Promise((resolve) => {
    const req = indexedDB.open('cw_screenshot', 1);
    req.onupgradeneeded = (e) => { e.target.result.createObjectStore('store'); };
    req.onsuccess = (e) => { const db = e.target.result; const tx = db.transaction('store', 'readwrite'); tx.objectStore('store').put(value, key); tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); };
    req.onerror = () => resolve();
  });
}

async function getDirHandle() {
  // v1.1.6: queryPermission + requestPermission (если prompt).
  // requestPermission НЕ зависает — возвращает 'denied' если gesture истёк.
  // Gesture активен потому что getDirHandle вызывается ДО рендера из click handler.
  if (_dirHandle) {
    try {
      const perm = await _dirHandle.queryPermission({ mode: 'readwrite' });
      if (perm === 'granted') return _dirHandle;
      if (perm === 'prompt') {
        console.log('[CatWar Screenshot] File System Access: запрашиваю права...');
        const req = await _dirHandle.requestPermission({ mode: 'readwrite' });
        if (req === 'granted') return _dirHandle;
        console.log('[CatWar Screenshot] File System Access: права не даны (' + req + ') — fallback на download');
      }
    } catch (e) { console.warn('[CatWar Screenshot] queryPermission:', e); }
    _dirHandle = null;
  }
  const saved = await idbGet('dir');
  if (saved) {
    try {
      const perm = await saved.queryPermission({ mode: 'readwrite' });
      if (perm === 'granted') { _dirHandle = saved; return saved; }
      if (perm === 'prompt') {
        console.log('[CatWar Screenshot] File System Access: запрашиваю права на сохранённую папку...');
        const req = await saved.requestPermission({ mode: 'readwrite' });
        if (req === 'granted') { _dirHandle = saved; return saved; }
        console.log('[CatWar Screenshot] File System Access: права не даны (' + req + ') — fallback на download');
      }
    } catch (e) { console.warn('[CatWar Screenshot] queryPermission saved:', e); }
  }
  return null;
}

// v1.1.5: отдельная функция для выбора папки.
// Вызывается ТОЛЬКО из click handler кнопки 📁 — gesture гарантированно активен.
async function pickFolder() {
  if (!window.showDirectoryPicker) {
    alert('File System Access API не поддерживается.\nИспользуйте Chrome или Edge.');
    return;
  }
  try {
    console.log('[CatWar Screenshot] File System Access: показываю диалог выбора папки...');
    const handle = await window.showDirectoryPicker();
    // v1.1.6: сразу запрашиваем права — gesture ещё активен
    const perm = await handle.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      alert('Права на папку не получены (' + perm + '). Скриншоты будут сохраняться через обычный download.');
      return;
    }
    await idbSet('dir', handle);
    _dirHandle = handle;
    console.log('[CatWar Screenshot] File System Access: папка выбрана, права granted, сохранена в IndexedDB');
    alert('Папка выбрана! Теперь скриншоты будут сохраняться туда автоматически.');
  } catch (e) {
    if (e && e.name === 'AbortError') {
      console.log('[CatWar Screenshot] File System Access: выбор папки отменён');
    } else {
      console.warn('[CatWar Screenshot] showDirectoryPicker:', e);
      alert('Не удалось выбрать папку: ' + (e && e.message ? e.message : e));
    }
  }
}

async function saveBlobToDir(blob, filename, dirHandle) {
  // v1.1.4: dirHandle передаётся снаружи (получен ДО рендера).
  // Если null — fallback на обычный download.
  const dir = dirHandle;
  if (!dir) return false;
  console.log('[CatWar Screenshot] File System Access: dir handle OK, открываю файл', filename);
  let fh;
  try {
    fh = await dir.getFileHandle(filename, { create: true });
    console.log('[CatWar Screenshot] File System Access: file handle OK');
  } catch (e) {
    console.warn('[CatWar Screenshot] getFileHandle упал:', e);
    return false;
  }
  let writable;
  try {
    writable = await fh.createWritable();
    console.log('[CatWar Screenshot] File System Access: writable OK');
  } catch (e) {
    console.warn('[CatWar Screenshot] createWritable упал:', e);
    return false;
  }
  try {
    await writable.write(blob);
    console.log('[CatWar Screenshot] File System Access: write OK');
    await writable.close();
    console.log('[CatWar Screenshot] File System Access: close OK');
    return true;
  } catch (e) {
    console.warn('[CatWar Screenshot] write/close упал:', e);
    try { await writable.close(); } catch (e2) {}
    return false;
  }
}

// ===== Сохранение =====

function downloadCanvas(canvas, modeSlug, onDone, onFail, dirHandle) {
  // v1.1.4: dirHandle передаётся снаружи (получен ДО рендера в takeScreenshot).
  const msk = getMoscowDate();
  const stamp = `${pad(msk.getDate())}.${pad(msk.getMonth() + 1)}.${msk.getFullYear()}_${pad(msk.getHours())}-${pad(msk.getMinutes())}-${pad(msk.getSeconds())}`;
  const filename = `история_${modeSlug}_${stamp}_МСК.png`;
  console.log('[CatWar Screenshot] downloadCanvas: toBlob для', filename);
  try {
    canvas.toBlob(async function (blob) {
      if (!blob) { onFail('Не удалось собрать PNG (blob null).'); return; }
      console.log('[CatWar Screenshot] blob создан:', blob.size, 'байт');
      let saved = false;
      try {
        // v1.1.3: таймаут 5 сек на saveBlobToDir. Если File System Access API
        // зависает на getFileHandle/createWritable/write/close — прерываем
        // и fallback на обычный download.
        const savePromise = saveBlobToDir(blob, filename, dirHandle);
        const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve('__timeout__'), 5000));
        const result = await Promise.race([savePromise, timeoutPromise]);
        if (result === '__timeout__') {
          console.warn('[CatWar Screenshot] saveBlobToDir не завершился за 5с — fallback на download');
        } else {
          saved = result;
          if (saved) { console.log('[CatWar Screenshot] сохранён через File System Access API'); onDone(filename); return; }
        }
      } catch (e) { console.warn('[CatWar Screenshot] saveBlobToDir:', e); }
      // Fallback на обычный download
      console.log('[CatWar Screenshot] fallback на обычный download');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      onDone(filename);
    }, 'image/png');
  } catch (e) {
    console.error('[CatWar Screenshot] toBlob упал:', e);
    onFail('canvas.toBlob: ' + (e && e.message ? e.message : e));
  }
}

// ===== Главный обработчик =====

function takeScreenshot(btn, mode) {
  if (isCapturing) return;
  const target = document.querySelector('td#history') || document.querySelector('#history');
  if (!target) { alert('Блок «История» не найден.'); return; }
  // v1.1.0: поддерживаем и html2canvas-pro (экспортирует и html2canvas, и html2canvasPro)
  // и оригинальный html2canvas.
  const render = window.html2canvasPro || window.html2canvas;
  if (typeof render !== 'function') {
    alert('html2canvas-pro не загружен. Проверьте подключение к CDN: ' +
          'jsdelivr.net может быть заблокирован вашим провайдером.');
    return;
  }

  console.log('[CatWar Screenshot] v1.1.8 — старт:', mode, 'target=', target);
  const startTime = Date.now();

  const originalLabel = btn.textContent;
  const originalDisabled = btn.disabled;
  btn.disabled = true;
  btn.textContent = '⏳ Делаю скриншот…';
  isCapturing = true;

  // v1.1.4: получаем dir handle ДО рендера, пока user gesture активен.
  // showDirectoryPicker и requestPermission требуют gesture.
  // Если вызвать после html2canvas (1+ сек) — gesture истечёт.
  let preDirHandle = null;
  getDirHandle().then(function (handle) {
    preDirHandle = handle;
    if (handle) console.log('[CatWar Screenshot] File System Access: dir handle получен ДО рендера');
    else console.log('[CatWar Screenshot] File System Access: dir handle null — будет fallback на download');
  }).catch(function (e) {
    console.warn('[CatWar Screenshot] getDirHandle до рендера:', e);
  }).then(function () {

  const scale = Math.min(window.devicePixelRatio || 1.5, 2);
  const group = document.getElementById(GROUP_ID) || document.getElementById(GROUP_ID_FLAT);
  const savedGroupDisplay = group ? group.style.display : null;
  if (group) group.style.display = 'none';

  const historyBlock = target.querySelector('#history_block');
  const h2El = target.querySelector('h2');
  const h2Link = h2El ? h2El.querySelector('a') : null;
  const targetRect = target.getBoundingClientRect();
  const h2FullRect = h2El ? h2El.getBoundingClientRect() : null;
  const h2LinkRect = h2Link ? h2Link.getBoundingClientRect() : h2FullRect;
  const visibleClientHeight = targetRect.height;
  const tdPb = parseInt(getComputedStyle(target).paddingBottom) || 0;
  const tdBb = parseInt(getComputedStyle(target).borderBottomWidth) || 0;
  const effVisH = visibleClientHeight - tdPb - tdBb;
  const h2OffsetInTarget = h2FullRect ? (h2FullRect.top - targetRect.top) : 0;
  const h2Height = h2FullRect ? h2FullRect.height : 0;
  const scrollTop = historyBlock ? historyBlock.scrollTop : 0;

  // Снимаем ограничения прокрутки, чтобы захватить скрытую часть истории.
  let savedBlockStyles = null;
  if (historyBlock) {
    savedBlockStyles = {
      height: historyBlock.style.height,
      maxHeight: historyBlock.style.maxHeight,
      overflow: historyBlock.style.overflow,
      overflowY: historyBlock.style.overflowY,
      overflowX: historyBlock.style.overflowX,
      resize: historyBlock.style.resize
    };
    historyBlock.style.height = 'auto';
    historyBlock.style.maxHeight = 'none';
    historyBlock.style.overflow = 'visible';
    historyBlock.style.overflowY = 'visible';
    historyBlock.style.overflowX = 'visible';
    historyBlock.style.resize = 'none';
    void historyBlock.offsetHeight; // force reflow
  }

  const mfData = swapMultiFind(target);

  const captureWidth = target.scrollWidth || target.offsetWidth;
  const captureHeight = target.offsetHeight;
  const cropH = Math.min(effVisH, captureHeight);

  // В режиме 'visible' проверяем, что есть что захватывать кроме заголовка.
  if (mode === 'visible' && cropH <= h2OffsetInTarget + h2Height) {
    if (savedBlockStyles && historyBlock) {
      historyBlock.style.height = savedBlockStyles.height;
      historyBlock.style.maxHeight = savedBlockStyles.maxHeight;
      historyBlock.style.overflow = savedBlockStyles.overflow;
      historyBlock.style.overflowY = savedBlockStyles.overflowY;
      historyBlock.style.overflowX = savedBlockStyles.overflowX;
      historyBlock.style.resize = savedBlockStyles.resize;
    }
    if (group) group.style.display = savedGroupDisplay;
    if (mfData) restoreMultiFind(mfData);
    isCapturing = false;
    btn.disabled = originalDisabled;
    btn.textContent = originalLabel;
    alert('История пуста. Прокрутите блок вниз или используйте другую кнопку.');
    return;
  }

  const baseOptions = {
    backgroundColor: '#ffffff',
    scale: scale,
    useCORS: true,
    allowTaint: false,
    logging: false,
    width: captureWidth,
    height: captureHeight,
    scrollX: 0,
    scrollY: 0,
    windowWidth: document.documentElement.clientWidth,
    onclone: function (clonedDoc, element) {
      const clonedTarget = element || clonedDoc.querySelector('td#history');
      if (!clonedTarget) return;
      try { sanitizeClone(clonedDoc, clonedTarget); } catch (e) { console.warn('[CatWar Screenshot] sanitizeClone:', e); }
    }
  };

  function cleanup() {
    if (savedBlockStyles && historyBlock) {
      historyBlock.style.height = savedBlockStyles.height;
      historyBlock.style.maxHeight = savedBlockStyles.maxHeight;
      historyBlock.style.overflow = savedBlockStyles.overflow;
      historyBlock.style.overflowY = savedBlockStyles.overflowY;
      historyBlock.style.overflowX = savedBlockStyles.overflowX;
      historyBlock.style.resize = savedBlockStyles.resize;
    }
    if (group) group.style.display = savedGroupDisplay;
    if (mfData) restoreMultiFind(mfData);
    isCapturing = false;
  }

  function finalize(rawCanvas, dirHandle) {
    cleanup();
    let finalCanvas = rawCanvas;
    if (mode === 'visible') {
      try {
        const s = scale;
        const upperEnd = Math.round((h2OffsetInTarget + h2Height) * s);
        const histSrcY = Math.round((h2OffsetInTarget + h2Height + scrollTop) * s);
        const histSrcH = Math.max(0, Math.round((cropH - h2OffsetInTarget - h2Height) * s));
        const newCanvas = document.createElement('canvas');
        newCanvas.width = rawCanvas.width;
        newCanvas.height = Math.round(cropH * s);
        const ctx = newCanvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, newCanvas.width, newCanvas.height);
        if (upperEnd > 0) ctx.drawImage(rawCanvas, 0, 0, rawCanvas.width, upperEnd, 0, 0, rawCanvas.width, upperEnd);
        if (histSrcH > 0) ctx.drawImage(rawCanvas, 0, histSrcY, rawCanvas.width, histSrcH, 0, upperEnd, rawCanvas.width, histSrcH);

        // Обрезка нижнего whitespace. lastY = -1 — sentinel "не найдено".
        try {
          const imgData = ctx.getImageData(0, 0, newCanvas.width, newCanvas.height);
          let lastY = -1;
          for (let y = newCanvas.height - 1; y >= 0; y--) {
            const row = y * newCanvas.width * 4;
            for (let x = 0; x < newCanvas.width; x++) {
              const i = row + x * 4;
              if (imgData.data[i] < 240 || imgData.data[i+1] < 240 || imgData.data[i+2] < 240) { lastY = y; break; }
            }
            if (lastY >= 0) break;
          }
          if (lastY >= 0 && lastY < newCanvas.height - 1) {
            const trimmed = document.createElement('canvas');
            trimmed.width = newCanvas.width;
            trimmed.height = lastY + 2;
            const tctx = trimmed.getContext('2d', { willReadFrequently: true });
            tctx.drawImage(newCanvas, 0, 0);
            finalCanvas = trimmed;
          } else {
            finalCanvas = newCanvas;
          }
        } catch (e) { finalCanvas = newCanvas; }
      } catch (e) { console.warn('[CatWar Screenshot] visible crop:', e); }
    } else {
      // Создаём копию rawCanvas для рисования штампа на чистом 2d-контексте.
      // Контекст canvas от html2canvas может быть в особом состоянии, из-за чего
      // прямая отрисовка молча не срабатывает.
      try {
        const copyCanvas = document.createElement('canvas');
        copyCanvas.width = rawCanvas.width;
        copyCanvas.height = rawCanvas.height;
        const copyCtx = copyCanvas.getContext('2d', { willReadFrequently: true });
        copyCtx.drawImage(rawCanvas, 0, 0);
        finalCanvas = copyCanvas;
      } catch (e) {
        console.warn('[CatWar Screenshot] Не удалось скопировать rawCanvas, рисую на оригинале:', e);
        finalCanvas = rawCanvas;
      }
    }

    // Рисуем штамп МСК на финальном canvas.
    const finalCtx = finalCanvas.getContext('2d', { willReadFrequently: true });
    if (!finalCtx) {
      console.error('[CatWar Screenshot] Не удалось получить 2d context для штампа МСК');
    } else {
      try {
        drawClockStampOnCanvas(finalCtx, scale, targetRect, h2LinkRect);
      } catch (e) {
        console.error('[CatWar Screenshot] drawClockStampOnCanvas упал:', e);
      }
    }

    downloadCanvas(
      finalCanvas,
      mode === 'visible' ? 'vis' : 'full',
      function (filename) {
        btn.textContent = '✅';
        setTimeout(() => { btn.textContent = originalLabel; btn.disabled = originalDisabled; }, 1500);
      },
      function (errMsg) {
        alert(errMsg);
        btn.textContent = originalLabel;
        btn.disabled = originalDisabled;
      },
      dirHandle  // v1.1.7: передаём dirHandle в downloadCanvas
    );
  }

  function fail(err) {
    cleanup();
    alert('Не удалось сделать скриншот:\n' + (err && err.message ? err.message : err));
    btn.textContent = originalLabel;
    btn.disabled = originalDisabled;
  }

  // v1.1.0: таймаут 30 сек. Если html2canvas-pro завис (oklch/color() в
  // сложных CSS — известная причина) — разблокируем кнопку и покажем alert.
  let timedOut = false;
  const timeoutMs = 30000;
  const timeoutId = setTimeout(function () {
    timedOut = true;
    console.error('[CatWar Screenshot] Таймаут ' + (timeoutMs / 1000) + 'с — html2canvas-pro завис. Возможно из-за сложных CSS color functions. Разблокирую кнопку.');
    cleanup();
    btn.textContent = originalLabel;
    btn.disabled = originalDisabled;
    alert('Скриншот завис через ' + (timeoutMs / 1000) + ' секунд.\n\n' +
          'Возможные причины:\n' +
          '• CatWar UwU или другой userscript использует oklch()/color() в CSS, ' +
          'которые html2canvas-pro не осилил.\n' +
          '• На странице тяжёлый DOM (много картинок с cross-origin).\n\n' +
          'Попробуйте обновить страницу и повторить. Если не помогает — ' +
          'откройте консоль (F12) и пришлите ошибки с тегом [CatWar Screenshot].');
  }, timeoutMs);

  console.log('[CatWar Screenshot] вызываю html2canvas-pro, target=', target.offsetWidth + 'x' + target.offsetHeight);
  render(target, baseOptions).then(function (canvas) {
    if (timedOut) {
      console.warn('[CatWar Screenshot] html2canvas-pro завершился после таймаута — игнорирую');
      return;
    }
    clearTimeout(timeoutId);
    console.log('[CatWar Screenshot] рендер завершён за', (Date.now() - startTime) + 'мс, canvas=', canvas.width + 'x' + canvas.height);
    finalize(canvas, preDirHandle);
  }).catch(function (err) {
    if (timedOut) return;
    clearTimeout(timeoutId);
    console.error('[CatWar Screenshot] html2canvas-pro упал:', err);
    fail(err);
  });
  }); // закрытие .then(function() { для getDirHandle
}

// ===== Создание UI =====

function buildGroup() {
  const group = document.createElement('span');
  group.id = GROUP_ID;
  // Клик по кнопкам не должен триггерить обработчики родителя (заголовка).
  group.addEventListener('click', (e) => e.stopPropagation());
  group.style.cssText = 'display: inline-flex; align-items: center; gap: 0; margin-left: 10px; vertical-align: middle;';
  const btnFull = document.createElement('button');
  btnFull.type = 'button'; btnFull.textContent = '📸'; btnFull.title = 'Скриншот всей истории.';
  styleButton(btnFull, 'primary'); btnFull.addEventListener('click', () => takeScreenshot(btnFull, 'full'));
  const btnVisible = document.createElement('button');
  btnVisible.type = 'button'; btnVisible.textContent = '👁'; btnVisible.title = 'Скриншот видимой части.';
  styleButton(btnVisible, 'secondary'); btnVisible.addEventListener('click', () => takeScreenshot(btnVisible, 'visible'));
  // v1.1.5: кнопка выбора папки для автосохранения
  const btnFolder = document.createElement('button');
  btnFolder.type = 'button'; btnFolder.textContent = '📁'; btnFolder.title = 'Выбрать папку для автосохранения скриншотов.';
  styleButton(btnFolder, 'secondary'); btnFolder.addEventListener('click', () => pickFolder());
  group.appendChild(btnFull); group.appendChild(btnVisible); group.appendChild(btnFolder);
  return group;
}

// v1.1.8: после обновления дизайна кнопки оказались внутри прокручиваемого
// блока истории и уезжали наверх при прокрутке. Теперь ищем надпись
// «История» ВНЕ прокручиваемого блока и ставим кнопки рядом с ней; если не
// находим — размещаем кнопки сразу над блоком (тоже вне прокрутки).

function ownText(el) {
  let s = '';
  for (const n of el.childNodes) {
    if (n.nodeType === 3) s += n.textContent;
  }
  return s.replace(/\s+/g, ' ').trim();
}

function allText(el) {
  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

// Возвращает 'exact' / 'prefix', если элемент похож на надпись «История»,
// или null. Элементы внутри прокручиваемого блока не рассматриваются.
function labelMatch(el, historyBlock) {
  if (!el || el === historyBlock || el.nodeType !== 1) return null;
  if (historyBlock && historyBlock.contains(el)) return null;
  const all = allText(el);
  if (ownText(el) === 'История' || all === 'История') return 'exact';
  if (all.length <= 40 && all.indexOf('История') === 0) return 'prefix';
  return null;
}

// Проверяет элемент и его детей (на один уровень): сначала точное
// совпадение, потом частичное.
function tryLabel(el, historyBlock) {
  let prefix = null;
  const m = labelMatch(el, historyBlock);
  if (m === 'exact') return el;
  if (m === 'prefix') prefix = el;
  if (el && el.children) {
    for (const c of el.children) {
      const cm = labelMatch(c, historyBlock);
      if (cm === 'exact') return c;
      if (cm === 'prefix' && !prefix) prefix = c;
    }
  }
  return prefix;
}

function findHistoryLabel(historyBlock) {
  if (!historyBlock || !historyBlock.parentNode) return null;
  // 1) Дети родителя блока, стоящие перед блоком (заголовок обычно рядом).
  const parent = historyBlock.parentNode;
  for (const child of parent.children) {
    if (child === historyBlock) break;
    const found = tryLabel(child, historyBlock);
    if (found) return found;
  }
  // 2) Соседи ближайших предков (до 3 уровней вверх).
  let anc = parent;
  for (let level = 0; anc && anc.nodeType === 1 && anc !== document.body && level < 3; level++) {
    let sib = anc.previousElementSibling;
    for (let i = 0; sib && i < 4; i++) {
      const found = tryLabel(sib, historyBlock);
      if (found) return found;
      sib = sib.previousElementSibling;
    }
    anc = anc.parentNode;
  }
  return null;
}

function placeGroupFlat(beforeEl) {
  const wrapper = document.createElement('div');
  wrapper.style.cssText = 'margin: 0 0 6px 0; text-align: right;';
  const g = buildGroup();
  g.id = GROUP_ID_FLAT;
  wrapper.appendChild(g);
  beforeEl.parentNode.insertBefore(wrapper, beforeEl);
  console.log('[CatWar Screenshot] кнопки размещены над блоком истории (вне прокрутки)');
}

function ensureButton() {
  if (document.getElementById(GROUP_ID) || document.getElementById(GROUP_ID_FLAT)) return;
  const historyTd = document.querySelector('td#history');
  const historyBlock = document.querySelector('#history_block');
  // Старая структура: h2 вне прокручиваемого блока.
  const h2 = historyTd ? historyTd.querySelector('h2') : null;
  if (h2 && !(historyBlock && historyBlock.contains(h2)) && !h2.querySelector('#' + GROUP_ID)) {
    h2.appendChild(buildGroup());
    console.log('[CatWar Screenshot] кнопки добавлены в h2 истории');
    return;
  }
  // Новая структура: надпись «История» вне прокручиваемого блока.
  const label = findHistoryLabel(historyBlock);
  if (label) {
    label.appendChild(buildGroup());
    console.log('[CatWar Screenshot] кнопки добавлены к надписи «История»:',
                label.tagName + (label.className ? '.' + String(label.className).split(/\s+/).join('.') : ''));
    return;
  }
  // Запасной вариант: сразу над блоком, вне прокручиваемой области.
  if (historyBlock && historyBlock.parentNode) {
    placeGroupFlat(historyBlock);
    return;
  }
  // Последний запасной вариант (старое поведение): внутри блока.
  if (historyBlock && !historyBlock.querySelector('#' + GROUP_ID_FLAT)) {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'margin: 0 0 6px 0; text-align: right;';
    const g = buildGroup();
    g.id = GROUP_ID_FLAT;
    wrapper.appendChild(g);
    historyBlock.insertBefore(wrapper, historyBlock.firstChild);
    console.log('[CatWar Screenshot] кнопки добавлены внутрь блока истории (fallback)');
  }
}

// ===== Наблюдение за появлением кнопки =====

let ensureDebounce = null;
function scheduleEnsure() {
  if (ensureDebounce) return;
  ensureDebounce = setTimeout(() => {
    ensureDebounce = null;
    if (!document.getElementById(GROUP_ID) && !document.getElementById(GROUP_ID_FLAT)) {
      ensureButton();
    }
  }, 150);
}

// Ждём появления блока истории, затем навешиваем узкий MutationObserver.
waitForElement('#history_block, td#history', function () {
  ensureButton();
  const observerTarget = document.querySelector('td#history') || document.getElementById('history_block') || document.body;
  const observer = new MutationObserver(scheduleEnsure);
  observer.observe(observerTarget, { childList: true, subtree: true });
});

})();
