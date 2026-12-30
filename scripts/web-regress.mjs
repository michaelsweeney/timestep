// Regression checks for the web build: each case is a bug a person would
// notice, driven in a real Chromium against app/dist-web. Unlike web-smoke it
// needs no EnergyPlus outputs; it writes its own small .sql.
//
// Prereqs: `yarn build-web` and a Chromium/Chrome (or CHROME=/path/to/one).
// Run: `yarn check-web`, or `yarn check-web legend` for cases matching a word.

import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require_ = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require_('playwright-core');
const WEB_DIR = path.join(ROOT, 'app', 'dist-web');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'timestep-regress-'));

const COIL = 'AIRLOOP DATACENTER BASEMENT COOLING COIL';
const COOLING = 'Cooling:Electricity';
const HEATING = 'Heating:Electricity';
const ZERO = 'Zero:Electricity';

// A year of hourly data with two sizing days in front, as EnergyPlus writes it.
async function writeFixture(file) {
  const SQL = await require_('sql.js')();
  const db = new SQL.Database();
  db.run(`
    CREATE TABLE ReportDataDictionary(ReportDataDictionaryIndex INTEGER PRIMARY KEY, IsMeter INTEGER, Type TEXT, IndexGroup TEXT, TimestepType TEXT, KeyValue TEXT, Name TEXT, ReportingFrequency TEXT, ScheduleName TEXT, Units TEXT);
    CREATE TABLE Time(TimeIndex INTEGER PRIMARY KEY, Year INTEGER, Month INTEGER, Day INTEGER, Hour INTEGER, Minute INTEGER, Dst INTEGER, Interval INTEGER, IntervalType INTEGER, SimulationDays INTEGER, DayType TEXT, EnvironmentPeriodIndex INTEGER, WarmupFlag INTEGER);
    CREATE TABLE ReportData(ReportDataIndex INTEGER PRIMARY KEY, TimeIndex INTEGER, ReportDataDictionaryIndex INTEGER, Value REAL);
    CREATE TABLE Simulations(SimulationIndex INTEGER PRIMARY KEY, EnergyPlusVersion TEXT, TimeStamp TEXT, NumTimestepsPerHour INTEGER, Completed INTEGER, CompletedSuccessfully INTEGER);
    INSERT INTO Simulations VALUES(1,'EnergyPlus, Version 24.2.0-test, YMD=2026.01.01 12:00','YMD=2026.01.01 12:00',6,1,1);
    INSERT INTO ReportDataDictionary VALUES
      (1,1,'Sum','Facility','Zone',NULL,'${COOLING}','Hourly','','J'),
      (2,1,'Sum','Facility','Zone',NULL,'${HEATING}','Hourly','','J'),
      (3,1,'Sum','Facility','Zone',NULL,'${ZERO}','Hourly','','J'),
      (4,0,'Avg','System','HVAC','${COIL}','Cooling Coil Total Cooling Rate','Hourly','','W'),
      (5,1,'Sum','Facility','Zone',NULL,'${COOLING}','Daily','','J');`);
  const values = {
    1: (doy, h) => 1e9 * (0.2 + 0.8 * Math.sin((doy / 365) * Math.PI) ** 2) * (h > 6 && h < 20 ? 1 : 0.3),
    2: (doy, h) => 6e8 * Math.cos((doy / 365) * Math.PI) ** 2 * (h < 9 ? 1 : 0.5),
    3: () => 0,
    4: (doy, h) => 5e4 * Math.sin((doy / 365) * Math.PI) * (h > 6 && h < 20 ? 1 : 0)
  };
  const time = db.prepare('INSERT INTO Time VALUES(?,?,?,?,?,0,0,?,?,?,?,?,0)');
  const data = db.prepare('INSERT INTO ReportData(TimeIndex, ReportDataDictionaryIndex, Value) VALUES(?,?,?)');
  let t = 0;
  const day = (year, date, type, env, sim) => {
    const doy = Math.round((date - new Date(2017, 0, 1)) / 864e5);
    const md = [date.getMonth() + 1, date.getDate()];
    for (let h = 1; h <= 24; h++) {
      time.run([++t, year, ...md, h, 60, 1, sim, type, env]);
      for (const id of [1, 2, 3, 4]) data.run([t, id, values[id](doy, h)]);
    }
    time.run([++t, year, ...md, 24, 1440, 2, sim, type, env]);
    data.run([t, 5, 24 * values[1](doy, 12)]);
  };
  db.run('BEGIN');
  day(0, new Date(2017, 0, 21), 'WinterDesignDay', 1, 1);
  day(0, new Date(2017, 7, 21), 'SummerDesignDay', 2, 1);
  for (let i = 0; i < 365; i++) day(2017, new Date(2017, 0, 1 + i), 'Monday', 3, i + 1);
  db.run('COMMIT');
  fs.writeFileSync(file, Buffer.from(db.export()));
}

function findChrome() {
  const hit = [
    process.env.CHROME,
    '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser', '/usr/bin/chromium',
    chromium.executablePath()
  ].find(p => p && fs.existsSync(p));
  if (!hit) throw new Error('no Chromium/Chrome found; set CHROME');
  return hit;
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const serve = () =>
  new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]);
      const file = path.join(WEB_DIR, rel === '/' ? 'index.html' : rel);
      if (!file.startsWith(WEB_DIR) || !fs.existsSync(file)) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

const assert = (ok, message) => { if (!ok) throw new Error(message); };

// What a person does, in terms the cases can read.
const driver = page => {
  const d = {
    page,
    tab: name => page.getByRole('tab', { name, exact: true }).click(),
    chart: type => page.locator('select[title="Chart type"]').first().selectOption(type),
    interval: name => page.locator('select[title="Interval"]').first().selectOption(name),
    units: name => page.getByRole('button', { name, exact: true }).click(),
    pick: async (name, nth = 0) => {
      const input = page.locator('[role=combobox] input:visible').nth(nth);
      await input.click();
      await input.fill(name);
      await page.locator('[role=option]').first().click();
      await page.keyboard.press('Escape');
      await d.settled();
    },
    // The app has no "done" signal; wait until the picture stops changing.
    settled: async () => {
      let prev;
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(150);
        const now = await d.painted() + (await page.locator('body').innerText());
        if (now === prev) return;
        prev = now;
      }
      throw new Error('the page did not settle');
    },
    painted: () =>
      page.evaluate(() => {
        const c = document.querySelector('.canvas-svg-container canvas');
        if (!c || !c.width || !c.height) return 0;
        const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 0) n++;
        return n;
      }),
    text: () => page.locator('body').innerText(),
    svgText: () => page.locator('svg text').allTextContents()
  };
  return d;
};

const CASES = {
  'legend: hiding a series keeps the app running': async d => {
    await d.pick(COOLING);
    await d.pick(HEATING);
    const both = await d.painted();
    await d.tab('Legend');
    const swatches = d.page.locator('td div:empty');
    await swatches.nth(0).click();
    await d.settled();
    const one = await d.painted();
    assert(one > 0 && one < both, `one hidden: ${one} painted px of ${both}`);
    await swatches.nth(1).click();
    await d.settled();
    assert((await d.painted()) === 0, 'both hidden: lines still drawn');
    await swatches.nth(0).click();
    await swatches.nth(1).click();
    await d.settled();
    assert((await d.painted()) === both, 'showing both again does not restore the chart');
  },

  'legend: removing a series also removes it from the picker': async d => {
    await d.pick(COOLING);
    await d.pick(HEATING);
    await d.tab('Legend');
    await d.page.locator('td', { hasText: /^(X|×)$/ }).first().click();
    await d.settled();
    await d.tab(/^series/i);
    const picker = await d.page.locator('[role=combobox]:visible').innerText();
    assert(!picker.includes(COOLING), `the picker still shows ${picker}`);
    assert(picker.includes(HEATING), 'the picker lost the series that was kept');
    assert(!picker.includes('+1'), 'the picker still counts two series');
  },

  'legend: a hidden series leaves the hover box': async d => {
    await d.pick(COOLING);
    await d.pick(HEATING);
    await d.tab('Legend');
    await d.page.locator('td div:empty').first().click();
    await d.settled();
    const box = await d.page.locator('.hover-rect').boundingBox();
    await d.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await d.page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
    const tip = await d.page.locator('.tooltip').innerText();
    assert(tip.includes(HEATING) && !tip.includes(COOLING), `hover box reads: ${tip}`);
  },

  'units: SI/IP redraws the line chart and keeps the legend choices': async d => {
    await d.pick(COOLING);
    await d.pick(HEATING);
    await d.tab('Legend');
    await d.page.getByText('Y1', { exact: true }).nth(1).click();
    await d.settled();
    await d.units('IP');
    await d.settled();
    const labels = await d.page.locator('.y-axis-text').allTextContents();
    assert(labels.every(l => /^btu$/i.test(l)), `axis units after IP: ${labels}`);
    const legend = await d.page.locator('table:visible').innerText();
    assert(/btu/i.test(legend) && !legend.includes('(J)'), `legend after IP: ${legend}`);
    assert(legend.includes('Y2'), 'the axis choice was lost');
    await d.tab(/^series/i);
    const chip = await d.page.locator('[role=combobox]:visible').innerText();
    assert(/btu/i.test(chip), `picker after IP: ${chip}`);
    await d.units('SI');
    await d.settled();
    const back = await d.page.locator('.y-axis-text').allTextContents();
    assert(back.every(l => l === 'J'), `axis units after SI: ${back}`);
  },

  'units: SI/IP renames the picked series on every chart type': async d => {
    for (const type of ['Heatmap', 'Scatter']) {
      await d.units('SI');
      await d.chart(type);
      await d.pick(COOLING);
      await d.units('IP');
      await d.settled();
      const value = await d.page.locator('[role=combobox] input:visible').first().inputValue();
      assert(/btu/i.test(value), `${type} picker after IP: ${value}`);
    }
  },

  'interval: a series the new interval lacks is cleared': async d => {
    for (const type of ['Multiline', 'Heatmap', 'Histogram', 'Scatter', 'Statistics']) {
      await d.interval('Hourly');
      await d.chart(type);
      await d.settled();
      await d.pick(HEATING);
      if (type === 'Scatter') await d.pick(COOLING, 1);
      assert(!/no data selected/i.test(await d.text()), `${type}: nothing was drawn to begin with`);
      await d.interval('Daily');
      await d.settled();
      assert(/no data selected/i.test(await d.text()), `${type}: the hourly data is still on screen`);
      const left = await d.page.locator('[role=combobox]:visible').allInnerTexts();
      assert(!left.join().includes(HEATING), `${type}: the picker still names the hourly series`);
    }
    await d.chart('Multiline');
    await d.pick(COOLING);
    assert((await d.painted()) > 0, 'a daily series does not draw');
  },

  'export: with nothing selected it is off, not an error': async d => {
    for (const type of ['Multiline', 'Heatmap', 'Histogram', 'Scatter', 'Statistics']) {
      await d.chart(type);
      await d.tab('Export');
      const buttons = d.page.locator('[data-export]:visible');
      assert((await buttons.count()) === 2, `${type}: export buttons not found`);
      for (let i = 0; i < 2; i++) assert(await buttons.nth(i).isDisabled(), `${type}: an export button is on`);
      assert(/select a series/i.test(await d.text()), `${type}: no word on what to do`);
    }
  },

  'export: a picked series downloads as CSV': async d => {
    await d.chart('Heatmap');
    await d.pick(COOLING);
    await d.tab('Export');
    const [file] = await Promise.all([
      d.page.waitForEvent('download'),
      d.page.locator('[data-export]:visible').nth(1).click()
    ]);
    const csv = fs.readFileSync(await file.path(), 'utf8').split('\n');
    assert(csv.length === 1 + 367 * 24, `${csv.length} lines`);
    assert(csv[0].includes(COOLING), `header: ${csv[0]}`);
  },

  'hover: a series that is always zero can be hovered': async d => {
    const hover = async selector => {
      const box = await d.page.locator(selector).first().boundingBox();
      await d.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await d.page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
      return d.page.locator('.tooltip').innerText();
    };
    await d.chart('Heatmap');
    await d.pick(ZERO);
    assert(/\b0 J/.test(await hover('.hover-rect')), 'heatmap hover shows no value');
    await d.chart('Scatter');
    await d.pick(COOLING);
    await d.pick(HEATING, 1);
    await d.pick(ZERO, 2);
    assert(/\b0 J/.test(await hover('.brush .overlay')), 'scatter hover shows no value');
  }
};

if (!fs.existsSync(path.join(WEB_DIR, 'index.html'))) {
  console.error('no web build; run `yarn build-web` first');
  process.exit(2);
}
const sql = path.join(TMP, 'eplusout.sql');
await writeFixture(sql);
const server = await serve();
const browser = await chromium.launch({ executablePath: findChrome() });
const only = process.argv[2];
const queue = Object.entries(CASES).filter(([name]) => !only || name.includes(only));
const total = queue.length;
let failed = 0;

async function runCase(name, run) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  let problem;
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.getByRole('button', { name: /files/i }).click();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: /load files/i }).click()
    ]);
    await chooser.setFiles(sql);
    await page.getByText(/^loaded files$/i).waitFor();
    await page.keyboard.press('Escape');
    await page.getByText(/^loaded files$/i).waitFor({ state: 'hidden' });
    await page.locator('select[title="Chart type"]').selectOption('Multiline');
    await run(driver(page));
  } catch (e) {
    problem = String(e.message || e).split('\n').slice(0, 3).join(' ');
  }
  if (errors.length) problem = `${problem ? problem + '; ' : ''}page error: ${errors[0]}`;
  if (problem) {
    failed++;
    const shot = path.join(TMP, `${name.replace(/\W+/g, '-')}.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    console.log(`FAIL  ${name}\n      ${problem} [${shot}]`);
  } else console.log(`PASS  ${name}`);
  await page.close();
}

// Four pages at a time in the one browser.
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await runCase(...next);
  })
);
await browser.close();
server.close();
if (!failed) fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed || !total ? 1 : 0);
