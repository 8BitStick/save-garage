#!/usr/bin/env python3
"""Add readable names for NPC wear pieces that ui/wardrobe/npc-names.json does not already name.

Existing shop and catalogue names stay. A missing piece gets the engine wear label, or a plain
name built from its garment model when that label is still a raw garment_ code. Display only.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'engine'))
sys.path.insert(0, str(ROOT / 'tools'))

import npcpiecedata  # noqa: E402
import npcwear  # noqa: E402
import gen_npcwear  # noqa: E402

NAMES = ROOT / 'ui' / 'wardrobe' / 'npc-names.json'
CAT = {
    'shoes/feet': 'feet', 'shoes': 'feet', 'bottoms': 'bottom', 'tops': 'top',
    'glasses': 'accessory', 'hats/headwear': 'hat', 'hats': 'hat',
    'accessories-other': 'accessory', 'chains/necklaces': 'neck', 'neckwear': 'neck',
    'underwear': 'accessory', 'watches': 'watch', 'bracelets': 'bracelet',
    'piercings': 'accessory', 'rings': 'accessory', 'full-body': 'full',
    'costume': 'accessory', 'other': 'accessory', 'bags': 'accessory', 'jewellery': 'neck',
}


def raw_label(h, text):
    t = (text or '').strip()
    low = t.lower()
    return (not t) or low == h or low.startswith('garment_') or low.startswith('garment ')


def readable(h, label, cat):
    text = (label or '').strip()
    if not raw_label(h, text):
        return text
    model = ''
    people = []
    piece = npcpiecedata.PIECES.get(h)
    if piece:
        model = piece[0] or ''
        people = [npcpiecedata.PEOPLE[i][0] for i in piece[2] if 0 <= i < len(npcpiecedata.PEOPLE)]
    if not model and text.lower().startswith('garment'):
        model = text.lower().replace(' ', '_')
    return gen_npcwear._label({'model': model, 'characters': people}, cat or 'other', h)


def main():
    names = json.loads(NAMES.read_text())
    added = 0
    kept = 0
    for h, piece in npcwear.PIECES.items():
        current = names.get(h) if isinstance(names.get(h), dict) else None
        have = (current or {}).get('name')
        if isinstance(have, str) and not raw_label(h, have):
            kept += 1
            continue
        cat = piece.get('cat') or 'other'
        label = readable(h, piece.get('label'), cat)
        if not label or label.lower() == h:
            continue
        names[h] = {'cat': (current or {}).get('cat') or CAT.get(cat, 'accessory'), 'name': label}
        added += 1
    NAMES.write_text(json.dumps(dict(sorted(names.items())), separators=(',', ':'), ensure_ascii=False))
    print('kept %d existing names, added %d wear names, total %d' % (kept, added, len(names)))


if __name__ == '__main__':
    main()
