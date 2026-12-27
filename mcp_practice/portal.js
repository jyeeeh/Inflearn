import http from 'node:http';
import { askAgent, AgentError } from './agent.js';

const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_BYTES = 10 * 1024;
const MAX_QUESTION_LENGTH = 200;
const ROLES = ['staff', 'seller'];

// 요청 단계에서 잘못된 입력을 알리는 오류
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const page = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>쇼핑몰 AI 도우미</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; height: 100vh; height: 100dvh; display: flex; justify-content: center;
    background: #eef1f6; color: #1f2937;
    font-family: -apple-system, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;
  }
  .app {
    width: 100%; max-width: 720px; display: flex; flex-direction: column;
    background: #fff; box-shadow: 0 0 40px rgba(0, 0, 0, .08);
  }
  header {
    display: flex; justify-content: space-between; align-items: center;
    padding: 18px 24px; border-bottom: 1px solid #e5e7eb;
  }
  h1 { margin: 0; font-size: 18px; }
  select {
    padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 8px;
    background: #fff; font-size: 14px;
  }
  #chat {
    flex: 1; overflow-y: auto; padding: 24px;
    display: flex; flex-direction: column; gap: 14px;
  }
  /* flex-shrink: 0 — 대화가 길어져도 말풍선이 찌그러지지 않게 */
  .msg {
    flex-shrink: 0; max-width: 88%; padding: 12px 16px;
    border-radius: 16px; line-height: 1.5; overflow-wrap: anywhere;
  }
  .user { align-self: flex-end; background: #2f5bea; color: #fff; }
  .bot { align-self: flex-start; background: #f3f4f6; overflow-x: auto; }
  .bot.error { background: #fef2f2; color: #b91c1c; }
  .tool {
    display: inline-block; margin-bottom: 10px; padding: 3px 10px;
    border-radius: 99px; background: #dfe7ff; color: #2447b8; font-size: 12px;
  }
  table { border-collapse: collapse; background: #fff; font-size: 14px; }
  th, td {
    padding: 9px 14px; border: 1px solid #e5e7eb;
    text-align: left; white-space: nowrap;
  }
  th { background: #f9fafb; color: #6b7280; font-weight: 600; }
  .locked { color: #9ca3af; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 24px 12px; }
  .chips button {
    padding: 7px 14px; border: 1px solid #d1d5db; border-radius: 99px;
    background: #fff; font-size: 13px; cursor: pointer;
  }
  .chips button:hover { border-color: #2f5bea; color: #2f5bea; }
  .history {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 10px 24px 8px;
  }
  .history[hidden] { display: none; }
  /* 좁은 화면에서는 줄바꿈 대신 손가락으로 밀어서 보게 */
  @media (max-width: 600px) {
    .history { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
    .history::after { content: ''; flex: 0 0 8px; }
  }
  .history-label { flex-shrink: 0; color: #9ca3af; font-size: 12px; }
  .history-item {
    flex-shrink: 0; display: flex; align-items: center;
    border-radius: 99px; background: #f3f4f6; font-size: 12px;
  }
  .history-item button { border: 0; background: none; cursor: pointer; color: #4b5563; }
  .history-q { padding: 5px 4px 5px 12px; font-size: 12px; }
  .history-q:hover { color: #2f5bea; }
  .history-del { padding: 5px 10px 5px 4px; font-size: 13px; line-height: 1; color: #9ca3af; }
  .history-del:hover { color: #b91c1c; }
  .history-clear {
    flex-shrink: 0; margin-left: auto; border: 0; background: none;
    color: #9ca3af; font-size: 12px; cursor: pointer;
  }
  .history-clear:hover { color: #4b5563; text-decoration: underline; }
  form { display: flex; gap: 10px; padding: 16px 24px; border-top: 1px solid #e5e7eb; }
  #q {
    flex: 1; min-width: 0; padding: 12px 16px;
    border: 1px solid #d1d5db; border-radius: 12px; font-size: 15px;
  }
  #send {
    padding: 0 22px; border: 0; border-radius: 12px;
    background: #2f5bea; color: #fff; font-size: 15px; cursor: pointer;
  }
  #send:disabled { background: #a5b4e8; cursor: wait; }
</style>
</head>
<body>
<div class="app">
  <header>
    <h1>🛍️ 쇼핑몰 AI 도우미</h1>
    <select id="role" aria-label="권한 선택">
      <option value="staff">일반 직원</option>
      <option value="seller">판매자</option>
    </select>
  </header>
  <div id="chat"></div>
  <div id="history" class="history" hidden></div>
  <div class="chips">
    <button type="button">최근 주문 보여줘</button>
    <button type="button">신발 찾아줘</button>
    <button type="button">가방 찾아줘</button>
    <button type="button">A-1001 배송 어디야?</button>
  </div>
  <form id="form">
    <input id="q" placeholder="궁금한 것을 물어보세요" autocomplete="off" aria-label="질문" list="history-list">
    <datalist id="history-list"></datalist>
    <button id="send">보내기</button>
  </form>
</div>
<script>
  const chat = document.getElementById('chat');
  const input = document.getElementById('q');
  const send = document.getElementById('send');
  const role = document.getElementById('role');
  const historyBar = document.getElementById('history');
  const historyList = document.getElementById('history-list');

  // 최근 질문은 이 브라우저에만 저장 (사생활 보호 모드 등에서 저장이 막혀도 화면은 동작)
  const HISTORY_KEY = 'shop-ai-history';
  const HISTORY_MAX = 6;

  function loadHistory() {
    try {
      const list = JSON.parse(localStorage.getItem(HISTORY_KEY));
      return Array.isArray(list) ? list.filter((q) => typeof q === 'string') : [];
    } catch {
      return [];
    }
  }

  function saveHistory(list) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch { /* 저장 불가 */ }
  }

  let history = loadHistory();

  function renderHistory() {
    // 입력창 자동완성 목록도 같은 기록으로 채운다
    historyList.replaceChildren(...history.map((q) => {
      const option = el('option');
      option.value = q;
      return option;
    }));

    historyBar.textContent = '';
    historyBar.hidden = history.length === 0;
    if (!history.length) return;

    historyBar.append(el('span', 'history-label', '🕘 최근'));
    history.forEach((q) => {
      const item = el('div', 'history-item');
      const pick = el('button', 'history-q', q);
      pick.type = 'button';
      pick.title = q;
      pick.addEventListener('click', () => ask(q));
      const del = el('button', 'history-del', '×');
      del.type = 'button';
      del.setAttribute('aria-label', q + ' 기록 삭제');
      del.addEventListener('click', () => {
        history = history.filter((h) => h !== q);
        saveHistory(history);
        renderHistory();
      });
      item.append(pick, del);
      historyBar.append(item);
    });
    const clear = el('button', 'history-clear', '전체 삭제');
    clear.type = 'button';
    clear.addEventListener('click', () => {
      history = [];
      saveHistory(history);
      renderHistory();
    });
    historyBar.append(clear);
  }

  // 같은 질문은 맨 앞으로 옮기고 최대 개수만 유지
  function rememberQuestion(question) {
    history = [question, ...history.filter((h) => h !== question)].slice(0, HISTORY_MAX);
    saveHistory(history);
    renderHistory();
  }

  const labels = {
    id: '번호', name: '상품명', price: '가격',
    order_no: '주문번호', item: '상품', cost: '원가', phone: '전화번호',
    status: '배송 상태', arrive_date: '도착일',
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function addMessage(type, text) {
    const box = el('div', 'msg ' + type, text);
    chat.append(box);
    chat.scrollTop = chat.scrollHeight;
    return box;
  }

  function makeTable(rows) {
    const table = el('table');
    const keys = Object.keys(rows[0]);
    const head = el('tr');
    keys.forEach((k) => head.append(el('th', '', labels[k] || k)));
    table.append(head);

    rows.forEach((row) => {
      const tr = el('tr');
      keys.forEach((k) => {
        const value = row[k];
        if (value === '*') {
          tr.append(el('td', 'locked', '🔒 비공개'));
        } else if (k === 'price' || k === 'cost') {
          tr.append(el('td', '', value.toLocaleString() + '원'));
        } else {
          tr.append(el('td', '', String(value)));
        }
      });
      table.append(tr);
    });
    return table;
  }

  function showAnswer(box, data) {
    box.textContent = '';
    box.classList.toggle('error', Boolean(data.error));
    if (data.tool) {
      box.append(el('div', 'tool', '🔧 ' + data.tool), el('br'));
    }
    let rows = null;
    try { rows = JSON.parse(data.answer); } catch { /* 일반 문장 */ }

    if (Array.isArray(rows)) {
      box.append(rows.length ? makeTable(rows) : el('span', '', '검색 결과가 없습니다.'));
    } else {
      box.append(el('span', '', data.answer));
    }
    chat.scrollTop = chat.scrollHeight;
  }

  async function ask(question) {
    if (!question || send.disabled) return;
    addMessage('user', question);
    rememberQuestion(question);
    const box = addMessage('bot', '조회 중...');
    input.value = '';
    send.disabled = true;
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, role: role.value }),
        signal: AbortSignal.timeout(20000),
      });
      let data;
      try {
        data = await res.json();
      } catch {
        data = { tool: null, answer: '서버 응답을 읽을 수 없습니다. (HTTP ' + res.status + ')', error: true };
      }
      if (!res.ok) data.error = true;
      showAnswer(box, data);
    } catch (e) {
      box.classList.add('error');
      box.textContent = e.name === 'TimeoutError'
        ? '응답이 너무 오래 걸립니다. 잠시 후 다시 시도해주세요.'
        : '서버에 연결할 수 없습니다.';
    } finally {
      send.disabled = false;
      input.focus();
    }
  }

  document.getElementById('form').addEventListener('submit', (e) => {
    e.preventDefault();
    ask(input.value.trim());
  });
  document.querySelectorAll('.chips button').forEach((b) => {
    b.addEventListener('click', () => ask(b.textContent));
  });
  role.addEventListener('change', () => {
    addMessage('bot', '권한이 "' + role.selectedOptions[0].text + '"(으)로 바뀌었습니다.');
  });

  renderHistory();
  addMessage('bot', '안녕하세요! 상품이나 주문에 대해 물어보세요.');
</script>
</body>
</html>`;

function sendJson(res, status, data) {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, '요청이 너무 큽니다.');
    chunks.push(chunk);
  }
  try {
    // 한글이 청크 경계에서 깨지지 않도록 합친 뒤 디코딩
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, '요청 형식이 올바르지 않습니다.');
  }
}

function parseAsk(body) {
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question) throw new HttpError(400, '질문을 입력해주세요.');
  if (question.length > MAX_QUESTION_LENGTH) {
    throw new HttpError(400, `질문은 ${MAX_QUESTION_LENGTH}자 이내로 입력해주세요.`);
  }
  if (!ROLES.includes(body.role)) throw new HttpError(400, '알 수 없는 권한입니다.');
  return { question, role: body.role };
}

async function handleAsk(req, res) {
  try {
    const { question, role } = parseAsk(await readBody(req));
    sendJson(res, 200, await askAgent(question, role));
  } catch (e) {
    if (e instanceof HttpError || e instanceof AgentError) {
      if (e instanceof AgentError) console.error(e.message, e.cause ?? '');
      sendJson(res, e.status, { tool: null, answer: e.message, error: true });
      return;
    }
    console.error(e);
    sendJson(res, 500, { tool: null, answer: '알 수 없는 오류가 발생했습니다.', error: true });
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/api/ask') {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      sendJson(res, 405, { tool: null, answer: 'POST 요청만 지원합니다.', error: true });
      return;
    }
    handleAsk(req, res);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(page);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`${PORT}번 포트가 이미 사용 중입니다. 다른 프로세스를 종료한 뒤 다시 실행하세요.`);
  } else {
    console.error('서버 오류:', e);
  }
  process.exit(1);
});

process.on('unhandledRejection', (e) => console.error('처리되지 않은 오류:', e));

server.listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}`));