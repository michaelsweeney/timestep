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
// A second file can leave the sizing days out, so its rows sit at other places.
async function writeFixture(file, { sizing = true } = {}) {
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
      (5,1,'Sum','Facility','Zone',NULL,'${COOLING}','Daily','','J'),
      (6,0,'Avg','System','Zone','PEAK','Half Past Ten','Zone Timestep','','C'),
      (7,0,'Avg','System','Zone','AFTERNOON','Reported From Noon','Zone Timestep','','C'),
      (8,0,'Avg','System','Zone','STRIPES','Every Other Day','Hourly','','C');`);
  const values = {
    1: (doy, h) => 1e9 * (0.2 + 0.8 * Math.sin((doy / 365) * Math.PI) ** 2) * (h > 6 && h < 20 ? 1 : 0.3),
    2: (doy, h) => 6e8 * Math.cos((doy / 365) * Math.PI) ** 2 * (h < 9 ? 1 : 0.5),
    3: () => 0,
    8: doy => doy % 2,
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
      for (const id of [1, 2, 3, 4, 8]) data.run([t, id, values[id](doy, h)]);
    }
    time.run([++t, year, ...md, 24, 1440, 2, sim, type, env]);
    data.run([t, 5, 24 * values[1](doy, 12)]);
  };
  db.run('BEGIN');
  if (sizing) {
    day(0, new Date(2017, 0, 21), 'WinterDesignDay', 1, 1);
    day(0, new Date(2017, 7, 21), 'SummerDesignDay', 2, 1);
  }
  for (let i = 0; i < 365; i++) day(2017, new Date(2017, 0, 1 + i), 'Monday', 3, i + 1);
  // a week of 10-minute rows, all 0 but the one that ends at 10:30
  for (let d = 1; d <= 7; d++)
    for (let end = 10; end <= 1440; end += 10) {
      time.run([++t, 2017, 3, d, Math.floor(end / 60), 10, -1, 59 + d, 'Monday', 3]);
      db.run('UPDATE Time SET Minute = ? WHERE TimeIndex = ?', [end % 60, t]);
      data.run([t, 6, end === 630 ? 1 : 0]);
      if (end > 720) data.run([t, 7, 1]);
    }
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
        await page.waitForTimeout(100);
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
    load: async files => {
      await page.getByRole('button', { name: /files/i }).click();
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        page.getByRole('menuitem', { name: /load files/i }).click()
      ]);
      await chooser.setFiles(files);
      await page.getByText(/^loaded files$/i).waitFor();
      await page.keyboard.press('Escape');
      await page.getByText(/^loaded files$/i).waitFor({ state: 'hidden' });
    },
    // hold back every series read, as a large file does
    slow: ms =>
      page.evaluate(ms => {
        const read = window.api.db.allRows;
        window.api.db.allRows = async (file, sql) => {
          if (/ReportData\.Value/.test(sql)) await new Promise(r => setTimeout(r, ms));
          return read(file, sql);
        };
      }, ms),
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
    const swatches = d.page.locator('[data-legend-row] [aria-pressed]');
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
    await d.page.getByTitle('Remove series').first().click();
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
    await d.page.locator('[data-legend-row] [aria-pressed]').first().click();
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
    const legend = (await d.page.locator('[data-legend-row]').allInnerTexts()).join();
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
  },

  'scatter: draws only with X and Y, and the color can be taken off': async d => {
    await d.chart('Scatter');
    await d.pick(COOLING);
    assert(/select a Y series/i.test(await d.text()), 'one axis alone draws a chart');
    await d.pick(HEATING, 1);
    const legend = d.page.locator('.clr-rect');
    assert(!(await legend.isVisible()), 'a color legend with no color series');
    await d.pick(COIL, 2);
    assert(await legend.isVisible(), 'no color legend for a color series');
    await d.page.locator('[role=combobox]:visible').nth(2).hover();
    await d.page.getByTitle('Clear').click();
    await d.settled();
    assert(!(await legend.isVisible()), 'the color series cannot be removed');
    assert((await d.painted()) > 0, 'removing the color removed the chart');
  },

  'scatter: a zoom does not outlive SI/IP': async d => {
    await d.chart('Scatter');
    await d.pick(COOLING);
    await d.pick(HEATING, 1);
    const ticks = () => d.page.locator('.xaxisg .tick text').allTextContents();
    await d.units('IP');
    await d.settled();
    const whole = (await ticks()).join();
    await d.units('SI');
    await d.settled();
    const si = (await ticks()).join();
    const box = await d.page.locator('.brush .overlay').boundingBox();
    await d.page.mouse.move(box.x + 50, box.y + 50);
    await d.page.mouse.down();
    await d.page.mouse.move(box.x + 250, box.y + 200, { steps: 4 });
    await d.page.mouse.up();
    await d.settled();
    assert((await ticks()).join() !== si, 'dragging a box did not zoom');
    await d.units('IP');
    await d.settled();
    assert((await ticks()).join() === whole, `x axis after IP: ${await ticks()}`);
  },

  'histogram: the bin slider starts at the bins shown and answers the keyboard': async d => {
    await d.chart('Histogram');
    await d.pick(COOLING);
    await d.tab('Options');
    const thumb = d.page.locator('[role=slider]:visible').first();
    assert((await thumb.getAttribute('aria-valuenow')) === '20', 'the slider and the label disagree');
    await thumb.focus();
    await d.page.keyboard.press('ArrowRight');
    assert(/bins: 21/i.test(await d.text()), 'the arrow key does not change the bins');
  },

  'files: File info opens from the keyboard and has a Close button': async d => {
    await d.page.getByRole('button', { name: /files/i }).click();
    await d.page.getByRole('menuitem', { name: 'File info' }).focus();
    await d.page.keyboard.press('Enter');
    await d.page.getByText('Loaded files').waitFor();
    await d.page.getByRole('button', { name: 'Close', exact: true }).click();
    await d.page.getByText('Loaded files').waitFor({ state: 'hidden' });
  },

  'linked panes: a zoom shows in the other pane, and links are only offered where they work': async d => {
    await d.pick(COOLING);
    await d.page.getByRole('button', { name: /split chart/i }).click();
    await d.settled();
    const overview = i => d.page.locator('.contextg .brush').nth(i);
    const box = await overview(0).locator('.overlay').boundingBox();
    await d.page.mouse.move(box.x + 60, box.y + 10);
    await d.page.mouse.down();
    await d.page.mouse.move(box.x + 160, box.y + 10, { steps: 5 });
    await d.page.mouse.up();
    await d.settled();
    const width = i => overview(i).locator('.selection').getAttribute('width').then(Number);
    assert(Math.abs((await width(0)) - 100) < 2, `dragged 100 px, overview shows ${await width(0)}`);
    assert(Math.abs((await width(1)) - (await width(0))) < 1, `other overview shows ${await width(1)}`);
    const axis = i => d.page.locator('.xaxisg').nth(i).textContent();
    assert((await axis(0)) === (await axis(1)), 'the two time axes differ');
    assert((await d.page.getByTitle(/^Linked/).count()) === 2, 'no link button on line charts');
    await d.chart('Scatter');
    assert((await d.page.getByTitle(/^Linked/).count()) === 1, 'a scatter offers a link');
  },

  ...Object.fromEntries(Object.entries({
    Multiline: [COIL], Heatmap: [COIL], Histogram: [COIL], Scatter: [COIL, COOLING, HEATING], Statistics: [COIL]
  }).map(([type, series]) => [
    `layout: no text collides or is cut off in two narrow ${type} panes`,
    async d => {
      await d.page.setViewportSize({ width: 900, height: 800 });
      await d.chart(type);
      await d.settled();
      for (let i = 0; i < series.length; i++) await d.pick(series[i], type === 'Scatter' ? i : 0);
      await d.page.getByRole('button', { name: /split chart/i }).click();
      await d.settled();
      const problems = await d.page.evaluate(() => {
        const texts = [...document.querySelectorAll('svg text')]
          .map(el => ({ el, box: el.getBoundingClientRect(), svg: el.closest('svg').getBoundingClientRect() }))
          .filter(t => t.box.width > 0);
        const say = t => t.el.textContent.slice(0, 30);
        const out = texts
          .filter(t => t.box.left < t.svg.left || t.box.right > t.svg.right || t.box.top < t.svg.top || t.box.bottom > t.svg.bottom)
          .map(t => `cut off: ${say(t)}`);
        texts.forEach((a, i) =>
          texts.slice(i + 1).forEach(b => {
            const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
            const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
            if (x > 1 && y > 3) out.push(`${say(a)} on ${say(b)}`);
          })
        );
        const panes = [...document.querySelectorAll('[data-pane]')];
        panes.forEach(p => {
          if (p.scrollWidth > p.clientWidth) out.push('pane wider than its box');
        });
        return out;
      });
      assert(problems.length === 0, problems.slice(0, 3).join('; '));
    }
  ])),

  'layout: the divider stops before it hides the pane buttons': async d => {
    await d.page.setViewportSize({ width: 900, height: 800 });
    await d.page.getByRole('button', { name: /split chart/i }).click();
    const bar = await d.page.getByRole('separator').boundingBox();
    await d.page.mouse.move(bar.x + 4, 300);
    await d.page.mouse.down();
    await d.page.mouse.move(100, 300, { steps: 4 });
    await d.page.mouse.up();
    const close = await d.page.getByTitle('Close pane').first().boundingBox();
    const moved = await d.page.getByRole('separator').boundingBox();
    assert(close.x + close.width <= moved.x, 'the close button is past the divider');
  },

  'heatmap: 10-minute values sit at their own time': async d => {
    await d.interval('Zone Timestep');
    await d.chart('Heatmap');
    await d.settled();
    await d.pick('PEAK');
    const bright = await d.page.evaluate(() => {
      const c = document.querySelector('.canvas-svg-container canvas');
      const px = c.getContext('2d').getImageData(c.width >> 1, 0, 1, c.height).data;
      const rows = [...Array(c.height).keys()].filter(y => px[4 * y] > 200);
      return rows.map(y => ((y + 0.5) / c.height) * 24);
    });
    assert(bright.length > 0, 'the peak is not drawn');
    assert(bright.every(h => h > 10.25 && h < 10.6), `the 10:20 to 10:30 peak is drawn at ${bright.map(h => h.toFixed(2))}`);
    const box = await d.page.locator('.hover-rect').boundingBox();
    await d.page.mouse.move(box.x + box.width / 2, box.y + (box.height * 10.42) / 24);
    await d.page.waitForTimeout(150);
    const tip = await d.page.locator('.tooltip').first().innerText();
    assert(/10:30/.test(tip), `hover at 10:25 reads ${tip}`);
  },

  'heatmap: a daily value fills its day, and a gap has no value': async d => {
    const at = async hour => {
      const box = await d.page.locator('.hover-rect').boundingBox();
      await d.page.mouse.move(box.x + box.width / 2, box.y + (box.height * hour) / 24, { steps: 3 });
      await d.page.waitForTimeout(150);
      const tip = d.page.locator('.tooltip').first();
      const shown = await tip.evaluate(el => getComputedStyle(el).opacity > 0);
      return shown ? tip.innerText() : null;
    };
    await d.interval('Daily');
    await d.chart('Heatmap');
    await d.settled();
    await d.pick(COOLING);
    assert((await at(12)) && (await at(12)) === (await at(3)), 'noon and 3:00 of one day differ');
    await d.interval('Zone Timestep');
    await d.settled();
    await d.pick('AFTERNOON');
    assert(/Value: 1/.test(await at(18)), 'no value where there is data');
    assert((await at(6)) === null, `a value where nothing was reported: ${await at(6)}`);
  },

  'heatmap: the hover reads the value of the color under it': async d => {
    await d.page.setViewportSize({ width: 744, height: 1000 });
    await d.chart('Heatmap');
    await d.pick('STRIPES');
    await d.page.getByRole('button', { name: /split chart/i }).click();
    await d.settled();
    const box = await d.page.locator('.hover-rect').first().boundingBox();
    const bright = await d.page.evaluate(() => {
      const c = document.querySelector('.canvas-svg-container canvas');
      const px = c.getContext('2d').getImageData(0, 60, c.width, 1).data;
      return [...Array(c.width).keys()].map(x => px[4 * x] > 200);
    });
    assert(bright.includes(true) && bright.includes(false), 'the stripes are not drawn');
    // pixel 0 is under the axis line
    for (let x = 1; x < bright.length; x++) {
      await d.page.mouse.move(box.x + x + 0.5, box.y + 60.5);
      const tip = await d.page.locator('.tooltip').first().innerText();
      const [, value] = tip.match(/Value: (\S+)/) || [];
      assert(Number(value) === Number(bright[x]), `pixel ${x} of ${bright.length} is ${bright[x] ? 1 : 0}, its hover reads "${tip}"`);
    }
  },

  'heatmap: colors stay on the scale in a narrow pane': async d => {
    await d.page.setViewportSize({ width: 744, height: 1000 });
    await d.chart('Heatmap');
    await d.pick(COOLING);
    await d.page.getByRole('button', { name: /split chart/i }).click();
    await d.settled();
    const mixed = await d.page.evaluate(() => {
      const c = document.querySelector('.canvas-svg-container canvas');
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) n++;
      return n / (px.length / 4);
    });
    assert(mixed < 0.02, `${(mixed * 100).toFixed(0)}% of the heatmap is see-through`);
  },

  'slow load: changing Heatmap to Histogram meanwhile still draws it': async d => {
    await d.chart('Heatmap');
    await d.slow(700);
    await d.pick(COOLING);
    await d.chart('Histogram');
    await d.page.waitForTimeout(900);
    await d.settled();
    const ticks = await d.page.locator('svg .tick text').allTextContents();
    assert(ticks.some(t => /^[1-9].*[MG]$/.test(t)), `histogram axis: ${ticks}`);
  },

  'slow load: Split chart waits, and closing the pane is not an error': async d => {
    await d.pick(COOLING);
    const split = d.page.getByRole('button', { name: /split chart/i });
    await split.click();
    await d.settled();
    await d.slow(700);
    const input = d.page.locator('[role=combobox] input:visible').nth(1);
    await input.click();
    await input.fill(HEATING);
    await d.page.locator('[role=option]').first().click();
    await d.page.getByTitle('Close pane').last().click();
    await d.page.waitForTimeout(900);
    await d.pick(HEATING);
    await d.page.waitForTimeout(100);
    await d.page.locator('[role=combobox] input:visible').first().click();
    await d.page.locator('[role=option]').last().click();
    assert(await split.isDisabled(), 'a pane can be copied before its data is there');
    await d.page.keyboard.press('Escape');
    await d.page.waitForTimeout(900);
    assert(await split.isEnabled(), 'Split chart stays off after loading');
  },

  'slow load: picking a scatter axis twice keeps the second pick': async d => {
    await d.chart('Scatter');
    await d.pick(HEATING, 1);
    await d.page.evaluate(() => {
      const read = window.api.db.allRows;
      const waits = [500, 1500];
      window.api.db.allRows = async (file, sql) => {
        if (/ReportData\.Value/.test(sql)) await new Promise(r => setTimeout(r, waits.shift()));
        return read(file, sql);
      };
    });
    const x = d.page.locator('[role=combobox] input:visible').first();
    for (const name of [COOLING, HEATING]) {
      await x.click();
      await x.fill(name);
      await d.page.locator('[role=option]').first().click();
    }
    await d.page.waitForTimeout(900);
    const split = d.page.getByRole('button', { name: /split chart/i });
    assert(await split.isDisabled(), 'the first pick ends the wait for the second');
    await d.page.waitForTimeout(900);
    assert(await split.isEnabled(), 'still loading after both picks arrived');
    assert((await d.painted()) > 0, 'the second pick is not drawn');
  },

  'two files: a scatter pairs values by time and invents none': async d => {
    await d.load([sql, other]);
    await d.chart('Scatter');
    await d.pick(`eplusout, ${COOLING}`);
    await d.pick(`other, ${COOLING}`, 1);
    const box = await d.page.locator('.brush .overlay').boundingBox();
    for (const at of [0.3, 0.5, 0.8]) {
      await d.page.mouse.move(box.x + box.width * at, box.y + box.height * (1 - at));
      await d.page.waitForTimeout(150);
      const tip = await d.page.locator('.tooltip').first().innerText();
      const [x, y] = ['X', 'Y'].map(axis => tip.match(new RegExp(`${axis}: (\\S+)`))[1]);
      assert(x === y, `the same model in both files gives X ${x}, Y ${y}`);
    }
  },

  'two files: export lines the rows up by time': async d => {
    await d.load([sql, other]);
    await d.chart('Multiline');
    await d.pick(`eplusout, ${COOLING}`);
    await d.pick(`other, ${COOLING}`);
    await d.tab('Export');
    const [file] = await Promise.all([
      d.page.waitForEvent('download'),
      d.page.locator('[data-export]').nth(1).click()
    ]);
    const lines = fs.readFileSync(await file.path(), 'utf8').trim().split('\n').map(l => l.split(','));
    assert(lines.length === 1 + 48 + 8760, `${lines.length} lines`);
    assert(lines.every(l => l.length === 3), 'a row has too many or too few columns');
    const [sizing, run] = [lines.slice(1, 49), lines.slice(49)];
    assert(sizing.every(l => l[1] !== '' && l[2] === ''), 'sizing days: not blank for the file without them');
    assert(run.every(l => l[1] === l[2]), 'the run: same time, different values');
  },

  'session: a saved session comes back, twice': async d => {
    await d.chart('Scatter');
    await d.pick(COOLING);
    await d.pick(HEATING, 1);
    await d.page.getByRole('button', { name: /split chart/i }).click();
    await d.settled();
    await d.page.locator('select[title="Chart type"]').nth(1).selectOption('Heatmap');
    await d.settled();
    await d.page.getByRole('button', { name: /files/i }).click();
    const [saved] = await Promise.all([
      d.page.waitForEvent('download'),
      d.page.getByRole('menuitem', { name: 'Save session' }).click()
    ]);
    const file = path.join(TMP, 'saved.tss');
    await saved.saveAs(file);
    for (const round of ['first', 'second']) {
      await d.page.getByRole('button', { name: /files/i }).click();
      const [chooser] = await Promise.all([
        d.page.waitForEvent('filechooser'),
        d.page.getByRole('menuitem', { name: 'Load session' }).click()
      ]);
      await chooser.setFiles(file);
      await d.page.getByText('Loaded files').waitFor();
      await d.page.keyboard.press('Escape');
      await d.settled();
      assert((await d.painted()) > 0, `${round} load: the scatter is not drawn`);
      const busy = await d.page.getByRole('progressbar').evaluateAll(els => els.filter(e => getComputedStyle(e).visibility === 'visible').length);
      assert(busy === 0, `${round} load: ${busy} pane(s) still loading`);
    }
  }
};

if (!fs.existsSync(path.join(WEB_DIR, 'index.html'))) {
  console.error('no web build; run `yarn build-web` first');
  process.exit(2);
}
const sql = path.join(TMP, 'eplusout.sql');
const other = path.join(TMP, 'other.sql');
await Promise.all([writeFixture(sql), writeFixture(other, { sizing: false })]);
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
    const d = driver(page);
    await d.load(sql);
    await page.locator('select[title="Chart type"]').selectOption('Multiline');
    await run(d);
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

// Six pages at a time in the one browser.
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await runCase(...next);
  })
);
await browser.close();
server.close();
if (!failed) fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed || !total ? 1 : 0);
