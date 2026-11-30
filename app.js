// workIn companion page: hands todos/notes to the workIn extension installed in this browser.
// Nothing is stored here and nothing is read back from workIn.
// IDs of the workIn extension builds allowed to receive from this page (store build first, then local builds).
const EXTENSION_IDS = ['plfdjomilebfoloopaonfmbchkpkldma'];
const $ = id => document.getElementById(id);
let target = null;

function send(message) {
  return new Promise((resolve, reject) => {
    if (!target) return reject(new Error('找不到 workIn 擴充功能'));
    chrome.runtime.sendMessage(target, message, reply => {
      const err = chrome.runtime.lastError;
      if (err || !reply) return reject(new Error(err?.message || 'workIn 沒有回應'));
      reply.ok ? resolve(reply) : reject(new Error(reply.error || '加入失敗'));
    });
  });
}

async function connect() {
  const status = $('status');
  if (!globalThis.chrome?.runtime?.sendMessage) {
    status.dataset.state = 'missing';
    status.textContent = '這個瀏覽器沒有裝 workIn，或 workIn 還不允許這個網址。內容不會被送出。';
    return;
  }
  for (const id of EXTENSION_IDS) {
    target = id;
    try { const r = await send({ type: 'ping' }); status.dataset.state = 'ok'; status.textContent = `已連上 workIn（${r.version}）`; return; }
    catch { target = null; }
  }
  status.dataset.state = 'missing';
  status.textContent = '找不到 workIn 擴充功能。請在裝了 workIn 的瀏覽器打開這一頁。';
}

function log(text, error = false) {
  const list = $('log'); list.querySelector('.empty')?.remove();
  const li = document.createElement('li'); li.textContent = text; if (error) li.className = 'error';
  list.prepend(li);
}

export async function addTodo({ title, url = '' }) {
  const r = await send({ type: 'add_todo', title, url });
  log(`待辦：${title}（存到 ${r.where}）`); return r;
}
export async function addNote({ text, sourceUrl = '', sourceTitle = '' }) {
  const r = await send({ type: 'add_note', text, sourceUrl, sourceTitle });
  log(`筆記：${text.slice(0, 60)}${text.length > 60 ? '…' : ''}`); return r;
}

function wire(formId, submitId, run) {
  const form = $(formId);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const button = $(submitId); button.disabled = true;
    try { await run(Object.fromEntries(new FormData(form))); form.reset(); }
    catch (err) { log(`沒有加入：${err.message}`, true); }
    finally { button.disabled = false; }
  });
}
wire('add-todo', 'todo-submit', ({ title, url }) => addTodo({ title: title.trim(), url }));
wire('add-note', 'note-submit', ({ text, sourceUrl }) => addNote({ text: text.trim(), sourceUrl }));

// Prefill only (never auto-submit), so an AI or a link can open the page with the fields filled in.
const q = new URLSearchParams(location.search);
if (q.get('todo')) $('todo-title').value = q.get('todo').slice(0, 300);
if (q.get('note')) $('note-text').value = q.get('note').slice(0, 5000);
if (q.get('url')) { $('todo-url').value = q.get('url'); $('note-url').value = q.get('url'); }

// WebMCP: the same two write-only actions as tools for in-browser agents.
const mc = document.modelContext || navigator.modelContext;
if (mc?.registerTool) {
  const ok = r => ({ content: [{ type: 'text', text: `已加入 workIn（${r.where}）` }] });
  const tools = [
    { name: 'workin_add_todo', description: '把一項待辦加進使用者電腦上的 workIn（連線時同步到 Google Tasks）。只能新增。',
      inputSchema: { type: 'object', properties: { title: { type: 'string', description: '待辦內容' }, url: { type: 'string', description: '相關網址，可省略' } }, required: ['title'] },
      execute: async ({ title, url }) => ok(await addTodo({ title: String(title), url: url ? String(url) : '' })) },
    { name: 'workin_add_note', description: '把一段文字接在使用者 workIn 筆記的最後。只能新增，不會覆蓋或讀取。',
      inputSchema: { type: 'object', properties: { text: { type: 'string', description: '筆記內容' }, sourceUrl: { type: 'string', description: '來源網址，可省略' } }, required: ['text'] },
      execute: async ({ text, sourceUrl }) => ok(await addNote({ text: String(text), sourceUrl: sourceUrl ? String(sourceUrl) : '' })) }
  ];
  for (const t of tools) { try { mc.registerTool(t); } catch (e) { console.warn('[workIn] WebMCP', t.name, e); } }
}

connect();
