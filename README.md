# 우리 가족 운동앱

가족끼리 쓰는 운동 스케줄·기록 앱(iPhone 홈 화면 웹앱, PWA).

- 오늘 운동 계획 등록·완료 체크, 날짜별 계획
- 운동 가이드 영상: 각 iPhone 안(OPFS, 실패 시 IndexedDB)에만 저장하고 오프라인 재생, 이어보기
- 가족 현황: 이번 주 가족별 운동 점수판, 오늘 가족 운동
- 내 기록: 연속 기록, 주간 횟수·시간, 최근 12주, 월간 달력
- 영상은 어떤 서버로도 전송되지 않습니다. 서버(Firebase)에는 계획·기록·프로필만 저장됩니다.

## 구성

| 영역 | 사용 기술 |
| --- | --- |
| 화면 | React 18 + TypeScript + Vite, vite-plugin-pwa |
| 로그인·데이터 | Firebase Authentication(이메일), Cloud Firestore(오프라인 캐시) |
| 호스팅 | Vercel Hobby(무료) |

Firebase 설정이 없으면 "이 기기에만 저장" 모드로 동작합니다.

## 배포

1. Firebase 프로젝트를 만들고 이메일/비밀번호 로그인, Firestore(서울 asia-northeast3)를 켭니다.
2. `firestore.rules`의 `familyEmails()`에 가족 이메일을 적어 Firestore 규칙에 게시합니다.
3. Authentication → 사용자에서 가족 계정을 직접 만듭니다(앱에는 회원가입 화면이 없음).
4. 이 저장소를 Vercel에 Import 하고, 환경 변수 `VITE_FIREBASE_CONFIG`에 Firebase 웹 앱의 `firebaseConfig`를 붙여넣고 배포합니다.
5. 각 iPhone Safari에서 배포 주소 열기 → 공유 → 홈 화면에 추가 → 로그인 → 영상 가져오기.

## 개발

```bash
npm install
npm run dev      # 로컬 개발 서버
npm run build    # dist/ 생성
```

미리보기용 예시 데이터 빌드: `VITE_DEMO=1 npx vite build --outDir dist-demo`
