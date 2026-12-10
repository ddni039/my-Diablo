# d4data → data/affixes.json（S16 = 3.3.0.74415）：帶赫拉迪姆方塊分類標籤的詞綴
# 用法：同 build-legendaries.py，sparse-checkout 再加
#       json/enUS_Text/meta/StringList/AttributeDescriptions.stl.json，然後執行
#       python3 -I build-affixes.py <d4data 路徑> ../../data/affixes.json
# ponytail: 第一階段只有名稱／分類／部位，數值顯示 #。實際數值在 GameBalance 表（gbidFormula）且隨物品強度變化，第二階段再補。
#   「S16 可用」沿用傳奇威能的推論：dwFlags 128 = 停用（非官方定義）。
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from d4common import J, SLOT_TYPES, classes_of, listing, render, strings

R, OUT = sys.argv[1], sys.argv[2]
aff, stl = listing(R, 'base/meta/Affix'), listing(R, 'enUS_Text/meta/StringList')
ATTR = strings(R, stl, 'AttributeDescriptions.stl.json')
CATEGORY = {'HoradricCube_CoreStat_SkillRank': 'core', 'HoradricCube_Utility_Mobility': 'utility',
            'HoradricCube_Legendary_Utility_Mobility': 'legendary'}
SLOT_LABELS = {slot: set().union(*(J(f'{R}/json/base/meta/ItemType/{t}.itt.json')['arItemLabels'] for t in types))
               for slot, types in SLOT_TYPES.items()}

POWER = J(f'{R}/json/base/CoreTOC.dat.json')['29']  # snoID → 技能內部名稱

def param_name(a, base):
    # {VALUE1} = 技能名（nParam 指向 Power）或技能類別
    if a['__eAttribute_name__'] == 'Skill_Rank_Bonus':
        return strings(R, stl, f"power_{POWER[str(a['nParam'])]}.stl.json")['name']
    # ponytail: 技能類別的 nParam 是雜湊，對照表不在 d4data；改從檔名取，例 ..._Category_WeaponMastery → Weapon Mastery
    return re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', base.rsplit('_', 1)[-1])

def attr_text(a, base):
    # 屬性說明範本，例：+[{VALUE} * 100|1%|] Attack Speed → +#% Attack Speed；+{VALUE2} to {VALUE1} → +# to Teleport
    t = ATTR.get(a['__eAttribute_name__'])
    if not t: return None
    t = re.sub(r'\[([^\]]*)\]', lambda m: '#' + ('%' if '%' in (m.group(1).split('|') + [''])[1] else ''), t)
    if '{VALUE1}' in t: t = t.replace('{VALUE1}', param_name(a, base))
    t = re.sub(r'\{VALUE\d*\}', '#', t, flags=re.I)  # 原文偶有 {vALUE2}
    return re.sub(r'\{/?[a-z_]+\}', '', t).strip()

items, missing = [], []
for f in sorted(os.listdir(f'{R}/json/base/meta/Affix')):
    d = J(f'{R}/json/base/meta/Affix/{f}')
    cats = [CATEGORY[t['name']] for t in d.get('arAffixSkillTags') or [] if t and t.get('name') in CATEGORY]
    if not cats or d['dwFlags'] & 128: continue
    base = f[:-len('.aff.json')]
    s = strings(R, stl, f'affix_{base}.stl.json')
    if s.get('Desc'):  # 傳奇類與少數 S16 詞綴有自己的說明
        desc = render(s['Desc'], d)
    else:
        desc = '\n'.join(p for p in (attr_text(a['tAttribute'], base) for a in d.get('ptItemAffixAttributes') or []) if p)
    if not desc: missing.append(base); continue
    raw = s.get('Name')  # 只有傳奇類有名稱；命名同 build-legendaries.py
    name = (f'Aspect {raw}' if raw.startswith('of ') else f'{raw} Aspect') if raw else desc.splitlines()[0]
    items.append({'id': base.lower(), 'name': name, 'category': cats[0],
                  'classes': classes_of(d.get('fAllowedForPlayerClass')),
                  'slots': [k for k, v in SLOT_LABELS.items() if v & set(d.get('arAllowedItemLabels') or [])],
                  'description': desc})

# 同名同說明的多個版本（不同部位／職業各一檔）合併；合併後仍無部位 = 不會出現在裝備上，排除
merged = {}
for it in items:
    m = merged.setdefault((it['category'], it['name'], it['description']), dict(it, slots=[], classes=None))
    m['slots'] = [k for k in SLOT_TYPES if k in m['slots'] or k in it['slots']]
    m['classes'] = it['classes'] if m['classes'] is None else ([] if not (m['classes'] and it['classes']) else sorted(set(m['classes']) | set(it['classes'])))
items = [it for it in merged.values() if it['slots']]
items.sort(key=lambda it: (list(CATEGORY.values()).index(it['category']), len(it['classes']) != 1, it['classes'], it['name']))

print(len(items), 'items；沒有說明文字而略過', len(missing), missing[:15])
json.dump({'season': 'S16', 'source': 'DiabloTools/d4data 3.3.0.74415（遊戲檔案解包，英文）', 'items': items},
          open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# 最小檢查：已知詞綴的換算結果
by = {it['name']: it for it in items}
assert by['+# to Teleport']['classes'] == ['sorcerer'] and by['+# to Teleport']['category'] == 'core'
assert by['+# to Weapon Mastery Skills']['classes'] == ['barbarian']
assert by['#% Cooldown Reduction']['slots'] == ['offhand', 'helm', 'gloves', 'amulet', 'ring']
assert not any('{' in it['description'] for it in items)
