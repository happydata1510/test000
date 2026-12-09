// POST /api/visit : 접속 1건을 JSON 파일 하나로 Vercel Blob(비공개)에 저장한다.
import { put } from '@vercel/blob';

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

export async function POST(request) {
  // 다른 사이트에서 보내는 요청은 받지 않는다.
  const origin = request.headers.get('origin');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get('host')) {
    return new Response(null, { status: 403 });
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 2000) return new Response(null, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!body || typeof body !== 'object') return new Response(null, { status: 400 });

  const now = new Date();
  // 날짜별 폴더는 한국 시간 기준
  const day = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // IP 주소는 저장하지 않는다.
  const visit = {
    time: now.toISOString(),
    visitorId: text(body.visitorId, 40),
    path: text(body.path, 200),
    referrer: text(body.referrer, 200),
    screen: text(body.screen, 20),
    language: text(body.language, 20),
    userAgent: text(request.headers.get('user-agent'), 300),
    country: text(request.headers.get('x-vercel-ip-country'), 2),
  };

  await put(`visits/${day}/${now.getTime()}.json`, JSON.stringify(visit), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: true,
  });

  return new Response(null, { status: 204 });
}
