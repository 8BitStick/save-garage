# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""Remove weapons (1.70.0, Experimental, GitHub #858): the weapons a character keeps in the car and the lockers leave the
save with their kits and parts, a carried one stays, and nothing else changes. Add everything on the clothing page leaves
weapons out unless its switch is on."""
import json
import pathlib
import re
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth  # noqa: F401,E402
import featurelib as fl  # noqa: E402
import guns  # noqa: E402
import items  # noqa: E402
import money as M  # noqa: E402
import removeclothes as R  # noqa: E402
import savedit  # noqa: E402
from test_guns_keep_rewards import make_save  # noqa: E402
from test_guns_variants import all_weapons  # noqa: E402

UI = pathlib.Path(R.__file__).resolve().parents[1] / 'ui'
JS = (UI / 'app.js').read_text(encoding='utf-8')
BAT, KNIFE, RIFLE, DIVER, FISTS = 'a856495a', '6b992eee', '298d4e30', 'ec26da4a', '5595784f'


def armed(*left_out):
    """Lucia keeps a bat, a knife and a rifle with its kit in the car (Locations 0) and carries a second knife; Jason keeps
    a bat. Both have their fists, as in every save. left_out: (who, item) pairs the save is made without."""
    kit = [(-1, items.J('weaponkit_autorifle_carbine_001'), items.J('slotid_weaponkit_autorifle_carbine'), 1, True)]
    rows = {'lucia': [(BAT, 0, []), (KNIFE, 0, []), (RIFLE, 0, kit), (DIVER, guns.INVENTORY_ID['lucia'], []), (FISTS, 0, [])], 'jason': [(BAT, 0, []), (FISTS, 0, [])]}
    made = {w: [(int(i, 16), guns.OWNED_SLOT, 'container', loc, 0, kits) for i, loc, kits in v if (w, i) not in left_out] for w, v in rows.items()}
    return make_save(lucia_w=made['lucia'], jason_w=made['jason'], comp_weapons=all_weapons())


def held(b, who):
    _, invs = guns._inventories(fl.Save(b).text(M.SEC_INV))
    return {'%08x' % r['item'] for r in guns._view(invs[items.NTH[who]], who)['rows'] if r['list'] == 3}


class Engine(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = armed()

    def pick(self, *ps):
        return {'removeClothing': {'guns': [{'owner': w, 'item': i} for w, i in ps]}}

    def test_status(self):
        st = R.status(self.b)
        self.assertLessEqual({BAT, KNIFE, RIFLE}, set(st['lucia']['guns']['stored']))
        self.assertIn(BAT, st['jason']['guns']['stored'])
        self.assertNotIn(FISTS, st['jason']['guns']['stored'])
        self.assertGreater(st['lucia']['guns']['stored'][RIFLE], 1)               # its kit and parts count too

    def test_only_the_picked_ones_leave(self):
        new, log = savedit.apply(self.b, self.pick(('lucia', BAT), ('lucia', RIFLE)))
        self.assertEqual(held(self.b, 'lucia') - held(new, 'lucia'), {BAT, RIFLE})
        self.assertEqual(held(self.b, 'jason'), held(new, 'jason'))
        rows = R.status(self.b)['lucia']['guns']['stored']
        self.assertEqual(M.item_counts(self.b)[0] - M.item_counts(new)[0], rows[BAT] + rows[RIFLE])
        self.assertEqual([x['guns'] for x in log if x.get('guns')], [sorted((BAT, RIFLE))])
        x, y = fl.Save(self.b), fl.Save(new)
        self.assertEqual([e[0] for e, p, q in zip(x.ents, x.secs, y.secs) if p != q], [M.SEC_INV])
        self.assertEqual(savedit.apply(new, self.pick(('lucia', BAT), ('lucia', RIFLE)))[0], new)

    def test_a_carried_one_stays(self):
        self.assertEqual(R.status(self.b)['lucia']['guns']['carried'].count(DIVER), 1)
        self.assertNotIn(DIVER, R.status(self.b)['lucia']['guns']['stored'])
        self.assertEqual(savedit.apply(self.b, self.pick(('lucia', DIVER)))[0], self.b)
        new, log = savedit.apply(self.b, self.pick(('lucia', DIVER), ('lucia', BAT)))
        self.assertIn(DIVER, held(new, 'lucia'))
        self.assertEqual(log[0]['carried'], [DIVER])

    def test_refused(self):
        for bad in ({'guns': [{'owner': 'lucia', 'item': '5595784f'}]}, {'guns': [{'owner': 'x', 'item': BAT}]}, {'guns': 'all'}, {'guns': [BAT]}):
            with self.subTest(bad=bad), self.assertRaises(Exception):
                savedit.apply(self.b, {'removeClothing': bad})


class Page(unittest.TestCase):
    def test_add_everything_leaves_weapons_out(self):
        fn = JS[JS.index('function wdAddAll('):JS.index('function sbTrim(')]
        self.assertRegex(fn, r"if \(S\.wd\.guns\) \{[^}]*add\('weapons'\);\s+for \(const g of wdGuns\(file, who\)\) add\('gear', g\);")
        self.assertIn("['guns', 'Include weapons and weapon parts'", JS)
        self.assertIn('el.dataset.wdGuns', JS)

    def test_every_language(self):
        a = JS.index('const rgStored = ')
        texts = set(re.findall(r"T\('([^']+)'\)", JS[a:JS.index('// 1.58.0 (olireed, PS5', a)])) | {
            'Remove weapons', 'Pick all melee weapons', 'Keep the melee weapons', 'Weapons removed (Jason)', 'Weapons removed (Lucia)',
            'Include weapons and weapon parts'}
        self.assertGreaterEqual(len(texts), 12)
        for f in sorted((UI / 'i18n').glob('*.json')):
            d = json.loads(f.read_text(encoding='utf-8'))
            for t in texts:
                self.assertIn(t, d, f.name)


if __name__ == '__main__':
    unittest.main()
