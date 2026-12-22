// 雙指縮放的數學（純函式，Node 可測）。點座標 [[x,y],[x,y]] 已換成相對於視窗左上角
const gap = p => Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
const mid = p => [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2];
// 兩指幾乎重疊（距離 < 1px）不建立，否則之後除以 0 會把 NaN 寫進視角
export const pinchStart = (p, cam) => gap(p) < 1 ? null : { d: gap(p), m: mid(p), ...cam };
// 以起始狀態與目前兩指算新視角 [s, x, y]；縮放後起始中點底下的內容跟著目前中點走
export function pinchCam(pin, p, clampScale) {
  const [mx, my] = mid(p), n = clampScale(pin.s * gap(p) / pin.d);
  return [n, mx - (pin.m[0] - pin.x) * n / pin.s, my - (pin.m[1] - pin.y) * n / pin.s];
}
// 只留起點在容器內的手指（不用 targetTouches：兩指落在不同子元素時它只剩 1 指）
export const inside = (touches, has) => Array.from(touches).filter(t => has(t.target));
