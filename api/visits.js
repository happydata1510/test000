// GET /api/visits : 모인 접속 기록을 JSON으로 돌려준다. (관리자 전용)
//   헤더  Authorization: Bearer <ADMIN_KEY>
//   옵션  ?date=2026-12-09  해당 날짜만
import { get, list } from '@vercel/blob';

const MAX_RECORDS = 1000;

export async function GET(request) {
  const key = process.env.ADMIN_KEY;
  if (!key || request.headers.get('authorization') !== `Bearer ${key}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const date = new URL(request.url).searchParams.get('date');
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  }

  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix: date ? `visits/${date}/` : 'visits/', cursor });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  // 최신순으로 최대 MAX_RECORDS건
  const latest = blobs.sort((a, b) => b.pathname.localeCompare(a.pathname)).slice(0, MAX_RECORDS);

  const visits = [];
  for (let i = 0; i < latest.length; i += 20) {
    const batch = latest.slice(i, i + 20).map(async (blob) => {
      const file = await get(blob.pathname, { access: 'private' });
      return file ? new Response(file.stream).json() : null;
    });
    visits.push(...(await Promise.all(batch)).filter(Boolean));
  }

  return Response.json(
    { total: blobs.length, returned: visits.length, visits },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
