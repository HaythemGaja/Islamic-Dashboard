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
check('XLSX guard present', newHtml.includes("typeof XLSX==='undefined'"));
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
    addEventListener() {}, appendChild() {}, setAttribute() {},
    querySelectorAll: () => [], querySelector: () => null
  };
}
const els = {};
const fakeTimers = [];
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
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener() {},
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
  T.downloadExcel();
  eq('excel empty-data alert', alerts.length, 1);
  T.setData([{
    date: { readable: '01 Jan 2026', gregorian: { weekday: { en: 'Thursday' } }, hijri: { day: '12', month: { en: 'Rajab' } } },
    timings: { Fajr: '05:00 (X)', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '17:30', Isha: '19:00' }
  }]);
  T.downloadExcel();
  eq('excel sheet Fajr cleaned', sheetRows && sheetRows[0].Fajr, '05:00');
  eq('excel sheet Isha', sheetRows && sheetRows[0].Isha, '19:00');
  check(`excel filename (got ${xlsxName})`, typeof xlsxName === 'string' && xlsxName.startsWith('Prayer_Times_Testville_'));
}

console.log(`\nember-regressions: ${passed} passed, ${failed} failed (${passed + failed} checks)`);
if (failures.length) console.log('failures:\n - ' + failures.join('\n - '));
process.exit(failed ? 1 : 0);

