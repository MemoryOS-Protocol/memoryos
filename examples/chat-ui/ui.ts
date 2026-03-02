/** Returns the full HTML string for the chat UI. */
export function html(userId: string): string {
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MemoryOS Chat</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --bg:        #0d0d0d;
      --surface:   #161616;
      --border:    #242424;
      --text:      #e8e8e8;
      --muted:     #666;
      --accent:    #f59e0b;
      --accent-bg: rgba(245, 158, 11, 0.08);
      --user-bg:   #1e1e1e;
      --ai-bg:     #161616;
      --radius:    10px;
    }

    html, body { height: 100%; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 14px; }

    #app {
      display: grid;
      grid-template-columns: 1fr 300px;
      height: 100vh;
    }

    /* ── Chat column ── */
    #chat {
      display: flex;
      flex-direction: column;
      border-right: 1px solid var(--border);
      overflow: hidden;
    }

    #chat-header {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      gap: 10px;
    }
    #chat-header .logo { font-size: 18px; font-weight: 700; letter-spacing: -0.5px; }
    #chat-header .logo span { color: var(--accent); }
    #chat-header .user-id { color: var(--muted); font-size: 11px; font-family: monospace; margin-left: auto; }

    #messages {
      flex: 1;
      overflow-y: auto;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    #messages::-webkit-scrollbar { width: 4px; }
    #messages::-webkit-scrollbar-track { background: transparent; }
    #messages::-webkit-scrollbar-thumb { background: var(--border); border-radius: 2px; }

    .message {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-width: 80%;
      animation: fadeIn 0.2s ease;
    }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }

    .message.user { align-self: flex-end; align-items: flex-end; }
    .message.ai   { align-self: flex-start; align-items: flex-start; }

    .message .role { font-size: 11px; color: var(--muted); padding: 0 4px; }
    .message.user .role { color: var(--accent); }

    .bubble {
      padding: 10px 14px;
      border-radius: var(--radius);
      line-height: 1.6;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .message.user .bubble { background: var(--user-bg); border: 1px solid var(--border); }
    .message.ai   .bubble { background: var(--ai-bg);   border: 1px solid var(--border); }

    .memory-used {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 4px;
    }
    .mem-badge {
      font-size: 10px;
      padding: 2px 7px;
      border-radius: 20px;
      background: var(--accent-bg);
      color: var(--accent);
      border: 1px solid rgba(245,158,11,0.2);
      cursor: pointer;
      transition: background 0.15s;
    }
    .mem-badge:hover { background: rgba(245,158,11,0.15); }

    .typing .bubble { display: flex; gap: 4px; align-items: center; padding: 12px 16px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: pulse 1.2s infinite; }
    .dot:nth-child(2) { animation-delay: 0.2s; }
    .dot:nth-child(3) { animation-delay: 0.4s; }
    @keyframes pulse { 0%,80%,100% { opacity: 0.2; } 40% { opacity: 1; } }

    #input-area {
      padding: 16px 20px;
      border-top: 1px solid var(--border);
    }
    #input-form { display: flex; gap: 8px; }
    #message-input {
      flex: 1;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 10px 14px;
      color: var(--text);
      font-size: 14px;
      outline: none;
      transition: border-color 0.15s;
    }
    #message-input:focus { border-color: var(--accent); }
    #message-input::placeholder { color: var(--muted); }
    #send-btn {
      padding: 10px 18px;
      background: var(--accent);
      color: #000;
      border: none;
      border-radius: var(--radius);
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: opacity 0.15s;
    }
    #send-btn:hover { opacity: 0.85; }
    #send-btn:disabled { opacity: 0.4; cursor: default; }

    /* ── Memory panel ── */
    #memory-panel {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--surface);
    }

    #memory-header {
      padding: 16px 16px 12px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    #memory-header h2 { font-size: 13px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.5px; }

    #memory-tabs {
      display: flex;
      gap: 0;
      padding: 8px 12px 0;
      border-bottom: 1px solid var(--border);
    }
    .tab-btn {
      padding: 6px 12px;
      font-size: 12px;
      border: none;
      background: none;
      color: var(--muted);
      cursor: pointer;
      border-bottom: 2px solid transparent;
      margin-bottom: -1px;
      transition: color 0.15s;
    }
    .tab-btn.active { color: var(--accent); border-bottom-color: var(--accent); }

    #memory-content {
      flex: 1;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    #memory-content::-webkit-scrollbar { width: 3px; }
    #memory-content::-webkit-scrollbar-thumb { background: var(--border); }

    .mem-item {
      padding: 10px 12px;
      border-radius: var(--radius);
      border: 1px solid var(--border);
      background: var(--bg);
      cursor: default;
      transition: border-color 0.15s;
    }
    .mem-item.highlighted { border-color: var(--accent); background: var(--accent-bg); }
    .mem-item .mem-type {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: var(--accent);
      margin-bottom: 4px;
    }
    .mem-item .mem-preview {
      font-size: 12px;
      color: var(--text);
      line-height: 1.5;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
    }
    .mem-item .mem-score {
      font-size: 10px;
      color: var(--muted);
      margin-top: 4px;
    }

    .empty-state {
      color: var(--muted);
      font-size: 12px;
      text-align: center;
      padding: 24px 12px;
      line-height: 1.6;
    }

    .section-label {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: var(--muted);
      padding: 4px 2px;
    }

    /* ── Add memory form ── */
    #add-memory-form {
      padding: 12px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    #add-memory-form select,
    #add-memory-form input,
    #add-memory-form textarea {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 7px 10px;
      color: var(--text);
      font-size: 12px;
      outline: none;
      width: 100%;
    }
    #add-memory-form textarea { resize: none; height: 60px; }
    #add-memory-form button {
      padding: 7px;
      background: var(--accent);
      color: #000;
      border: none;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
<div id="app">

  <!-- ── Chat ── -->
  <section id="chat">
    <header id="chat-header">
      <div class="logo">Memory<span>OS</span></div>
      <div class="user-id">${userId.slice(0, 16)}…</div>
    </header>

    <div id="messages">
      <div class="message ai">
        <div class="role">MemoryOS</div>
        <div class="bubble">Hey! I'm your memory-backed AI. Everything you tell me gets stored in your MemoryOS node and used to give you better, more personal responses over time.

Try telling me something about yourself, or ask me something — I'll show which memory I used on the right.</div>
      </div>
    </div>

    <div id="input-area">
      <form id="input-form">
        <input id="message-input" type="text" placeholder="Say something…" autocomplete="off" autofocus />
        <button id="send-btn" type="submit">Send</button>
      </form>
    </div>
  </section>

  <!-- ── Memory panel ── -->
  <aside id="memory-panel">
    <div id="memory-header">
      <h2>Memory</h2>
      <button id="refresh-btn" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:14px;" title="Refresh">↺</button>
    </div>

    <div id="memory-tabs">
      <button class="tab-btn active" data-tab="context">Last context</button>
      <button class="tab-btn" data-tab="all">All memory</button>
      <button class="tab-btn" data-tab="add">+ Add</button>
    </div>

    <div id="memory-content">
      <div class="empty-state">Send a message to see which memory objects were used as context.</div>
    </div>

    <div id="add-memory-form" style="display:none;">
      <select id="mem-type">
        <option value="fact">fact</option>
        <option value="preference">preference</option>
        <option value="profile">profile</option>
        <option value="event">event</option>
        <option value="summary">summary</option>
      </select>
      <textarea id="mem-content" placeholder="statement / description / value…"></textarea>
      <button id="save-mem-btn">Save to memory</button>
    </div>
  </aside>

</div>

<script>
  const messagesEl = document.getElementById('messages');
  const inputForm  = document.getElementById('input-form');
  const inputEl    = document.getElementById('message-input');
  const sendBtn    = document.getElementById('send-btn');
  const memContent = document.getElementById('memory-content');
  const addForm    = document.getElementById('add-memory-form');

  // ── Tabs ────────────────────────────────────────────────────────────────────
  let currentTab = 'context';
  let lastContext = [];
  let allMemory = [];

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentTab = btn.dataset.tab;
      if (currentTab === 'all') fetchAllMemory();
      if (currentTab === 'add') { addForm.style.display = 'flex'; memContent.style.display = 'none'; }
      else { addForm.style.display = 'none'; memContent.style.display = 'flex'; }
      renderMemoryPanel();
    });
  });

  document.getElementById('refresh-btn').addEventListener('click', () => {
    if (currentTab === 'all') fetchAllMemory();
    else renderMemoryPanel();
  });

  // ── Render memory panel ─────────────────────────────────────────────────────
  function renderMemoryPanel() {
    if (currentTab === 'context') renderContext(lastContext);
    if (currentTab === 'all') renderAll(allMemory);
  }

  function renderContext(items) {
    if (!items.length) {
      memContent.innerHTML = '<div class="empty-state">Send a message to see which memory objects were used as context.</div>';
      return;
    }
    memContent.innerHTML = '<div class="section-label">Used in last response</div>' +
      items.map(item => \`
        <div class="mem-item highlighted">
          <div class="mem-type">\${item.type}</div>
          <div class="mem-preview">\${escHtml(item.preview)}</div>
          <div class="mem-score">relevance: \${item.score}</div>
        </div>
      \`).join('');
  }

  function renderAll(items) {
    if (!items.length) {
      memContent.innerHTML = '<div class="empty-state">No memory objects yet. Start chatting to build your memory.</div>';
      return;
    }
    const grouped = {};
    items.forEach(item => {
      const p = item.memoryObject;
      const type = p.type || 'unknown';
      if (!grouped[type]) grouped[type] = [];
      const payload = p.payload || {};
      const preview = payload.statement || payload.description || payload.title
        || (payload.key ? payload.key + ': ' + payload.value : null)
        || JSON.stringify(payload).slice(0, 80);
      grouped[type].push({ preview, score: item.relevanceScore });
    });

    memContent.innerHTML = Object.entries(grouped).map(([type, entries]) => \`
      <div class="section-label">\${type}</div>
      \${entries.map(e => \`
        <div class="mem-item">
          <div class="mem-type">\${type}</div>
          <div class="mem-preview">\${escHtml(e.preview)}</div>
        </div>
      \`).join('')}
    \`).join('');
  }

  async function fetchAllMemory() {
    try {
      const r = await fetch('/api/memory');
      const data = await r.json();
      allMemory = data.objects || [];
      if (currentTab === 'all') renderAll(allMemory);
    } catch(e) { console.error(e); }
  }

  // ── Chat ────────────────────────────────────────────────────────────────────
  function addMessage(role, text, contextUsed) {
    const el = document.createElement('div');
    el.className = 'message ' + role;
    el.innerHTML = \`
      <div class="role">\${role === 'user' ? 'You' : 'MemoryOS'}</div>
      <div class="bubble">\${escHtml(text)}</div>
      \${contextUsed && contextUsed.length ? \`
        <div class="memory-used">
          \${contextUsed.map(c => \`<span class="mem-badge" title="score: \${c.score}">\${c.type}</span>\`).join('')}
        </div>
      \` : ''}
    \`;
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return el;
  }

  function addTyping() {
    const el = document.createElement('div');
    el.className = 'message ai typing';
    el.innerHTML = '<div class="bubble"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>';
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return el;
  }

  inputForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = inputEl.value.trim();
    if (!message) return;

    inputEl.value = '';
    sendBtn.disabled = true;

    addMessage('user', message, null);
    const typingEl = addTyping();

    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const data = await r.json();
      typingEl.remove();

      if (data.error) {
        addMessage('ai', 'Error: ' + data.error, null);
      } else {
        addMessage('ai', data.reply, data.contextUsed);
        lastContext = data.contextUsed || [];
        if (currentTab === 'context') renderContext(lastContext);
      }
    } catch(err) {
      typingEl.remove();
      addMessage('ai', 'Could not reach the server. Is the MemoryOS node running?', null);
    } finally {
      sendBtn.disabled = false;
      inputEl.focus();
    }
  });

  // ── Add memory ───────────────────────────────────────────────────────────────
  document.getElementById('save-mem-btn').addEventListener('click', async () => {
    const type = document.getElementById('mem-type').value;
    const content = document.getElementById('mem-content').value.trim();
    if (!content) return;

    const payloadMap = {
      fact:       { statement: content, confidence: 0.9, source: 'user_asserted', tags: [] },
      preference: { category: 'general', key: 'preference', value: content, description: content },
      profile:    { description: content },
      event:      { title: content, description: content, occurredAt: new Date().toISOString(), tags: [] },
      summary:    { content, period: 'manual', tags: [] },
    };

    try {
      await fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, payload: payloadMap[type] }),
      });
      document.getElementById('mem-content').value = '';
      fetchAllMemory();
      // Switch to all tab to show the new item
      document.querySelectorAll('.tab-btn')[1].click();
    } catch(e) {
      alert('Failed to save: ' + e);
    }
  });

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }

  // Load memory on init
  fetchAllMemory();
</script>
</body>
</html>`;
}
