# d4data → data/legendaries.json（S16 = 3.3.0.74415）
# 用法：git clone --filter=blob:none --no-checkout --depth 1 https://github.com/DiabloTools/d4data.git
#       sparse-checkout 取 json/base/meta/{Aspect,Affix,ItemType} 與 json/enUS_Text/meta/StringList/Affix_*，再執行
#       python3 -I build-legendaries.py <d4data 路徑> ../../data/legendaries.json
# ponytail: 「現行威能」= 詞綴旗標未設 128（363 個）。這是推論出的規則，不是官方定義：
#   S16 攻略用到的 87 個威能中有 86 個符合，例外是 Aspect of the Dire Whirlwind（見 docs/research）。改版後要重新驗證。
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from d4common import J, SLOT_TYPES, classes_of, listing, render, save, strings

R, OUT = sys.argv[1], sys.argv[2]
aff, stl = listing(R, 'base/meta/Affix'), listing(R, 'enUS_Text/meta/StringList')

# 部位：威能允許的物品標籤 ∩ 該部位物品類型的標籤 ≠ ∅ 就能裝
# 副手以「任一種副手物品可裝」為準：法器／圖騰／副手匕首帶武器標籤 0，盾牌沒有（例：Combustion 可裝法器、不能裝盾）
SLOT_LABELS = {slot: set().union(*(J(f'{R}/json/base/meta/ItemType/{t}.itt.json')['arItemLabels'] for t in types))
               for slot, types in SLOT_TYPES.items()}

items = []
for f in sorted(os.listdir(R + '/json/base/meta/Aspect')):
    n = (J(f'{R}/json/base/meta/Aspect/{f}').get('snoAffix') or {}).get('name') or ''
    af, s = aff.get(n.lower() + '.aff.json'), strings(R, stl, f'affix_{n}.stl.json')
    if not (af and s): continue
    d = J(f'{R}/json/base/meta/Affix/{af}')
    if d['dwFlags'] & 128: continue
    raw = s['Name']
    name = f'Aspect {raw}' if raw.startswith('of ') else f'{raw} Aspect'
    items.append({'id': n.lower(), 'name': name, 'name_en': name,
                  'classes': classes_of(d.get('fAllowedForPlayerClass')),
                  'slots': [k for k, v in SLOT_LABELS.items() if v & set(d.get('arAllowedItemLabels') or [])],
                  'description': render(s.get('Desc', ''), d)})
items.sort(key=lambda it: (len(it['classes']) != 1, it['classes'], it['name']))
print(len(items), 'items')
# 最小檢查：已知威能的換算結果
by = {it['id']: it for it in items}
assert by['legendary_barb_001']['description'] == 'While Berserking, your direct damage inflicts 40–60% bonus Bleeding damage over 5 seconds.'
assert '10.0–15.0%[x]' in by['legendary_barb_058_x2']['description']
assert by['legendary_barb_001']['classes'] == ['barbarian']
assert by['legendary_barb_001']['slots'] == ['weapon', 'offhand', 'gloves', 'amulet', 'ring']  # 攻擊型（副手 = 法器／圖騰）
assert not any('{' in it['description'] or '|' in it['description'] for it in items)
save(OUT, {'season': 'S16', 'sample': False, 'source': 'DiabloTools/d4data 3.3.0.74415（遊戲檔案解包，英文）', 'items': items})
