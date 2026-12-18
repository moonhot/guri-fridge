# 구리네 냉장고

형과 아내가 같이 쓰는 냉장고·장보기·추천 요리 웹앱. 냉장고 옆 아이패드와 두 사람의 갤럭시 폰에서 같은 데이터를 실시간으로 봅니다.

## 파일
| 파일 | 하는 일 |
|---|---|
| index.html | 화면 뼈대와 디자인 |
| app.js | 화면 동작 (넣기·사용·현황·장보기·추천, 가족 관리) |
| logic.js | 재고 계산 (소분, 유통기한, 장보기, 추천 매칭) |
| data.js | 재료 사전, 기본 유통기한, 기본 레시피 30개 |
| cloud.js | 구글 로그인, 기기 간 동기화(Firebase), AI(Gemini) |
| firebase-config.js | Firebase 연결값, 관리자 이메일 |
| firestore.rules | 데이터 보안 규칙 (Firebase 콘솔에 붙여 넣음) |
| manifest.webmanifest, *.png | 홈 화면 아이콘 |
| logic.test.js, data.test.js | 로직 테스트 (`node --test`) |

## 로그인과 가족 승인
- 관리자: ansgkr1208@gmail.com (firebase-config.js, firestore.rules 두 곳에 있음)
- 다른 계정은 로그인하면 "승인 대기"가 되고, 관리자 화면 메인 맨 아래 **👪 가족 관리**에서 승인하면 바로 열립니다.

## AI 열쇠 (Gemini)
- 코드에는 열쇠가 없습니다. Firestore의 `config/ai` 문서에 `key`(열쇠), `model`(gemini-3.5-flash-lite — 무료 등급에서 빠름. gemini-3.6-flash는 무료에서 응답이 멈춰서 바꿈)로 보관하고, 승인된 가족만 읽을 수 있습니다.
- 열쇠는 Google AI Studio의 guri-fridge 프로젝트에서 만든 카드 등록 없는 무료 열쇠이고, Gemini API에서만 쓰도록 제한돼 있습니다. (새 방식 열쇠라 웹사이트 주소 제한은 구글이 지원하지 않음)
- 열쇠를 바꾸려면: Firebase 콘솔 > Firestore > config > ai 문서의 key 값을 새 열쇠로 수정.

## 설치
- 아이패드: Safari로 앱 주소 열기 → 공유 → 홈 화면에 추가. 아이패드에서는 앱이 켜져 있는 동안 화면이 꺼지지 않게 해 둡니다(설정 > 디스플레이 > 자동 잠금도 '안 함' 권장).
- 갤럭시: 크롬으로 앱 주소 열기 → 메뉴(⋮) → 홈 화면에 추가(앱 설치).

## 주소
- 앱: https://moonhot.github.io/guri-fridge/
- Firebase 프로젝트: guri-fridge (Firestore 서울 리전)

## 고칠 때
0. index.html의 `?v=...` 숫자를 바꿔야 기기들이 새 파일을 바로 받아 갑니다 (캐시 방지).
1. 이 폴더의 파일을 고친 뒤 GitHub 저장소(moonhot/guri-fridge)에 같은 파일을 올리면 1~2분 뒤 앱에 반영됩니다.
2. 데이터는 Firebase에 있어서 앱을 고쳐도 지워지지 않습니다.

## v2 (2026-12-19)
- 분류 탭(재료 많은 순), 반찬 분류 추가, 양념 분류 없앰(양념은 항상 있는 걸로)
- 재료 사용 탭 없앰 → 재료 현황에서 봉지(묶음)마다 골라 사용·버림
- 버린 재료 기록, 장보기 메모 아래 '자주 버린 재료'
- 같은 재료가 냉장·냉동에 나눠 있으면 둘 다 표시
- 새 재료 이름 수정, 이모지(제미나이 자동 + 직접 변경), 분류 변경
- 유통기한 '임박'과 '지남' 따로 표시
- 아이패드 가로 화면 배치
- 기존 데이터는 그대로: 처음 열 때 자동으로 분류(애매하면 '기타')
- 처음 열 때 예전 데이터를 Firestore `households/guri-backup-v1`에 한 번 자동 백업
