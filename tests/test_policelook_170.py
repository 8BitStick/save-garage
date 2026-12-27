"""policelook-170 (silver.chariott on Discord, mattia39casti in GitHub #859, 27 Dec 2026): the 3D editor's police looks add
parts and say so, naming the switch that puts the car on its police spec, in all three places that offer them."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JS = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')


def between(start, end):
    i = JS.index(start)
    return JS[i:JS.index(end, i)]


class PoliceLook(unittest.TestCase):
    def test_every_list_of_looks_says_it_adds_parts_only(self):
        for start, end in (('  function stPresetUi(s, car) {', '  // ---- VEHICLE STATS'),
                           ('  function stPreUiHq(s, car, hq, M, X) {', '  // ---- EXPCODES'),
                           ('  function pmPresets(s, car) {', '\n  }\n')):
            with self.subTest(start):
                self.assertIn('T(PM_POLICE_NOTE)', between(start, end))

    def test_the_note_names_the_switch_as_the_garage_does_and_is_translated(self):
        note = between("  const PM_POLICE_NOTE = '", "';\n").split("= '", 1)[1]
        self.assertIn('turn on Police spec for it in Customize', note)
        self.assertIn('aria-hidden="true"></span> Police spec</label>', JS)
        for f in sorted((ROOT / 'ui' / 'i18n').glob('*.json')):
            with self.subTest(f.stem):
                self.assertTrue(json.loads(f.read_text(encoding='utf-8')).get(note))


if __name__ == '__main__':
    unittest.main()
