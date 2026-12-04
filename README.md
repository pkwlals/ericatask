# 모찌의 털실 숲 탈출

길을 잃은 아기 고양이 **모찌**가 매번 모양이 바뀌는 미로에서 황금 열쇠를 찾아 집으로 돌아가는 2D 픽셀 미로 탈출 게임.

- 5개 스테이지 (9×9 → 13×13 → 17×17 → 19×19 → 21×21), 제한 시간 25/40/60/70/80초
- 하트 5개를 판 전체에서 공유 (스테이지를 깨도 회복 없음)
- 생선 쿠키는 모든 스테이지 10개·1개 100점, 클리어 보너스 500점으로 통일
- 방해꾼 먼지 뭉치 "콜록이" 2/5/8/9/10마리, 부딪히면 하트 −1 — 단, 콜록이를 피해 갈 수 있는 길은 항상 보장
- 스테이지 4부터 모찌를 쫓아오는 빨간 "화난 콜록이"
- 스테이지 2부터 무적 아이템 "황금 털실 공" (5초 무적, 무적 중 콜록이 기절 +200점, 함정문은 예외)
- 스테이지 2부터 함정: 주기적으로 올라오는 가시 발판(하트 −1), 열리면 빠지는 함정문(즉사)
- 스테이지 2~5에는 어둠 구역 "그늘 숲" — 들어가 있는 동안 모찌 주변만 보임, 열쇠는 반드시 그늘 숲 안
- 5스테이지 완주 시 완주 보너스 +1000점
- 온라인 랭킹 (Supabase)
- 8비트 효과음 9종 + 직접 작곡한 배경음악 2곡 (Web Audio 합성 / 🔊·M 전체 소리, 🎵·B 배경음악 켜기·끄기)
- 조작: PC 방향키/WASD, 휴대폰 화면 방향 버튼·스와이프

## AI 에이전트 팀으로 제작
| 에이전트 | 역할 | 결과물 |
|---|---|---|
| A Game Director | 기획·밸런스 | `docs/game-design.md` |
| B Art Director | 아트 스타일·스프라이트 | `docs/art-guide.md`, `assets/`, `tools/make_sprites.py` |
| C UX/UI Designer | 화면 흐름·조작·HUD | `docs/ux-spec.md` |
| D Game Developer | 구현·Supabase·배포 | `index.html`, `style.css`, `src/` |
| E QA Tester | 테스트·수정 요청 | `docs/qa-report.md` |

각 에이전트 정의는 `agents/` 폴더(ROLE / Goal / Input / Tools / Workflow / Output / Evaluation / Constraints).

## 구조
```
index.html, style.css     게임 화면
src/main.js               게임 로직 (미로 생성, 이동, 콜록이, 그늘 숲, 화면 흐름)
src/ranking.js            랭킹 저장·조회 (Supabase, 미설정 시 이 기기에 저장)
src/config.js             Supabase URL·anon 키
src/sound.js              효과음 (Web Audio 합성)
src/music.js              배경음악 2곡 (악보 + 재생기)
assets/                   픽셀 스프라이트 (코드로 그림, 이미지 생성 AI 미사용)
fonts/                    Galmuri11 픽셀 폰트 (SIL OFL 1.1)
```

## 배포
GitHub → Vercel (빌드 설정 없음, 정적 사이트).

## 크레딧
- 폰트: [Galmuri](https://github.com/quiple/galmuri) by Lee Minseo, SIL Open Font License 1.1
