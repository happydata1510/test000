// 접속 기록 전송. 가계부 내용은 보내지 않는다. 실패해도 앱 사용에는 영향이 없다.
(() => {
  // 파일로 열었거나 로컬에서 실행할 때는 보내지 않는다.
  if (location.protocol !== 'https:') return;
  try {
    // 새로고침마다 쌓이지 않도록 탭 세션당 한 번만 보낸다.
    if (sessionStorage.getItem('visit-sent')) return;
    sessionStorage.setItem('visit-sent', '1');

    let visitorId = localStorage.getItem('visitor-id');
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem('visitor-id', visitorId);
    }

    fetch('/api/visit', {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({
        visitorId,
        path: location.pathname,
        referrer: document.referrer,
        screen: `${screen.width}x${screen.height}`,
        language: navigator.language,
      }),
    }).catch(() => {});
  } catch { /* 저장소를 못 쓰는 브라우저는 기록하지 않는다 */ }
})();
