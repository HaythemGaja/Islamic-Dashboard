// Ember perfecting-pass regression checks. Plain Node, no dependencies, no network.
// Run: node tests/ember-regressions.mjs   (from the repo root, i.e. this file's parent dir)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const newHtml = readFileSync(join(root, 'index.html'), 'utf8');
const oldHtml = readFileSync(join(root, 'Islamic Dashboard.html'), 'utf8').replace(/\r\n/g, '\n');

let passed = 0, failed = 0;
const failures = [];
function check(name, cond) {
  if (cond) { passed++; }
  else { failed++; failures.push(name); console.log(`FAIL: ${name}`); }
}
function eq(name, got, want) {
  check(`${name} (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`, got === want);
}
function near(name, got, want, tol) {
  check(`${name} (got ${got}, want ~${want} ±${tol})`, Math.abs(got - want) <= tol);
}

// ---------- Static checks: index.html ----------
check('no bare prayerKey reference', !/(?<![\w$])prayerKey(?![\w$])/.test(newHtml));
check('no serviceWorker.ready hang', !newHtml.includes('serviceWorker.ready'));
check('uses getRegistration', newHtml.includes('getRegistration'));
check('excel button wired', newHtml.includes("$('excel-btn')?.addEventListener('click',downloadExcel)"));
check('print button wired', newHtml.includes("$('print-btn')?.addEventListener('click',printSchedule)"));
check('print calls window.print', newHtml.includes('window.print()'));
check('print month label populated', (newHtml.match(/print-month-label/g) || []).length >= 2);
check('print loc label populated', (newHtml.match(/print-loc-label/g) || []).length >= 2);
check('XLSX guard present', newHtml.includes("typeof XLSX!=='undefined'"));
check('loading-blk CSS defined', /\.loading-blk\s*\{/.test(newHtml));
check('spin CSS defined', /\.spin\s*\{/.test(newHtml) && newHtml.includes('@keyframes spin'));
check('favicon link present', newHtml.includes('<link rel="icon"'));
check('midnight rollover present', newHtml.includes('prayerDateKey') && newHtml.includes('let NOW='));
check('no const NOW snapshot', !newHtml.includes('const NOW='));
check('calcEvents awaits hijri', newHtml.includes('if(!todayHijri.year) await fetchTodayHijri();'));
check('ticker escapes city', newHtml.includes('escHtml(S.city)'));
check('only one JSON.parse (inside safeParse)', (newHtml.match(/JSON\.parse/g) || []).length === 1);
check('GPS empty-option guard', newHtml.includes('options[i].value &&'));
check('scroll header wired', newHtml.includes('onScrollHeader') && newHtml.includes('sh-pill-name'));
check('qibla cleanup on tab leave', newHtml.includes('stopQiblaCamera(); stopQiblaCompass();'));
check('qibla restart on re-enter', newHtml.includes('switchQiblaMode(qiblaData.mode'));
check('polyline color not CSS var', !newHtml.includes("color:'var(--gold)'"));
check('camera late-stream guard', newHtml.includes("qiblaData.mode!=='camera'"));
check('aria labels added', newHtml.includes('aria-label="Delete favorite"') && newHtml.includes('aria-label="Close"') && newHtml.includes('aria-label="Detect my location"'));
check('fetch timeouts present', (newHtml.match(/ctrl\.abort\(\)/g) || []).length >= 2);

// Every $('id') reference must resolve to an id in the markup.
{
  const defs = new Set([...newHtml.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  const uses = new Set([...newHtml.matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)].map(m => m[1]));
  const missing = [...uses].filter(id => !defs.has(id));
  check(`all referenced ids exist (missing: ${missing.join(',') || 'none'})`, missing.length === 0);
}

// ---------- Static checks: legacy file ----------
check('legacy encodes API params', (oldHtml.match(/encodeURIComponent\(/g) || []).length >= 6);
check('legacy only one JSON.parse (inside safeParseJSON)', (oldHtml.match(/JSON\.parse/g) || []).length === 1);
check('legacy Notification guards', (oldHtml.match(/"Notification" in window/g) || []).length >= 2);
check('legacy notif keys use full date', (oldHtml.match(/localNow\.toDateString\(\)/g) || []).length >= 2);
check('legacy XLSX guard present', oldHtml.includes("typeof XLSX === 'undefined'"));
check('legacy geo text via textContent', oldHtml.includes('detSpan.textContent') && !oldHtml.includes('dailyLocEl.innerHTML'));

// ---------- Functional checks: run index.html script in a stub sandbox ----------
function makeEl() {
  const classes = new Set();
  return {
    value: '', textContent: '', innerHTML: '', checked: false, disabled: false,
    style: {}, dataset: {}, options: [], selectedIndex: 0,
    classList: {
      add(c) { classes.add(c); }, remove(c) { classes.delete(c); },
      toggle(c, f) { if (f) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    addEventListener() {}, appendChild() {}, setAttribute() {}, removeAttribute() {},
    focus() { this._focused = true; },
    querySelectorAll: () => [], querySelector: () => null
  };
}
const els = {};
const fakeTimers = [];
let domReadyFn = null;
let audioConstructions = 0;
class FakeAudioContext {
  constructor() { audioConstructions++; this.state = 'running'; }
  resume() {}
  createOscillator() { return { connect() {}, frequency: { value: 0 }, type: '', start() {}, stop() {} }; }
  createGain() { return { connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } }; }
}
const notifCalls = [];
class FakeNotification {
  constructor(title, opts) { notifCalls.push([title, opts]); }
}
FakeNotification.permission = 'granted';
const store = new Map();
const sandbox = {
  console, AbortController,
  document: {
    getElementById(id) { return els[id] || (els[id] = makeEl()); },
    createElement: () => makeEl(),
    body: makeEl(),
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener(ev, fn) { if (ev === 'DOMContentLoaded') domReadyFn = fn; },
    documentElement: {
      style: { setProperty() {}, removeProperty() {} },
      setAttribute() {}, getAttribute: () => 'dark'
    }
  },
  localStorage: {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  },
  navigator: { userAgent: 'ember-test' },
  Notification: FakeNotification,
  AudioContext: FakeAudioContext,
  fetch: async () => { throw new Error('offline in tests'); },
  setTimeout: (fn, ms) => { fakeTimers.push({ fn, ms }); return fakeTimers.length; },
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  alert: () => {},
  print: () => { sandbox.__printed = true; },
  focus: () => {},
  addEventListener() {},
  innerWidth: 1200, scrollY: 0
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

const mainJs = newHtml.match(/<script>\n(const \$.*?)\n<\/script>/s)[1];
const harness = `
;globalThis.__t = {
  fmtT, escHtml, safeParse, safeParseArray, hexToRgb, rgbStrToHex,
  calcQiblaBearing, calcDistance, getGreatCircle, destPoint,
  getAudioCtx, fireNotification, printSchedule, downloadExcel,
  loadStates, populateLoc, updateMonthYear, syncUI, startQiblaLocation,
  switchQiblaMode, handleMasterToggle, loadSettings, toggleTheme, fetchTodayHijri,
  schedulePrayerNotifications, renderTable, refreshAll, startCountdown, updateTicker, initColorCustomizer, firstTime,
  getQibla: () => qiblaData,
  getS: () => S,
  setDateVars: (d, m, y) => { CD = d; CM = m; CY = y; },
  setHijri: v => { todayHijri = v; },
  setS: p => Object.assign(S, p),
  setData: v => { currentPrayerData = v; },
  sharedCtx: () => sharedAudioCtx
};`;
let T = null;
try {
  vm.createContext(sandbox);
  vm.runInContext(mainJs + harness, sandbox, { timeout: 5000 });
  T = sandbox.__t;
} catch (e) {
  check(`sandbox load (${e.message})`, false);
}
check('sandbox loaded', !!T);

if (T) {
  // fmtT
  eq('fmtT AM', T.fmtT('05:30 (EET)'), '5:30 <span class="ampm">AM</span>');
  eq('fmtT PM', T.fmtT('17:05'), '5:05 <span class="ampm">PM</span>');
  eq('fmtT noon', T.fmtT('12:00'), '12:00 <span class="ampm">PM</span>');
  eq('fmtT midnight', T.fmtT('00:00'), '12:00 <span class="ampm">AM</span>');
  eq('fmtT empty', T.fmtT(''), '--:--');
  eq('fmtT null', T.fmtT(null), '--:--');

  // escHtml (must fail closed on markup)
  eq('escHtml escapes all five', T.escHtml(`a&b"c'd<e>`), 'a&amp;b&quot;c&#39;d&lt;e&gt;');
  check('escHtml neutralizes tag', !T.escHtml('<img src=x onerror=alert(1)>').includes('<img'));
  eq('escHtml null', T.escHtml(null), '');

  // safeParse / safeParseArray
  eq('safeParse bad json', JSON.stringify(T.safeParse('{bad', [])), '[]');
  eq('safeParse null json', JSON.stringify(T.safeParse('null', [])), '[]');
  eq('safeParse good json', T.safeParse('{"a":1}', null).a, 1);
  eq('safeParseArray filters junk', T.safeParseArray('[null,5,{"city":"X"}]').length, 1);
  eq('safeParseArray non-array', T.safeParseArray('{"a":1}').length, 0);
  eq('safeParseArray garbage', T.safeParseArray('not json').length, 0);

  // Color helpers
  eq('hexToRgb 6-digit', T.hexToRgb('#c9a84c'), '201,168,76');
  eq('hexToRgb 3-digit', T.hexToRgb('#fff'), '255,255,255');
  eq('rgbStrToHex', T.rgbStrToHex('rgba(201, 168, 76, 0.25)'), '#c9a84c');
  eq('rgbStrToHex fallback', T.rgbStrToHex('red'), 'red');

  // Qibla math vs independent Python spherical formulas:
  // NYC 58.48deg/10306km, London 118.99/4794, Lagos 63.33/4251, Jakarta 295.15/7920.
  near('bearing NYC', T.calcQiblaBearing(40.7128, -74.0060), 58.48, 0.15);
  near('bearing London', T.calcQiblaBearing(51.5074, -0.1278), 118.99, 0.15);
  near('bearing Lagos', T.calcQiblaBearing(6.5244, 3.3792), 63.33, 0.15);
  near('bearing Jakarta', T.calcQiblaBearing(-6.2088, 106.8456), 295.15, 0.15);
  near('distance NYC', T.calcDistance(40.7128, -74.0060, 21.4225, 39.8262), 10306, 3);
  near('distance London', T.calcDistance(51.5074, -0.1278, 21.4225, 39.8262), 4794, 3);
  eq('distance Makkah self', T.calcDistance(21.4225, 39.8262, 21.4225, 39.8262), 0);

  const gc = T.getGreatCircle(40.7128, -74.0060, 21.4225, 39.8262);
  eq('great circle points', gc.length, 101);
  near('great circle start lat', gc[0][0], 40.7128, 0.01);
  near('great circle end lat', gc[gc.length - 1][0], 21.4225, 0.01);
  near('great circle end lng', gc[gc.length - 1][1], 39.8262, 0.01);
  eq('great circle degenerate', T.getGreatCircle(21.4225, 39.8262, 21.4225, 39.8262).length, 1);
  const bNYC = T.calcQiblaBearing(40.7128, -74.0060), dNYC = T.calcDistance(40.7128, -74.0060, 21.4225, 39.8262);
  const dest = T.destPoint(40.7128, -74.0060, bNYC, dNYC);
  near('destPoint roundtrip lat', dest[0], 21.4225, 0.01);
  near('destPoint roundtrip lng', dest[1], 39.8262, 0.01);

  // Shared AudioContext (no per-alert context leak)
  const ac1 = T.getAudioCtx(), ac2 = T.getAudioCtx();
  check('audio ctx reused', ac1 !== null && ac1 === ac2 && audioConstructions === 1);
}

// fireNotification with popup enabled: regression for the prayerKey ReferenceError
// and for the serviceWorker.ready hang (sandbox navigator has no serviceWorker).
if (T) {
  T.setS({ usePopup: true, notifMuted: false, playAdhan: false });
  let threw = null;
  try { await T.fireNotification('Fajr', false); } catch (e) { threw = e; }
  check(`fireNotification completes (threw: ${threw && threw.message})`, threw === null);
  check('alarm modal shown', els['alarm-modal'] && els['alarm-modal'].classList.contains('show'));
  eq('modal prayer name', els['modal-prayer-name'] && els['modal-prayer-name'].textContent, 'Fajr');
  eq('system notification sent', notifCalls.length, 1);
  check('pc popup shown', els['notif-popup-overlay'] && els['notif-popup-overlay'].classList.contains('show'));
}

// printSchedule populates print labels, then prints.
if (T) {
  const g = id => sandbox.document.getElementById(id);
  g('month-select').value = '4';
  g('year-select').value = '2026';
  const ms = g('method-select');
  ms.options = [{ text: 'ISNA (N. America)' }];
  ms.selectedIndex = 0;
  T.setS({ city: 'Testville', country: 'Testland', calendarType: 'gregorian' });
  sandbox.__printed = false;
  T.printSchedule();
  eq('print month label', g('print-month-label').textContent, 'April 2026');
  eq('print loc label', g('print-loc-label').textContent, 'Testville, Testland');
  check('print loc label mentions method', g('print-method-label').textContent.includes('ISNA'));
  eq('window.print called', sandbox.__printed, true);
}

// downloadExcel builds a sheet from currentPrayerData, with XLSX stubbed.
if (T) {
  const alerts = [];
  sandbox.alert = m => alerts.push(m);
  let sheetRows = null, xlsxName = null;
  sandbox.XLSX = {
    utils: {
      json_to_sheet: rows => { sheetRows = rows; return {}; },
      book_new: () => ({}),
      book_append_sheet: () => {}
    },
    writeFile: (wb, name) => { xlsxName = name; }
  };
  T.setData([]);
  await T.downloadExcel();
  eq('excel empty-data alert', alerts.length, 1);
  T.setData([{
    date: { readable: '01 Jan 2026', gregorian: { weekday: { en: 'Thursday' } }, hijri: { day: '12', month: { en: 'Rajab' } } },
    timings: { Fajr: '05:00 (X)', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '17:30', Isha: '19:00' }
  }]);
  await T.downloadExcel();
  eq('excel sheet Fajr cleaned', sheetRows && sheetRows[0].Fajr, '05:00');
  eq('excel sheet Isha', sheetRows && sheetRows[0].Isha, '19:00');
  check(`excel filename (got ${xlsxName})`, typeof xlsxName === 'string' && xlsxName.startsWith('Prayer_Times_Testville_'));
}

// ---------- Second pass (G/L8+): static checks ----------
check('G8 canonical single localStorage.setItem (helper only)', (newHtml.match(/localStorage\.setItem/g) || []).length === 1);
check('G8 canonical single localStorage.getItem (helper only)', (newHtml.match(/localStorage\.getItem/g) || []).length === 1);
check('G1 year clamp on calendar switch', newHtml.includes("(yNum>=yearBase-5&&yNum<=yearBase+12)?pY:defaultYear"));
check('G2 syncUI restores method select', newHtml.includes("String(msel.options[i].value)===String(S.method)"));
check('G2 startup re-syncs after populateLoc', newHtml.includes("await populateLoc(S.country,S.state,S.city); syncUI();"));
check('G3 state fuzzy empty guard', newHtml.includes("sSel.options[i].value&&(sSel.options[i].value.includes(autoState)"));
check('G4 GPS exact pass before fuzzy pass', newHtml.indexOf("cSel.options[i].value === d.countryName") < newHtml.indexOf("d.countryName.includes(cSel.options[i].value)"));
check('G4 GPS timeout option', newHtml.includes("timeout: 12000 });"));
check('G5 populateLoc fuzzy fallback', newHtml.includes("country.includes(v)||v.includes(country)"));
check('G6 Leaflet missing guard', newHtml.includes("typeof L==='undefined'"));
check('G6 map timer mode guard', newHtml.includes("if(qiblaData.mode!=='map') return;"));
check('G7 geo success hidden-tab guard', newHtml.includes("classList.contains('hidden')) switchQiblaMode(defaultMode)"));
check('G10 country placeholder relabelled', newHtml.includes("options[0].textContent='Select country'") && newHtml.includes("options[0].textContent='Error'"));
check('G12 denied toggle persists direct', newHtml.includes("if(perm!=='granted'){ S.notifMuted=true; updateNotifStatusUI(); safeSetItem("));
check('G9 hijri fetch date zero-padded', newHtml.includes("String(CD).padStart(2,'0')"));
check('L9 legacy single localStorage.setItem (helper only)', (oldHtml.match(/localStorage\.setItem/g) || []).length === 1);
check('L9 legacy single localStorage.getItem (helper only)', (oldHtml.match(/localStorage\.getItem/g) || []).length === 1);
check('L8 legacy favorite fallback applies city', oldHtml.includes("value !== fav.city"));
check('L10 legacy time guards', (oldHtml.match(/isNaN\(hour\)/g) || []).length >= 2 && oldHtml.includes("function cleanTime(timeStr) { return timeStr ?"));
check('L12 legacy excel filename slug', oldHtml.includes("(city||'schedule').replace(/[^\\w-]+/g,'_')"));
check('L13 legacy close button aria-label', oldHtml.includes('aria-label="Close"'));
check('L14 legacy fetch timeouts', (oldHtml.match(/AbortController/g) || []).length >= 3 && (oldHtml.match(/ctrl\.abort\(\)/g) || []).length >= 3);

// Faithful <select> stub: value setter with no matching option yields '' (spec), innerHTML clears options.
function faithfulSelect() {
  const el = {
    options: [], selectedIndex: -1, textContent: '', checked: false, disabled: false,
    style: {}, dataset: {},
    classList: makeEl().classList,
    addEventListener() {},
    appendChild(o) { el.options.push(o); if (el.selectedIndex < 0) el.selectedIndex = 0; },
    setAttribute() {}, querySelectorAll: () => [], querySelector: () => null
  };
  let html = '';
  Object.defineProperty(el, 'innerHTML', {
    get() { return html; },
    set(v) { html = v; el.options = []; el.selectedIndex = -1; if (/<option value="">/.test(v)) { el.options = [{ value: '', textContent: '' }]; el.selectedIndex = 0; } },
    enumerable: true
  });
  Object.defineProperty(el, 'value', {
    get() { return el.selectedIndex >= 0 && el.options[el.selectedIndex] ? String(el.options[el.selectedIndex].value) : ''; },
    set(v) { el.selectedIndex = el.options.findIndex(o => String(o.value) === String(v)); },
    enumerable: true
  });
  return el;
}

// ---------- Second pass: G9 formatting guards, hijri padding, antipode ----------
if (T) {
  eq('G9 fmtT abc', T.fmtT('abc'), '--:--');
  eq('G9 fmtT hour 25', T.fmtT('25:00'), '--:--');
  eq('G9 fmtT minute 60', T.fmtT('12:60'), '--:--');
}
if (T) {
  const origFetchPad = sandbox.fetch;
  let hijriUrl = null;
  sandbox.fetch = async (u) => { hijriUrl = String(u); return { json: async () => ({ code: 200, data: { hijri: { day: 1, month: { number: 1 }, year: 1447 } } }) }; };
  T.setDateVars(5, 3, 2026);
  await T.fetchTodayHijri();
  sandbox.fetch = origFetchPad;
  check(`G9 hijri fetch zero-padded date (got ${hijriUrl})`, !!hijriUrl && hijriUrl.includes('date=05-04-2026'));
  T.setHijri({ day: null, month: null, year: null });
  const nowD = new Date(); T.setDateVars(nowD.getDate(), nowD.getMonth(), nowD.getFullYear());
}
if (T) {
  const anti = T.getGreatCircle(21.4225, 39.8262, -21.4225, -140.1738);
  eq('G11 antipode point count', anti.length, 2);
  eq('G11 antipode first point', JSON.stringify(anti[0]), JSON.stringify([21.4225, 39.8262]));
  eq('G11 antipode last point', JSON.stringify(anti[anti.length - 1]), JSON.stringify([-21.4225, -140.1738]));
}

// ---------- Second pass: G1 blank year, G2 method restore ----------
if (T) {
  T.setHijri({ day: null, month: null, year: null });
  const monthEl = faithfulSelect(); monthEl.appendChild({ value: '4', textContent: 'April' }); els['month-select'] = monthEl;
  const yearEl = faithfulSelect(); yearEl.appendChild({ value: '2026', textContent: '2026' }); els['year-select'] = yearEl;
  T.setS({ calendarType: 'hijri' });
  T.updateMonthYear();
  check(`G1 year not blank after gregorian->hijri (got '${yearEl.value}')`, yearEl.value !== '' && yearEl.options.some(o => String(o.value) === yearEl.value));
  T.setS({ calendarType: 'gregorian' });
  T.updateMonthYear();
  eq('G1 year resets to current gregorian year', yearEl.value, String(new Date().getFullYear()));
}
if (T) {
  const methodEl2 = makeEl(); methodEl2.options = [{ value: '2', text: 'ISNA (N. America)' }, { value: '3', text: 'Muslim World League' }]; methodEl2.selectedIndex = 0; methodEl2.value = '2'; els['method-select'] = methodEl2;
  const calEl2 = makeEl(); calEl2.options = [{ value: 'gregorian', text: 'Gregorian' }, { value: 'hijri', text: 'Hijri' }]; calEl2.selectedIndex = 0; calEl2.value = 'gregorian'; els['calendar-type-select'] = calEl2;
  T.setS({ method: '3', calendarType: 'hijri', city: 'Testville', country: 'Testland', theme: 'dark', notifMuted: false, customColors: { dark: {}, light: {} } });
  T.syncUI();
  eq('G2 syncUI restores method select', methodEl2.selectedIndex, 1);
  eq('G2 syncUI restores calendar select', calEl2.selectedIndex, 1);
  check('G2 syncUI footer uses saved method', els['method-footer'].textContent.includes('Muslim World League'));
}

// ---------- Second pass: G3 state fuzzy, G5 populateLoc fuzzy ----------
const statesCitiesFetch = async (url) => {
  const u = String(url);
  if (u.includes('/countries/states')) return { json: async () => ({ error: false, data: { states: [{ name: 'Texas' }, { name: 'New York' }] } }) };
  if (u.includes('/countries/state/cities')) return { json: async () => ({ error: false, data: ['Houston', 'Austin'] }) };
  throw new Error('offline in tests');
};
if (T) {
  const countryEl3 = makeEl(); countryEl3.value = 'United States'; els['country-select'] = countryEl3;
  const stateEl = faithfulSelect(); els['state-select'] = stateEl;
  sandbox.fetch = statesCitiesFetch;
  await T.loadStates('Tex', 'Houston', true);
  eq('G3 fuzzy state selectedIndex', stateEl.selectedIndex, 1);
  eq('G3 fuzzy state value', stateEl.options[stateEl.selectedIndex] && stateEl.options[stateEl.selectedIndex].value, 'Texas');
  eq('G3 city applied after fuzzy state', els['city-input'].value, 'Houston');
}
if (T) {
  const countryEl5 = faithfulSelect();
  countryEl5.appendChild({ value: '', textContent: 'Select' });
  countryEl5.appendChild({ value: 'Canada', textContent: 'Canada' });
  countryEl5.appendChild({ value: 'United States', textContent: 'United States' });
  els['country-select'] = countryEl5;
  await T.populateLoc('United States of America', null, 'Austin');
  eq('G5 populateLoc fuzzy country', countryEl5.value, 'United States');
  eq('G5 populateLoc city', els['city-input'].value, 'Austin');
}

// ---------- Second pass: G8 storage throws, G12 denied-toggle side effects ----------
if (T) {
  const origSet = sandbox.localStorage.setItem;
  sandbox.localStorage.setItem = () => { throw new Error('quota'); };
  let threw8 = null; try { T.toggleTheme(); } catch (e) { threw8 = e; }
  sandbox.localStorage.setItem = origSet;
  check(`G8 toggleTheme survives setItem throw (${threw8 && threw8.message})`, threw8 === null);
  eq('G8 toggleTheme applied theme', T.getS().theme, 'light');
  const origGet = sandbox.localStorage.getItem;
  sandbox.localStorage.getItem = () => { throw new Error('blocked'); };
  let res8 = 'unset', threw8b = null; try { res8 = T.loadSettings(); } catch (e) { threw8b = e; }
  sandbox.localStorage.getItem = origGet;
  check('G8 loadSettings survives getItem throw', threw8b === null && res8 === false);
}
if (T) {
  const prevPerm = sandbox.Notification.permission;
  sandbox.Notification.permission = 'default';
  sandbox.Notification.requestPermission = (cb) => { if (cb) cb('denied'); };
  T.setS({ notifMuted: false, city: 'OriginalCity', country: 'United States' });
  els['city-input'].value = 'ChangedCity';
  let threw12 = null; try { await T.handleMasterToggle(true); } catch (e) { threw12 = e; }
  sandbox.Notification.permission = prevPerm;
  delete sandbox.Notification.requestPermission;
  check(`G12 denied toggle completes (${threw12 && threw12.message})`, threw12 === null);
  eq('G12 denied toggle keeps saved city', T.getS().city, 'OriginalCity');
  eq('G12 denied toggle mutes', T.getS().notifMuted, true);
}

// ---------- Second pass: G6/G7 Qibla map timer + hidden-tab geo ----------
if (T) {
  const Q = T.getQibla();
  const resetQ = (mode) => Object.assign(Q, { userLat: 40.7128, userLng: -74.006, bearing: 58.48, mode, map: null, videoStream: null, animFrame: null, orientHandler: null, orientAbsHandler: null, mapMoveHandler: null });
  sandbox.L = { map() { throw new Error('L.map called'); }, tileLayer() {}, divIcon() {}, marker() {}, polyline() {} };
  resetQ('map');
  T.switchQiblaMode('map');
  const timer1 = fakeTimers[fakeTimers.length - 1] && fakeTimers[fakeTimers.length - 1].fn;
  resetQ('compass');
  let threw6 = null; try { timer1(); } catch (e) { threw6 = e; }
  check(`G6 map-init timer respects mode switch (${threw6 && threw6.message})`, threw6 === null);
  delete sandbox.L;
  resetQ('map');
  T.switchQiblaMode('map');
  const timer2 = fakeTimers[fakeTimers.length - 1] && fakeTimers[fakeTimers.length - 1].fn;
  let threw6b = null; try { timer2(); } catch (e) { threw6b = e; }
  check(`G6 map-init survives missing Leaflet (${threw6b && threw6b.message})`, threw6b === null);
  eq('G6 missing Leaflet shows error', els['qibla-error-msg'] && els['qibla-error-msg'].textContent, 'Map library failed to load.');
  const tabQ = sandbox.document.getElementById('tab-qibla');
  tabQ.classList.add('hidden');
  sandbox.navigator.geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: 40.7128, longitude: -74.006 } }) };
  resetQ('compass'); Q.bearing = null;
  T.startQiblaLocation();
  check('G7 geo while hidden sets bearing', Math.abs((Q.bearing || 0) - 58.48) <= 0.15);
  eq('G7 geo while hidden stores default mode', Q.mode, 'map');
  check('G7 geo while hidden does not start map', els['qibla-map-wrap'].classList.contains('hidden'));
  tabQ.classList.remove('hidden');
  resetQ('compass'); Q.bearing = null;
  T.startQiblaLocation();
  check('G7 geo while visible starts map', !els['qibla-map-wrap'].classList.contains('hidden'));
}

// ---------- Second pass: G4 GPS handler via real DOMContentLoaded wiring ----------
if (T && domReadyFn) {
  store.clear();
  const countryElG = faithfulSelect(); els['country-select'] = countryElG;
  const methodElG = makeEl(); methodElG.options = [{ value: '2', text: 'ISNA (N. America)' }, { value: '3', text: 'Muslim World League' }]; methodElG.selectedIndex = 0; methodElG.value = '2'; els['method-select'] = methodElG;
  els['btn-gps'] = makeEl(); let gpsHandler = null; els['btn-gps'].addEventListener = (ev, fn) => { gpsHandler = fn; };
  sandbox.fetch = async (url) => {
    const u = String(url);
    if (u.includes('bigdatacloud')) return { json: async () => ({ city: 'Lagos', countryName: 'Nigeria' }) };
    if (u.includes('/v1/timingsByCity/')) return { json: async () => ({ code: 200, data: { timings: { Fajr: '05:00 (WAT)', Sunrise: '06:30 (WAT)', Dhuhr: '12:00 (WAT)', Asr: '15:00 (WAT)', Maghrib: '17:30 (WAT)', Isha: '19:00 (WAT)' }, date: { readable: 'Tue, Dec 15, 2026', hijri: { day: '6', month: { en: 'Rajab' }, year: '1448' } }, meta: { timezone: 'Africa/Lagos' } } }) };
    if (u.includes('/v1/gToH')) return { json: async () => ({ code: 200, data: { hijri: { day: 6, month: { number: 7 }, year: 1448 } } }) };
    if (u.includes('/v1/hToG')) return { json: async () => ({ code: 200, data: { gregorian: { date: '01-01-2027' } } }) };
    if (u.includes('alendarByCity')) return { json: async () => ({ code: 200, data: [] }) };
    if (u.includes('/countries/states')) return { json: async () => ({ error: false, data: { states: [{ name: 'Lagos' }] } }) };
    if (u.includes('/countries')) return { json: async () => ({ data: [{ country: 'Niger' }, { country: 'Nigeria' }] }) };
    throw new Error('offline in tests');
  };
  await domReadyFn();
  check('G4 GPS handler registered', typeof gpsHandler === 'function');
  const gpsAlerts = []; sandbox.alert = (m) => gpsAlerts.push(m);
  let geoOpts = null;
  sandbox.navigator.geolocation = { getCurrentPosition: (ok, err, opts) => { geoOpts = opts; ok({ coords: { latitude: 6.5244, longitude: 3.3792 } }); } };
  await gpsHandler({ currentTarget: els['btn-gps'] });
  for (let i = 0; i < 25; i++) await new Promise(r => setTimeout(r, 0));
  eq('G4 GPS exact country beats prefix', countryElG.options[countryElG.selectedIndex] && countryElG.options[countryElG.selectedIndex].value, 'Nigeria');
  check('G4 GPS geolocation timeout set', !!geoOpts && geoOpts.timeout === 12000);
  check('G4 GPS success alert', gpsAlerts.includes('Location detected: Lagos'));
  gpsAlerts.length = 0;
  sandbox.navigator.geolocation = { getCurrentPosition: (ok, err) => err({ code: 1 }) };
  await gpsHandler({ currentTarget: els['btn-gps'] });
  check('G4 GPS failure alert', gpsAlerts.includes('Location detection failed.'));
}

// ---------- Third pass (H): targeted buildability/README/security/prayer checks ----------
check('H1 schedule uses prayer-wall pseudoNow', newHtml.includes('const pseudoNow=') && newHtml.includes('local-pseudoNow'));
check('H2 hijri fallback uses Intl umalqura', newHtml.includes('islamic-umalqura'));
check('H3 canonical renderTable escapes API strings', newHtml.includes('escHtml(dm)') && newHtml.includes('escHtml(wk)') && newHtml.includes('escHtml(ds)') && newHtml.includes('escHtml(e.gregStr)'));
check('H3 legacy escapes API strings', oldHtml.includes('function escHtml') && oldHtml.includes('escHtml(weekday)') && oldHtml.includes('escHtml(e.gregorian)'));
check('H3 legacy minute guards and numeric rebuild', (oldHtml.match(/minute > 59/g) || []).length >= 2 && (oldHtml.match(/String\(minute\)\.padStart\(2, '0'\)/g) || []).length === 2);
check('H4 canonical SRI on pinned CDN assets', newHtml.includes('sha384-QCIdq2UMVEoSRhR3ZWZwdz2') && newHtml.includes('sha384-sHL9NAb7lN7rfvG5lfHpm643X') && newHtml.includes('sha384-NElt3Op+9NBMCYaef5HxeJmU4X') && (newHtml.match(/integrity="sha384-/g) || []).length === 2 && newHtml.includes("s.integrity='sha384-QCIdq2UMVEoSRhR3ZWZwdz2"));
check('H4 legacy SRI on SheetJS', oldHtml.includes('sha384-QCIdq2UMVEoSRhR3ZWZwdz2'));
check('H5 version footer populated', newHtml.includes('vd.textContent=APP_VERSION') && newHtml.includes('ad.textContent=APP_DATE'));
let readme = ''; try { readme = readFileSync(join(root, 'README.md'), 'utf8'); } catch (e) {}
check('H6 README exists and names canonical file', readme.includes('index.html'));
check('H6 README serve and test instructions', readme.includes('python3 -m http.server') && readme.includes('node tests/ember-regressions.mjs'));
check('H6 README names legacy file', readme.includes('Islamic Dashboard.html'));

if (T) {
  // H1: a prayer 90 minutes ahead on the Tokyo wall clock must be scheduled
  // ~90 minutes out regardless of the browser timezone (pre-fix it was off
  // by the browser-vs-city offset, ~14h in the probe on this machine).
  const tParts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false }).formatToParts(new Date());
  const tg = t => parseInt(tParts.find(p => p.type === t).value);
  const tPseudo = new Date(tg('year'), tg('month') - 1, tg('day'), tg('hour'), tg('minute') + 90, 0, 0);
  const tHhmm = `${String(tPseudo.getHours()).padStart(2, '0')}:${String(tPseudo.getMinutes()).padStart(2, '0')}`;
  const tTimings = { Fajr: tHhmm, Dhuhr: tHhmm, Asr: tHhmm, Maghrib: tHhmm, Isha: tHhmm };
  const tStart = fakeTimers.length;
  T.schedulePrayerNotifications(tTimings, 'Asia/Tokyo');
  const tGot = fakeTimers[tStart] && fakeTimers[tStart].ms;
  const tWant = 90 * 60000 - tg('second') * 1000;
  check(`H1 cross-tz schedule ~90min (got ${tGot}, want ~${tWant})`, typeof tGot === 'number' && Math.abs(tGot - tWant) < 120000);
}
if (T) {
  // H2: without API hijri data, the Hijri defaults must be the real
  // Umm al-Qura month/year (known vectors: 2026-02-18 = 1 Ramadan 1447;
  // 2026-12-15 = 6 Rajab 1448). The old formula gave month 2 and 1.
  T.setHijri({ day: null, month: null, year: null });
  T.setS({ calendarType: 'hijri' });
  const mkSel = id => { const e = faithfulSelect(); els[id] = e; return e; };
  let mEl = mkSel('month-select'), yEl = mkSel('year-select');
  T.setDateVars(18, 1, 2026);
  T.updateMonthYear();
  eq('H2 hijri default month 2026-02-18', mEl.value, '9');
  eq('H2 hijri default year 2026-02-18', yEl.value, '1447');
  mEl = mkSel('month-select'); yEl = mkSel('year-select');
  T.setDateVars(15, 11, 2026);
  T.updateMonthYear();
  eq('H2 hijri default month 2026-12-15', mEl.value, '7');
  eq('H2 hijri default year 2026-12-15', yEl.value, '1448');
  const nowD3 = new Date(); T.setDateVars(nowD3.getDate(), nowD3.getMonth(), nowD3.getFullYear());
}
if (T) {
  // H3: API-supplied date strings must not reach innerHTML raw.
  const origCE = sandbox.document.createElement; const trs = [];
  sandbox.document.createElement = (tag) => { const e = origCE(tag); if (tag === 'tr') trs.push(e); return e; };
  T.setDateVars(15, 11, 2026); T.setHijri({ day: 6, month: 7, year: 1448 }); T.setS({ calendarType: 'gregorian' });
  T.renderTable([{ date: { readable: '<img src=x onerror=alert(1)>', gregorian: { weekday: { en: '<b>Friday</b>' }, date: '15-12-2026' }, hijri: { day: '6', month: { en: '<svg onload=alert(2)>' }, year: '1448' } }, timings: { Fajr: '05:00', Sunrise: '06:00', Dhuhr: '12:00', Asr: '15:00', Maghrib: '17:30', Isha: '19:00' } }], 'gregorian');
  sandbox.document.createElement = origCE;
  const rowHtml3 = trs.map(t => t.innerHTML).join('');
  check('H3 renderTable escapes readable', !rowHtml3.includes('<img') && rowHtml3.includes('&lt;img'));
  check('H3 renderTable escapes weekday and hijri month', !rowHtml3.includes('<b>') && !rowHtml3.includes('<svg') && rowHtml3.includes('&lt;b&gt;'));
}
if (T) {
  eq('H5 version displayed', els['app-version-display'] && els['app-version-display'].textContent, '1.5.2');
  eq('H5 date displayed', els['app-date-display'] && els['app-date-display'].textContent, '2026-04-13');
}

// ---------- Fourth pass (K/M): performance + accessibility checks ----------
check('K1 canonical label for associations', ['month-select','year-select','start-day-select','end-day-select','monthly-favorites-select','favorites-select','country-select','state-select','city-input','method-select','calendar-type-select'].every(id => newHtml.includes(`for="${id}"`)));
check('K1 color swatches all named', (newHtml.match(/class="color-swatch"[^>]*aria-label=/g) || []).length === 10);
check('K1 top favorites select named', newHtml.includes('aria-label="Favorites"'));
check('K2 toggles and fav-mini have focus-visible styles', newHtml.includes('.tog input:focus-visible + .tok') && newHtml.includes('.nmc-toggle-wrap input:focus-visible + .nmc-track') && newHtml.includes('.fav-mini:focus-visible'));
check('K3 reduced-motion disables infinite animations', newHtml.includes('.ticker-track,.alarm-icon,.npc-mosque,.qibla-auto-dot') && newHtml.includes('.qibla-ar-dir-arrow.visible,.qibla-ar-kaaba-fixed.aligned,.btn-gps.locating'));
check('K4 SheetJS lazy loader with SRI', !newHtml.includes('<script src="https://cdn.sheetjs') && newHtml.includes('function ensureXLSX()') && newHtml.includes("s.integrity='sha384-QCIdq2UMVEoSRhR3ZWZwdz2") && newHtml.includes('async function downloadExcel(){'));
check('K5 Leaflet deferred and gstatic preconnect', /leaflet\.min\.js[^>]*defer/.test(newHtml) && newHtml.includes('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'));
check('K6 refreshAll fetches in parallel', newHtml.includes('await Promise.all([fetchDaily(),fetchMonthly()]);') && !newHtml.includes('await fetchDaily(); await fetchMonthly();'));
check('K7 tick avoids per-second formatter and ticker rebuilds', newHtml.includes('function tzFormatter(tz)') && !newHtml.includes("new Intl.DateTimeFormat('en-US',opts)") && newHtml.includes('id="ticker-countdown"') && newHtml.includes('clkLabel!==lastClockLabel'));
check('K8 color change persists directly without saveSettings', !newHtml.includes("addEventListener('change',saveSettings)") && newHtml.includes("addEventListener('change',()=>{ safeSetItem('islamic_dashboard_settings'") && newHtml.includes("S.customColors[S.theme]={}; safeSetItem("));
check('K9 modals are labelled dialogs focused on open', newHtml.includes('role="dialog" aria-modal="true" aria-labelledby="modal-prayer-name"') && newHtml.includes('aria-label="Confirm location"') && newHtml.includes('if(db&&db.focus)db.focus()') && newHtml.includes('if(eb&&eb.focus)eb.focus()'));
check('K10 nav aria-current synced', (newHtml.match(/aria-current="page"/g) || []).length >= 1 && newHtml.includes("btn.setAttribute('aria-current','page')"));
check('K11 dark nav-dim meets AA on dark bg', /:root \{[^}]*--nav-dim: #94a3b8/.test(newHtml));
check('K7 compass and AR status writes guarded', newHtml.includes("cmpStatus!=='aligned'") && newHtml.includes("cmpStatus!=='rotate'") && newHtml.includes('arNext !== arState'));
check('M1 legacy label for associations', ['country-select','state-select','city-input','calendar-type-select','method-select','month-select','year-select','start-day-select','end-day-select'].every(id => oldHtml.includes(`for="${id}"`)));
check('M1 legacy favorites select named', oldHtml.includes('aria-label="Favorite city"'));
check('M2 legacy icon buttons named and synced', oldHtml.includes('aria-label="Save favorite"') && oldHtml.includes('aria-label="Delete favorite"') && oldHtml.includes('aria-label="Enable notifications"') && (oldHtml.match(/btn\.setAttribute\('aria-label'/g) || []).length >= 4);
check('M3 legacy reduced-motion block', oldHtml.includes('@media (prefers-reduced-motion: reduce)') && oldHtml.includes('.animate-bounce-slight, .animate-pulse, .animate-spin'));
check('M4 legacy SheetJS deferred and font preconnects', /xlsx-0\.20\.1[^>]*defer/.test(oldHtml) && oldHtml.includes('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>') && oldHtml.includes('<link rel="preconnect" href="https://fonts.googleapis.com">'));
check('M5 legacy tick formatter hoisted, manual clock text', oldHtml.includes('const dayFormatter = new Intl.DateTimeFormat') && !oldHtml.includes("new Intl.DateTimeFormat('en-US', options)") && !oldHtml.includes('toLocaleTimeString') && oldHtml.includes('lh%12||12'));
check('M6 legacy modal dialog semantics and focus', oldHtml.includes('role="dialog" aria-modal="true" aria-labelledby="modal-prayer-name"') && oldHtml.includes('dismissBtn.focus()'));

// K6: daily and monthly fetches must be in flight together (deferred stubs).
if (T) {
  const calls = [];
  let resolveDaily = null, resolveMonthly = null;
  sandbox.fetch = (u) => { const s = String(u); calls.push(s);
    if (s.includes('timingsByCity')) return new Promise(r => { resolveDaily = () => r({ json: async () => ({ code: 200, data: { timings: { Fajr: '05:00', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '17:30', Isha: '19:00' }, date: { readable: 'x', hijri: { day: '6', month: { en: 'Rajab' }, year: '1448' } }, meta: { timezone: 'Africa/Lagos' } } }) }); });
    if (s.includes('alendarByCity')) return new Promise(r => { resolveMonthly = () => r({ json: async () => ({ code: 200, data: [] }) }); });
    return Promise.reject(new Error('off'));
  };
  T.setS({ city: 'Lagos', country: 'Nigeria', state: '', method: '2', calendarType: 'gregorian', theme: 'dark' });
  const pending = T.refreshAll();
  for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r, 0));
  check('K6 daily+monthly fetches overlap', calls.some(u => u.includes('timingsByCity')) && calls.some(u => u.includes('alendarByCity')));
  if (resolveDaily) resolveDaily();
  if (resolveMonthly) resolveMonthly();
  await pending;
}
// K8: a color-swatch change persists directly — no fetches, no saved-city capture.
if (T) {
  const sw = makeEl(); sw.dataset = { var: '--gold' }; sw.value = '#aabbcc'; const handlers = {};
  sw.addEventListener = (ev, fn) => { handlers[ev] = fn; };
  const origQSA = sandbox.document.querySelectorAll;
  sandbox.document.querySelectorAll = (sel) => sel === 'input.color-swatch' ? [sw] : [];
  let fetchCount = 0; const origFetch = sandbox.fetch;
  sandbox.fetch = async (...a) => { fetchCount++; return origFetch(...a); };
  store.delete('islamic_dashboard_settings');
  T.setS({ city: 'KeepCity', country: 'KeepLand', theme: 'dark', customColors: { dark: { '--gold': '#111111' }, light: {} } });
  T.initColorCustomizer();
  if (handlers['input']) handlers['input']({ target: sw });
  if (handlers['change']) handlers['change']({ target: sw });
  for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r, 0));
  sandbox.fetch = origFetch; sandbox.document.querySelectorAll = origQSA;
  const savedK8 = JSON.parse(store.get('islamic_dashboard_settings') || '{}');
  eq('K8 color change persists color', savedK8.customColors && savedK8.customColors.dark && savedK8.customColors.dark['--gold'], '#aabbcc');
  eq('K8 color change triggers no fetches', fetchCount, 0);
  eq('K8 color change keeps in-memory city', T.getS().city, 'KeepCity');
}
// K7: one tz formatter construction across ticks/schedules; ticker span update path.
if (T) {
  const RealDTF = Intl.DateTimeFormat; let constructions = 0;
  class CountingDTF { constructor(...a) { constructions++; this._f = new RealDTF(...a); } formatToParts(d) { return this._f.formatToParts(d); } }
  const savedIntl = sandbox.Intl;
  sandbox.Intl = { DateTimeFormat: CountingDTF };
  const timingsK7 = { Fajr: '05:00', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '17:30', Isha: '19:00' };
  T.startCountdown(timingsK7, 'Asia/Tokyo');
  T.startCountdown(timingsK7, 'Asia/Tokyo');
  T.schedulePrayerNotifications(timingsK7, 'Asia/Tokyo');
  sandbox.Intl = savedIntl;
  eq('K7 tz formatter constructed once across ticks+schedules', constructions, 1);
  check('K7 ticker rebuild contains countdown span', String(els['ticker-track'].innerHTML).includes('ticker-countdown'));
  T.updateTicker();
  check('K7 ticker span-targeted update', String(els['ticker-countdown'].textContent).includes('Next:'));
}
// K9: opening either modal moves focus into it.
if (T) {
  T.setS({ usePopup: true, notifMuted: false, playAdhan: false });
  els['dismiss-alarm-btn']._focused = false;
  await T.fireNotification('Fajr', false);
  check('K9 alarm modal focuses dismiss button', els['dismiss-alarm-btn']._focused === true);
  sandbox.fetch = async () => { throw new Error('off'); };
  els['btn-deny-loc']._focused = false;
  await T.firstTime();
  check('K9 location modal focuses Edit button', els['btn-deny-loc']._focused === true);
}
// K4: Excel export alerts (does not crash) when SheetJS cannot load.
if (T) {
  const alertsK4 = []; sandbox.alert = m => alertsK4.push(m);
  delete sandbox.XLSX;
  T.setData([{ date: { readable: 'x' }, timings: { Fajr: '05:00' } }]);
  await T.downloadExcel();
  check('K4 Excel export alerts when library unavailable', alertsK4.includes('Excel library failed to load. Check your connection.'));
}

console.log(`\nember-regressions: ${passed} passed, ${failed} failed (${passed + failed} checks)`);
if (failures.length) console.log('failures:\n - ' + failures.join('\n - '));
process.exit(failed ? 1 : 0);

