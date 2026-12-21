export const HOME_WIDGET_URI = 'ui://post0/home';

// MCP Apps (SEP-1865) widget, same shape as the upload widget: a single
// self-contained HTML document in the host's sandboxed iframe. ChatGPT opens it
// fullscreen from its sidebar (the global entrypoint of openPost0Home), and any
// MCP Apps host shows it when the model calls the tool. It needs no backend
// call of its own: the first render uses the tool result, Refresh calls the
// tool again through the host, and "New post" hands the writing to the chat
export const homeWidgetHtml = () => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  :root { color-scheme: light dark; --bg: #ffffff; --fg: #0e0e0e; --muted: #6b6b6b; --border: #d9d9d9; --soft: rgba(127, 127, 127, 0.1); --accent: #612bd3; --on-accent: #ffffff; --ok: #1a7f37; --bad: #cf222e; --warn: #9a6700; }
  @media (prefers-color-scheme: dark) { :root { --bg: #1a1919; --fg: #ffffff; --muted: #9c9c9c; --border: #3a3a3a; --accent: #a98bff; --on-accent: #0e0e0e; --ok: #3fb950; --bad: #f85149; --warn: #d29922; } }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 20px; background: var(--bg); color: var(--fg); font: 14px/1.4 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  main { max-width: 1040px; margin: 0 auto; }
  header { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  h1 { margin: 0; font-size: 20px; }
  #account { color: var(--muted); }
  #account:empty { display: none; }
  .actions { display: flex; gap: 8px; margin-left: auto; }
  button { min-height: 36px; border: 1px solid var(--border); border-radius: 8px; padding: 6px 12px; cursor: pointer; font: inherit; color: var(--fg); background: transparent; }
  button.primary { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
  button:disabled { opacity: 0.5; cursor: default; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  h2 { margin: 24px 0 10px; font-size: 15px; }
  #channels { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { border: 1px solid var(--border); border-radius: 999px; padding: 4px 12px; font-size: 13px; }
  .chip b { font-weight: 600; }
  .chip.off { color: var(--muted); border-style: dashed; }
  .columns { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 24px; }
  @media (max-width: 720px) { .columns { grid-template-columns: minmax(0, 1fr); } }
  .day { margin: 14px 0 6px; font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .day:first-child { margin-top: 0; }
  .post { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; margin-bottom: 8px; }
  .time { color: var(--muted); font-size: 13px; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; }
  .meta .name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
  .badge { border-radius: 999px; padding: 1px 8px; font-size: 11px; background: var(--soft); color: var(--muted); }
  .badge.PUBLISHED { color: var(--ok); }
  .badge.ERROR { color: var(--bad); }
  .badge.DRAFT, .badge.BLOCKED { color: var(--warn); }
  .text { margin-top: 4px; color: var(--muted); font-size: 13px; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .text:empty { display: none; }
  .view { margin-top: 6px; min-height: 0; padding: 2px 8px; font-size: 12px; }
  .empty { padding: 16px; border: 1px dashed var(--border); border-radius: 8px; color: var(--muted); }
  #error { color: var(--bad); margin-top: 16px; }
  #error:empty { display: none; }
</style>
</head>
<body>
<main>
  <header>
    <h1>Post0</h1>
    <span id="account"></span>
    <div class="actions">
      <button id="refresh" type="button">Refresh</button>
      <button id="open" type="button">Open Post0</button>
      <button id="new" class="primary" type="button">New post</button>
    </div>
  </header>
  <h2>Channels</h2>
  <div id="channels"><div class="empty">Loading…</div></div>
  <div class="columns">
    <section>
      <h2>Coming up</h2>
      <div id="upcoming"></div>
    </section>
    <section>
      <h2>Last 7 days</h2>
      <div id="recent"></div>
    </section>
  </div>
  <div id="error"></div>
</main>
<script>
(function () {
  var STATES = { QUEUE: 'Scheduled', PUBLISHED: 'Posted', ERROR: 'Failed', DRAFT: 'Draft', BLOCKED: 'Blocked' };
  var nextId = 1;
  var pending = {};
  var appUrl = null;
  var platforms = {};

  function send(message) { window.parent.postMessage(Object.assign({ jsonrpc: '2.0' }, message), '*'); }
  function request(method, params) {
    return new Promise(function (resolve, reject) {
      var id = nextId++;
      pending[id] = { resolve: resolve, reject: reject };
      send({ id: id, method: method, params: params });
    });
  }
  function notify(method, params) { send({ method: method, params: params }); }
  function resize() { notify('ui/notifications/size-changed', { height: document.body.offsetHeight }); }

  var error = document.getElementById('error');
  function fail(message) { error.textContent = message; resize(); }

  // Names and captions are the user's own text: only ever set as textContent
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function platform(id) { return platforms[id] || id; }
  function empty(box, text) { box.replaceChildren(el('div', 'empty', text)); }

  function openLink(url) {
    request('ui/open-link', { url: url }).catch(function () { fail('Could not open ' + url); });
  }

  function renderChannels(channels) {
    var box = document.getElementById('channels');
    if (!channels.length) {
      empty(box, 'No channels connected yet. Connect Instagram, TikTok, YouTube and more in Post0.');
      return;
    }
    box.replaceChildren.apply(box, channels.map(function (channel) {
      var chip = el('span', 'chip' + (channel.disabled ? ' off' : ''));
      chip.appendChild(el('b', '', platform(channel.platform)));
      chip.appendChild(document.createTextNode(' ' + channel.name + (channel.disabled ? ' (disabled)' : '')));
      return chip;
    }));
  }

  function renderPosts(box, posts, emptyText) {
    if (!posts.length) {
      empty(box, emptyText);
      return;
    }
    var nodes = [];
    var lastDay = '';
    posts.forEach(function (post) {
      var date = new Date(post.publishDate);
      var day = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      if (day !== lastDay) {
        nodes.push(el('div', 'day', day));
        lastDay = day;
      }
      var row = el('div', 'post');
      row.appendChild(el('div', 'time', date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })));
      var body = el('div');
      var meta = el('div', 'meta');
      meta.appendChild(el('span', 'name', post.channel.name));
      meta.appendChild(el('span', '', platform(post.channel.platform) + (post.isTrialReel ? ' trial reel' : '')));
      meta.appendChild(el('span', 'badge ' + post.state, STATES[post.state] || post.state));
      body.appendChild(meta);
      body.appendChild(el('div', 'text', post.text));
      if (post.url && /^https:\\/\\//.test(post.url)) {
        var view = el('button', 'view', 'View post');
        view.type = 'button';
        view.addEventListener('click', function () { openLink(post.url); });
        body.appendChild(view);
      }
      row.appendChild(body);
      nodes.push(row);
    });
    box.replaceChildren.apply(box, nodes);
  }

  function render(result) {
    var content = (result && result.structuredContent) || {};
    if (!content.channels) {
      fail('Post0 could not load your home. Try Refresh.');
      return;
    }
    fail('');
    appUrl = content.appUrl || null;
    platforms = content.platforms || {};
    document.getElementById('open').hidden = !appUrl;
    document.getElementById('account').textContent = (content.account && content.account.name) || '';
    renderChannels(content.channels);
    renderPosts(document.getElementById('upcoming'), content.upcoming || [], 'Nothing scheduled in the next 30 days. Press New post to make one.');
    renderPosts(document.getElementById('recent'), content.recent || [], 'No posts in the last 7 days.');
    resize();
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (event.source !== window.parent || !data || data.jsonrpc !== '2.0') return;
    if (data.id !== undefined && !data.method) {
      var waiting = pending[data.id];
      if (!waiting) return;
      delete pending[data.id];
      if (data.error) waiting.reject(new Error(data.error.message || 'The host rejected the request'));
      else waiting.resolve(data.result);
      return;
    }
    if (data.method === 'ui/notifications/tool-result') render(data.params);
    // Requests from the host (ui/resource-teardown, ping) need an answer
    if (data.id !== undefined && data.method) send({ id: data.id, result: {} });
  });

  var refresh = document.getElementById('refresh');
  refresh.addEventListener('click', function () {
    refresh.disabled = true;
    request('tools/call', { name: 'openPost0Home', arguments: {} })
      .then(render, function (err) { fail(err.message || 'Could not refresh'); })
      .then(function () { refresh.disabled = false; });
  });
  document.getElementById('open').addEventListener('click', function () { if (appUrl) openLink(appUrl); });
  document.getElementById('new').addEventListener('click', function () {
    request('ui/message', {
      role: 'user',
      content: [{ type: 'text', text: 'Help me create a new Post0 post.' }],
    }).catch(function () { fail('Type what you want to post in the chat.'); });
  });

  request('ui/initialize', {
    appInfo: { name: 'post0-home', version: '1.0.0' },
    appCapabilities: {},
    protocolVersion: '2026-01-26',
  }).then(
    function () { notify('ui/notifications/initialized', {}); resize(); },
    function () { fail('This app cannot display the Post0 home.'); }
  );
})();
</script>
</body>
</html>`;
