# Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
"""The new Wardrobe's Police section (1.70.0): writes ui/wardrobe/police-list.js.

    python3 -I tools/gen_policewear.py [--check]

What is in it, all from data Save Garage already ships: every piece of the game's own Police and SWAT outfits
(outfitdata.py), what the game's police, SWAT, deputies, rangers and crooked cops wear (charlooks.PRESETS, only the
pieces npcoutfits.pieces() has drawing data for), and pieces that are police gear by their name (npcweardata.py). Most
officers' shirts and trousers are part of the officer in the game, not clothes of their own, so there is nothing to put
on Lucia or Jason: the section says so. Left out: rings, everyday watches and glasses that anybody wears, and what
Save Garage can't name.

SETS: whole uniforms, [id, who, name, [[piece, state], ...]].
PIECES: [piece, who, state, group, name, who wears it]."""
import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'ui' / 'wardrobe' / 'police-list.js'
sys.path.insert(0, str(ROOT / 'engine'))
BASE = '44e21c90'
LAW = re.compile(r'^(s_[mf]_x_\w\w_police\w*|s_[mf]_m_dirtycops_0\d|s_m_x_aa_lightarmoredswat_00|deputy_\w+|parole_officer|'
                 r's_[mf]_x_aa_parkranger_00|s_m_x_aa_wildernessranger_00)$')
GEAR = re.compile(r'polic|\bcop\b|swat|badge|campaign hat|duty belt', re.I)
WORN = re.compile(r'Police|Dirty Cops|SWAT|Ranger|Deputy|Parole|Tactical Light')     # the names a piece may say it is worn by
# the groups, in the page's order, by the piece's own words
GROUPS = (('hats', r'\bcap\b|\bhat\b|beanie|helmet|ski mask'), ('vests', r'armou?r|vest|loadout|arm pads'), ('belts', r'belt|badge|earbuds|headphone|\bkit\b|gaiter'),
          ('tops', r'shirt|\btop\b|jacket'), ('bottoms', r'pants|jeans|trousers'), ('boots', r'boots|gloves'),
          ('glasses', r'shades|aviators|glasses'), ('watches', r'watch'))
ONLY_LAW = {'glasses', 'watches'}                 # these only when they are named after an officer
# words for pieces whose own name is a model's name
NAMES = {
    'c8d69f59': 'Police uniform hat', '72e81543': 'Police uniform hat', '03b49e0f': 'Police duty belt', 'ccffceef': 'Police duty belt',
    '1cd3b40f': 'Duty belt, black', '24844eac': 'Duty belt', 'cf058940': 'Police combat boots', '013863ac': 'Police combat boots',
    'e928138c': 'Police jeans', 'bc6fec64': 'Police jeans', '6ae6ac93': 'Police jeans', 'b66db61e': 'Police jeans', '24323a74': 'Police duty shirt',
    'a1f3e038': 'Police shirt', '24fa27f3': 'Police body armor', '7714ce5e': 'Police aviators', 'bc3515b9': 'Police aviators',
    '01f714f7': 'Police hiking boots', '0ee1c578': 'Police SWAT vest', 'dd1de611': 'Police T-shirt', '0ce3804e': 'Police T-shirt',
    'ac6b0b9b': 'Police cap', 'a7f9a1af': 'Police cap', '44977cef': 'Wide wrap shades', 'a90dd138': 'Wrap shades, black',
    'e91b96f1': 'Tactical gloves', 'e5783f10': 'Tactical boots', '4336720c': 'SWAT body armor', '5599fb5b': 'SWAT body armor',
    'f6343f87': 'SWAT arm armor', '7824ca27': 'SWAT leg armor', '4efa7dce': 'SWAT boots', 'fffc9516': 'SWAT pants',
    '3023c5cd': 'Police earpiece', '46c38801': 'Police earpiece', 'fb46e856': 'Earpiece', '7b3dc03d': 'Tactical gloves', '37afc76e': 'Campaign hat, black',
    '6a346878': 'Campaign hat, green', '5eeafd66': 'SWAT body armor', '56d51673': 'Aviators', '50b58792': 'Aviators', 'c4132fdc': 'SWAT body armor',
    'f7c1f31b': 'Long sleeve shirt', '98a2b988': 'SWAT arm pads', 'e5690c42': 'SWAT base shirt', '62aa5568': 'Tactical cargo pants', 'f4f941c2': 'Tactical boots, light',
    '098e4f2d': 'SWAT combat helmet', 'e05b6c78': 'Black ski mask', '44f79a15': 'Black ski mask', 'c59565e5': 'SWAT vest with pouches', '320ce940': 'SWAT vest with pouches', '6368ad3b': 'SWAT vest with pouches'}
KIT = ('41096158', 'b9cc5f2c', '5399c690', 'de846765', 'dfef7e78', '3223f0b7', '2a46224c')   # the parts on Jason's police vest
HIDE = {'8580b9d6', 'c3705dc9', 'c3cfb786', '514a7c62', '6efb7834', 'c19f12f7', '18f10a2c', '08e06229'}    # a look setting, hair, a base top, unnamed, a sports watch
SETS = (('j-ca6379ea-ps5', 'Police, cap and vest'), ('j-fd375f91', 'Police, uniform hat'), ('j-b8a05664', 'SWAT'),
        ('l-police-ps5', 'Police, cap and vest'), ('l-fefd631d', 'Police, uniform hat'))
TEE = {'jason': ('dd1de611', 'cf0f312f'), 'lucia': ('0ce3804e', 'f8a80346')}      # the shirt under each one's Police vest
# what an officer wears in the game, plus what is part of the officer there and so has to come from somewhere (a shirt, trousers)
NPC_SETS = (('jason', 's_m_x_aa_lightarmoredswat_00', 'SWAT, light gear', (TEE['jason'],)),
            ('jason', 'deputy_giordano', 'Deputy', (('24323a74', BASE), ('37afc76e', BASE))),
            ('jason', 's_m_m_dirtycops_01', 'Plain clothes, vest with pouches', ()),
            ('jason', 's_m_m_dirtycops_00', 'Plain clothes, badge and vest', (TEE['jason'],)),
            ('lucia', 's_f_m_dirtycops_00', 'Plain clothes, vest and belt', (TEE['lucia'],)),
            ('lucia', 's_f_x_aa_parkranger_00', 'Park ranger', (('62aa5568', BASE), ('013863ac', BASE))))
KIT_SETS = (('j-md-swat-tactical', 'SWAT, full gear'), ('l-md-swat-tactical', 'SWAT, full gear'))      # Save Garage's own (moddedlooks.py)
FIRST = ['Police, cap and vest', 'Police, uniform hat', 'SWAT', 'SWAT, full gear', 'SWAT, light gear', 'Deputy', 'Park ranger']   # then the rest


def build():
    import charlooks as L
    import moddedlooks as M
    import npcoutfits as O
    import npcweardata as W
    import outfitdata as D
    got, sets = {}, []

    def add(who, h, state, worn, own=False):
        if h in HIDE:
            return
        g = got.setdefault((who, h), {'state': state or BASE, 'worn': [], 'own': False})
        g['own'] = g['own'] or own
        if worn and worn not in g['worn']:
            g['worn'].append(worn)
    own = {}                                  # {(who, piece): its states in the game's own outfits}: the editor keeps to these
    for o in D.OUTFITS:
        for k, s in o['kits']:
            own.setdefault((o['who'], k), []).append(s)

    def fit(who, k, s):
        seen = own.get((who, k))
        return max(sorted(set(seen)), key=seen.count) if seen and s not in seen else s
    by_id = {o['id']: o for o in D.OUTFITS}
    for oid, name in SETS:
        o = by_id[oid]
        sets.append((oid, o['who'], name, [(k, s) for k, s in o['kits'] if k not in ('8580b9d6',)]))
        for k, s in o['kits']:
            add(o['who'], k, s, '', True)
    wanted = {(w, i): (n, more) for w, i, n, more in NPC_SETS}
    by_id = {x['id']: x for x in M.LOOKS}
    for lid, name in KIT_SETS:
        o = by_id[lid]
        sets.append((lid, o['who'], name, [tuple(k) for k in o['kits']]))
        for k, s in o['kits']:
            add(o['who'], k, s, '', True)
    for (who, pid), p in L.PRESETS.items():
        if not LAW.match(pid):
            continue
        worn = O.pieces(who, [tuple(k) for k in p.get('outfit') or []])[0]
        worn = [(e['hash'], fit(who, e['hash'], e.get('state') or BASE)) for e in worn if e['hash'] != '514a7c62']
        if (who, pid) in wanted:
            sets.append(('n-' + pid, who, wanted[who, pid][0], [x for x in worn if x[0] not in HIDE] + list(wanted[who, pid][1])))
        for k, s in worn:
            add(who, k, s, p['name'])
    for h, v in W.WEAR_PIECES.items():
        if GEAR.search(v['label']) and 'Security' not in v['label'] and 'Driver' not in v['label']:
            add(v['who'], h, fit(v['who'], h, BASE), (re.search(r'\(worn by (.*)\)$', v['label']) or [0, ''])[1])
    rows = []
    for (who, h), g in got.items():
        label = (W.WEAR_PIECES.get(h) or {}).get('label') or ''
        name = NAMES.get(h) or ('Police vest kit, part %d' % (KIT.index(h) + 1) if h in KIT else re.sub(r' \((?:worn by .*|costume.*)\)$', '', label))
        if not name or '_' in name:
            name = ''
        name = name.replace('Loadoutswat armor', 'SWAT vest with pouches').replace('Legswat armor', 'SWAT leg armor').replace('Casual cap', 'Police cap').replace('Beanie hat', 'Beanie')
        group = next((k for k, rx in GROUPS if re.search(rx, name, re.I)), '')
        first = (re.search(r'\(worn by (.*)\)$', label) or [0, ''])[1]
        if not name or not group or group in ONLY_LAW and not g['own'] and not re.search(r'Police|Parole|Ranger', first):
            continue
        worn = '' if g['own'] else first if WORN.search(first) else next((n for n in g['worn'] if WORN.search(n)), '')
        if name == 'Police cap' and not re.search('Police', worn) and not g['own']:
            name = 'Cap'
        rows.append((h, who, g['state'], group, name, re.sub(r' \([MF]\)(?= #|$)', '', worn)))
    order = [k for k, _ in GROUPS]
    rows.sort(key=lambda r: (r[1], order.index(r[3]), not got[r[1], r[0]]['own'], r[4], r[5], r[0]))
    q = lambda s: "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"
    line = lambda r: '  [%s],' % ', '.join(map(q, r))
    sets.sort(key=lambda s: (s[1], FIRST.index(s[2]) if s[2] in FIRST else len(FIRST)))
    text = '''// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The Police section's uniforms and pieces (1.70.0). Generated by tools/gen_policewear.py (its rules are there); do not
// edit. browse-other.js shows them. SETS: [id, who, name, [[piece, state], ...]]. PIECES: [piece, who, state, group,
// name, who wears it in the game].
export const SETS = Object.freeze([
%s
]);
export const PIECES = Object.freeze([
%s
]);
''' % ('\n'.join('  [%s, %s, %s, [%s]],' % (q(i), q(w), q(n), ', '.join("['%s', '%s']" % k for k in kits)) for i, w, n, kits in sets),
       '\n'.join(map(line, rows)))
    return text, rows, sets


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    text, rows, sets = build()
    if a.check:
        same = OUT.exists() and OUT.read_text(encoding='utf-8') == text
        print('same' if same else 'differs')
        return 0 if same else 1
    OUT.write_text(text, encoding='utf-8')
    print('%d uniforms, %d pieces' % (len(sets), len(rows)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
