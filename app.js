const STORAGE_KEY = 'yongdon-jigi-v1';
const CATEGORIES = {
  expense: ['🍚 식비', '☕ 카페', '🚌 교통', '🍻 모임', '📚 학업', '🛍️ 쇼핑', '🎬 문화', '📱 구독/통신', '📦 기타'],
  income: ['💵 추가 용돈', '💼 알바', '🎓 장학금', '📦 기타'],
};

const $ = (id) => document.getElementById(id);
const won = (n) => `${n.toLocaleString('ko-KR')}원`;

// 날짜는 모두 사용자의 현지 시간 기준 'YYYY-MM-DD' 문자열로 다룬다.
const toKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// 용돈 받는 날이 그 달에 없으면(예: 2월 31일) 말일로 맞춘다.
function paydayOf(year, month, payday) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(payday, lastDay));
}

// offset 0 = 이번 주기, -1 = 지난 주기. end는 다음 용돈날(주기에 포함되지 않음).
function getCycle(today, payday, offset) {
  const y = today.getFullYear();
  let m = today.getMonth();
  if (today < paydayOf(y, m, payday)) m -= 1;
  m += offset;
  return { start: paydayOf(y, m, payday), end: paydayOf(y, m + 1, payday) };
}

const daysBetween = (a, b) => Math.round((b - a) / 86400000);

const isAmount = (n) => Number.isInteger(n) && n >= 0 && n <= 100000000;

function isValidData(data) {
  const s = data && data.settings;
  return Boolean(
    s && isAmount(s.allowance) && isAmount(s.saving) &&
    Number.isInteger(s.payday) && s.payday >= 1 && s.payday <= 31 &&
    Array.isArray(data.transactions) &&
    data.transactions.every((t) =>
      t && typeof t.id === 'string' && (t.type === 'expense' || t.type === 'income') &&
      isAmount(t.amount) && typeof t.category === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.memo === 'string')
  );
}

function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const data = JSON.parse(raw);
      if (isValidData(data)) return data;
    } catch { /* 아래에서 원본을 보관한다 */ }
    // 읽을 수 없는 데이터는 덮어쓰기 전에 따로 남겨 둔다.
    localStorage.setItem(`${STORAGE_KEY}-broken`, raw);
  }
  return { settings: { allowance: 0, payday: 1, saving: 0 }, transactions: [] };
}

let state = load();
let offset = 0;
let editingId = null;

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const sum = (list, type) => list.filter((t) => t.type === type).reduce((a, t) => a + t.amount, 0);

function render() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const { allowance, payday, saving } = state.settings;
  const { start, end } = getCycle(today, payday, offset);
  const startKey = toKey(start);
  const endKey = toKey(end);
  const list = state.transactions.filter((t) => t.date >= startKey && t.date < endKey);

  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  $('cycleLabel').textContent =
    `${start.getFullYear()}.${start.getMonth() + 1}.${start.getDate()} ~ ${last.getMonth() + 1}.${last.getDate()}`;
  $('nextCycle').disabled = offset >= 0;

  const budget = allowance + sum(list, 'income') - saving;
  const spent = sum(list, 'expense');
  const left = budget - spent;

  $('statBudget').textContent = won(budget);
  $('statSpent').textContent = won(spent);
  $('statLeft').textContent = won(left);

  const ratio = budget > 0 ? spent / budget : (spent > 0 ? 1 : 0);
  const bar = $('budgetBar');
  bar.style.width = `${Math.min(ratio, 1) * 100}%`;
  bar.className = `bar-fill${ratio >= 1 ? ' over' : ratio >= 0.8 ? ' warn' : ''}`;

  let label;
  let amount;
  let hint;
  if (offset < 0) {
    label = left >= 0 ? '이 기간에 남긴 돈' : '이 기간에 초과한 돈';
    amount = Math.abs(left);
    hint = left >= 0 ? '잘 관리했어요 👏' : '예산을 넘겼어요.';
  } else if (!allowance && !budget) {
    label = '시작하기';
    amount = null;
    hint = '오른쪽 위 설정에서 한 달 용돈을 입력해 주세요.';
  } else {
    const daysLeft = daysBetween(today, end);
    const todayKey = toKey(today);
    const spentToday = sum(list.filter((t) => t.date === todayKey), 'expense');
    // 오늘 아침 기준 남은 돈을 남은 일수로 나눈 것이 하루 예산
    const daily = Math.max(0, Math.floor((left + spentToday) / daysLeft));
    const todayLeft = daily - spentToday;
    label = todayLeft >= 0 ? '오늘 더 쓸 수 있는 돈' : '오늘 예산 초과';
    amount = Math.abs(todayLeft);
    hint = left < 0
      ? `이번 달 예산을 ${won(-left)} 넘겼어요. 다음 용돈까지 D-${daysLeft}`
      : `하루 예산 ${won(daily)} · 다음 용돈까지 D-${daysLeft}`;
  }
  $('heroLabel').textContent = label;
  $('heroAmount').textContent = amount === null ? '-' : won(amount);
  $('heroAmount').classList.toggle('over', label.includes('초과'));
  $('heroHint').textContent = hint;

  renderCategories(list, spent);
  renderList(list);
}

function renderCategories(list, spent) {
  const totals = new Map();
  list.filter((t) => t.type === 'expense')
    .forEach((t) => totals.set(t.category, (totals.get(t.category) || 0) + t.amount));

  const items = [...totals].sort((a, b) => b[1] - a[1]).map(([name, total]) => {
    const percent = spent ? Math.round((total / spent) * 100) : 0;
    const li = el('li');
    const head = el('div', 'category-head');
    head.append(el('span', '', name), el('span', '', `${won(total)} · ${percent}%`));
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${percent}%`;
    bar.append(fill);
    li.append(head, bar);
    return li;
  });
  $('categoryList').replaceChildren(...(items.length ? items : [el('li', 'empty', '아직 지출이 없어요.')]));
}

function renderList(list) {
  const nodes = [];
  let day = '';
  [...list].reverse().sort((a, b) => b.date.localeCompare(a.date)).forEach((t) => {
    if (t.date !== day) {
      day = t.date;
      const [, m, d] = day.split('-').map(Number);
      nodes.push(el('p', 'day', `${m}월 ${d}일`));
    }
    const row = el('div', 'tx');
    const info = el('div', 'tx-info');
    info.append(el('p', 'tx-title', t.memo || t.category), el('p', 'tx-sub', t.category));
    const sign = t.type === 'income' ? '+' : '-';
    const edit = el('button', 'ghost', '수정');
    edit.type = 'button';
    edit.addEventListener('click', () => startEdit(t));
    const remove = el('button', 'ghost', '삭제');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      if (!confirm('이 내역을 삭제할까요?')) return;
      state.transactions = state.transactions.filter((x) => x.id !== t.id);
      if (editingId === t.id) resetForm();
      save();
      render();
    });
    row.append(info, el('span', `tx-amount ${t.type}`, `${sign}${won(t.amount)}`), edit, remove);
    nodes.push(row);
  });
  $('txList').replaceChildren(...(nodes.length ? nodes : [el('p', 'empty', '내역이 없어요.')]));
}

const selectedType = () => document.querySelector('input[name="type"]:checked').value;

function renderChips(selected) {
  const names = CATEGORIES[selectedType()];
  const chips = names.map((name, i) => {
    const label = el('label');
    const input = el('input');
    input.type = 'radio';
    input.name = 'category';
    input.value = name;
    input.checked = selected ? name === selected : i === 0;
    label.append(input, el('span', '', name));
    return label;
  });
  $('categoryChips').replaceChildren(...chips);
}

function resetForm() {
  editingId = null;
  $('txForm').reset();
  $('date').value = toKey(new Date());
  $('formTitle').textContent = '내역 추가';
  $('submitBtn').textContent = '추가하기';
  $('cancelEdit').hidden = true;
  renderChips();
}

function startEdit(t) {
  editingId = t.id;
  document.querySelector(`input[name="type"][value="${t.type}"]`).checked = true;
  renderChips(t.category);
  $('amount').value = t.amount;
  $('date').value = t.date;
  $('memo').value = t.memo;
  $('formTitle').textContent = '내역 수정';
  $('submitBtn').textContent = '저장하기';
  $('cancelEdit').hidden = false;
  $('txForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('txForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const tx = {
    id: editingId || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: selectedType(),
    amount: Number($('amount').value),
    category: document.querySelector('input[name="category"]:checked').value,
    date: $('date').value,
    memo: $('memo').value.trim(),
  };
  const index = state.transactions.findIndex((t) => t.id === tx.id);
  if (index >= 0) state.transactions[index] = tx;
  else state.transactions.push(tx);
  save();
  resetForm();
  render();
});

document.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', () => renderChips()));
$('cancelEdit').addEventListener('click', resetForm);
$('prevCycle').addEventListener('click', () => { offset -= 1; render(); });
$('nextCycle').addEventListener('click', () => { offset += 1; render(); });

$('openSettings').addEventListener('click', () => {
  const { allowance, payday, saving } = state.settings;
  $('allowance').value = allowance;
  $('payday').value = payday;
  $('saving').value = saving;
  $('settingsDialog').showModal();
});
$('closeSettings').addEventListener('click', () => $('settingsDialog').close());
$('settingsForm').addEventListener('submit', () => {
  state.settings = {
    allowance: Number($('allowance').value),
    payday: Number($('payday').value),
    saving: Number($('saving').value),
  };
  offset = 0;
  save();
  render();
});

$('exportBtn').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const a = el('a');
  a.href = url;
  a.download = `용돈지기-백업-${toKey(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!isValidData(data)) throw new Error('invalid');
    if (!confirm('지금 데이터를 백업 파일 내용으로 바꿀까요?')) return;
    state = data;
    offset = 0;
    save();
    resetForm();
    render();
    $('settingsDialog').close();
  } catch {
    alert('올바른 백업 파일이 아니에요.');
  }
});

resetForm();
render();
