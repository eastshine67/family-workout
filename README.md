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

1. Firebase 프로젝트를 만들고 이메일/비밀번호 로그인, Firestore(서울 asia-northeast3, 프로덕션 모드)를 켭니다.
2. Firestore에 `families` 컬렉션을 만들고, 문서 ID를 가족 초대 코드(대문자·숫자 6~20자, 예: `KQ7324H2`)로 정합니다. 필드는 아무거나 하나(예: `name`).
3. `firestore.rules`를 Firestore 규칙에 붙여넣고 게시합니다. 규칙은 `families/{초대 코드}` 문서가 있을 때만 가입(`members/{uid}`)을 허용합니다.
4. 이 저장소를 Vercel에 Import 하고, 환경 변수 `VITE_FIREBASE_CONFIG`에 Firebase 웹 앱의 `firebaseConfig`를 붙여넣고 다시 배포합니다.
5. Authentication → 설정 → 승인된 도메인에 Vercel 주소를 추가합니다.
6. 각 iPhone Safari에서 배포 주소 열기 → 공유 → 홈 화면에 추가 → 가입하기(초대 코드·이메일·비밀번호·이름·프로필 사진) → 영상 가져오기.

프로필 사진은 192px JPEG(60KB 이하)로 줄여 Firestore 프로필 문서에 저장합니다. Cloud Storage는 쓰지 않습니다.

## 개발

```bash
npm install
npm run dev      # 로컬 개발 서버
npm run build    # dist/ 생성
```

미리보기용 예시 데이터 빌드: `VITE_DEMO=1 npx vite build --outDir dist-demo`
