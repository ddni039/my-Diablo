# d4data → data/uniques.json（S16 = 3.3.0.74415）：暗金（eMagicType 2）與神話（4）裝備
# 用法：同 build-legendaries.py，sparse-checkout 再加 json/base/meta/Item/*Unique*、Affix/*nique*、
#       StringList/Item_*nique* 與 StringList/Affix_*nique*，然後執行
#       python3 -I build-uniques.py <d4data 路徑> ../../data/uniques.json
# ponytail: 遊戲資料沒有「本季可取得」的標記，同名的多個版本合併成一筆，取原版（snoID 最小）：
#   S10 混沌護甲把暗金特效移到別的部位、S14 有非神話副本，都是後加的同名檔。任一版本是神話就標神話。
#   S16 範圍：排除 S12 季節限定的 (Crucible) 版本與 dwFlags 缺 1024 的未啟用物品（推論，非官方定義）；
#   S05_BSK 物品已轉常駐（S16 攻略有用到），保留。S16 攻略用到的 66 件全部都在。
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from d4common import J, TYPE_SLOT, classes_of, listing, render, save, strings

R, OUT = sys.argv[1], sys.argv[2]
ICONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/img/uniques')
aff, stl = listing(R, 'base/meta/Affix'), listing(R, 'enUS_Text/meta/StringList')

groups = {}
for f in sorted(os.listdir(R + '/json/base/meta/Item')):
    d = J(f'{R}/json/base/meta/Item/{f}')
    t = (d.get('snoItemType') or {}).get('name')
    if d.get('eMagicType') not in (2, 4) or t not in TYPE_SLOT or not d['dwFlags'] & 1024: continue  # 缺 1024 = 未啟用（Barbarian_98「of War」套）
    base = f[:-len('.itm.json')]
    name = strings(R, stl, f'item_{base}.stl.json').get('Name')
    power = None  # 第一條有說明文字的強制詞綴 = 暗金特效
    for a in d.get('arForcedAffixes') or []:
        s = strings(R, stl, f"affix_{a['name']}.stl.json")
        if s.get('Desc') and (af := aff.get(a['name'].lower() + '.aff.json')):
            power = render(s['Desc'], J(f'{R}/json/base/meta/Affix/{af}')); break
    if not (name and power) or name.endswith('(Crucible)'): continue  # S12 季節限定版本
    g = groups.setdefault(name, {'variants': [], 'flags': [0] * 8})
    icon = next((i['hDefaultImage'] for i in d.get('tInvImages') or [] if i['hDefaultImage']), 0)
    g['variants'].append((d['__snoID__'], base, t, d['eMagicType'], power, icon))
    g['flags'] = [a or b for a, b in zip(g['flags'], d.get('fUsableByClass') or [0] * 8)]

items = []
for name, g in groups.items():
    _, base, t, _, power, icon = min(g['variants'])
    magic = max(v[3] for v in g['variants'])
    items.append({'id': re.sub(r'[^a-z0-9]+', '-', base.lower()).strip('-'), 'name': name, 'name_en': name,
                  'rarity': 'mythic' if magic == 4 else 'unique', 'slot': TYPE_SLOT[t], 'type': t,
                  'classes': classes_of(g['flags']), 'description': power})
    if os.path.exists(f'{ICONS}/{icon}.webp'): items[-1]['icon'] = f'/img/uniques/{icon}.webp'  # 圖由 build-icons.py 產生
items.sort(key=lambda it: (it['rarity'] != 'mythic', len(it['classes']) != 1, it['classes'], it['name']))
print(len(items), 'items')
# 最小檢查：已知暗金
by = {it['name']: it for it in items}
assert by['Razorplate']['slot'] == 'chest' and by['Razorplate']['rarity'] == 'unique'
assert by['Harlequin Crest']['slot'] == 'helm' and by['Harlequin Crest']['rarity'] == 'mythic'
assert not any('Crucible' in n for n in by) and 'Heart of War' not in by and 'Mantle of the Grey' in by
assert by['Condemnation']['classes'] == ['rogue'] and by['Condemnation']['slot'] == 'weapon'
assert not any('{' in it['description'] or '|' in it['description'] for it in items)
save(OUT, {'season': 'S16', 'source': 'DiabloTools/d4data 3.3.0.74415（遊戲檔案解包，英文）', 'items': items})
