"""placed.py, the Map builder: objects and vehicles in the game's list of placed objects (section 0x63872e4a), other
rows kept byte for byte and first, the row of zeros last, and the start on the build."""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import synth
import featurelib as fl
import money
import placed
import placeddata
import savedit
import teleport
import test_teleport as tt

ZERO = placed.ZERO
TIN = placed._row((10.5, -20.25, 3), (0, 0, 90), 0x77272339d49fd869, 0, 0x1234abcd)      # as the story's own (GitHub #637)


def make(rows=(ZERO,)):
    t = b'{"$0x24d043f2":{"$0x63872e4a":{"$0x45a134ec":{"$0xd18d6ae9":[],"$0x70f131eb":[%s]}}}}' % b','.join(rows)
    ents, secs, _, _, _ = money._load(tt.make())
    return synth.container([(e[0], bytes(x)) for e, x in zip(ents, secs)] + [(placed.SEC, t)])


def rows(b):
    return placed._rows(fl.Save(b).text(placed.SEC))


CAR = 'v:1044926f'
ITEMS = [{'k': 'container_long', 'p': [-2264, -1300, 4.1], 'r': [18, 0, 0], 'g': 3},
         {'k': CAR, 'p': [-2264, -1330, 4.7], 'r': [0, 0, 90], 'f': False}]


class Builder(unittest.TestCase):
    def test_zero_row_is_the_games_own(self):
        """The empty row is written exactly as the game writes it (the text of 206 saves)."""
        self.assertEqual(ZERO, b'{"$0xb442a806":{"$0x8fee59af":{"$x":0.000000,"$y":0.000000,"$z":0.000000},"$0x2717a354":'
                               b'{"$x":0.000000,"$y":0.000000,"$z":0.000000},"$0x94d6f0ef":{"$data":"0x0000000000000000"},'
                               b'"$0x4b621302":0,"$0xf24e7aeb":0.000000},"$0x0c928991":{"$x":0.000000,"$y":0.000000,"$z":0.000000},'
                               b'"$0x8d559faf":{"$x":0.000000,"$y":0.000000,"$z":0.000000},"$0xe30a73b2":{"$data":"0x00000000"}}')

    def test_place_and_read_back(self):
        b, log = placed.apply(make(), {'items': ITEMS})
        self.assertEqual(len(log), 1)
        got = rows(b)
        self.assertEqual([r['flags'] for _, r in got[:2]], [16, 64])
        self.assertEqual(got[1][1]['model'], 0xc5dfeb180225a12a)
        self.assertEqual(len({r['number'] for _, r in got[:2]}), 2)
        self.assertEqual([x for x, _ in got[2:]], [ZERO] * placed.SPARE)
        r = placed.read(b)
        self.assertIsNone(r['problem'])
        self.assertEqual([(i['k'], i['f'], i['g']) for i in r['items']], [('container_long', True, 3), (CAR, False, 0)])
        self.assertEqual(r['items'][0]['r'], [18, 0, 0])
        self.assertEqual(placed.apply(b, {'items': r['items']}), (b, []))                 # the same again: nothing

    def test_the_games_rows_stay_first_and_untouched(self):
        b, _ = placed.apply(make((TIN, ZERO)), {'items': ITEMS})
        self.assertEqual(rows(b)[0][0], TIN)
        self.assertEqual(placed.read(b)['others'], 1)
        b, _ = placed.apply(b, {'items': []})
        self.assertEqual([x for x, _ in rows(b)], [TIN] + [ZERO] * placed.SPARE)
        b, log = placed.apply(b, {'removeOthers': True})
        self.assertEqual([x for x, _ in rows(b)], [ZERO])
        self.assertEqual(log[0]['to'], 'removed')

    def test_removing_others_keeps_the_build(self):
        b, _ = placed.apply(make((TIN, ZERO)), {'items': ITEMS})
        b, _ = placed.apply(b, {'removeOthers': True})
        r = placed.read(b)
        self.assertEqual((len(r['items']), r['others']), (2, 0))

    def test_only_this_section_changes(self):
        a = make()
        b, _ = placed.apply(a, {'items': ITEMS})
        x, y = fl.Save(a), fl.Save(b)
        self.assertEqual([i for i, (p, q) in enumerate(zip(x.secs, y.secs)) if p != q], [x.index(placed.SEC)])

    def test_start_on_the_build(self):
        b, log = savedit.apply(make(), {'world': {'teleport': {'spot': next(iter(teleport.SPOTS))},
                                                  'builder': {'items': ITEMS, 'start': [120, 1700, 150]}}})
        self.assertEqual(tt.positions(b), ((120.0, 1700.0, 151.5),) * 2)                   # over water, and after Teleport's
        self.assertTrue(any(x.get('label') == 'Map builder' for x in log))

    def test_refused(self):
        bad = [[{'k': 'nope', 'p': [0, 0, 0], 'r': [0, 0, 0]}], [{'k': 'cone', 'p': [0, 0], 'r': [0, 0, 0]}],
               [{'k': 'cone', 'p': [0, 0, float('nan')], 'r': [0, 0, 0]}], [{'k': 'cone', 'p': [0, 0, True], 'r': [0, 0, 0]}],
               [{'k': 'cone', 'p': [0, 0, 0], 'r': [0, 0, 0], 'f': 1}], [{'k': 'cone', 'p': [0, 0, 0], 'r': [0, 0, 0], 'g': 256}],
               [{'k': 'cone', 'p': [0, 0, 9999], 'r': [0, 0, 0]}], [{'k': 'cone', 'p': [99999, 0, 0], 'r': [0, 0, 0]}], 'x',
               [{'k': 'cone', 'p': [0, 0, 0], 'r': [0, 0, 0]}] * (placed.MAX_ITEMS + 1),
               [{'k': CAR, 'p': [0, 0, 0], 'r': [0, 0, 0]}] * (placed.MAX_VEHICLES + 1)]
        for x in bad:
            with self.assertRaises(fl.FeatureError):
                placed.apply(make(), {'items': x})
        for x in ({}, None, {'other': 1}, {'removeOthers': 1}):
            with self.assertRaises(fl.FeatureError):
                placed.apply(make(), x)

    def test_a_save_without_the_list(self):
        self.assertEqual(placed.read(tt.make())['problem'], 'layout_changed')

    def test_catalogue(self):
        """Every key and model once, every box the right way round, every group known."""
        self.assertEqual(len(placed._BY_MODEL), len(placed.OBJECTS) + len(placed.VEHICLES))
        self.assertEqual(len(placed.OBJECTS), len(placeddata.OBJECTS))
        groups, kinds = {g for g, _ in placeddata.GROUPS}, {k for k, _ in placeddata.VEHICLE_KINDS}
        for k, group, model, name, shape, colour, box, far in placeddata.OBJECTS:
            self.assertIn(group, groups)
            self.assertTrue(all(a < z for a, z in zip(box[:3], box[3:])), k)
        self.assertEqual({v[0] for v in placeddata.VEHICLES}, kinds)
        for v in placeddata.VEHICLES:                                              # measured: from a drone to an airliner
            box = v[5]
            self.assertTrue(all(0.1 < z - a < 75 for a, z in zip(box[:3], box[3:])), v[1])
            self.assertTrue(all(a < 0 < z for a, z in zip(box[:3], box[3:])), v[1])
        json.dumps(placed.catalogue())


if __name__ == '__main__':
    unittest.main()
