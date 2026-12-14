const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const repo = path.resolve(__dirname, '..');
const script = path.join(repo, 'examples/ghostty-rotation/rotate.sh');
// rotate.sh is POSIX sh. Windows has no /bin/sh, so use the one Git for Windows
// ships (its inner sh, which keeps our PATH order so the date and ps stubs win).
function findShell() {
  if (process.platform !== 'win32') return '/bin/sh';
  const git = spawnSync('git', ['--exec-path'], { encoding: 'utf8' });
  if (git.status !== 0) return null;
  const sh = path.resolve(git.stdout.trim(), '../../../usr/bin/sh.exe');
  return fs.existsSync(sh) ? sh : null;
}

const shell = findShell();
if (!shell) {
  console.log('Ghostty rotation checks skipped: no POSIX sh found (Git for Windows provides one)');
  process.exit(0);
}
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'brass-lasers-rotation-'));

try {
  const bin = path.join(fixture, 'bin');
  const config = path.join(fixture, 'custom config', 'ghostty');
  const themes = path.join(config, 'themes');
  const main = path.join(config, 'config.ghostty');
  const include = path.join(config, 'brass-lasers-rotation.conf');
  const reloads = path.join(fixture, 'reloads');
  fs.mkdirSync(bin);
  fs.mkdirSync(themes, { recursive: true });
  fs.writeFileSync(main, 'font-size = 14\ntheme = brass-lasers-4am\n');
  const initialConfig = fs.readFileSync(main, 'utf8');
  const source = path.join(repo, 'ports/ghostty');
  for (const theme of fs.readdirSync(source)) {
    fs.copyFileSync(path.join(source, theme), path.join(themes, theme));
  }
  fs.writeFileSync(path.join(bin, 'date'), '#!/bin/sh\nprintf "%s\\n" "$TEST_TIME"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'ps'), '#!/bin/sh\nprintf "reload\\n" >> "$TEST_RELOADS"\n', { mode: 0o755 });

  function run(time, settings = {}) {
    return spawnSync(shell, [script], {
      encoding: 'utf8',
      env: {
        HOME: fixture,
        // Stubs first. On Windows, sh's own folder next: it holds mktemp, cmp and
        // friends, and is not on PATH outside a Git Bash session.
        PATH: [bin, process.platform === 'win32' ? path.dirname(shell) : null, process.env.PATH]
          .filter(Boolean).join(path.delimiter),
        XDG_CONFIG_HOME: path.dirname(config),
        TEST_TIME: time,
        TEST_RELOADS: reloads,
        ...settings,
      },
    });
  }

  function expectTheme(time, theme, settings) {
    const result = run(time, settings);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(fs.readFileSync(include, 'utf8'), 'theme = brass-lasers-' + theme + '\n');
  }

  const lineup = [
    ['00 00', 'midnight'],
    ['02 00', 'strobe'],
    ['04 00', '4am'],
    ['05 00', 'atrium'],
    ['06 00', 'daybreak'],
    ['12 00', 'soundcheck'],
    ['17 00', 'golden-hour'],
    ['20 00', 'afterglow'],
    ['22 00', 'liquid-metal'],
    ['23 59', 'liquid-metal'],
  ];
  for (const [time, theme] of lineup) expectTheme(time, theme);

  const reloadLog = fs.readFileSync(reloads, 'utf8');
  expectTheme('23 59', 'liquid-metal');
  assert.equal(reloadLog.trim().split('\n').length, 9);
  assert.equal(fs.readFileSync(reloads, 'utf8'), reloadLog, 'same theme skips reload');

  // A later first slot wraps across midnight. Input order does not change set times.
  const subset = { BRASS_LASERS_THEMES: 'liquid-metal soundcheck 4am atrium' };
  expectTheme('00 00', 'liquid-metal', subset);
  expectTheme('06 00', 'atrium', subset);
  expectTheme('12 00', 'soundcheck', subset);
  expectTheme('04 04', 'liquid-metal', { ...subset, BRASS_LASERS_DELAY_MINUTES: '5' });
  expectTheme('04 05', '4am', { ...subset, BRASS_LASERS_DELAY_MINUTES: '5' });
  expectTheme('00 04', 'liquid-metal', { BRASS_LASERS_DELAY_MINUTES: '5' });
  expectTheme('00 05', 'midnight', { BRASS_LASERS_DELAY_MINUTES: '5' });
  expectTheme('04 00', 'atrium', { ...subset, BRASS_LASERS_THEME_OFFSET: '5' });

  // Three devices use different themes before and during the staggered 4AM change.
  for (const [time, expected] of [
    ['03 59', ['atrium', '4am', 'liquid-metal']],
    ['04 00', ['soundcheck', '4am', 'liquid-metal']],
    ['04 05', ['soundcheck', 'atrium', 'liquid-metal']],
    ['04 10', ['soundcheck', 'atrium', '4am']],
  ]) {
    expected.forEach((theme, device) => {
      expectTheme(time, theme, {
        ...subset,
        BRASS_LASERS_THEME_OFFSET: String(2 - device),
        BRASS_LASERS_DELAY_MINUTES: String(5 * device),
      });
    });
  }

  const previous = fs.readFileSync(include, 'utf8');
  for (const [settings, message] of [
    [{ BRASS_LASERS_THEMES: '4am nonexistent' }, /unknown theme/i],
    [{ BRASS_LASERS_THEME_OFFSET: '-1' }, /offset/i],
    [{ BRASS_LASERS_DELAY_MINUTES: '60' }, /delay/i],
  ]) {
    const result = run('17 00', settings);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.equal(fs.readFileSync(include, 'utf8'), previous);
  }

  fs.unlinkSync(path.join(themes, 'brass-lasers-golden-hour'));
  const missing = run('17 00');
  assert.equal(missing.status, 1, missing.stderr);
  assert.match(missing.stderr, /brass-lasers-golden-hour/);
  assert.equal(fs.readFileSync(include, 'utf8'), previous);
  assert.equal(fs.readFileSync(main, 'utf8'), initialConfig);
  console.log('Ghostty rotation checks passed');
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
