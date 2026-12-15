/**
 * 최근 시청 기록: 사람별로 이 iPhone에 '영상 id → 마지막으로 연 시각'을 저장한다.
 * 예약 시트의 가로 영상 카드가 처음 열릴 때 가장 최근에 본 영상 자리로 넘겨 보여 주는 데 쓴다.
 */
const KEY = (uid: string) => `fw.lastPlayed.${uid}`;

function read(uid: string): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY(uid)) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function markWatched(uid: string, videoId: string) {
  try {
    const m = read(uid);
    m[videoId] = Date.now();
    localStorage.setItem(KEY(uid), JSON.stringify(m));
  } catch {
    /* 저장 공간이 막혀 있어도 재생은 계속 */
  }
}

/** 주어진 영상들 가운데 이 사람이 가장 최근에 본 영상 id */
export function lastWatchedAmong(uid: string, ids: string[]): string | null {
  const m = read(uid);
  let best: string | null = null;
  let at = 0;
  for (const id of ids) {
    if ((m[id] ?? 0) > at) {
      at = m[id];
      best = id;
    }
  }
  return best;
}
