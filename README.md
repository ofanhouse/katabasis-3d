# 지옥 하강 산책 3D · 《카타바시스》

걸어 다니며 문장을 발견하는 3D 웹페이지입니다. 빌드 과정 없이 이 폴더를 그대로 올리면 됩니다.

## 1. GitHub Pages에 올리기

1. github.com에서 새 저장소를 만듭니다. (무료 계정은 Public이어야 Pages를 쓸 수 있어요)
2. 이 폴더 안의 파일을 모두 저장소 맨 위에 올립니다. `index.html`이 바로 보여야 합니다.
3. Settings → Pages → Source를 `Deploy from a branch`로, 브랜치를 `main`, 폴더를 `/ (root)`로 정하고 저장합니다.
4. 잠시 뒤 `https://계정이름.github.io/저장소이름/` 에서 열립니다.

Public 저장소의 파일(본문 문장, 표지 포함)은 누구나 볼 수 있습니다.

## 2. 다른 방문자가 보이게 하기 (선택)

GitHub Pages에는 실시간 서버가 없어서 Supabase Realtime을 씁니다. 설정하지 않으면 혼자 걷는 버전으로 열립니다.

1. supabase.com에서 프로젝트를 만듭니다. 표(테이블)는 만들 필요가 없어요.
2. 프로젝트의 URL과 공개용 키(anon 또는 publishable)를 복사합니다.
3. `live.config.js`의 `url`과 `key`에 넣습니다.
4. Realtime 설정에서 공개 채널 접근(Allow public access)이 켜져 있는지 확인합니다.

- `service_role`이나 `secret` 키는 절대 넣지 마세요.
- 주고받는 것은 방 번호, 위치, 방향, 인사 횟수, 밑줄 개수뿐입니다. 이름이나 글은 보내지 않습니다.
- 광고를 집행하기 전에 요금제의 동시 접속 수와 월간 메시지 한도를 확인하세요. 사람이 몰리면 `live.config.js`에 `herds: 8`을 추가해 방문자를 여러 무리로 나눌 수 있습니다.

## 3. 고치는 곳

| 바꿀 것 | 파일 |
|---|---|
| 문장, 쪽수, 인트로, 서점 링크 | `zones.js` |
| 실시간 방문자 설정 | `live.config.js` |
| 방의 모양과 색, 걷는 속도 | `world.js` |
| 조작과 진행 | `main.js` |
| 밑줄, 보관함, 엔딩, 결과 카드 | `collect.js` |

검색에 노출하려면 `index.html`의 `<meta name="robots" content="noindex, nofollow">` 줄을 지우세요.
