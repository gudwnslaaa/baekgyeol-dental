# 백결 치과 컨셉 홈페이지 (포트폴리오용 가상 병원)

## 폴더
- `index.html` 한국어 페이지
- `en/index.html` 영어 페이지 (검색용으로 따로 만든 정적 페이지)
- `assets/img/`, `assets/video/` 이미지·영상 넣는 곳
- `image-prompts.md` 자리마다 쓸 이미지·영상 프롬프트

## 사진·영상 바꾸는 법
각 자리(`class="ph ..."` 상자) 안에 `<img>`나 `<video>`를 넣으면 회색 상자와 안내 글이 자동으로 숨겨져요.

```html
<figure class="ph" style="margin:0">
  <img src="assets/img/img-03.jpg" alt="라미네이트 후 자연스러운 미소" loading="lazy">
  ...
</figure>
```

영상은 이렇게 넣어요 (용량은 5MB 이하 mp4 권장).

```html
<video src="assets/video/img-01.mp4" poster="assets/img/img-01.jpg" autoplay muted loop playsinline></video>
```

영어 페이지에도 같은 사진을 넣으려면 `en/index.html`에서 경로 앞에 `../`를 붙이세요.

## 내 도메인에 올리기 (Cloudflare Pages)
1. Cloudflare 대시보드 > Workers & Pages > Create > Pages > Upload assets
2. 이 폴더 전체를 끌어다 놓고 Deploy
3. Custom domains에서 내 도메인 연결
4. 올린 뒤 `index.html`과 `en/index.html`의 `https://example.com`을 실제 주소로 바꿔 다시 올리기
5. `assets/og-image.jpg`(1200×630)를 넣으면 카톡·SNS 공유 미리보기가 나와요

## 실제 병원에 쓸 때 바꿀 것
- 비급여 진료비 표, 개인정보처리방침: 병원이 확인한 실제 내용으로 교체
- 지도 자리(MAP): 네이버·카카오 지도 넣기
- 카카오톡·네이버 예약 버튼: `data-ph` 링크를 실제 주소로 바꾸고 `data-ph` 속성 지우기
- 주소·전화·진료시간·의료진·사업자 정보, `<script type="application/ld+json">` 안의 병원 정보

## 포트폴리오용 스크롤 녹화
PC 크롬에서 페이지를 열고 Windows는 Win+Alt+R(Xbox Game Bar), Mac은 Cmd+Shift+5로 처음부터 끝까지 천천히 스크롤하며 녹화하면 돼요.
