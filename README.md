# 우리 가족 운동앱

가족끼리 쓰는 운동 스케줄·기록 앱(iPhone 홈 화면 웹앱, PWA).

- 오늘 운동 계획 등록·완료 체크, 날짜별 계획
- 운동 가이드 영상: 가족 서버(Firebase Storage)에 한 사람이 올리면 가족 모두 재생. 원하는 영상만 iPhone에 저장(OPFS, 실패 시 IndexedDB)해 인터넷 없이 재생, 이어보기
- 가족 현황: 이번 주 가족별 운동 점수판, 오늘 가족 운동
- 내 기록: 연속 기록, 주간 횟수·시간, 최근 12주, 월간 달력
- 서버 영상은 가족 초대 코드로 가입한 계정만 볼 수 있습니다(Storage·Firestore 보안 규칙). 지우기는 올린 사람만 가능합니다.
- Firebase 설정이 없으면 영상은 각 기기 안에만 저장됩니다.

## 구성

| 영역 | 사용 기술 |
| --- | --- |
| 화면 | React 18 + TypeScript + Vite, vite-plugin-pwa |
| 로그인·데이터 | Firebase Authentication(이메일), Cloud Firestore(오프라인 캐시) |
| 영상 | Cloud Storage for Firebase(Blaze 요금제 필요, 미국 리전 무료 구간 사용) |
| 호스팅 | Vercel Hobby(무료) |

Firebase 설정이 없으면 "이 기기에만 저장" 모드로 동작합니다.

## 배포

1. Firebase 프로젝트를 만들고 이메일/비밀번호 로그인, Firestore(서울 asia-northeast3, 프로덕션 모드)를 켭니다.
2. Firestore에 `families` 컬렉션을 만들고, 문서 ID를 가족 초대 코드(대문자·숫자 6~20자, 예: `KQ7324H2`)로 정합니다. 필드는 아무거나 하나(예: `name`).
3. `firestore.rules`를 Firestore 규칙에 붙여넣고 게시합니다. 규칙은 `families/{초대 코드}` 문서가 있을 때만 가입(`members/{uid}`)을 허용합니다.
4. 영상 저장소: 프로젝트를 Blaze 요금제로 바꾸고(예산 알림 설정 권장) Storage를 시작합니다. 위치는 무료 구간이 있는 `us-central1`·`us-east1`·`us-west1` 중 하나를 고릅니다.
5. `storage.rules`를 Storage 규칙에 붙여넣고 게시합니다. Firestore 접근 권한을 묻는 안내가 나오면 허용합니다(가족 여부를 Firestore `members`로 확인).
6. iPhone에 저장 기능용 CORS 설정: Google Cloud Shell에서 `cors.json`을 만들고 `gcloud storage buckets update gs://<버킷 이름> --cors-file=cors.json`을 실행합니다.
7. 이 저장소를 Vercel에 Import 하고, 환경 변수 `VITE_FIREBASE_CONFIG`에 Firebase 웹 앱의 `firebaseConfig`(storageBucket 포함)를 붙여넣고 다시 배포합니다.
8. Authentication → 설정 → 승인된 도메인에 Vercel 주소를 추가합니다.
9. 각 iPhone Safari에서 배포 주소 열기 → 공유 → 홈 화면에 추가 → 가입하기(초대 코드·이메일·비밀번호·이름·프로필 사진).
10. 한 사람이 영상 탭 → 영상 올리기로 서버에 올리면 가족 모두 볼 수 있습니다.

프로필 사진은 192px JPEG(60KB 이하)로 줄여 Firestore 프로필 문서에 저장합니다(Cloud Storage는 영상에만 사용).

## 개발

```bash
npm install
npm run dev      # 로컬 개발 서버
npm run build    # dist/ 생성
```

미리보기용 예시 데이터 빌드(가짜 가족 서버 포함): `VITE_DEMO=1 npx vite build --outDir dist-demo && cp demo/demo-sample.mp4 dist-demo/`
