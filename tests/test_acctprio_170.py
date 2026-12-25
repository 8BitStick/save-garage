# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""acctprio-170 (cryptolaundry: paid for GarlicSaves Priority and still got the free queue). The Sign in step always says
whether the signed-in GarlicSaves account has Priority, and Check my account again asks GarlicSaves at once: before, an
account without Priority was asked about every six hours, so a month that had just been linked showed late."""
import json
import shutil
import sys
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'engine'))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import app                                                                          # noqa: E402
import nodescript                                                                   # noqa: E402

JS = (ROOT / 'ui' / 'app.js').read_text('utf-8')


class Recheck(unittest.TestCase):
    def test_a_press_asks_at_once_and_not_twice_in_a_row(self):
        with patch.object(app, 'account_check') as check, patch.dict(app.ACCOUNT_INFO, {'at': time.monotonic() - 60}):
            app.account_recheck()
            self.assertEqual(check.call_count, 1)
            app.ACCOUNT_INFO['at'] = time.monotonic()
            app.account_recheck()
            self.assertEqual(check.call_count, 1)

    def test_priority_found_on_a_press_is_in_the_state(self):
        go = threading.Event()

        class Garlic:
            key = 'k'

            def refused(self):
                return False

            def account(self, report=None):
                go.wait(5)
                return {'username': 'pow', 'priority': True, 'until': None}
        with patch.object(app, 'G', Garlic()), patch.object(app, 'DEV_KEY', None), patch.object(app, 'remember_priority'), \
                patch.dict(app.ACCOUNT, {'signin': {'key': 'k', 'username': 'pow'}}), \
                patch.dict(app.ACCOUNT_INFO, {'run': 1, 'info': {'username': 'pow', 'priority': False}, 'at': time.monotonic() - 60,
                                              'busy': False, 'live': False, 'ok': True, 'check': None}):
            self.assertEqual((app.garlic_state()['priority'], app.garlic_state()['checking']), (False, False))
            app.account_recheck()
            self.assertTrue(app.garlic_state()['checking'])
            go.set()
            for _ in range(200):
                if not app.ACCOUNT_INFO['busy']:
                    break
                time.sleep(0.01)
            got = app.garlic_state()
            self.assertEqual((got['priority'], got['checking']), (True, False))


@unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
class Page(unittest.TestCase):
    def line(self, g):
        i = JS.index('  const gsPrioLine = g =>')
        src = JS[i:JS.index('\n  function viewSignin()', i)]
        out = nodescript.run(['node', '-e', "const ic = () => '';\n%s\nconsole.log(JSON.stringify(gsPrioLine(%s)))" % (src, json.dumps(g))],
                             capture_output=True, text=True, check=True).stdout
        return json.loads(out)

    def test_yes_no_and_not_known(self):
        yes, no, none = (self.line({'stored': True, 'priority': p}) for p in (True, False, None))
        self.assertIn('so it skips the free queue', yes)
        self.assertNotIn('signin-check', yes)
        self.assertIn('has no GarlicSaves Priority', no)
        self.assertIn('data-act="signin-check"', no)
        self.assertIn('hasn’t said yet', none)
        self.assertIn('disabled', self.line({'stored': True, 'priority': False, 'checking': True}))

    def test_nothing_without_a_stored_sign_in(self):
        for g in ({'stored': False}, {'stored': True, 'devKey': True}, {'stored': True, 'refused': 'x'}):
            self.assertEqual(self.line(g), '')


if __name__ == '__main__':
    unittest.main()
