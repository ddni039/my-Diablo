# d4data → data/affixes.json（S16 = 3.3.0.74415）：帶赫拉迪姆方塊分類標籤的詞綴
# 用法：同 build-legendaries.py，sparse-checkout 再加
#       json/enUS_Text/meta/StringList/AttributeDescriptions.stl.json 與 json/base/meta/GameBalance/AttributeFormulas.gam.json，然後執行
#       python3 -I build-affixes.py <d4data 路徑> ../../data/affixes.json
# 數值：詞綴屬性的 gbidFormula 指向 AttributeFormulas 表，依物品強度分段；取先祖裝備的物品強度 800 那段的最小～最大值。
#   ponytail: GetTotalAffixBonus()（巨型詞綴等加成）一律當 1，顯示的是一般詞綴的範圍。
#   「S16 可用」沿用傳奇威能的推論：dwFlags 128 = 停用（非官方定義）。
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from d4common import J, SLOT_TYPES, classes_of, ev, fmt, listing, render, strings

R, OUT = sys.argv[1], sys.argv[2]
aff, stl = listing(R, 'base/meta/Affix'), listing(R, 'enUS_Text/meta/StringList')
ATTR = strings(R, stl, 'AttributeDescriptions.stl.json')
CATEGORY = {'HoradricCube_CoreStat_SkillRank': 'core', 'HoradricCube_Utility_Mobility': 'utility',
            'HoradricCube_Legendary_Utility_Mobility': 'legendary'}
SLOT_LABELS = {slot: set().union(*(J(f'{R}/json/base/meta/ItemType/{t}.itt.json')['arItemLabels'] for t in types))
               for slot, types in SLOT_TYPES.items()}

IP = 800  # 先祖裝備的物品強度
FORMULA = {e['tHeader']['szName']: e['arRanges'] for t in J(f'{R}/json/base/meta/GameBalance/AttributeFormulas.gam.json')['ptData'] for e in t['tEntries']}
POWER = J(f'{R}/json/base/CoreTOC.dat.json')['29']  # snoID → 技能內部名稱

def param_name(a, base):
    # {VALUE1} = 技能名（nParam 指向 Power）或技能類別
    if a['__eAttribute_name__'] == 'Skill_Rank_Bonus':
        return strings(R, stl, f"power_{POWER[str(a['nParam'])]}.stl.json")['name']
    # ponytail: 技能類別的 nParam 是雜湊，對照表不在 d4data；改從檔名取，例 ..._Category_WeaponMastery → Weapon Mastery
    return re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', base.rsplit('_', 1)[-1])

def value_range(a):
    # 物品強度 800 所在分段的公式 → (最小, 最大)；取不到（無 gbid、依角色等級縮放）回傳 None
    g = a.get('gbidFormula')
    if not g or g['name'] not in FORMULA or a['szFlatAttribLevelFormula']['value'] != '0': return None
    f = max((r for r in FORMULA[g['name']] if r['nItemPowerRangeStart'] <= IP), key=lambda r: r['nItemPowerRangeStart'])['tFormula']['value']
    f = f.replace('GetTotalAffixBonus()', '1')
    pick = lambda i: lambda m: m.group(i)
    lo = re.sub(r'RandomInt\(([^,]+),([^)]+)\)', pick(1), re.sub(r'FloatRandomRangeWithInterval\([^,]+,([^,]+),([^)]+)\)', pick(1), f))
    hi = re.sub(r'RandomInt\(([^,]+),([^)]+)\)', pick(2), re.sub(r'FloatRandomRangeWithInterval\([^,]+,([^,]+),([^)]+)\)', pick(2), f))
    return ev(lo, 0), ev(hi, 0)

def attr_text(a, base, values=True):
    # 屬性說明範本，例：[{VALUE1}*100|1%|] Cooldown Reduction → 5.0–8.0% Cooldown Reduction；+{VALUE2} to {VALUE1} → +2–3 to Teleport
    # values=False 時數值一律 #（用來當合併同名詞綴的鍵）
    t = ATTR.get(a['__eAttribute_name__'])
    if not t: return None
    if re.search(r'\{value2\}', t, re.I): t = re.sub(r'\{value1\}', param_name(a, base), t, flags=re.I)  # 有 VALUE2 時 VALUE1 是技能名
    rng = value_range(a) if values else None
    def num(expr, spec=''):
        pct = '%' if '%' in spec else ''
        if not rng: return '#' + pct
        vals = sorted({fmt(ev(re.sub(r'\{value\d*\}', f'({v})', expr, flags=re.I), 0), spec) for v in rng}, key=float)
        return '–'.join(vals) + pct
    t = re.sub(r'\[([^\]]*)\]', lambda m: num(*(m.group(1).split('|') + [''])[:2]), t)
    t = re.sub(r'\{value\d*\}', lambda m: num(m.group(0)), t, flags=re.I)  # 原文偶有 {vALUE2}
    t = re.sub(r'\|\d+([^:|;]*):([^;]*);', lambda m: max(m.groups(), key=len), t)  # 單複數取複數，同 d4common.render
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
    tmpl = desc if s.get('Desc') else '\n'.join(p for p in (attr_text(a['tAttribute'], base, False) for a in d.get('ptItemAffixAttributes') or []) if p)
    if not desc: missing.append(base); continue
    raw = s.get('Name')  # 只有傳奇類有名稱；命名同 build-legendaries.py
    name = (f'Aspect {raw}' if raw.startswith('of ') else f'{raw} Aspect') if raw else desc.splitlines()[0]
    items.append({'id': base.lower(), 'name': name, 'category': cats[0],
                  'classes': classes_of(d.get('fAllowedForPlayerClass')),
                  'slots': [k for k, v in SLOT_LABELS.items() if v & set(d.get('arAllowedItemLabels') or [])],
                  'description': desc, 'tmpl': tmpl})

# 同名同說明（含數值）的多個版本（不同部位／職業各一檔）合併；數值不同的（例：主屬性在武器上是巨型版本）分開列。
# 合併後仍無部位 = 不會出現在裝備上，排除
merged = {}
for it in items:
    m = merged.setdefault((it['category'], it['name'], it['description']), dict(it, slots=[], classes=None))
    m['slots'] = [k for k in SLOT_TYPES if k in m['slots'] or k in it['slots']]
    m['classes'] = it['classes'] if m['classes'] is None else ([] if not (m['classes'] and it['classes']) else sorted(set(m['classes']) | set(it['classes'])))
items = [it for it in merged.values() if it['slots']]
# 算不出數值（#）的版本，若同範本已有算得出數值的版本涵蓋它的部位就不重複列（例：S16_IQM_LifeRegen）
covered = lambda it: set(it['slots']) <= {s for o in items if o is not it and o['tmpl'] == it['tmpl'] and '#' not in o['description'] for s in o['slots']}
dropped = [it['id'] for it in items if '#' in it['description'] and covered(it)]
items = [{k: v for k, v in it.items() if k != 'tmpl'} for it in items if it['id'] not in dropped]
items.sort(key=lambda it: (list(CATEGORY.values()).index(it['category']), len(it['classes']) != 1, it['classes'], it['name']))

print(len(items), 'items；沒有說明文字而略過', len(missing), missing[:15], '；已有數值版本而略過', dropped)
json.dump({'season': 'S16', 'source': 'DiabloTools/d4data 3.3.0.74415（遊戲檔案解包，英文）', 'items': items},
          open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# 最小檢查：已知詞綴的換算結果
by = {it['name']: it for it in items}
assert by['+2–3 to Teleport']['classes'] == ['sorcerer'] and by['+2–3 to Teleport']['category'] == 'core'
assert by['+1–2 to Weapon Mastery Skills']['classes'] == ['barbarian']
assert by['5.0–8.0% Cooldown Reduction']['slots'] == ['offhand', 'helm', 'gloves', 'amulet', 'ring']
assert by['69–83 Strength']['slots'] == ['helm', 'chest', 'pants', 'boots', 'ring'] and by['103–124 Strength']['slots'] == ['weapon', 'offhand', 'gloves', 'amulet']
assert not any('{' in it['description'] or '|' in it['description'] for it in items)
