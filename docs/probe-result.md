# 0단계 실기기 진단 결과

## 클라우드 빌드 확인 (2026-11-30, 웹 검색)
- Codemagic 개인 계정: macOS M2 무료 500분/월. 초과 $0.095/분. 팀 계정은 무료분이 없어요. (https://docs.codemagic.io/billing/pricing/ 검색 요약)
- TestFlight 업로드: codemagic.yaml 의 `integrations.app_store_connect` + `publishing.app_store_connect.auth: integration` (https://docs.codemagic.io/yaml-publishing/app-store-connect/)
- App Store Connect 에 앱 기록을 먼저 만들어야 업로드돼요.
- **확인 못 한 것:** Codemagic 빌드 머신의 Xcode 버전 이름, `codemagic.yaml` 의 실제 동작. 첫 빌드에서 Xcode 26 이상인지 로그로 확인해요.

## 대표님이 할 일 (순서대로)
1. Apple Developer Program 가입 (개인).
2. developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → + → App IDs → Explicit `com.taeincompany.hamkkemap` 등록 (추가 기능 선택 없음).
3. App Store Connect → 앱 → + → 새 앱: iOS, 함께할지도, 한국어, 위 번들 ID.
4. App Store Connect → 사용자 및 액세스 → 통합 → API 키 생성 (App Manager). `.p8` 은 한 번만 받을 수 있어요. 프로젝트 폴더 밖에 보관해요.
5. GitHub 에 **비공개** 저장소를 만들고 `ios-app` 폴더만 올리기. 상위 폴더는 올리지 않아요.
6. Codemagic 개인 계정 가입 → Add application 으로 저장소 연결 → 설정의 Integrations(Developer Portal)에서 API 키를 `hamkkemap-asc` 이름으로 등록.
7. Codemagic 의 Code signing identities → iOS certificates → Generate certificate (Apple Distribution). 받은 파일과 비밀번호는 프로젝트 폴더 밖에 보관해요.
8. developer.apple.com → Profiles → + → Distribution 의 App Store Connect → 위 번들 ID → 7번 인증서 → Generate.
9. Codemagic → Code signing identities → iOS provisioning profiles → Fetch profiles → 8번 프로필 선택.
10. "실기기 진단 빌드" 실행 → TestFlight 탭에서 Internal Testing 그룹을 만들고 본인 추가 → 아이폰의 TestFlight 앱으로 설치.

※ 7~9번이 없으면 `ios_signing` 설정이 서명 파일을 찾지 못해요. 개인 계정의 메뉴 위치는 Codemagic 문서에서 확인하지 못했어요(문서는 팀 계정 기준).

## 시험 목록 (각 줄: 진단 화면의 ①②③ 을 모두 실행)
| 경우 | ① 웹 위치/시각 | ② 자동변환 | ③ 원본 |
|---|---|---|---|
| 사진 전체 허용, HEIC | | | |
| 사진 전체 허용, JPEG | | | |
| 선택한 사진만 | | | |
| 권한 거절 | | | |
| 여러 장 (20장 이상) | | | |
| iCloud 에만 있는 사진 | | | |
| 카메라로 바로 찍기 (①) | | - | - |

추가: ④ 장소 이름·타일, ⑤ 앱 재실행 후 저장 유지, ⑥ 로그인 유지, ⑦ 업로드.

## 참고 (코드로 확인)
`@capawesome/capacitor-file-picker` 8.1.1 iOS 는 PHPicker 의 `loadFileRepresentation` 을 쓰고, **한 장이라도 실패하면 고른 전체가 실패**로 돌아와요 (ios/Plugin/FilePicker.swift). iCloud 사진 시험에서 확인해요.

## 결과 (2026-11-30, iPhone 16 Pro Max, 최신 iOS — 대표님이 알려 준 내용)
- 아이폰 카메라로 새로 찍은 사진 1장(형식 미확인): ① 위치 있음 / ② 위치 있음 / ③ 위치 없음
- 화면 캡처 사진: 위치 없음 (촬영 위치가 원래 없는 사진)
- ④ 장소 이름 HTTP 200, 지도 타일 받음
- ⑤ 앱을 껐다 켜도 저장 유지 (화면 캡처로 확인)
- 아직: 촬영 시각, 여러 장(20장 이상), iCloud 사진, 선택한 사진만·권한 거절, ⑥ 로그인 유지, ⑦ 업로드

## 판정
**관문 통과 (2026-11-30).** 이어서 ① 웹 방식으로 20~30장(오래된 사진을 섞어 달라고 안내)을 고른 시험에서 대표님이 "다 잘 나와" 라고 알려 줬어요. 장수와 iCloud 에만 있는 사진이 실제로 섞였는지는 따로 받지 않았어요.
- Task 8(전용 사진 선택)은 만들지 않아요. 출시 앱의 사진 입력은 진단의 ①과 같은 `<input type=file accept="image/*" multiple>` 이에요.
- 150장, iCloud 에만 있는 사진, 권한 제한, 로그인 유지, 업로드는 출시 빌드에서 `device-test.md` 로 확인해요.
