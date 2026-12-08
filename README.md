# FlipTape 📼

폴더를 카세트처럼 끼우고, 클릭휠을 돌려 곡을 고르는 로컬 레트로 플레이어입니다. 장애가 나면 먼저 개인 음악이 아닌 “샘플 테이프”로 동작을 확인할 수 있습니다.

## 폴드에서 사용하기

1. Android Chrome으로 HTTPS 사이트를 열고 **음악 폴더 열기**로 내부 저장소의 음악 폴더를 고릅니다. 하위 폴더도 각각 한 테이프로 묶입니다. 브라우저가 폴더 연결 기능을 제공하지 않으면 폴더/파일 선택으로 현재 세션에 불러옵니다.
2. 앱 설치 버튼 또는 Chrome 메뉴의 **홈 화면에 추가 → 설치**를 사용하세요. 설치 가능 UI는 브라우저가 결정합니다. 첫 로드 후 앱 화면과 샘플은 오프라인으로 동작합니다.
3. 폴더 접근은 읽기 전용입니다. 지원되는 브라우저에서 폴더 참조를 기억합니다. 나중에 접근이 막히면 **폴더 다시 읽기**에서 권한을 허용하거나 같은 폴더를 다시 선택하세요. 폴딩 중 재생 유지 및 잠금 화면과 자동 다음 곡은 대상 폴드에서 직접 확인하는 것이 좋습니다.

## 조작

- **카세트:** 파일명 자연 정렬 후 앞 절반 A면, 뒤 절반 B면. REW/FF는 10초 건너뛰기; REVERSE는 반대 면 첫 곡으로 이동합니다. 한 곡은 A면만 있습니다. 설정에서 자동 뒤집기 on/off. 오디오 자체를 거꾸로 재생하지 않습니다.
- **클릭휠:** MENU → 링을 원형으로 드래그해 항목 이동 → 가운데 눌러 선택. 마우스·스크롤·방향키로도 탐색할 수 있습니다.
- **yepp풍:** LCD와 재생·감기 키 중심의 화면.
- 스킨 사이를 바꾸거나 화면을 접고 펼쳐도 같은 플레이어가 재생합니다. 설정에서 스킨 JSON을 가져오거나 기기 외관 색상과 이름으로 내 스킨을 만들 수 있습니다. 스킨은 검증된 값만 읽고 코드나 외부 링크를 실행하지 않습니다. 형식은 `{"layout":"tape","name":"Orange deck","label":"FLIPTAPE","shell":"#a49b86","display":"#ccd3a0","accent":"#ffb848","wheel":"#e3e4df"}`.
- 검색, 반복, 셔플, 즐겨찾기, 재생 대기열, 사용자 재생목록, 재생 위치 기억 지원. MP3의 일반 ID3v2 제목·아티스트·커버를 읽습니다. 종합 포맷 호환성은 브라우저가 결정합니다.
- **곡 편집:** 앱 표시 제목과 아티스트를 정정하고, 파일명을 바꾼 복사본을 다운로드합니다. 원본 파일 이름이나 태그를 디스크에서 바꾸지 않습니다.
- **커버 편집:** MP3 내장 커버가 보이면 자동 사용하며, 폴더별로 JPG/PNG/GIF/WebP를 올려 대체할 수 있습니다. 인터넷에서 받은 이미지도 파일 선택으로 추가할 수 있습니다. 저작권·계정·키에 의존하는 자동 이미지 검색은 사용하지 않습니다.
- 개인 MP3는 업로드·캐시 저장하지 않습니다. 폴더 참조, 표시 설정, 사용자 커버, 즐겨찾기, 재생목록과 재생 위치는 이 브라우저의 로컬 데이터에만 저장합니다. 기본 스킨과 함께 제공하는 짧은 생성 샘플은 실음원·외부 파일을 사용하지 않습니다.

## 배포 및 테스트

GitHub 저장소의 Settings → Pages에서 **Deploy from a branch → main → /(root)**를 선택하면 배포됩니다. 별도 서버·Firebase·API 키는 필요 없습니다. 음악이나 개인 커버를 저장소에 추가할 필요는 없습니다.

```sh
node --test core.test.mjs
python -m http.server 8385
# Open http://localhost:8385 (localhost supports Service Workers).
```

## 전체 화면 플레이어

- 오른쪽 위의 점 세 개에서 **스킨 / 음악 폴더 / 재생 설정**을 열 수 있습니다. 메뉴가 닫혀 있으면 플레이어만 보입니다.
- 카세트는 세로로 놓고, 신지의 S-DAT는 별도 남색 바디·PGM/TIME 표시·디지털 테이프 창을 갖춘 팬 스킨입니다. [공식 상품 디자인 참고](https://www.evastore.jp/shop/g/gA7083001/). 작품 이미지나 음원은 포함하지 않습니다.

## 실물 모델을 바탕으로 한 스킨

아래 모델을 참고해 본체 정면을 CSS로 다시 그렸습니다. 제품 사진이나 공식 로고 파일은 앱에 포함하지 않으며, 제조사 공식 앱이 아닙니다. 외곽 비율은 명시된 치수를 기준으로 하고, 조작부의 면적과 배치는 터치 화면용으로 조정했습니다.

| 스킨 | 정면 비율 기준 | 앱의 조작부 |
| --- | --- | --- |
| [Sony WM-EX610](https://www.sony.jp/ServiceArea/impdf/pdf/3222184011.pdf) | 77.7 × 109.1 mm | 은색 세로 본체와 LCD 유선 리모컨. REW/FF는 10초, 리버스는 폴더의 반대 면. |
| [Aiwa HS-PX1000](https://www.hifi-archiv.info/Aiwa/1993%20Aiwa%20Programm%201-93.pdf) | 76.2 × 107.5 mm | 티타늄색 본체, 재생 상태에 반응하는 스펙트럼풍 표시, 유선 리모컨. |
| [Samsung yepp YP-T5V](https://device.report/m/68769fb556178348df9cd96e533fa45ec6db2f89ac00ebbf79d68d2f81d4186d.pdf) | 23 × 54 mm | 파란 본체, LCD와 조그 버튼 내장. LCD 글자는 휴대폰에서 바로 읽도록 배치했습니다. |
| [Sony D-EJ2000](https://www.sony.co.kr/electronics/support/product/d-ej2000/manuals) | 127 × 133.8 mm | 원형 실버 덮개, RM-MC32EL을 참고한 LCD 유선 리모컨. |
| [Sony MZ-NE410](https://www.sony.com/electronics/support/other-portable-music-players-minidisc-portable/mz-ne410) | 81 × 74.4 mm | 짙은 회색 본체, 보라색 LCD와 오른쪽 조작부 내장. GROUP은 음악 폴더, MENU는 재생 설정. |

CD·MD와 카세트의 OPEN으로 덮개 안을 볼 수 있습니다. 실제 CD/MD 읽기나 녹음, Net MD 전송을 구현하지는 않으며 모든 스킨이 같은 로컬 음악을 재생합니다.

### 샘플 음원 출처

- **2018 애국가 (오케스트라) 1절** · 안익태(작곡), 박인영(편곡), 최수열(지휘), 서울시립교향악단(연주). [한국저작권위원회 공유마당](https://gongu.copyright.or.kr/gongu/wrt/wrt/view.do?menuNo=200020&wrtSn=13209173) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [위키미디어 보관본](https://commons.wikimedia.org/wiki/File:National_Anthem_of_Republic_of_Korea_2018_Orchestral_(1_Verse_Version).ogg)의 Ogg 파일을 수정 없이 사용했습니다.

### 신지의 S-DAT 음악

음악 폴더 메뉴의 **신지의 S-DAT 음악**에서 미츠이시 코토노의 「You are the only one」, 「蒼いレジェンド」를 선택할 수 있습니다. [공식 OST](https://www.evangelion.jp/1_0/ost.html) 36·37번에 수록된 극중 S-DAT 곡입니다. 음악 원본을 앱에 포함하지 않습니다. 미리 듣기는 사용자 선택 뒤 Apple Music의 공식 임베드가 제공하며, 지역·네트워크에 따라 [공식 감상 서비스](https://lnk.to/EVANGELION1-ost)를 이용할 수 있습니다. 로컬 음원이 있으면 **내 음원을 S-DAT로 재생**으로 파일을 열 수 있습니다.
