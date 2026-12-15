/**
 * 프로필 캐릭터: 사용자가 보낸 4×4 이미지를 잘라 public/characters/c01~c16.webp 로 넣었다.
 * 저장할 때는 번호(c01~c16)만 남기고, 화면에는 앱에 들어 있는 그림을 쓴다.
 * 캐릭터 이름은 고르는 화면에서만 보여 주고, 다른 화면은 프로필 이름을 쓴다.
 */
export const CHARACTERS = [
  { id: 'c01', name: '주디 홉스' },
  { id: 'c02', name: '닉 와일드' },
  { id: 'c03', name: '보고 서장' },
  { id: 'c04', name: '클로하우저' },
  { id: 'c05', name: '라이언하트 시장' },
  { id: 'c06', name: '벨웨더 부시장' },
  { id: 'c07', name: '허니 배저 박사' },
  { id: 'c08', name: '플래시' },
  { id: 'c09', name: '미스터 빅' },
  { id: 'c10', name: '프루프루' },
  { id: 'c11', name: '야크스' },
  { id: 'c12', name: '가젤' },
  { id: 'c13', name: '보니 홉스' },
  { id: 'c14', name: '스투 홉스' },
  { id: 'c15', name: '어린 기디온' },
  { id: 'c16', name: '기디온 그레이' }
] as const;

export function charSrc(id: string | null | undefined): string | null {
  if (!id || !CHARACTERS.some((c) => c.id === id)) return null;
  return `${import.meta.env.BASE_URL}characters/${id}.webp`;
}

/** 화면에 쓸 프로필 그림: 캐릭터를 골랐으면 캐릭터, 아니면 내 사진, 둘 다 없으면 null(이름 첫 글자) */
export function avatarSrc(p: { character?: string | null; photo?: string | null }): string | null {
  return charSrc(p.character) ?? p.photo ?? null;
}
