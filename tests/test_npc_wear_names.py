"""NPC wear pieces have a readable name in the shipped NPC clothes index, not a bare hash."""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import synth  # noqa: F401
import npcwear

ROOT = pathlib.Path(__file__).resolve().parents[1]
NAMES = json.loads((ROOT / 'ui' / 'wardrobe' / 'npc-names.json').read_text())


class WearNames(unittest.TestCase):
    def test_every_wear_piece_has_a_readable_name(self):
        missing = []
        for h in npcwear.PIECES:
            name = (NAMES.get(h) or {}).get('name') or ''
            low = name.lower()
            if not name or low == h or low.startswith('garment_') or low.startswith('garment '):
                missing.append(h)
        self.assertEqual(missing, [], 'unnamed wear pieces: %s' % missing[:12])

    def test_existing_shop_name_is_kept(self):
        self.assertEqual(NAMES['10591fb9']['name'], "Roxy's Chain (Gold)")

    def test_curated_piece_without_a_shop_name_gets_its_label(self):
        self.assertEqual(NAMES['c3eec7e4']['name'], 'Chrome Hearts pants')

    def test_screenshot_hashes_have_names(self):
        self.assertEqual(NAMES['01400238']['name'], 'Key Lento Shark Sweatshirt (Burgundy)')
        self.assertEqual(NAMES['0186221c']['name'], 'Retro Sprunk Sweatshirt (Stained & Faded Yellow)')
        self.assertEqual(NAMES['024fa33c']['name'], 'Winged Lightning T-Shirt (White)')

    def test_no_shipped_name_is_a_hash_or_raw_garment_code(self):
        bad = []
        for h, row in NAMES.items():
            name = (row or {}).get('name') or ''
            low = name.lower()
            if not name or low == h or low.startswith('garment_') or low.startswith('garment '):
                bad.append(h)
        self.assertEqual(bad, [], 'unnamed shipped pieces: %s' % bad[:12])
