import classData from "../../data/classes.json";

// 各頁共用的部位／職業標籤；職業順序與名稱取自 data/classes.json
export const slots = [
  { id: "", label: "全部" },
  { id: "weapon", label: "武器" },
  { id: "offhand", label: "副手" },
  { id: "helm", label: "頭盔" },
  { id: "chest", label: "胸甲" },
  { id: "gloves", label: "手套" },
  { id: "pants", label: "褲子" },
  { id: "boots", label: "鞋子" },
  { id: "amulet", label: "項鍊" },
  { id: "ring", label: "戒指" }
];
export const slotLabel = Object.fromEntries(slots.map(s => [s.id, s.label]));

export const classes = [
  { id: "", label: "全部" },
  ...Object.entries(classData.classes).map(([id, c]) => ({ id, label: c.label })),
  { id: "generic", label: "通用" }
];
export const classLabel = Object.fromEntries(classes.map(c => [c.id, c.label]));
// classes 空陣列 = 全職業通用
export const classTag = list => list.length ? list.map(c => classLabel[c]).join("、") : "通用";
