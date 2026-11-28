# PinDrop Picker

물리 엔진 구슬 떨어뜨리기(Plinko)로 점심 메뉴, 커피 내기, 발표 순서, 벌칙을 정하는 무서버(Zero-Backend) 실시간 웹서비스입니다.

## 설계 아키텍처 (Design Specification)

| 계층 | 파일 | 핵심 책임 |
| :--- | :--- | :--- |
| View & Layout | `index.html`, `style.css` | 반응형 2컬럼 레이아웃, 프리셋 칩, 후보 편집기, 결과 배너 |
| Physics & Render | `physics.js` | 고정 `dt` 클램핑, 중력·반발 계수(`0.62`), 원-원 충돌 법선 반사, 콘페티 파티클 |
| Audio Synth | `audio.js` | Web Audio API 펜타토닉 음계 실시간 합성, 25ms 스로틀링, 당첨 팡파르 |
| State & Sync | `app.js` | `State` 객체 관리, `localStorage` 영속성, `URLSearchParams(?items=...)` 공유 |

## 로컬 실행
정적 파일 서버 또는 `index.html` 직접 열기로 즉시 실행됩니다.
