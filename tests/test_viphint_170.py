# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""1.70.0: at GarlicSaves' limit on an account without Priority, the page says how the month that comes with VIP reaches
the account (Discord, 25 Dec: VIP buyers whose Discord wasn't linked). Also on the cards of a job that failed for it."""
import pathlib
import shutil
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
import nodescript  # noqa: E402  node scripts from a file, not -e (GitHub #280)

SCRIPT = r"""
const assert = require('node:assert/strict');
const js = require('node:fs').readFileSync(process.argv[1], 'utf8');
const fn = n => { const a = js.indexOf(`\n  function ${n}(`); return js.slice(a, js.indexOf('\n  }\n', a) + 5); };
const a = js.indexOf('  const vipLinkHint = '), hint = js.slice(a, js.indexOf('</div>`;', a) + 8).replace('const', 'var');
let prio = false; const gsPrio = () => prio, S = {state: {garlic: {stored: true}}};
const esc = String, ic = () => '', sign = () => '', GS_CODES = [], gsWant = () => {}, pbHash = () => 'x', pbWhere = () => '', helpLink = () => '', guideLink = () => '', problemOf = () => null;
eval(hint + fn('problemCard'));
const card = code => problemCard({pb: 1, code, title: 't', why: 'w', steps: ['s'], tone: 'warn'});
for (const c of ['key_rate_limited', 'send_keys_late', 'key_gate_cap']) assert.ok(card(c).includes('Do you have VIP on the Save Garage Discord?'), c);
assert.ok(!card('console_not_found').includes('VIP'));                       // another problem: nothing about VIP
prio = true; assert.ok(!card('send_keys_late').includes('VIP'));             // the account has Priority already
prio = false; S.state.garlic.stored = false; assert.ok(!card('send_keys_late').includes('VIP'));   // no sign-in kept here
console.log('ok');
"""


class VipHint(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
    def test_failure_cards(self):
        r = nodescript.run(['node', '-e', SCRIPT, str(ROOT / 'ui' / 'app.js')], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        self.assertIn('ok', r.stdout)


if __name__ == '__main__':
    unittest.main()
