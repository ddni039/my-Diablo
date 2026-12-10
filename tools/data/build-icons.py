# 遊戲貼圖 → web/public/img/uniques/<圖示雜湊>.webp（暗金／神話裝備圖示）
# 用法：python3 build-icons.py <d4data 路徑> <Windows 抽出的 files 資料夾> ../../web/public/img/uniques
#   d4data 需 sparse-checkout '/json/base/meta/Texture/2DInventory_*'（圖示在合集貼圖中的位置）
#   跑完再執行 build-uniques.py，它會替有圖的裝備加上 icon 欄位。
# 像素格式依 rustydemon v0.9.0：eTexFormat 47 = BC1、49 = BC3；每列補齊到 64 像素（d4data serTex 大小吻合）
import glob, io, json, os, struct, sys
from PIL import Image

FOURCC = {9: b'DXT1', 10: b'DXT1', 46: b'DXT1', 47: b'DXT1', 12: b'DXT5', 49: b'DXT5'}
SIZE = 128  # 輸出最長邊（CSS 顯示 64px，2 倍清晰）

def decode(data, w, h, fmt):
    bpb = 8 if FOURCC[fmt] == b'DXT1' else 16
    bh = -(-h // 4)
    pitch = -(-w // 64) * 64  # 補齊後的寬；檔案不夠大就退回不補齊
    if len(data) < pitch // 4 * bh * bpb: pitch = -(-w // 4) * 4
    size = pitch // 4 * bh * bpb
    if len(data) < size: raise ValueError(f'資料不足 {len(data)} < {size}')
    hdr = struct.pack('<4s7I44x2I4s5I5I', b'DDS ', 124, 0x81007, bh * 4, pitch, size, 0, 0,
                      32, 4, FOURCC[fmt], 0, 0, 0, 0, 0, 0x1000, 0, 0, 0, 0)
    return Image.open(io.BytesIO(hdr + data[:size])).convert('RGBA').crop((0, 0, w, h))

def selftest():  # 用 Pillow 編出 BC3，再用 decode 還原，確認 DDS 標頭與列寬計算
    src = Image.linear_gradient('L').resize((128, 64)).convert('RGBA')
    b = io.BytesIO(); src.save(b, 'DDS', pixel_format='DXT5')
    out = decode(b.getvalue()[128:], 128, 64, 49)
    assert out.size == (128, 64) and abs(out.getpixel((5, 60))[0] - src.getpixel((5, 60))[0]) < 16

if __name__ == '__main__':
    selftest()
    R, FILES, OUT = sys.argv[1:4]
    T = {}  # 圖示雜湊 → (貼圖名, 框)
    texs = {}
    for f in glob.glob(f'{R}/json/base/meta/Texture/2DInventory_*.tex.json'):
        t = json.load(open(f, encoding='utf-8'))
        name = os.path.basename(f)[:-9]
        texs[name] = t
        for fr in t.get('ptFrame') or []: T[fr['hImageHandle']] = (name, fr)
    want = {}
    for f in glob.glob(f'{R}/json/base/meta/Item/*.itm.json'):
        d = json.load(open(f, encoding='utf-8'))
        if d.get('eMagicType') not in (2, 4): continue
        h = next((i['hDefaultImage'] for i in d.get('tInvImages') or [] if i['hDefaultImage']), 0)
        if h in T: want.setdefault(T[h][0], []).append(h)
    payload = {os.path.basename(p).lower(): p for p in glob.glob(f'{FILES}/**/*.tex', recursive=True)
               if '/payload/' in p.replace('\\', '/').lower()}
    os.makedirs(OUT, exist_ok=True)
    n, missing = 0, []
    for name, handles in sorted(want.items()):
        p = payload.get(name.lower() + '.tex')
        if not p: missing.append(name); continue
        t = texs[name]
        atlas = decode(open(p, 'rb').read(), t['dwWidth'], t['dwHeight'], t['eTexFormat'])
        assert atlas.getbbox(), f'{name} 解出來全透明，格式或列寬可能不對'
        W, H = atlas.size
        for h in set(handles):
            fr = T[h][1]
            img = atlas.crop((round(fr['flTrimU0'] * W), round(fr['flTrimV0'] * H), round(fr['flTrimU1'] * W), round(fr['flTrimV1'] * H)))
            img.thumbnail((SIZE, SIZE))
            img.save(f'{OUT}/{h}.webp', quality=82); n += 1
    print(n, 'icons;', '缺 payload：' + '、'.join(missing) if missing else '貼圖齊全')
