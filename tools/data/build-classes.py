# 產生 data/classes.json：職業資源、特色機制（遊戲原文）、技能分類、暗金數量
# 用法：python3 -I tools/data/build-classes.py <d4data 路徑>
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
D = os.path.join(sys.argv[1], 'json/enUS_Text/meta/StringList')
J = lambda p: json.load(open(p, encoding='utf-8'))
S = lambda name: {e['szLabel']: e['szText'] for e in J(f'{D}/{name}.stl.json')['arStrings']}

def clean(t):
    # 未解析的數值變數以 # 表示（與詞綴頁一致），其餘排版標籤移除
    t = t.replace('{c_red}[PH]{/c}', '')
    t = re.sub(r'\[[^\]]*\]|\{SF_\d+\}|\{buffduration:[^}]*\}', '#', t)
    t = re.sub(r'\{/?[a-zA-Z_]+(?::[^}]*)?\}', '', t)
    return re.sub(r'\s+', ' ', t).strip()

def tut(name):
    s = S(name)
    return {'name': clean(s['title']), 'text': clean(s.get('simple_instruction_gameguide') or s['simple_instruction'])}

def power(name):
    s = S(name)
    return {'name': clean(s['name']), 'text': clean(s['desc'])}

pal, war = S('PaladinOath'), S('WarlockMechanic')
MECH = {
    'barbarian': [tut('Tutorial_ArsenalIntro'), tut('Tutorial_Class_Barb_Expertise')],
    'druid': [tut('Tutorial_Class_Druid_Spirits'), tut('Tutorial_Class_Druid_SpiritBonding')],
    'necromancer': [tut('Tutorial_Class_Necro_BookOfDead')],
    'rogue': [dict(tut('Tutorial_Class_Rogue_Specialization'),
                   options=[power(f'Power_Rogue_Talent_Mechanic_T1_N{n}') for n in (1, 2, 3)])],
    'sorcerer': [tut('Tutorial_Class_Sorceress_EnchantSlot')],
    'spiritborn': [dict(tut('Tutorial_Class_Spiritborn_Mechanic'),
                        options=[{'name': n} for n in ('Jaguar', 'Eagle', 'Gorilla', 'Centipede')])],
    'paladin': [{'name': pal['OathsTitle'], 'options': [
        {'name': pal[f'Oath{i}Name'], 'flavor': pal[f'Oath{i}Flavor'], 'text': clean(pal[f'Oath{i}Description'])}
        for i in (1, 2, 3, 4)]}],
    'warlock': [dict(tut('Tutorial_Class_Warlock_Mechanic'), options=[
        dict(power(f'Power_Warlock_ClassMechanic_{k}'), summon=clean(war[f'SummonTooltip_{tip}']))
        for k, tip in (('Legion', 'Legion'), ('Vanguard', 'Vanguard'), ('Ritualist', 'Ritualist'), ('Mastermind', 'Manipulator'))])],
}
# 資源：各職業技能說明中「產生／消耗 X」出現最多的資源名稱（2026-12 核對結果）
RESOURCE = {'barbarian': 'Fury', 'druid': 'Spirit', 'necromancer': 'Essence', 'rogue': 'Energy',
            'sorcerer': 'Mana', 'spiritborn': 'Vigor', 'paladin': 'Faith', 'warlock': 'Wrath'}

# 名稱與簡介為本站整理：只依上方遊戲資料改寫，不含背景故事；資源中文為本站譯名
INFO = {
    'barbarian': ('野蠻人', 'Barbarian', '怒氣', '可同時裝備多把武器，施放技能時自動選用最合適的那一把；擊殺怪物會提升武器專精等級，解鎖更強的加成。'),
    'druid': ('德魯伊', 'Druid', '靈力', '向各個靈獸獻上供品來解鎖德魯伊恩賜；與靈獸締結羈絆後，可再啟用該靈獸的第二項恩賜。'),
    'necromancer': ('死靈法師', 'Necromancer', '精華', '以召喚僕從作戰為特色，隨等級提升解鎖更多僕從種類與能力。'),
    'rogue': ('盜賊', 'Rogue', '能量', '升級後可接職業主線任務，完成後解鎖專精：Inner Sight、Preparation 或 Combo Points。'),
    'sorcerer': ('魔法師', 'Sorcerer', '法力', '可把技能放進附魔欄位，獲得該技能的被動版本效果。'),
    'spiritborn': ('靈巫', 'Spiritborn', '活力', '在 Spirit Hall 選擇靈獸守護者作為被動：15 級選主要、30 級選次要，可以同一位或不同守護者。'),
    'paladin': ('聖騎士', 'Paladin', '信仰', '選擇一項誓約（Oath），強化對應類型技能的打法。'),
    'warlock': ('術士', 'Warlock', '憤怒', '選擇靈魂碎片作為被動：15 級選主要、30 級選次要，每種碎片都會給予一個召喚惡魔的技能，可隨時更換。'),
}

affixes = J(f'{ROOT}/data/affixes.json')['items']
uniques = J(f'{ROOT}/data/uniques.json')['items']
out = {}
for c in RESOURCE:
    cats = sorted({m.group(1) for a in affixes if a['classes'] == [c]
                   and (m := re.fullmatch(r'\+1–2 to (.+) Skills', a['name']))})
    label, en, res_zh, intro = INFO[c]
    out[c] = {'label': label, 'en': en, 'intro': intro, 'resource_zh': res_zh, 'resource': RESOURCE[c], 'mechanics': MECH[c], 'skill_categories': cats,
              'uniques': sum(c in u['classes'] for u in uniques)}

assert all(out[c]['skill_categories'] and out[c]['uniques'] for c in out), out
for c in out:
    for m in out[c]['mechanics']:
        for t in [m.get('text', '')] + [o.get('text', '') for o in m.get('options', [])]:
            assert '{' not in t and '[' not in t, t

json.dump({'source': 'DiabloTools/d4data（遊戲檔案解包，英文）；資源依技能說明統計', 'classes': out},
          open(f'{ROOT}/data/classes.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print({c: (v['uniques'], len(v['skill_categories'])) for c, v in out.items()})
