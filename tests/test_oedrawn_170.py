"""1.70.0: a code whose drawing data only NPC swap writes, put into a saved outfit (Vicki's shorts, Discord)."""
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
import charlookshash as H

APP = (ROOT / 'ui' / 'app.js').read_text(encoding='utf-8')


class Drawn(unittest.TestCase):
    def test_lookup_knows_the_drawing_data(self):
        for kit in ('02c8d406', '25a82663'):
            self.assertIs(H.check('lucia', 'piece', kit)['cache'], True)
        self.assertIs(H.check('lucia', 'piece', 'deadbeef')['cache'], False)

    def test_editor_says_where_to_add_it(self):
        self.assertIn('const OE_DRAWN = ', APP)
        self.assertIn("if (force && !tr && !np?.confirmed)", APP)
        self.assertIn("?.cache === true) drawn = T(OE_DRAWN)", APP)
        self.assertIn("else if (drawn) toast(", APP)


if __name__ == '__main__':
    unittest.main()
