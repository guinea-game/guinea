// 업데이트 소식: what's new in the latest update, shown once to a player who hasn't seen this
// `id` yet (with a small gift), and any time again from the settings. For each new update,
// replace this with a fresh `id` (e.g. the release date) and its own list. Each line gets a
// game icon (`image`) or, for a new companion, that companion's own sprite (`outfit`).
import { uiImages } from "../assets";
import type { Outfit } from "../types";

type UpdateItem = { text: string; image?: number; outfit?: Outfit };

export const LATEST_UPDATE: { id: string; title: string; gems: number; items: UpdateItem[] } = {
  id: "2026-12-15",
  title: "기니상자, 더 자주 열려요!",
  gems: 50,
  items: [
    { image: uiImages.guineaBox, text: "4회차부터는 25스테이지·50스테이지를 클리어할 때마다 기니상자 등장 — 회차당 두 번!" },
  ],
};
