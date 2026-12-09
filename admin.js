// 접속 로그 확인 화면. 기록은 외부에서 보낸 값이므로 textContent로만 출력한다.
const $ = (id) => document.getElementById(id);

let report = null;

// 한국 시간 기준 'YYYY-MM-DD'
const dayKey = (date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(date);

function deviceOf(ua) {
  if (/iPad|Tablet/i.test(ua)) return '태블릿';
  if (/iPhone|Android.*Mobile|Mobile/i.test(ua)) return '휴대폰';
  if (/Android/i.test(ua)) return '태블릿';
  return 'PC';
}

// 순서가 중요하다: 대부분의 브라우저 문자열에 Chrome, Safari가 함께 들어 있다.
function browserOf(ua) {
  if (/KAKAOTALK/i.test(ua)) return '카카오톡';
  if (/Instagram/i.test(ua)) return '인스타그램';
  if (/NAVER/i.test(ua)) return '네이버 앱';
  if (/SamsungBrowser/i.test(ua)) return '삼성 인터넷';
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge';
  if (/Whale/i.test(ua)) return '웨일';
  if (/Firefox|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome|CriOS/.test(ua)) return 'Chrome';
  if (/Safari/.test(ua)) return 'Safari';
  return '기타';
}

function referrerOf(url) {
  if (!url) return '직접 접속';
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function countBy(list, pick) {
  const counts = new Map();
  list.forEach((item) => {
    const name = pick(item);
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function renderBars(id, entries) {
  const max = Math.max(1, ...entries.map(([, n]) => n));
  const items = entries.map(([name, n]) => {
    const li = el('li');
    li.title = `${name}: ${n}건`;
    const head = el('div', 'category-head');
    head.append(el('span', '', name), el('span', '', `${n.toLocaleString('ko-KR')}건`));
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${(n / max) * 100}%`;
    bar.append(fill);
    li.append(head, bar);
    return li;
  });
  $(id).replaceChildren(...(items.length ? items : [el('li', 'empty', '기록이 없어요.')]));
}

// 접속이 없는 날도 0건으로 보여준다.
function dailyEntries(visits, endDay) {
  const counts = new Map(countBy(visits, (v) => dayKey(new Date(v.time))));
  const end = new Date(`${endDay}T12:00:00+09:00`).getTime();
  return Array.from({ length: 14 }, (_, i) => {
    const day = dayKey(new Date(end - i * 86400000));
    return [day, counts.get(day) || 0];
  });
}

function render(data, date) {
  const visits = data.visits.filter((v) => v && !Number.isNaN(Date.parse(v.time)));
  const today = dayKey(new Date());

  $('totalCount').textContent = data.total.toLocaleString('ko-KR');
  $('visitorCount').textContent = new Set(visits.map((v) => v.visitorId)).size.toLocaleString('ko-KR');
  $('todayCount').textContent =
    date && date !== today ? '-' : visits.filter((v) => dayKey(new Date(v.time)) === today).length.toLocaleString('ko-KR');

  const days = dailyEntries(visits, date || today);
  renderBars('byDay', date ? days.slice(0, 1) : days);
  renderBars('byDevice', countBy(visits, (v) => deviceOf(v.userAgent || '')));
  renderBars('byBrowser', countBy(visits, (v) => browserOf(v.userAgent || '')));
  renderBars('byCountry', countBy(visits, (v) => v.country || '알 수 없음'));
  renderBars('byReferrer', countBy(visits, (v) => referrerOf(v.referrer)).slice(0, 10));

  const rows = visits.map((v) => {
    const tr = el('tr');
    [
      new Date(v.time).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }),
      (v.visitorId || '').slice(0, 8),
      deviceOf(v.userAgent || ''),
      browserOf(v.userAgent || ''),
      v.country || '-',
      referrerOf(v.referrer),
      v.screen || '-',
      v.language || '-',
    ].forEach((value) => tr.append(el('td', '', value)));
    tr.title = v.userAgent || '';
    return tr;
  });
  $('rows').replaceChildren(...rows);
  $('report').hidden = false;

  $('message').textContent = data.total > data.returned
    ? `전체 ${data.total}건 중 최신 ${data.returned}건을 기준으로 집계했어요.`
    : `${data.returned}건을 불러왔어요.`;
}

async function load() {
  const key = $('key').value.trim();
  const date = $('date').value;
  $('loadBtn').disabled = true;
  $('report').hidden = true;
  $('message').textContent = '불러오는 중...';
  try {
    const res = await fetch(`/api/visits${date ? `?date=${date}` : ''}`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
    });
    if (res.status === 401) throw new Error('관리자 키가 맞지 않거나 Vercel에 ADMIN_KEY가 설정되지 않았어요.');
    if (!res.ok) throw new Error(`불러오지 못했어요 (${res.status}). Vercel의 Blob 저장소 연결을 확인해 주세요.`);
    report = await res.json();
    // 이 탭을 닫으면 키는 지워진다.
    sessionStorage.setItem('admin-key', key);
    render(report, date);
  } catch (error) {
    $('message').textContent = error instanceof TypeError ? '서버에 연결할 수 없어요. 배포된 주소에서 열어주세요.' : error.message;
  } finally {
    $('loadBtn').disabled = false;
  }
}

$('loadForm').addEventListener('submit', (e) => {
  e.preventDefault();
  load();
});

$('downloadBtn').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
  const a = el('a');
  a.href = url;
  a.download = 'visits.json';
  a.click();
  URL.revokeObjectURL(url);
});

$('key').value = sessionStorage.getItem('admin-key') || '';
