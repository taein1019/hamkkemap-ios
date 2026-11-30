# 0단계 실기기 진단 결과

## 클라우드 빌드 확인 (2026-11-30, 웹 검색)
- Codemagic 개인 계정: macOS M2 무료 500분/월. 초과 $0.095/분. 팀 계정은 무료분이 없어요. (https://docs.codemagic.io/billing/pricing/ 검색 요약)
- TestFlight 업로드: codemagic.yaml 의 `integrations.app_store_connect` + `publishing.app_store_connect.auth: integration` (https://docs.codemagic.io/yaml-publishing/app-store-connect/)
- App Store Connect 에 앱 기록을 먼저 만들어야 업로드돼요.
- **확인 못 한 것:** Codemagic 빌드 머신의 Xcode 버전 이름, `codemagic.yaml` 의 실제 동작. 첫 빌드에서 Xcode 26 이상인지 로그로 확인해요.

## 대표님이 할 일
1. Apple Developer Program 가입 (개인).
2. App Store Connect → 앱 → 새 앱: 이름 함께할지도, 번들 ID com.taeincompany.hamkkemap.
3. App Store Connect → 사용자 및 액세스 → 통합 → API 키 생성 (App Manager).
4. GitHub 에 **비공개** 저장소를 만들고 `ios-app` 폴더만 올리기. 상위 폴더는 올리지 않아요.
5. Codemagic 가입 → 저장소 연결 → 개인 계정 설정에서 API 키를 `hamkkemap-asc` 이름으로 등록.
6. "실기기 진단 빌드" 실행 → App Store Connect 의 TestFlight 에 본인을 내부 테스터로 추가 → 아이폰에서 설치.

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

## 판정
(시험 뒤에 적어요)
