# Baeyuni Distribution

배유니 런처(Helios 기반)가 사용하는 배포 저장소입니다. GitHub Pages로 서빙됩니다.

- `distribution.json` — Helios 규격 배포 인덱스 (런처가 시작 시 다운로드)
- `files/mods/required/` — 서버 필수 모드
- `files/shaderpacks/` — 셰이더팩
- `repo/` — NeoForge 설치기 생성물 (버전 매니페스트 + 패치된 클라이언트 라이브러리)

## 갱신 방법

모드를 추가/삭제하려면 `files/mods/required/`에 jar를 넣거나 빼고:

```powershell
node tools/generate-distribution.mjs
git add -A ; git commit -m "update distribution" ; git push
```

NeoForge 버전을 올리려면 `tools/generate-distribution.mjs` 상단의 `NEOFORGE_VERSION`을 수정 후 재실행하세요 (Java 21 필요, 설치기가 자동 실행됨).

push 후 GitHub Pages CDN 반영까지 1~2분 걸릴 수 있지만, 런처가 캐시 우회 쿼리를 붙이므로 Pages 배포가 끝나면 바로 반영됩니다.
