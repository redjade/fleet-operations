# 함대 대작전

[브라우저에서 플레이하기](https://redjade.github.io/fleet-operations/)

아이오와를 조종하고 다섯 개의 해상 표적을 세 번씩 맞혀 보세요. 설치나 계정 없이 혼자 훈련할 수 있습니다. WebGL 2를 지원하는 브라우저가 필요합니다.

| 동작 | 조작 |
| --- | --- |
| 항해 | 바다 또는 오른쪽 해도 클릭 |
| 표적 선택 | 해도의 빨간 점 또는 부표 클릭 |
| 주포 발사 | 발사 버튼 또는 스페이스 |
| 수상기 출격 | 수상기 버튼 또는 F |
| 둘러보기 | 드래그, 휠, 두 손가락 확대 |
| 함선 대백과 | 배 또는 대백과 버튼 클릭 |
| 일시정지와 관찰 | P |
| 해도와 기본 시점 | M으로 전환, R로 복귀 |

훈련용 모형과 이동 속도, 사격 간격 등은 게임에 맞춰 단순화했습니다.

## 로컬 실행

Node.js 26 환경에서 `npm ci --ignore-scripts` 후 `npm run dev`로 실행합니다.
`npm run build`로 정적 웹 파일을 만듭니다.

## 저작권

직접 작성한 소스와 절차적으로 생성하는 함선, 항공기, 지형, 수면 그래픽에는 [MIT 라이선스](LICENSE)를 적용합니다.
외부 라이브러리와 아이콘의 권리는 각각의 저작권자에게 있으며 [외부 저작물 고지](public/THIRD_PARTY.txt)에 명시된 이용 조건이 적용됩니다.

함선 자료는 [미 해군의 아이오와 기록](https://www.history.navy.mil/research/histories/ship-histories/danfs/i/iowa-iii.html)과 [수상기 발사 사진 설명](https://commons.wikimedia.org/wiki/File:USS_Iowa_(BB-61)_Planes.jpg)을 참고했습니다. 사진과 도면은 배포물에 포함하지 않습니다.
