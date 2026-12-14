# build-legendaries.py / build-uniques.py 共用：讀檔、部位對應、數值公式換算
import json, math, os, re

J = lambda p: json.load(open(p, encoding='utf-8'))
CLASSES = ['sorcerer', 'druid', 'barbarian', 'rogue', 'necromancer', 'spiritborn', 'paladin', 'warlock']
SLOT_TYPES = {
    'weapon': ['Axe', 'Axe2H', 'Bow', 'Crossbow', 'Crossbow2H', 'Dagger', 'Flail', 'Glaive', 'Mace', 'Mace2H', 'Mace2HDruid',
               'Polearm', 'Quarterstaff', 'Scythe', 'Scythe2H', 'Staff', 'StaffDruid', 'StaffSorcerer', 'Sword', 'Sword2H', 'Wand'],
    'offhand': ['Shield', 'ShieldHTH', 'Focus', 'FocusBookOffHand', 'OffHandTotem', 'DaggerOffHand'],
    'helm': ['Helm'], 'chest': ['ChestArmor'], 'gloves': ['Gloves'], 'pants': ['Legs'], 'boots': ['Boots'],
    'amulet': ['Amulet'], 'ring': ['Ring'],
}
TYPE_SLOT = {t: slot for slot, types in SLOT_TYPES.items() for t in types}

def listing(R, sub):
    return {f.lower(): f for f in os.listdir(f'{R}/json/{sub}')}

def classes_of(flags):
    cls = [CLASSES[i] for i, v in enumerate(flags or []) if v]
    return [] if len(cls) in (0, len(CLASSES)) else cls  # 空陣列 = 全職業通用

FN = {'FLOOR': math.floor, 'CEIL': math.ceil, 'MIN': min, 'MAX': max, 'ROUND': round}

def ev(formula, rank, hi=False):
    # 只認得數字、運算符號與白名單函式，其他一律拒絕。
    # 暗金的隨機範圍 Float*Range*(…, 最小, 最大, 間隔)：hi=False 取最小、True 取最大
    expr = formula.replace('CurrentLegendaryRank()', str(rank)).replace('SharedRandomFloat()', '0')
    def name(m):
        n = m.group(0).upper()
        if n.startswith('FLOAT') and 'RANGE' in n: return 'RANGE'
        if n in FN: return n
        raise ValueError(formula)
    expr = re.sub(r'[A-Za-z_]\w*', name, expr)
    return eval(expr, {'__builtins__': {}}, dict(FN, RANGE=lambda *a: a[-2] if hi else a[-3]))

def fmt(v, spec):
    dec = int(m.group(1)) if (m := re.match(r'(\d)', spec)) else 0
    s = f'{v:.{dec}f}' if dec else f'{round(v):d}' if abs(v - round(v)) < 1e-6 else f'{v:.1f}'
    return ('+' if '+' in spec and v > 0 else '') + s

def tidy(s):
    # 單複數取複數（原文偶有前後顛倒）：|4second:seconds; 與 |4seconds;second.（無冒號，以 ; 分隔）
    s = re.sub(r'\|\d+([^:|;]*):([^;]*);', lambda m: max(m.groups(), key=len), s)
    s = re.sub(r'\|\d+([a-z]+);([a-z]+)', lambda m: max(m.groups(), key=len), s, flags=re.I)
    s = re.sub(r'\{icon:bullet[^}]*\}', '• ', s)
    return re.sub(r'\{/?[a-z_]+\}', '', s).strip()

def save(path, data):
    # 先寫暫存檔再 replace，中途失敗不會留下半個 json
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(path + '.tmp', path)

def render(desc, d):
    attrs = {a['tAttribute']['__eAttribute_name__']: a['tAttribute']['szAttributeFormula']['value'] for a in d.get('ptItemAffixAttributes', [])}
    static = d.get('arStaticValues', [])
    top = max([r for r in d.get('arMaxLegendaryRanks', []) if r] or [1])
    def val(expr, rank, hi):
        e = re.sub(r'Affix_Value_\d+', lambda m: f'({ev(attrs[m.group(0)], rank, hi)})', expr)
        e = re.sub(r'Affix\."?Static[ _]Value[ _](\d+)"?', lambda m: f'({static[int(m.group(1))]})', e)
        return ev(e, 0)
    def sub(m):
        parts = m.group(1).split('|') + ['', '']
        expr, spec = parts[0], parts[1]
        if parts[2].strip().startswith('*'): expr = f'({expr}){parts[2].strip()}'  # 例：[X/100|1%x|*100]
        pct, x = ('%' if '%' in spec else ''), ('[x]' if 'x' in spec else '')
        try:
            lo_hi = sorted({fmt(val(expr, 1, False), spec), fmt(val(expr, top, True), spec)}, key=float)
        except (KeyError, ValueError, IndexError, SyntaxError, ZeroDivisionError, TypeError):
            return '#'  # ponytail: 依角色屬性計算的數值（武器傷害、技能腳本）無法靜態算出，顯示 #
        return '–'.join(lo_hi) + pct + x
    desc = re.sub(r'\{if:[^}]*\}(.*?)(?:\{else\}(.*?))?\{/if\}', lambda m: m.group(2) or '', desc, flags=re.S)  # 只見 SF.IsMythic，分支內是顏色標籤
    s = re.sub(r'\[([^\]]+)\]', sub, desc)
    return tidy(s)

def strings(R, stl, name):
    f = stl.get(name.lower())
    return {e['szLabel']: e['szText'] for e in J(f'{R}/json/enUS_Text/meta/StringList/{f}')['arStrings']} if f else {}

if __name__ == '__main__':
    assert tidy('over 5 |4second:seconds;.') == 'over 5 seconds.'
    assert tidy('by 0.7–2.2 |4seconds;second.') == 'by 0.7–2.2 seconds.'
    assert tidy('{icon:bullet}A {c_white}B{/c_white} |1sec:secs;  ') == '• A B secs'
