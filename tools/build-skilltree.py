#!/usr/bin/env python3
"""技能樹資料建置（全部 8 個職業）。

用途：從 Wowhead 技能樹模擬器頁面找出資料端點，取出各職業的樹（只用 json.loads
      解析，不執行遠端 JS），存成 tools/data/wowhead-<slug>-raw.json；
      再向 Wowhead tooltip 端點抓每個技能（等級 1..15）與每個修飾的繁中說明，
      輸出 data/skilltree-<slug>.json，並把節點圖示下載到
      web/public/img/skilltree/。格式見 docs/plans/2026-12-14-skill-tree.md。

執行：python3 tools/build-skilltree.py            （全部職業）
      python3 tools/build-skilltree.py rogue druid （指定職業）
      （只用標準函式庫；tooltip 原始回應快取在系統暫存目錄，重跑不會重抓。）

注意：每次網路請求間隔 0.3 秒；li 對應不到 mod 或數值不一致時直接 raise，不猜。
"""
import hashlib
import html
import json
import os
import re
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CALC = "https://www.wowhead.com/diablo-4/tw/skill-tree-calc/{slug}"
DATA_KEY = 'WH.setPageData("d4.skillTreePlanner.d4.trees",'
TODAY = "2026-12-15"
ICON_DIR = ROOT / "web/public/img/skilltree"
CACHE = Path(tempfile.gettempdir()) / "skilltree-tooltip-cache"  # 重跑不用重抓；系統清暫存就重抓
TIP = "https://nether.wowhead.com/diablo-4/tw/tooltip/skill/{skill}?{q}"
UA = "Mozilla/5.0"  # 較完整的瀏覽器 UA 會被 Wowhead 防火牆回 403
DELAY, RETRIES, MAX_RANK = 0.3, 3, 15
REQS = [0]  # 實際發出的網路請求數（不含快取命中）
NUM = re.compile(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?")  # 含千分位 1,339


def fetch(url, binary=False):
    """GET 並重試；回傳 str 或 bytes。"""
    for i in range(RETRIES):
        try:
            time.sleep(DELAY)
            REQS[0] += 1
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            return data if binary else data.decode("utf-8")
        except Exception as e:
            if i == RETRIES - 1:
                raise RuntimeError(f"抓取失敗 {url}: {e}")


def tooltip(skill, q):
    """回傳 tooltip HTML（有快取）。"""
    url = TIP.format(skill=skill, q=q)
    f = CACHE / (hashlib.md5(url.encode()).hexdigest() + ".json")
    if not f.exists() or f.stat().st_size == 0:  # 空檔 = 上次被中斷
        CACHE.mkdir(parents=True, exist_ok=True)
        tmp = f.with_suffix(f".{os.getpid()}.tmp")  # 先寫暫存再改名，避免半寫入的快取檔
        tmp.write_text(fetch(url), encoding="utf-8")
        tmp.replace(f)
    return json.loads(f.read_text(encoding="utf-8"))["tooltip"]


def clean(h):
    h = re.sub(r"<br\s*/?>", "\n", h)
    h = re.sub(r"<[^>]+>", "", h)
    h = html.unescape(h).replace("[+]", "").replace("[x]", "")
    h = "\n".join(re.sub(r"[ \t ]+", " ", l).strip() for l in h.split("\n"))
    return re.sub(r"\n{3,}", "\n\n", h).strip()


def inner(h, open_re, close):
    """取 open_re 之後到 close 之間的 HTML（說明區塊內沒有巢狀 div）。"""
    m = re.search(open_re, h)
    return h[m.end():h.index(close, m.end())] if m else None


def parse(h):
    desc = clean(inner(h, r'<div class="whtt-description">', "</div>"))
    ul = inner(h, r'<ul data-format="modifiers">', "</ul>") or ""
    lis = [clean(x) for x in re.findall(r"<li[^>]*>(.*?)</li>", ul, re.S)]
    return desc, lis


def skel(t):
    return NUM.sub("#", t)


def templ(t):
    """文字 → (模板, 數值清單)。"""
    vals = []

    def sub(m):
        s = m.group().replace(",", "")
        vals.append(float(s) if "." in s else int(s))
        return "{%d}" % (len(vals) - 1)

    return NUM.sub(sub, t), vals


def pack(texts):
    """15 個等級的文字 → {tpl, vals} 或 {full}。"""
    parts = [templ(t) for t in texts]
    if all(p[0] == parts[0][0] for p in parts):
        return {"tpl": parts[0][0], "vals": [p[1] for p in parts]}
    return {"full": texts}


def by_rank(sk, ms, q_mods, own, sk_of, anomalies):
    """每個等級一次查全部修飾，用文字骨架把 li 對回 mod。"""
    desc_r, mod_r = [], {m: [] for m in ms}
    for r in range(1, MAX_RANK + 1):
        desc, lis = parse(tooltip(sk, f"rank={r}&mods={q_mods}"))
        if len(lis) != len(ms):
            raise RuntimeError(f"{sk} 等級{r} li 數 {len(lis)} != mod 數 {len(ms)}\n{lis}")
        desc_r.append(desc)
        left_m, left_l = set(ms), list(lis)
        for li in list(lis):
            c = [m for m in sk_of.get(skel(li), []) if m in left_m]
            if len(c) == 1:
                mod_r[c[0]].append(li)
                left_m.discard(c[0])
                left_l.remove(li)
            elif len(c) > 1:
                raise RuntimeError(f"{sk} 等級{r} li 對應多個 mod {c}：{li}")
        if left_l:
            if len(left_l) == 1 and len(left_m) == 1 and r > 1:
                m = left_m.pop()
                mod_r[m].append(left_l[0])
                anomalies.append(f"{sk}:{m} 等級{r} 模板改變，以唯一剩餘項目對應")
            else:
                raise RuntimeError(f"{sk} 等級{r} 對應不到 mod：{left_l} / 剩餘 mod {left_m}")
        if r == 1:
            for m in ms:  # 等級 1 的數值必須和單筆 ?mod= 一致
                if templ(mod_r[m][0]) != templ(own[m]):
                    raise RuntimeError(f"{sk}:{m} 等級1 與單筆不一致\n{mod_r[m][0]}\n{own[m]}")
    return desc_r, mod_r


def solo(sk, ms, own):
    """每個（等級, 修飾）單獨查，不受其他修飾影響。"""
    desc_r, mod_r = [], {m: [] for m in ms}
    for r in range(1, MAX_RANK + 1):
        desc_r.append(parse(tooltip(sk, f"rank={r}&mods="))[0])
        for m in ms:
            lis = parse(tooltip(sk, f"rank={r}&mods={m}"))[1]
            if len(lis) != 1:
                raise RuntimeError(f"{sk}:{m} 等級{r} 單獨查詢 li 數 {len(lis)} != 1\n{lis}")
            mod_r[m].append(lis[0])
    for m in ms:  # 等級 1 的數值必須和單筆 ?mod= 一致
        if templ(mod_r[m][0]) != templ(own[m]):
            raise RuntimeError(f"{sk}:{m} 等級1 與單筆不一致\n{mod_r[m][0]}\n{own[m]}")
    return desc_r, mod_r


def legal_combos(ms, ex):
    """所有合法的非空修飾組合（同一 exclusive 組最多一個；沒有 exclusive 的自由組合），mod 由小到大。"""
    groups, free = {}, []
    for m in ms:
        (groups.setdefault(ex[m], []) if m in ex else free).append(m)
    out = [()]
    for pool in [[(m,) , ()] for m in free] + [[(m,) for m in g] + [()] for g in groups.values()]:
        out = [tuple(sorted(a + b)) for a in out for b in pool]
    return sorted((c for c in out if c), key=lambda c: (len(c), c))


def q(sk, r, combo):
    return parse(tooltip(sk, f"rank={r}&mods={':'.join(map(str, combo))}"))


def resolve(sk, combo, single1, base1, res):
    """等級 1 選了 combo：回傳 (本體, {mod: li 位置}, li 清單)。li 對應修飾的方法：
    沒變的 li 用單選文字完全比對；剩下恰好一個直接對應；剩下多個則用「拿掉某個修飾的子組合」交叉比對。"""
    body, lis = q(sk, 1, combo)
    if len(lis) != len(combo):
        raise RuntimeError(f"{sk}+{combo} li 數 {len(lis)} != {len(combo)}\n{lis}")
    pos = {}
    for m in combo:
        same = [m2 for m2 in combo if single1[m2] == single1[m]]
        if len(same) == 1 and lis.count(single1[m]) == 1:
            pos[m] = lis.index(single1[m])
    rest = [m for m in combo if m not in pos]
    free_pos = [p for p in range(len(lis)) if p not in pos.values()]
    if len(rest) == 1:
        pos[rest[0]] = free_pos[0]
    elif len(rest) >= 2:
        # 候選：位置 p 的文字，若等於「拿掉別的修飾 r」後 x 的文字，則 p 可能屬於 x
        cand = {p: set() for p in free_pos}
        for x in rest:
            for r in rest:
                if r != x:
                    sub = res[tuple(c for c in combo if c != r)]
                    t = sub[2][sub[1][x]]
                    for p in free_pos:
                        if lis[p] == t:
                            cand[p].add(x)
        left = set(rest)
        while True:
            hit = [(p, next(iter(c & left))) for p, c in cand.items() if p not in pos.values() and len(c & left) == 1]
            if not hit:
                break
            for p, x in hit:
                if x in left and p not in pos.values():
                    pos[x] = p
                    left.discard(x)
        free = lambda: [p for p in free_pos if p not in pos.values()]
        for x in sorted(left):  # 數值被改、文字骨架沒變（例：消耗 30 → 20）
            hit = [p for p in free() if skel(lis[p]) == skel(single1[x])]
            if len(hit) == 1 and sum(skel(single1[y]) == skel(single1[x]) for y in left) == 1:
                pos[x] = hit[0]
                left.discard(x)
        if len(left) == 1:  # 只剩一行，就是它
            pos[left.pop()] = free()[0]
        if left and len({single1[x] for x in left} | {lis[p] for p in free()}) == 1:
            for x, p in zip(sorted(left), free()):  # 文字完全相同，對應哪個結果都一樣
                pos[x] = p
            left.clear()
        if left:
            raise RuntimeError(f"{sk}+{combo} 無法確定 li 對應：剩餘 mod {sorted(left)}\n{lis}\n候選 {cand}")
    return body, pos, lis


def skill_text(sk, ms, ex, text, anomalies, stat):
    """寫入 text：本體（不帶修飾）、各修飾單選文字，以及會互相影響的修飾組合。"""
    q_mods = ":".join(map(str, ms))
    own = {m: parse(tooltip(sk, f"mod={m}"))[0] for m in ms}  # 各 mod 單筆文字（等級 1）→ 骨架
    sk_of = {}
    for m, s in own.items():
        sk_of.setdefault(skel(s), []).append(m)
    base_r = [parse(tooltip(sk, f"rank={r}&mods="))[0] for r in range(1, MAX_RANK + 1)]
    fell = False
    try:
        desc_c, mod_r = by_rank(sk, ms, q_mods, own, sk_of, anomalies)
    except RuntimeError as e:
        fell = True
        anomalies.append(f"{sk} 合併查詢對應失敗，改成每個修飾單獨查詢：{str(e).splitlines()[0]}")
        desc_c, mod_r = solo(sk, ms, own)
    if not fell:  # 單選文字（?rank=r&mods=<mod>）必須和存的一致；抽查等級 1 與 15
        for r in (1, MAX_RANK):
            for m in ms:
                li = q(sk, r, (m,))[1]
                if li != [mod_r[m][r - 1]]:
                    fell = True
        if fell:
            anomalies.append(f"{sk} 合併查詢與單選文字不同，改成每個修飾單獨查詢")
            _, mod_r = solo(sk, ms, own)
    text[str(sk)] = pack(base_r)
    for m in ms:
        text[f"{sk}:{m}"] = pack(mod_r[m])
    if not ms or not (fell or desc_c[0] != base_r[0]):
        return
    stat["affected"] += 1
    single1 = {m: mod_r[m][0] for m in ms}
    res = {}
    for C in legal_combos(ms, ex):
        body, pos, lis = resolve(sk, C, single1, base_r[0], res)
        res[C] = (body, pos, lis)
        stat["combos"] += 1
        if body == base_r[0] and all(lis[pos[m]] == single1[m] for m in C):
            continue
        bodies, tx = [body], {m: [lis[pos[m]]] for m in C}
        for r in range(2, MAX_RANK + 1):
            b, ls = q(sk, r, C)
            if len(ls) != len(C):
                raise RuntimeError(f"{sk}+{C} 等級{r} li 數 {len(ls)} != {len(C)}")
            bodies.append(b)
            for m in C:
                tx[m].append(ls[pos[m]])
                if lis[pos[m]] == single1[m] and skel(ls[pos[m]]) != skel(mod_r[m][r - 1]):
                    raise RuntimeError(f"{sk}+{C} 等級{r} 位置對應不一致 mod {m}\n{ls[pos[m]]}\n{mod_r[m][r - 1]}")
        key = ":".join(map(str, C))
        if bodies != base_r:
            text[f"{sk}+{key}"] = pack(bodies)
            stat["stored"] += 1
        for m in C:
            if tx[m] != mod_r[m]:
                text[f"{sk}:{m}+{key}"] = pack(tx[m])
                stat["stored"] += 1


def fetch_trees():
    """從模擬器頁面找資料端點，回傳 {slug: tree}。"""
    page = fetch(CALC.format(slug="barbarian"))
    m = re.search(r"https://nether\.wowhead\.com/diablo-4/tw/data/skill-tree-planner\?[^\"'\s<]+", page)
    if not m:
        raise RuntimeError("頁面找不到 skill-tree-planner 資料網址")
    js = fetch(m.group().replace("&amp;", "&"))
    i = js.index(DATA_KEY) + len(DATA_KEY)
    end = re.compile(r"\);\s*(?:WH\.setPageData|$)").search(js, i)
    return {t["slug"]: t for t in json.loads(js[i:end.start()])}


def build(slug, tree):
    RAW = ROOT / f"tools/data/wowhead-{slug}-raw.json"
    OUT = ROOT / f"data/skilltree-{slug}.json"
    RAW.write_text(json.dumps({"tree": tree}, ensure_ascii=False, indent=1), encoding="utf-8")
    raw = tree["nodes"]
    req0 = REQS[0]
    mods = {}  # skill -> [mod, ...]
    for n in raw.values():
        if n["rewardType"] == 1:
            mods.setdefault(n["skill"], []).append(n["mod"])

    # ---- 節點 ----
    nodes, icons = {}, {}
    for k, n in raw.items():
        rt = n["rewardType"]
        typ = ("joint" if n.get("rootNodeType") == 2 else "hub") if rt is None else ("active" if rt == 0 else "mod")
        o = {"id": n["id"], "type": typ}
        if typ in ("hub", "joint"):
            if typ == "hub":
                name, rest = re.match(r"<span[^>]*>(.*?)</span>(.*)", n["tooltip"], re.S).groups()
                o.update(name=clean(name), desc=clean(rest), req=n["reqPointsSpent"])
            else:
                o["req"] = n["reqPointsSpent"]
        else:
            o["name"] = n["name"]
            if typ == "mod" and n.get("borderImageUrl"):
                o["variant"] = True
        o["x"], o["y"] = round(n["x"], 2), round(n["y"], 2)
        if typ in ("active", "mod"):
            o["maxRanks"], o["skill"] = n["maxRanks"], n["skill"]
            if typ == "mod":
                o["mod"] = n["mod"]
            if "exclusiveSetId" in n:
                o["exclusive"] = n["exclusiveSetId"]
            if n.get("skillTags"):
                o["tags"] = n["skillTags"]
        if typ != "joint":
            fn = n["iconUrl"].rsplit("/", 1)[1]
            icons[fn] = n["iconUrl"]
            o["icon"] = "/img/skilltree/" + fn
        o["to"] = []
        for c in n["connections"]:
            e = {"id": c["nodeId"]}
            if c.get("points"):
                e["points"] = [[round(a, 2), round(b, 2)] for a, b in c["points"]]
            o["to"].append(e)
        nodes[k] = o

    # ---- tooltip 文字 ----
    text, anomalies = {}, []
    actives = sorted({n["skill"] for n in raw.values() if n["rewardType"] == 0})
    excl = {}  # skill -> {mod: exclusiveSetId}
    for n in raw.values():
        if n["rewardType"] == 1 and "exclusiveSetId" in n:
            excl.setdefault(n["skill"], {})[n["mod"]] = n["exclusiveSetId"]
    stat = {"affected": 0, "combos": 0, "stored": 0}
    for sk in actives:
        skill_text(sk, mods.get(sk, []), excl.get(sk, {}), text, anomalies, stat)

    for k, v in text.items():
        if "full" in v:
            anomalies.append(f"{k} 模板隨等級改變，改存 full")

    # ---- 圖示 ----
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    got = 0
    for fn, url in icons.items():
        f = ICON_DIR / fn
        if not f.exists():
            f.write_bytes(fetch(url, binary=True))
            got += 1

    data = {
        "class": slug,
        "source": f"Wowhead 技能樹模擬器（{CALC.format(slug=slug)}），抓取日期 {TODAY}",
        "maxRank": MAX_RANK,
        "size": [105, round(max(n["y"] for n in raw.values()) + 6, 2)],
        "nodes": nodes,
        "text": text,
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    cnt = {}
    for n in nodes.values():
        cnt[n["type"]] = cnt.get(n["type"], 0) + 1
    print(f"== {slug} ==")
    print("受影響技能：%d，組合列舉：%d，組合 key：%d，本次網路請求：%d" % (stat["affected"], stat["combos"], stat["stored"], REQS[0] - req0))
    print("節點：", cnt, "variant：", sum(1 for n in nodes.values() if n.get("variant")))
    print("text key 數：", len(text), "（full：%d）" % sum("full" in v for v in text.values()))
    print("圖示：不重複 %d，本次新下載 %d" % (len(icons), got))
    print("異常：", *anomalies, sep="\n  " if anomalies else " 無")


def main():
    trees = fetch_trees()
    want = sys.argv[1:] or sorted(trees)
    for slug in want:
        if slug not in trees:
            raise SystemExit(f"沒有這個職業：{slug}（可用：{sorted(trees)}）")
    for slug in want:
        build(slug, trees[slug])


if __name__ == "__main__":
    main()
