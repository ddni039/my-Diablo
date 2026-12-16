// 技能樹總點數（8 職業共用）。確認或改版時只改這個檔案；新賽季通常只要改 SEASON_RANK_POINTS。
// 查證日期：2026-12-16（S16，組建 3.3.0.74415）

// 升級：每升一級 1 點，1→70 級共 69 點。
export const LEVEL_POINTS = 69;

// 賽季位階（S16）：位階 1～4 分別給 3、4、4、3 點，共 14 點（使用者確認，2026-12-16；出處 Maxroll 賽季位階頁）
export const SEASON_RANK_POINTS = 14;

// 永恆領域聲望：本體與前一部資料片地區共 12 點，斯克沃斯再 2 點
//   暴雪官方論壇玩家說法：永恆 83 點，沒做斯克沃斯聲望是 81 點
//   https://us.forums.blizzard.com/en/d4/t/so-how-many-skill-points-are-we-supposed-to-have-now/255394
//   https://topgamecarry.com/guides/diablo-4-skovos-region/（斯克沃斯 200、500 聲望各 1 點）
// 暴雪官方公告「最多 83 點」（未拆解）：
//   https://news.blizzard.com/en-gb/article/24267729/prepare-for-the-reckoning-lord-of-hatred-draws-near
export const RENOWN_POINTS = 12;
export const SKOVOS_POINTS = 2;

export const PRESETS = [
  { id: "eternal", label: "永恆領域・聲望全完成", points: LEVEL_POINTS + RENOWN_POINTS + SKOVOS_POINTS },
  { id: "eternal-no-skovos", label: "永恆領域・未完成斯克沃斯聲望", points: LEVEL_POINTS + RENOWN_POINTS },
  { id: "season", label: "賽季領域・賽季位階全完成", points: LEVEL_POINTS + SEASON_RANK_POINTS },
  { id: "level", label: "只算升級", points: LEVEL_POINTS },
];

// 預設值，也是可設定的上限
export const MAX_POINTS = Math.max(...PRESETS.map(p => p.points));

// 網址或輸入框來的值：取整數並限制在 1～MAX_POINTS，無效時用預設值
export const clampPoints = v => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_POINTS) : MAX_POINTS;
};

// 點數對應的選項：目前選的還符合就維持（永恆、賽季同為 83 點），否則取第一個相符的，都不符就是自訂
export const presetFor = (points, current) =>
  PRESETS.find(p => p.id === current && p.points === points)?.id ?? PRESETS.find(p => p.points === points)?.id ?? "custom";
