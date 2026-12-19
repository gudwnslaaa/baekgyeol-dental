/* 오시는 길: 네이버 지도 (NAVER Maps JavaScript API v3)
   #nmap 의 data-ncp-key 에 네이버 클라우드 플랫폼 Maps Client ID 를 넣으면 실제 지도가 뜹니다.
   키가 없거나 인증에 실패하면 안의 안내 카드(.map-fb)가 그대로 보입니다. */
(() => {
  const el = document.getElementById('nmap');
  if (!el) return;
  const key = (el.dataset.ncpKey || '').trim();
  if (!key) return;
  const lat = parseFloat(el.dataset.lat), lng = parseFloat(el.dataset.lng);

  function fail() {
    el.classList.remove('live');
    const c = el.querySelector('.nmap-canvas');
    if (c) c.remove();
  }
  function init() {
    if (!window.naver || !naver.maps) { fail(); return; }
    const box = document.createElement('div');
    box.className = 'nmap-canvas';
    el.appendChild(box);
    const pos = new naver.maps.LatLng(lat, lng);
    const map = new naver.maps.Map(box, { center: pos, zoom: 16, scrollWheel: false, zoomControl: true });
    new naver.maps.Marker({
      position: pos,
      map,
      title: el.dataset.name || '',
      icon: { content: el.querySelector('.map-pin').outerHTML, anchor: new naver.maps.Point(14, 36) },
    });
    el.classList.add('live');
  }
  function load() {
    window.navermap_authFailure = fail;
    const s = document.createElement('script');
    s.src = 'https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=' + encodeURIComponent(key);
    s.onload = init;
    s.onerror = fail;
    document.head.appendChild(s);
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => {
      if (!es[es.length - 1].isIntersecting) return;
      io.disconnect();
      load();
    }, { rootMargin: '600px 0px' });
    io.observe(el);
  } else load();
})();
