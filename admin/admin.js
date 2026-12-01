/* =========================================================
   Админка сайта: визуальный редактор + публикация в GitHub
   ---------------------------------------------------------
   • Вход только по персональному токену GitHub.
   • Токен хранится только в этом браузере (sessionStorage,
     или localStorage, если отмечено «Запомнить»).
   • Сайт редактируется прямо «как есть», изменения
     публикуются одним коммитом в репозиторий.
   ========================================================= */
(function () {
  'use strict';

  /* ================= Утилиты ================= */
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const today = () => new Date().toISOString().slice(0, 10);
  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c); };

  const SITE_ROOT = new URL('../', location.href); // админка лежит в <сайт>/admin/
  const TOKEN_KEY = 'adm-token';
  const REPO_KEY = 'adm-repo';
  const THEME_PATH = 'assets/css/theme.css';
  const TEXT_EXT = /\.(html?|css|js|mjs|txt|xml|json|webmanifest|md|svg)$/i;
  const IMG_EXT = /\.(jpe?g|png|webp|gif|svg|avif)$/i;
  const INLINE_TAGS = /^(SPAN|B|STRONG|EM|I|SMALL|BR|SUP|SUB|MARK|U|S|CODE|TIME|ABBR)$/;

  const ICONS = {
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    dup: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>',
    del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7c2 0 3.8-.6 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    desk: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    tab: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    text: '<path d="M4 7V5h16v2M9 19h6M12 5v14"/>',
    box: '<rect x="3" y="3" width="18" height="18" rx="2"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  function b64ToText(b64) {
    const bin = atob(String(b64).replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  function blobToB64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1] || '');
      r.onerror = () => reject(new Error('Не удалось прочитать файл'));
      r.readAsDataURL(blob);
    });
  }
  const dirOf = (p) => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i + 1); };
  /* Относительный путь от страницы fromFile до файла target (оба — пути от корня сайта) */
  function relPath(fromFile, target) {
    const from = dirOf(fromFile).split('/').filter(Boolean);
    const to = target.split('/');
    let i = 0;
    while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
    const r = '../'.repeat(from.length - i) + to.slice(i).join('/');
    return r || './';
  }
  /* Путь файла сайта, на который указывает ссылка href со страницы fromFile (или null для внешних) */
  function resolvePath(href, fromFile) {
    if (!href) return null;
    href = href.trim();
    if (/^(#|[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) {
      if (href.indexOf(SITE_ROOT.href) === 0) return safeDecode(href.slice(SITE_ROOT.href.length).split(/[?#]/)[0]);
      return null;
    }
    if (href.charAt(0) === '/') return null;
    try { return safeDecode(new URL(href, 'https://x.invalid/' + fromFile).pathname.slice(1)); } catch (e) { return null; }
  }
  function safeDecode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  const slugify = (s) => String(s || '').toLowerCase().split('').map((c) => (TR[c] != null ? TR[c] : c)).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

  /* ================= Уведомления, окна ================= */
  function toast(html, type) {
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.innerHTML = html;
    $('#toasts').appendChild(t);
    const ms = type === 'err' ? 7000 : type === 'ok' ? 5000 : 3200;
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }
  function setBusy(msg) {
    $('#busy').hidden = !msg;
    if (msg) $('#busy-text').textContent = msg;
  }
  /* Модальное окно. Возвращает {value, el}. onOpen(dialog) — для живых кнопок внутри. */
  function modal(opts) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'modal' + (opts.wide ? ' wide' : '');
      d.innerHTML = `<form method="dialog"><header><h3>${esc(opts.title)}</h3><button value="" class="x" aria-label="Закрыть">✕</button></header><div class="mbody"></div><footer></footer></form>`;
      const mb = $('.mbody', d);
      if (typeof opts.body === 'string') mb.innerHTML = opts.body; else if (opts.body) mb.appendChild(opts.body);
      const ft = $('footer', d);
      (opts.actions || [{ label: 'Закрыть', value: '' }]).forEach((a) => {
        const b = document.createElement('button');
        b.className = 'abtn' + (a.primary ? ' primary' : '') + (a.danger ? ' danger' : '');
        b.value = a.value;
        b.textContent = a.label;
        ft.appendChild(b);
      });
      if (opts.actions && !opts.actions.length) ft.hidden = true;
      document.body.appendChild(d);
      /* Результат отдаём сразу (не ждём асинхронного события close — оно бывает с задержкой) */
      let done = false;
      d.finish = (v) => {
        if (done) return;
        done = true;
        resolve({ value: v == null ? '' : String(v), el: d });
        setTimeout(() => { try { if (d.open) d.close(); } catch (e) { /* уже закрыт */ } d.remove(); }, 60);
      };
      $('form', d).addEventListener('submit', (e) => { e.preventDefault(); d.finish(e.submitter ? e.submitter.value : ''); });
      d.addEventListener('cancel', (e) => { e.preventDefault(); d.finish(''); });
      d.addEventListener('close', () => d.finish(d.returnValue));
      d.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); d.finish(''); }
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if (opts.enterValue) d.finish(opts.enterValue); }
      });
      d.showModal();
      if (opts.onOpen) opts.onOpen(d);
      const f = $('input, textarea, select', mb);
      if (f) setTimeout(() => f.focus(), 30);
    });
  }
  async function ask(text, okLabel, danger) {
    const r = await modal({ title: 'Подтвердите', body: `<p>${text}</p>`, actions: [{ label: 'Отмена', value: '' }, { label: okLabel || 'Да', value: 'ok', primary: !danger, danger: !!danger }] });
    return r.value === 'ok';
  }
  async function prompt2(title, label, value, okLabel) {
    const r = await modal({ title, body: `<label class="fld"><span>${esc(label)}</span><input id="p2" value="${esc(value || '')}"></label>`, actions: [{ label: 'Отмена', value: '' }, { label: okLabel || 'Готово', value: 'ok', primary: true }], enterValue: 'ok' });
    return r.value === 'ok' ? $('#p2', r.el).value.trim() : null;
  }

  /* ================= GitHub ================= */
  function ghError(status, m) {
    if (status === 401) return 'Токен не подходит или истёк. Выпустите новый токен.';
    if (status === 403 && /rate limit/i.test(m)) return 'GitHub временно ограничил запросы. Подождите пару минут.';
    if (status === 403) return 'Нет доступа (403). Проверьте права токена: Contents — Read and write.';
    if (status === 404) return 'Не найдено (404). Возможно, токену не дан доступ к репозиторию сайта.';
    if (status === 409) return 'Конфликт в репозитории (409). Обновите страницу и попробуйте снова.';
    if (status === 422) return 'GitHub отклонил запрос: ' + m;
    return `Ошибка GitHub ${status}${m ? ': ' + m : ''}`;
  }

  class GitHubBackend {
    constructor(token) { this.token = token; }

    async req(method, path, body) {
      let res;
      try {
        res = await fetch('https://api.github.com' + path, {
          method,
          headers: Object.assign({ Authorization: 'Bearer ' + this.token, Accept: 'application/vnd.github+json' }, body ? { 'Content-Type': 'application/json' } : {}),
          body: body ? JSON.stringify(body) : undefined,
          cache: 'no-store'
        });
      } catch (e) { const err = new Error('Нет связи с GitHub. Проверьте интернет.'); err.network = true; throw err; }
      if (!res.ok) {
        let m = '';
        try { m = (await res.json()).message || ''; } catch (e) { /* пусто */ }
        const err = new Error(ghError(res.status, m)); err.status = res.status; throw err;
      }
      return res.status === 204 ? null : res.json();
    }
    r(p) { return `/repos/${this.owner}/${this.repo}${p}`; }

    async init(pickRepo) {
      const user = await this.req('GET', '/user');
      const full = this.detect() || await this.findRepo(pickRepo);
      const [owner, repo] = full.split('/');
      let info;
      try { info = await this.req('GET', `/repos/${owner}/${repo}`); }
      catch (e) {
        localStorage.removeItem(REPO_KEY);
        if (e.status === 404 || e.status === 403) throw new Error(`Токен не видит репозиторий ${full}. При создании токена выберите этот репозиторий.`);
        throw e;
      }
      this.owner = info.owner.login; this.repo = info.name; this.branch = info.default_branch; this.repoUrl = info.html_url;
      try { const pg = await this.req('GET', this.r('/pages')); if (pg && pg.source && pg.source.branch) this.branch = pg.source.branch; } catch (e) { /* нет прав на Pages — берём ветку по умолчанию */ }
      localStorage.setItem(REPO_KEY, this.owner + '/' + this.repo);
      return { login: user.login, owner: this.owner, repo: this.repo, branch: this.branch, url: this.repoUrl };
    }
    detect() {
      const host = location.hostname.toLowerCase();
      if (host.endsWith('.github.io')) {
        const owner = host.slice(0, -'.github.io'.length);
        const segs = location.pathname.split('/').filter(Boolean);
        const i = segs.indexOf('admin');
        return owner + '/' + (i > 0 ? segs[0] : host);
      }
      return localStorage.getItem(REPO_KEY);
    }
    async findRepo(pickRepo) {
      const list = await this.req('GET', '/user/repos?per_page=100&sort=pushed');
      const cands = list.filter((r) => !r.permissions || r.permissions.push);
      if (!cands.length) throw new Error('Токен не видит ни одного репозитория. При создании токена выберите репозиторий сайта.');
      if (cands.length === 1) return cands[0].full_name;
      for (const r of cands.slice(0, 20)) {
        try {
          const f = await this.req('GET', `/repos/${r.full_name}/contents/CNAME`);
          if (f && f.content && b64ToText(f.content).trim().toLowerCase() === location.hostname.toLowerCase()) return r.full_name;
        } catch (e) { /* нет CNAME */ }
      }
      return pickRepo(cands.map((r) => r.full_name));
    }
    async checkWrite() {
      try { await this.req('POST', this.r('/git/blobs'), { content: 'admin access check', encoding: 'utf-8' }); }
      catch (e) {
        if (e.status === 403 || e.status === 404) { const err = new Error('У токена нет права записи. Нужно разрешение Contents: Read and write.'); err.status = 403; throw err; }
        throw e;
      }
    }
    async head() { const ref = await this.req('GET', this.r(`/git/ref/heads/${this.branch}`)); return ref.object.sha; }
    async tree() {
      const sha = await this.head();
      const c = await this.req('GET', this.r(`/git/commits/${sha}`));
      const t = await this.req('GET', this.r(`/git/trees/${c.tree.sha}?recursive=1`));
      return t.tree.filter((e) => e.type === 'blob').map((e) => ({ path: e.path, sha: e.sha, size: e.size }));
    }
    async readText(path, sha) { const b = await this.req('GET', this.r(`/git/blobs/${sha}`)); return b64ToText(b.content); }
    async commit(changes, message) {
      const base = await this.head();
      const bc = await this.req('GET', this.r(`/git/commits/${base}`));
      const items = [];
      for (const c of changes) {
        if (c.delete) items.push({ path: c.path, mode: '100644', type: 'blob', sha: null });
        else if (c.base64 != null) {
          const b = await this.req('POST', this.r('/git/blobs'), { content: c.base64, encoding: 'base64' });
          items.push({ path: c.path, mode: '100644', type: 'blob', sha: b.sha });
        } else items.push({ path: c.path, mode: '100644', type: 'blob', content: c.text });
      }
      const tree = await this.req('POST', this.r('/git/trees'), { base_tree: bc.tree.sha, tree: items });
      const commit = await this.req('POST', this.r('/git/commits'), { message, tree: tree.sha, parents: [base] });
      await this.req('PATCH', this.r(`/git/refs/heads/${this.branch}`), { sha: commit.sha });
      return { sha: commit.sha, url: commit.html_url || `${this.repoUrl}/commit/${commit.sha}` };
    }
    async history() {
      const list = await this.req('GET', this.r(`/commits?sha=${encodeURIComponent(this.branch)}&per_page=25`));
      return list.map((c) => ({ sha: c.sha, message: c.commit.message, date: c.commit.author ? c.commit.author.date : '', author: (c.author && c.author.login) || (c.commit.author && c.commit.author.name) || '', url: c.html_url }));
    }
    /* Откат к версии: содержимое сайта как в старом коммите, но папка админки — текущая */
    async revert(sha, keepPrefix) {
      const old = await this.req('GET', this.r(`/git/commits/${sha}`));
      const headSha = await this.head();
      const hc = await this.req('GET', this.r(`/git/commits/${headSha}`));
      const cur = await this.req('GET', this.r(`/git/trees/${hc.tree.sha}?recursive=1`));
      const keep = cur.tree.filter((e) => e.type === 'blob' && e.path.indexOf(keepPrefix) === 0).map((e) => ({ path: e.path, mode: e.mode, type: 'blob', sha: e.sha }));
      const tree = keep.length ? await this.req('POST', this.r('/git/trees'), { base_tree: old.tree.sha, tree: keep }) : { sha: old.tree.sha };
      const commit = await this.req('POST', this.r('/git/commits'), { message: `Откат к версии ${sha.slice(0, 7)} — через админку`, tree: tree.sha, parents: [headSha] });
      await this.req('PATCH', this.r(`/git/refs/heads/${this.branch}`), { sha: commit.sha });
    }
  }

  /* ================= Состояние ================= */
  const S = {
    be: null, info: null, prefix: '',
    tree: new Map(),      // путь от корня сайта → {sha, size}
    files: new Map(),     // текстовые файлы: путь → {orig, cur, sha, loadedText, base}
    uploads: new Map(),   // новые/заменённые бинарные файлы: путь → {base64, dataUrl}
    deleted: new Set(),
    page: null, doc: null, win: null,
    sel: null, hover: null, editing: null, snapTaken: false, crumbs: [],
    undo: [], redo: [],
    theme: null,
    tab: 'blocks',
    show: { menu: false, pre: false, fab: false },
    imgTarget: null
  };

  /* ================= Вход ================= */
  function showLogin(err) {
    $('#app').hidden = true;
    $('#login').hidden = false;
    $('#login-err').textContent = err || '';
    $('#login-err').hidden = !err;
    setTimeout(() => $('#login-token').focus(), 30);
  }
  function pickRepo(list) {
    return new Promise((resolve) => {
      $('#login-pick').hidden = false;
      $('#login-repo').innerHTML = list.map((n) => `<option>${esc(n)}</option>`).join('');
      $('#login-pick-ok').onclick = () => { $('#login-pick').hidden = true; resolve($('#login-repo').value); };
    });
  }
  async function doLogin(token, remember) {
    const btn = $('#login-btn');
    btn.disabled = true; btn.textContent = 'Проверяю токен…';
    $('#login-err').hidden = true;
    try {
      const Backend = window.__ADMIN_TEST_BACKEND__ || GitHubBackend; // тестовый режим подключается только снаружи
      const be = new Backend(token);
      const info = await be.init(pickRepo);
      await be.checkWrite();
      sessionStorage.setItem(TOKEN_KEY, token);
      if (remember) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY);
      S.be = be; S.info = info;
      $('#login-token').value = '';
      await startApp();
    } catch (err) {
      if (!err.network) { sessionStorage.removeItem(TOKEN_KEY); localStorage.removeItem(TOKEN_KEY); }
      setBusy(false);
      showLogin(err.message || String(err));
    } finally {
      btn.disabled = false; btn.textContent = 'Войти';
    }
  }
  async function logout() {
    if (dirtyList().length && !(await ask('Есть неопубликованные правки — они пропадут. Выйти?', 'Выйти', true))) return;
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
    window.onbeforeunload = null;
    location.reload();
  }

  /* ================= Файлы ================= */
  async function loadTree(first) {
    const entries = await S.be.tree();
    if (first) {
      const a = entries.find((e) => /(^|\/)admin\/admin\.js$/.test(e.path));
      S.prefix = a ? a.path.slice(0, -'admin/admin.js'.length) : '';
    }
    S.tree.clear();
    entries.forEach((e) => { if (e.path.indexOf(S.prefix) === 0) S.tree.set(e.path.slice(S.prefix.length), { sha: e.sha, size: e.size }); });
  }
  async function getFile(p) {
    if (S.files.has(p)) return S.files.get(p);
    const t = S.tree.get(p);
    const text = t ? await S.be.readText(S.prefix + p, t.sha) : '';
    const f = { orig: t ? text : null, cur: text, sha: t ? t.sha : null };
    S.files.set(p, f);
    return f;
  }
  function existsFile(p) { return !S.deleted.has(p) && (S.tree.has(p) || S.files.has(p) || S.uploads.has(p)); }
  function dirtyList() {
    const out = [];
    S.files.forEach((f, p) => { if (!S.deleted.has(p) && f.cur !== f.orig && !(f.orig === null && f.cur === '')) out.push({ path: p, kind: f.orig === null ? 'new' : 'edit' }); });
    S.uploads.forEach((u, p) => out.push({ path: p, kind: 'upload' }));
    S.deleted.forEach((p) => { if (S.tree.has(p)) out.push({ path: p, kind: 'delete' }); });
    return out;
  }
  function updateDirty() {
    const n = dirtyList().length;
    const b = $('#dirty-count');
    b.hidden = !n; b.textContent = n;
    renderFilesSoon();
  }
  function textFiles() {
    const all = new Set([...S.tree.keys(), ...S.files.keys()]);
    return [...all].filter((p) => TEXT_EXT.test(p) && p.indexOf('admin/') !== 0 && !S.deleted.has(p)).sort();
  }
  function pages() {
    const list = textFiles().filter((p) => /\.html?$/i.test(p));
    return list.sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));
  }
  const PAGE_NAMES = { 'index.html': 'Главная', 'loft/index.html': 'Лофт', 'studio/index.html': 'Студия', 'gid/index.html': 'Гид по Сочи', '404.html': 'Страница 404' };
  function pageLabel(p) {
    if (PAGE_NAMES[p]) return PAGE_NAMES[p];
    return '/' + p.replace(/index\.html$/, '');
  }
  function fillPageSelect() {
    const sel = $('#page-select');
    sel.innerHTML = pages().map((p) => `<option value="${esc(p)}">${esc(pageLabel(p))}</option>`).join('');
    if (S.page) sel.value = S.page;
  }
  async function loadAllText() {
    syncPage();
    const list = textFiles();
    await Promise.all(list.map(getFile));
    return list;
  }
  /* Адрес сайта (из canonical главной) */
  function siteOrigin() {
    const f = S.files.get('index.html');
    const m = f && f.cur.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i);
    if (m) return m[1].replace(/\/+$/, '');
    return SITE_ROOT.href.replace(/\/+$/, '');
  }
  function pageUrl(p, origin) {
    origin = origin || siteOrigin();
    if (p === 'index.html') return origin + '/';
    if (/(^|\/)index\.html$/.test(p)) return origin + '/' + p.slice(0, -'index.html'.length);
    return origin + '/' + p;
  }

  /* ================= Холст (iframe) ================= */
  const EDITOR_CSS = `
*,*::before,*::after{animation:none!important;transition:none!important}
html{scroll-behavior:auto!important}
[contenteditable="true"]{outline:none!important;cursor:text!important;caret-color:#E0567F}
[data-adm-hidden]{opacity:.32!important;outline:2px dashed #8a959b!important;outline-offset:-3px}
.cursor,.lb,.progress{display:none!important}
.preloader{display:none!important}
.header{transform:none!important}
.fab{opacity:1!important;transform:none!important;pointer-events:auto!important}
.fab__menu{display:none!important}
.rz{height:auto!important}
.rz__sticky{position:relative!important;height:auto!important;display:flex!important;flex-direction:column!important;align-items:center!important;gap:24px;padding:90px 16px!important;overflow:visible!important}
.rz__intro,.rz__word{position:static!important;transform:none!important;opacity:1!important}
.rz__frame{clip-path:none!important}.rz__frame img{transform:none!important}.rz__cap{opacity:1!important;transform:none!important}
.slides img:not(.is-active){pointer-events:none!important}
.map iframe{pointer-events:none!important}
.hscroll__track,.reviews{overflow-x:auto!important}
.marquee__inner{width:auto!important}.marquee__group{flex-wrap:wrap!important;white-space:normal!important;row-gap:10px}
a,button,summary,label{cursor:default}
img{-webkit-user-drag:none;user-select:none}
`;
  const SHOW_CSS = {
    menu: '.mobile-menu{visibility:visible!important;clip-path:none!important;position:relative!important;inset:auto!important;z-index:1!important}.mobile-menu nav a{opacity:1!important;transform:none!important}.mobile-menu__contacts{opacity:1!important}',
    pre: '.preloader{display:flex!important;position:relative!important;inset:auto!important;min-height:60vh;z-index:1!important}.preloader__brand{opacity:1!important}',
    fab: '.fab__menu{display:flex!important;pointer-events:auto!important}.fab__menu a{opacity:1!important;transform:none!important}'
  };

  function neutralizeScript(s) {
    const t = (s.getAttribute('type') || '').trim().toLowerCase();
    if (!t || t === 'text/javascript' || t === 'module' || t === 'application/javascript') {
      s.setAttribute('data-adm-type', s.getAttribute('type') || '');
      s.setAttribute('type', 'text/x-adm-inert');
    }
  }
  function applyShowStyles(d) {
    $$('style[data-adm-show]', d).forEach((n) => n.remove());
    Object.keys(S.show).forEach((k) => {
      if (!S.show[k]) return;
      const st = d.createElement('style');
      st.setAttribute('data-adm', ''); st.setAttribute('data-adm-show', k);
      st.textContent = SHOW_CSS[k];
      d.head.appendChild(st);
    });
  }
  function patchUploads(d, page) {
    if (!S.uploads.size) return;
    $$('img', d).forEach((img) => {
      const src = img.getAttribute('src');
      const sp = resolvePath(src, page);
      if (sp && S.uploads.has(sp) && !img.hasAttribute('data-adm-src')) { img.setAttribute('data-adm-src', src); img.setAttribute('src', S.uploads.get(sp).dataUrl); }
      const ss = img.getAttribute('srcset');
      if (ss && ss.split(',').some((part) => { const p = resolvePath(part.trim().split(/\s+/)[0], page); return p && S.uploads.has(p); })) {
        img.setAttribute('data-adm-srcset', ss); img.removeAttribute('srcset');
      }
    });
  }
  /* Готовим HTML к показу: base, отключённые скрипты, актуальные стили из репозитория */
  async function prepareHtml(text, page, forPreview) {
    const d = new DOMParser().parseFromString(text, 'text/html');
    const base = d.createElement('base');
    base.setAttribute('href', new URL(dirOf(page), SITE_ROOT).href);
    base.setAttribute('data-adm', '');
    d.head.insertBefore(base, d.head.firstChild);
    if (!forPreview) $$('script', d).forEach(neutralizeScript);
    for (const l of $$('link[rel~="stylesheet"][href]', d)) {
      const sp = resolvePath(l.getAttribute('href'), page);
      if (!sp || !existsFile(sp) || !/\.css$/i.test(sp)) continue;
      const f = await getFile(sp);
      l.setAttribute('data-adm-media', l.hasAttribute('media') ? l.getAttribute('media') : '__none');
      l.setAttribute('media', 'not all');
      const st = d.createElement('style');
      st.setAttribute('data-adm', ''); st.setAttribute('data-adm-css', sp);
      st.textContent = f.cur;
      l.after(st);
    }
    if (!forPreview) {
      $$('[hidden]', d).forEach((n) => { n.removeAttribute('hidden'); n.setAttribute('data-adm-hidden', ''); });
      $$('details:not([open])', d).forEach((n) => { n.setAttribute('open', ''); n.setAttribute('data-adm-closed', ''); });
      const st = d.createElement('style');
      st.setAttribute('data-adm', ''); st.textContent = EDITOR_CSS;
      d.head.appendChild(st);
      applyShowStyles(d);
    }
    patchUploads(d, page);
    return '<!doctype html>\n' + d.documentElement.outerHTML;
  }
  /* Чистый HTML страницы — то, что уйдёт в репозиторий */
  /* «Неживой» документ: в нём картинки не загружаются и скрипты не работают */
  const INERT = document.implementation.createHTMLDocument('');
  function serialize(doc) {
    const c = INERT.importNode(doc.documentElement, true);
    $$('[data-adm]', c).forEach((n) => n.remove());
    $$('[contenteditable]', c).forEach((n) => n.removeAttribute('contenteditable'));
    $$('script[data-adm-type]', c).forEach((s) => {
      const t = s.getAttribute('data-adm-type');
      if (t) s.setAttribute('type', t); else s.removeAttribute('type');
      s.removeAttribute('data-adm-type');
    });
    $$('link[data-adm-media]', c).forEach((l) => {
      const m = l.getAttribute('data-adm-media');
      if (m === '__none') l.removeAttribute('media'); else l.setAttribute('media', m);
      l.removeAttribute('data-adm-media');
    });
    $$('[data-adm-src]', c).forEach((n) => { n.setAttribute('src', n.getAttribute('data-adm-src')); n.removeAttribute('data-adm-src'); });
    $$('[data-adm-srcset]', c).forEach((n) => { n.setAttribute('srcset', n.getAttribute('data-adm-srcset')); n.removeAttribute('data-adm-srcset'); });
    $$('[data-adm-hidden]', c).forEach((n) => { n.setAttribute('hidden', ''); n.removeAttribute('data-adm-hidden'); });
    $$('details[data-adm-closed]', c).forEach((n) => { n.removeAttribute('open'); n.removeAttribute('data-adm-closed'); });
    $$('[class=""]', c).forEach((n) => n.removeAttribute('class'));
    return '<!doctype html>\n' + c.outerHTML + '\n';
  }
  function renderFrame(html) {
    return new Promise((resolve) => {
      const fr = $('#frame');
      fr.onload = () => { S.doc = fr.contentDocument; S.win = fr.contentWindow; bindFrame(); resolve(); };
      fr.srcdoc = html;
    });
  }
  async function openPage(p, keepScroll) {
    if (S.doc && S.page) syncPage();
    setBusy('Открываю страницу…');
    try {
      const f = await getFile(p);
      const y = keepScroll && S.win ? S.win.scrollY : 0;
      S.page = p; S.undo = []; S.redo = []; S.sel = null; S.editing = null; S.hover = null;
      await renderFrame(await prepareHtml(f.cur, p));
      f.loadedText = f.cur;
      f.base = serialize(S.doc);
      if (y) S.win.scrollTo(0, y);
      $('#page-select').value = p;
      select(null);
      refreshPanels();
      updateUndoBtns();
    } finally { setBusy(false); }
  }
  async function reloadCurrent() {
    const f = S.files.get(S.page);
    if (!f) return;
    const y = S.win ? S.win.scrollY : 0;
    await renderFrame(await prepareHtml(f.cur, S.page));
    f.loadedText = f.cur; f.base = serialize(S.doc);
    S.undo = []; S.redo = [];
    S.win.scrollTo(0, y);
    select(null); refreshPanels(); updateUndoBtns();
  }
  let syncTimer = null;
  function syncPage() {
    clearTimeout(syncTimer);
    if (!S.doc || !S.page) return;
    const f = S.files.get(S.page);
    if (!f || f.base == null) return;
    const s = serialize(S.doc);
    f.cur = s === f.base ? f.loadedText : s;
    updateDirty();
  }
  const refreshBlocksSoon = debounce(() => { if (S.tab === 'blocks') renderBlocks(); }, 120);
  function markChanged() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncPage, 300);
    refreshBlocksSoon();
  }
  function refreshInjectedCss() {
    if (!S.doc) return;
    $$('style[data-adm-css]', S.doc).forEach((st) => {
      const f = S.files.get(st.getAttribute('data-adm-css'));
      if (f && st.textContent !== f.cur) st.textContent = f.cur;
    });
    requestAnimationFrame(positionBoxes);
  }

  /* ================= История правок (отмена) ================= */
  function state() { return { head: S.doc.head.innerHTML, body: S.doc.body.innerHTML.replace(/ contenteditable="true"/g, ''), y: S.win.scrollY }; }
  function snap() {
    if (!S.doc) return;
    S.undo.push(state());
    if (S.undo.length > 80) S.undo.shift();
    S.redo = [];
    updateUndoBtns();
  }
  function restore(st) {
    stopEditing();
    S.doc.head.innerHTML = st.head;
    S.doc.body.innerHTML = st.body;
    $$('[contenteditable]', S.doc).forEach((n) => n.removeAttribute('contenteditable'));
    refreshInjectedCss();
    applyShowStyles(S.doc);
    S.win.scrollTo(0, st.y);
    select(null);
    markChanged();
    refreshPanels();
    updateUndoBtns();
  }
  function undo() { if (!S.undo.length || !S.doc) return; S.redo.push(state()); restore(S.undo.pop()); }
  function redo() { if (!S.redo.length || !S.doc) return; S.undo.push(state()); restore(S.redo.pop()); }
  function updateUndoBtns() { $('#btn-undo').disabled = !S.undo.length; $('#btn-redo').disabled = !S.redo.length; }

  /* ================= Выбор и редактирование ================= */
  const hasOwnText = (el) => !/^(SCRIPT|STYLE)$/.test(el.tagName) && Array.prototype.some.call(el.childNodes, (n) => n.nodeType === 3 && /\S/.test(n.textContent));
  function pick(t) {
    if (!t || t.nodeType !== 1 || !S.doc) return null;
    const svg = t.closest('svg');
    if (svg) t = svg.parentElement || svg;
    if (t.tagName === 'IMG') return t;
    if (t === S.doc.body || t === S.doc.documentElement) return null;
    let el = t;
    while (el && el !== S.doc.body) {
      if (el.tagName === 'IMG' || hasOwnText(el)) return el;
      el = el.parentElement;
    }
    return t;
  }
  const isTextEl = (el) => el && el.tagName !== 'IMG' && hasOwnText(el) && !el.closest('svg');

  function select(el, evt) {
    stopEditing();
    S.sel = el || null;
    $('#app').classList.toggle('has-sel', !!el);
    if (el && isTextEl(el)) startEditing(el, evt);
    positionBoxes();
    renderInspector();
    if (S.tab === 'blocks') renderBlocks();
  }
  function startEditing(el, evt) {
    el.setAttribute('contenteditable', 'true');
    S.editing = el; S.snapTaken = false;
    el.focus({ preventScroll: true });
    if (evt && evt.clientX != null) {
      const d = S.doc;
      let r = null;
      if (d.caretRangeFromPoint) r = d.caretRangeFromPoint(evt.clientX, evt.clientY);
      else if (d.caretPositionFromPoint) { const p = d.caretPositionFromPoint(evt.clientX, evt.clientY); if (p) { r = d.createRange(); r.setStart(p.offsetNode, p.offset); } }
      if (r && el.contains(r.startContainer)) { const s = S.win.getSelection(); s.removeAllRanges(); s.addRange(r); }
    }
  }
  function stopEditing() {
    if (!S.editing) return;
    S.editing.removeAttribute('contenteditable');
    S.editing = null;
  }
  function placeBox(box, el) {
    if (!el || !el.isConnected) { box.hidden = true; return null; }
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) { box.hidden = true; return null; }
    box.hidden = false;
    box.style.transform = `translate(${Math.round(r.left)}px, ${Math.round(r.top)}px)`;
    box.style.width = Math.round(r.width) + 'px';
    box.style.height = Math.round(r.height) + 'px';
    return r;
  }
  function positionBoxes() {
    const r = placeBox($('#sel-box'), S.sel);
    if (S.sel) { $('#sel-tag').textContent = cap(nameOf(S.sel)); $('#sel-box').classList.toggle('tag-below', !!r && r.top < 26); }
    placeBox($('#hover-box'), S.hover && S.hover !== S.sel ? S.hover : null);
    const tb = $('#tbar');
    if (S.editing && r) {
      tb.hidden = false;
      const w = tb.offsetWidth, ov = $('#overlay').getBoundingClientRect();
      let x = Math.max(6, Math.min(r.left, ov.width - w - 6));
      let y = r.top - 44;
      if (y < 6) y = r.bottom + 10;
      if (y > ov.height - 40) y = Math.max(6, r.top + 6);
      tb.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    } else tb.hidden = true;
  }

  function bindFrame() {
    const d = S.doc, w = S.win;
    d.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest && t.closest('a, button, summary, label, input')) e.preventDefault();
      if (S.editing && S.editing.contains(t)) return;
      select(pick(t), e);
    }, true);
    d.addEventListener('submit', (e) => e.preventDefault(), true);
    d.addEventListener('dragstart', (e) => e.preventDefault(), true);
    d.addEventListener('mouseover', (e) => { S.hover = pick(e.target); positionBoxes(); }, true);
    d.addEventListener('mouseleave', () => { S.hover = null; positionBoxes(); });
    d.addEventListener('beforeinput', () => { if (S.editing && !S.snapTaken) { snap(); S.snapTaken = true; } }, true);
    d.addEventListener('input', () => { markChanged(); positionBoxes(); if (S.tab === 'blocks') refreshBlocksSoon(); }, true);
    d.addEventListener('paste', (e) => {
      if (!S.editing) return;
      e.preventDefault();
      const text = (e.clipboardData || w.clipboardData).getData('text/plain');
      d.execCommand('insertText', false, text);
    }, true);
    d.addEventListener('keydown', (e) => {
      if (handleShortcut(e)) return;
      if (!S.editing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!d.execCommand('insertLineBreak')) d.execCommand('insertHTML', false, '<br>');
      } else if (e.key === ' ' && S.editing.closest('summary, button')) {
        e.preventDefault(); d.execCommand('insertText', false, ' ');
      } else if (e.key === 'Escape') { select(null); }
    }, true);
    w.addEventListener('scroll', positionBoxes, { passive: true });
    w.addEventListener('resize', positionBoxes);
    d.addEventListener('load', () => requestAnimationFrame(positionBoxes), true);
  }
  function snapClean() { snap(); }

  /* --- оформление выделенного фрагмента --- */
  function closestIn(node, selector, stop) {
    let n = node && (node.nodeType === 1 ? node : node.parentElement);
    while (n && n !== stop) { if (n.matches && n.matches(selector)) return n; n = n.parentElement; }
    return null;
  }
  function unwrap(el) { const p = el.parentNode; while (el.firstChild) p.insertBefore(el.firstChild, el); p.removeChild(el); }
  function formatSelection(kind) {
    if (!S.editing) return;
    const sel = S.win.getSelection();
    if (!sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    if (!S.editing.contains(r.commonAncestorContainer)) return;
    const selector = { strong: 'strong, b', em: 'em, i', ph: '.ph', link: 'a' }[kind];
    if (kind === 'clear') {
      if (sel.isCollapsed) { toast('Выделите текст, у которого нужно убрать оформление'); return; }
      snapClean(S.editing);
      S.doc.execCommand('insertText', false, sel.toString());
      markChanged(); return;
    }
    const existing = closestIn(r.commonAncestorContainer, selector, S.editing);
    if (existing) { snapClean(S.editing); unwrap(existing); markChanged(); positionBoxes(); return; }
    if (sel.isCollapsed) { toast('Сначала выделите слово или фразу мышкой'); return; }
    const make = () => {
      if (kind === 'ph') { const s = S.doc.createElement('span'); s.className = 'ph'; return s; }
      return S.doc.createElement(kind);
    };
    const doWrap = (wrap) => {
      snapClean(S.editing);
      try { r.surroundContents(wrap); } catch (e) { wrap.appendChild(r.extractContents()); r.insertNode(wrap); }
      sel.removeAllRanges();
      const nr = S.doc.createRange(); nr.selectNodeContents(wrap); sel.addRange(nr);
      markChanged(); positionBoxes();
    };
    if (kind === 'link') {
      const saved = r.cloneRange();
      prompt2('Ссылка', 'Куда ведёт ссылка (адрес, tel:+7…, #раздел)', 'https://', 'Сделать ссылкой').then((url) => {
        if (!url) return;
        sel.removeAllRanges(); sel.addRange(saved);
        const a = S.doc.createElement('a'); a.setAttribute('href', url);
        if (/^https?:/i.test(url)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
        doWrap(a);
      });
      return;
    }
    doWrap(make());
  }

  /* ================= Названия элементов ================= */
  const NAMES_CLS = {
    'stack-card': 'карточка апартамента', amen__item: 'удобство', gcard: 'карточка', review: 'отзыв', hcard: 'фото в ленте', step: 'шаг', chip: 'метка', stat: 'цифра',
    spec: 'характеристика', tip: 'совет', other: 'карточка-ссылка', eyebrow: 'надпись над заголовком', lead: 'вводный текст', btn: 'кнопка', badge: 'круглый значок',
    hero: 'первый экран', marquee: 'бегущая строка', manifesto: 'о месте и цифры', rz: '«Свет и воздух»', hscroll: 'галерея-лента', cta: 'призыв позвонить',
    header: 'шапка', footer: 'подвал', fab: 'плавающая кнопка связи', 'mobile-menu': 'мобильное меню', preloader: 'заставка', 'page-top': 'начало страницы',
    'map-wrap': 'карта', places: 'список мест', facts: 'факты', 'book-card': 'карточка бронирования', mosaic: 'фото-мозаика', masonry: 'галерея', 'price-table': 'таблица цен',
    rules: 'правила', checklist: 'список удобств', crumbs: 'хлебные крошки', faq: 'вопросы', 'section-head': 'заголовок раздела', 'hero__facts': 'факты', 'logo': 'логотип',
    'stack-card__media': 'слайдер фото', 'mosaic__all': 'кнопка «все фото»', 'cta__phone': 'телефон', 'footer__big': 'большая надпись', 'hero__bgword': 'фоновая надпись'
  };
  const NAMES_TAG = {
    H1: 'главный заголовок', H2: 'заголовок', H3: 'подзаголовок', H4: 'подзаголовок', P: 'текст', LI: 'пункт списка', A: 'ссылка', BUTTON: 'кнопка', IMG: 'фото',
    SPAN: 'фрагмент текста', B: 'жирный текст', STRONG: 'жирный текст', EM: 'курсив', SECTION: 'секция', DIV: 'блок', FIGURE: 'фото с подписью', DETAILS: 'вопрос-ответ',
    SUMMARY: 'вопрос', BLOCKQUOTE: 'цитата', FIGCAPTION: 'подпись', DT: 'название', DD: 'значение', TD: 'ячейка', TH: 'заголовок столбца', TR: 'строка таблицы',
    UL: 'список', OL: 'список', NAV: 'меню', HEADER: 'шапка', FOOTER: 'подвал', ADDRESS: 'адрес', SMALL: 'мелкий текст', ASIDE: 'боковой блок', ARTICLE: 'карточка', DL: 'список фактов', MAIN: 'содержимое', TABLE: 'таблица'
  };
  function nameOf(el) {
    if (!el) return '';
    for (const c of el.classList) if (NAMES_CLS[c]) return NAMES_CLS[c];
    return NAMES_TAG[el.tagName] || el.tagName.toLowerCase();
  }
  function blockName(el) {
    for (const c of el.classList) if (NAMES_CLS[c] && !/^(eyebrow|lead|btn|chip)$/.test(c)) return cap(NAMES_CLS[c]);
    const hd = el.querySelector && el.querySelector('h1, h2');
    if (hd && hd.textContent.trim()) return cap(hd.textContent.trim().replace(/\s+/g, ' ').slice(0, 42));
    if (el.getAttribute('aria-label')) return cap(el.getAttribute('aria-label'));
    return cap(nameOf(el));
  }
  /* Ближайший «повторяющийся» элемент (карточка, пункт, вопрос…) */
  function repeatable(el) {
    let a = el;
    while (a && a.parentElement && a !== S.doc.body) {
      const p = a.parentElement;
      if (p === S.doc.body || p.tagName === 'MAIN' || p.tagName === 'HTML') return null;
      const meaningful = a.classList.length > 0 || /^(LI|ARTICLE|FIGURE|DETAILS|TR|P|A|DT|DD|BLOCKQUOTE|SECTION|H[1-6])$/.test(a.tagName);
      if (!INLINE_TAGS.test(a.tagName) && meaningful) {
        const key = (n) => n.tagName + '.' + (n.classList[0] || '');
        const k = key(a);
        if (Array.prototype.some.call(p.children, (c) => c !== a && key(c) === k)) return a;
      }
      a = p;
    }
    return null;
  }

  /* ================= Действия с элементами ================= */
  function uniqueIds(root) {
    const map = {};
    const all = [root].concat($$('[id]', root)).filter((n) => n.id);
    all.forEach((n) => {
      let k = 2, id = n.id + '-' + k;
      while (S.doc.getElementById(id)) id = n.id + '-' + (++k);
      map[n.id] = id; n.id = id;
    });
    ['aria-labelledby', 'aria-controls', 'aria-describedby', 'for'].forEach((attr) => {
      [root].concat($$('[' + attr + ']', root)).forEach((n) => { const v = n.getAttribute && n.getAttribute(attr); if (v && map[v]) n.setAttribute(attr, map[v]); });
    });
  }
  function elMove(el, dir) {
    const sib = dir < 0 ? el.previousElementSibling : el.nextElementSibling;
    if (!sib) { toast(dir < 0 ? 'Это уже первый элемент' : 'Это уже последний элемент'); return; }
    stopEditing(); snap();
    if (dir < 0) sib.before(el); else sib.after(el);
    markChanged(); select(el); el.scrollIntoView({ block: 'nearest' });
  }
  function elDup(el) {
    stopEditing(); snap();
    const c = el.cloneNode(true);
    c.removeAttribute('contenteditable');
    el.after(c);
    uniqueIds(c);
    markChanged(); select(c); c.scrollIntoView({ block: 'nearest' });
    toast('Копия добавлена — измените её текст и фото');
  }
  async function elDel(el) {
    if (!(await ask(`Удалить «${esc(cap(nameOf(el)))}»? Отменить можно кнопкой ↶.`, 'Удалить', true))) return;
    stopEditing(); snap();
    el.remove();
    markChanged(); select(null);
  }
  function elHide(el) {
    stopEditing(); snap();
    if (el.hasAttribute('data-adm-hidden')) el.removeAttribute('data-adm-hidden'); else el.setAttribute('data-adm-hidden', '');
    markChanged(); select(el);
    toast(el.hasAttribute('data-adm-hidden') ? 'Скрыто на сайте (в редакторе показано бледным)' : 'Снова видно на сайте');
  }

  /* ================= Фото ================= */
  async function loadBitmap(file) {
    if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* ниже — запасной путь */ } }
    return new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Не удалось прочитать картинку'));
      i.src = URL.createObjectURL(file);
    });
  }
  async function renderScaled(src, w, h, mime) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    if (mime === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
    g.drawImage(src, 0, 0, w, h);
    const blob = await new Promise((r) => c.toBlob(r, mime, 0.82));
    const b64 = await blobToB64(blob);
    return { w, h, rec: { base64: b64, dataUrl: `data:${mime};base64,${b64}` } };
  }
  /* Загрузка фото: автоматически сжимаем до 1600 px и делаем уменьшенную копию 600 px */
  async function processUpload(file) {
    if (!file || !/^image\//.test(file.type)) throw new Error('Выберите файл с картинкой (JPG, PNG, WebP)');
    const name = slugify(file.name.replace(/\.[^.]+$/, '')) || 'foto';
    const stamp = Date.now().toString(36).slice(-5);
    const dir = 'assets/img/';
    if (file.type === 'image/svg+xml') {
      const b64 = await blobToB64(file);
      const p = `${dir}${name}-${stamp}.svg`;
      S.uploads.set(p, { base64: b64, dataUrl: 'data:image/svg+xml;base64,' + b64 });
      updateDirty();
      return { large: p, small: null, w: 800, h: 800 };
    }
    const bmp = await loadBitmap(file);
    const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight;
    const png = file.type === 'image/png';
    const mime = png ? 'image/png' : 'image/jpeg', ext = png ? 'png' : 'jpg';
    const k = Math.min(1, 1600 / Math.max(W, H));
    const big = await renderScaled(bmp, Math.round(W * k), Math.round(H * k), mime);
    const sw = Math.min(600, W), small = await renderScaled(bmp, sw, Math.round(H * sw / W), mime);
    const pL = `${dir}${name}-${stamp}.${ext}`, pS = `${dir}${name}-${stamp}-sm.${ext}`;
    S.uploads.set(pL, big.rec);
    S.uploads.set(pS, small.rec);
    updateDirty();
    return { large: pL, small: pS, w: big.w, h: big.h };
  }
  function smallOf(p) { const s = p.replace(/(\.[a-z0-9]+)$/i, '-sm$1'); return existsFile(s) ? s : null; }
  function fileUrl(p) { return S.uploads.has(p) ? S.uploads.get(p).dataUrl : new URL(encodeURI(p), SITE_ROOT).href; }
  function imgDims(url) {
    return new Promise((resolve) => { const i = new Image(); i.onload = () => resolve({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => resolve({ w: 1200, h: 900 }); i.src = url; });
  }
  function largestFromSrcset(ss) {
    let best = null, bw = -1;
    String(ss || '').split(',').forEach((part) => { const [u, d] = part.trim().split(/\s+/); const w = parseInt(d, 10) || 0; if (u && w >= bw) { bw = w; best = u; } });
    return best;
  }
  /* Поставить новое фото в <img> (с учётом srcset, ссылки на увеличенное фото и preload) */
  function applyImage(img, up) {
    stopEditing(); snap();
    const page = S.page;
    const relL = relPath(page, up.large), relS = up.small ? relPath(page, up.small) : null;
    const oldSrc = img.getAttribute('data-adm-src') || img.getAttribute('src') || '';
    const oldSet = img.getAttribute('data-adm-srcset') || img.getAttribute('srcset') || '';
    const oldLarge = oldSet ? largestFromSrcset(oldSet) : oldSrc;
    const usesSmall = /-sm\.[a-z0-9]+$/i.test(oldSrc) && !oldSet;
    img.removeAttribute('data-adm-src'); img.removeAttribute('data-adm-srcset');
    const useSmall = usesSmall && !!relS;
    img.setAttribute('src', useSmall ? relS : relL);
    if (oldSet) { if (relS) img.setAttribute('srcset', `${relS} 600w, ${relL} ${up.w}w`); else img.removeAttribute('srcset'); }
    if (useSmall) { img.setAttribute('width', 600); img.setAttribute('height', Math.round(600 * up.h / up.w)); }
    else { img.setAttribute('width', up.w); img.setAttribute('height', up.h); }
    patchUploads(S.doc, page);
    const a = img.closest('a');
    if (a && IMG_EXT.test((a.getAttribute('href') || '').split(/[?#]/)[0])) a.setAttribute('href', relL);
    $$('link[rel="preload"][as="image"]', S.doc).forEach((l) => {
      if (oldLarge && l.getAttribute('href') === oldLarge) {
        l.setAttribute('href', relL);
        if (relS) l.setAttribute('imagesrcset', `${relS} 600w, ${relL} ${up.w}w`); else l.removeAttribute('imagesrcset');
      }
    });
    markChanged();
    setTimeout(() => { positionBoxes(); renderInspector(); }, 60);
  }
  function chooseUpload(onFile) {
    const inp = $('#file-input');
    inp.value = '';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      setBusy('Сжимаю фото…');
      try { onFile(await processUpload(f)); toast('Фото добавлено ✓ Оно появится на сайте после публикации', 'ok'); }
      catch (e) { toast(esc(e.message), 'err'); }
      finally { setBusy(false); }
    };
    inp.click();
  }
  function libraryItems() {
    const seen = new Set(), out = [];
    const add = (p) => {
      if (seen.has(p) || !IMG_EXT.test(p) || /-sm\.[a-z0-9]+$/i.test(p) || p.indexOf('admin/') === 0 || S.deleted.has(p)) return;
      seen.add(p);
      const sm = smallOf(p);
      out.push({ path: p, thumb: fileUrl(sm || p) });
    };
    [...S.uploads.keys()].reverse().forEach(add);
    [...S.tree.keys()].filter((p) => p.indexOf('assets/') === 0).sort().forEach(add);
    [...S.tree.keys()].filter((p) => p.indexOf('assets/') !== 0).sort().forEach(add);
    return out;
  }
  /* Медиатека: выбрать фото из загруженных или загрузить новое */
  function openLibrary(onPick) {
    const items = libraryItems();
    const body = `<div class="lib-top"><button type="button" class="abtn primary" data-up>${icon('upload')} Загрузить с компьютера</button><span class="muted">Фото само сожмётся и подготовится для сайта</span></div>
      <div class="lib-grid">${items.map((it) => `<button type="button" class="lib-item" data-p="${esc(it.path)}"><img src="${esc(it.thumb)}" loading="lazy" alt=""><span>${esc(it.path.split('/').pop())}</span></button>`).join('')}</div>`;
    modal({
      title: 'Фотографии сайта', body, wide: true, actions: [{ label: 'Закрыть', value: '' }],
      onOpen: (d) => {
        $('[data-up]', d).addEventListener('click', () => { d.finish(''); chooseUpload(onPick); });
        $$('.lib-item', d).forEach((b) => b.addEventListener('click', async () => {
          d.finish('');
          const p = b.getAttribute('data-p');
          const sm = smallOf(p);
          const dim = await imgDims(fileUrl(p));
          onPick({ large: p, small: sm, w: dim.w, h: dim.h });
        }));
      }
    });
  }

  /* ================= Инспектор (правая панель) ================= */
  function renderInspector() {
    const box = $('#insp');
    const el = S.sel;
    if (!el || !el.isConnected) {
      box.innerHTML = `<div class="insp-empty"><h3>Как редактировать</h3><ul>
        <li><b>Текст</b> — кликните по нему на странице и печатайте.</li>
        <li><b>Фото</b> — кликните по фото, здесь появится «Заменить».</li>
        <li><b>Карточки, пункты, вопросы</b> — выберите и нажмите «Копия», чтобы добавить ещё.</li>
        <li><b>Блоки страницы</b> — слева во вкладке «Блоки».</li>
        <li>Всё готово — нажмите <b>«Опубликовать»</b>.</li></ul>
        <p class="muted">Ctrl+Z — отменить, Ctrl+S — опубликовать, Esc — снять выделение.</p></div>`;
      return;
    }
    S.crumbs = [];
    let n = el;
    while (n && n !== S.doc.body && S.crumbs.length < 6) { S.crumbs.unshift(n); n = n.parentElement; }
    const rep = repeatable(el);
    const a = el.closest('a');
    let h = `<div class="insp__body">
      <div class="ins-type"><b>${esc(cap(nameOf(el)))}</b><button class="ibtn" data-act="deselect" title="Снять выделение">${icon('x')}</button></div>
      <div class="crumbs">${S.crumbs.map((c, i) => `<button data-act="crumb" data-i="${i}" class="${c === el ? 'is-cur' : ''}" title="Выбрать">${esc(cap(nameOf(c)))}</button>`).join('')}</div>`;

    if (el.tagName === 'IMG') {
      const src = el.currentSrc || el.getAttribute('src');
      const group = el.closest('[data-slides], .slides, .mosaic, .masonry');
      const sibs = group ? $$('img', group) : [];
      h += `<div class="card"><h4>Фото</h4><img class="ins-thumb" src="${esc(src)}" alt="">
        <div class="row"><button class="abtn primary" data-act="img-upload">${icon('upload')} Заменить</button><button class="abtn" data-act="img-lib">${icon('img')} Из загруженных</button></div>
        <label class="fld"><span>Описание фото для поиска (alt)</span><input data-f="alt" value="${esc(el.getAttribute('alt') || '')}" placeholder="Что на фото"></label>
        ${sibs.length > 1 ? `<div class="fld"><span>Другие фото в этом блоке</span><div class="thumbs">${sibs.map((s, i) => `<button data-act="img-sib" data-i="${i}" class="${s === el ? 'is-cur' : ''}"><img src="${esc(s.currentSrc || s.getAttribute('src'))}" alt=""></button>`).join('')}</div></div>` : ''}
      </div>`;
    }
    if (isTextEl(el)) {
      h += `<div class="card"><h4>Текст</h4><p>Печатайте прямо на странице. Выделите слово, чтобы сделать его <b>жирным</b>, <i>курсивом</i>, ссылкой или розовой заглушкой.</p>
        <label class="switch"><span>Розовая заглушка (данные уточнить)</span><input type="checkbox" data-f="ph" ${el.classList.contains('ph') ? 'checked' : ''}></label></div>`;
    }
    const tp = el.querySelector && el.querySelector('textPath');
    if (tp) h += `<div class="card"><h4>Текст по кругу</h4><label class="fld"><span>Надпись</span><input data-f="svgtext" value="${esc(tp.textContent)}"></label></div>`;
    if (a && !(el.tagName === 'IMG' && IMG_EXT.test((a.getAttribute('href') || '').split(/[?#]/)[0]))) {
      const href = a.getAttribute('href') || '';
      h += `<div class="card"><h4>${icon('link')} Ссылка</h4>
        <label class="fld"><span>Куда ведёт</span><input data-f="href" value="${esc(href)}" placeholder="https://… или tel:+7…"></label>
        <div class="row"><button class="abtn sm" data-act="lnk" data-v="tel">Телефон</button><button class="abtn sm" data-act="lnk" data-v="wa">WhatsApp</button><button class="abtn sm" data-act="lnk" data-v="tg">Telegram</button></div>
        <label class="switch"><span>Открывать в новой вкладке</span><input type="checkbox" data-f="blank" ${a.getAttribute('target') === '_blank' ? 'checked' : ''}></label></div>`;
    }
    if (rep && rep !== el) {
      h += `<div class="card"><h4>${esc(cap(nameOf(rep)))} <span class="muted">целиком</span></h4>${actsHtml('rep', rep)}</div>`;
    }
    h += `<div class="card"><h4>${esc(cap(nameOf(el)))}</h4>${actsHtml('sel', el)}</div>`;
    h += `<details class="adv card"><summary>Для продвинутых</summary><div class="stack">
        <label class="fld"><span>CSS-классы</span><input data-f="cls" value="${esc(el.getAttribute('class') || '')}" spellcheck="false"></label>
        <label class="fld"><span>Свой стиль (style)</span><input data-f="style" value="${esc(el.getAttribute('style') || '')}" spellcheck="false" placeholder="color: red; font-size: 20px"></label>
        <label class="fld"><span>HTML этого элемента</span><textarea class="code" data-html rows="8" spellcheck="false">${esc(cleanOuter(el))}</textarea></label>
        <button class="abtn" data-act="html-apply">Применить HTML</button></div></details>`;
    h += '</div>';
    box.innerHTML = h;
  }
  function actsHtml(t, el) {
    const hidden = el.hasAttribute('data-adm-hidden');
    return `<div class="acts">
      <button data-act="up" data-t="${t}" ${el.previousElementSibling ? '' : 'disabled'}>${icon('up')}Выше</button>
      <button data-act="down" data-t="${t}" ${el.nextElementSibling ? '' : 'disabled'}>${icon('down')}Ниже</button>
      <button data-act="dup" data-t="${t}">${icon('dup')}Копия</button>
      <button data-act="hide" data-t="${t}">${icon(hidden ? 'eye' : 'eyeOff')}${hidden ? 'Показать' : 'Скрыть'}</button>
      <button data-act="del" data-t="${t}" class="danger">${icon('del')}Удалить</button></div>`;
  }
  function cleanOuter(el) {
    const c = INERT.importNode(el, true);
    c.removeAttribute('contenteditable');
    $$('[contenteditable]', c).forEach((n) => n.removeAttribute('contenteditable'));
    $$('[data-adm-src]', c).concat(c.hasAttribute('data-adm-src') ? [c] : []).forEach((n) => { n.setAttribute('src', n.getAttribute('data-adm-src')); n.removeAttribute('data-adm-src'); });
    $$('[data-adm-srcset]', c).concat(c.hasAttribute('data-adm-srcset') ? [c] : []).forEach((n) => { n.setAttribute('srcset', n.getAttribute('data-adm-srcset')); n.removeAttribute('data-adm-srcset'); });
    return c.outerHTML;
  }
  let fieldSnapped = false;
  function bindInspector() {
    const box = $('#insp');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const el = S.sel;
      const act = b.getAttribute('data-act');
      const target = b.getAttribute('data-t') === 'rep' ? repeatable(el) : el;
      switch (act) {
        case 'deselect': select(null); break;
        case 'crumb': { const c = S.crumbs[+b.getAttribute('data-i')]; if (c) select(c); break; }
        case 'up': elMove(target, -1); break;
        case 'down': elMove(target, 1); break;
        case 'dup': elDup(target); break;
        case 'del': elDel(target); break;
        case 'hide': elHide(target); break;
        case 'img-upload': chooseUpload((up) => applyImage(el, up)); break;
        case 'img-lib': openLibrary((up) => applyImage(el, up)); break;
        case 'img-sib': {
          const group = el.closest('[data-slides], .slides, .mosaic, .masonry');
          const s = group && $$('img', group)[+b.getAttribute('data-i')];
          if (s) select(s);
          break;
        }
        case 'lnk': {
          const a = el.closest('a'); if (!a) break;
          const ph = currentPhone() || '';
          const v = { tel: 'tel:+' + ph, wa: 'https://wa.me/' + ph, tg: 'https://t.me/+' + ph }[b.getAttribute('data-v')];
          stopEditing(); snap();
          a.setAttribute('href', v);
          if (/^https?:/.test(v)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); } else { a.removeAttribute('target'); }
          markChanged(); renderInspector(); if (isTextEl(el)) startEditing(el);
          break;
        }
        case 'html-apply': {
          const v = $('[data-html]', box).value;
          stopEditing(); snap();
          const tpl = S.doc.createElement('template');
          tpl.innerHTML = v.trim();
          const nodes = Array.from(tpl.content.childNodes);
          if (!nodes.length) { el.remove(); select(null); markChanged(); break; }
          el.replaceWith(...nodes);
          patchUploads(S.doc, S.page);
          const first = nodes.find((x) => x.nodeType === 1);
          markChanged(); select(first || null);
          toast('HTML применён');
          break;
        }
      }
    });
    box.addEventListener('focusin', (e) => { if (e.target.matches('[data-f]')) fieldSnapped = false; });
    const onField = (e) => {
      const f = e.target.getAttribute && e.target.getAttribute('data-f');
      const el = S.sel;
      if (!f || !el) return;
      if (!fieldSnapped) { snap(); fieldSnapped = true; }
      const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      const a = el.closest('a');
      if (f === 'alt') el.setAttribute('alt', v);
      else if (f === 'href' && a) a.setAttribute('href', v);
      else if (f === 'blank' && a) { if (v) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); } else { a.removeAttribute('target'); a.removeAttribute('rel'); } }
      else if (f === 'ph') el.classList.toggle('ph', !!v);
      else if (f === 'cls') el.setAttribute('class', v);
      else if (f === 'style') { if (v.trim()) el.setAttribute('style', v); else el.removeAttribute('style'); }
      else if (f === 'svgtext') { const tp = el.querySelector('textPath'); if (tp) tp.textContent = v; }
      markChanged(); positionBoxes();
    };
    box.addEventListener('input', onField);
    box.addEventListener('change', (e) => { if (e.target.type === 'checkbox') onField(e); });
  }

  /* ================= Вкладки ================= */
  function switchTab(t) {
    S.tab = t;
    $$('.tabs button').forEach((b) => b.classList.toggle('is-on', b.getAttribute('data-tab') === t));
    $$('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + t; });
    if (t === 'blocks') renderBlocks();
    if (t === 'design') renderDesign();
    if (t === 'seo') renderSeo();
    if (t === 'site') renderSite();
    if (t === 'files') renderFiles();
  }
  function refreshPanels() { switchTab(S.tab); }

  /* ---------- Блоки ---------- */
  function blocksList() {
    const out = [];
    if (!S.doc || !S.doc.body) return out;
    Array.from(S.doc.body.children).forEach((c) => {
      if (c.matches('script, style, base, .skip, .progress, .cursor, .lb, noscript')) return;
      if (c.tagName === 'MAIN') Array.from(c.children).forEach((m) => { if (!m.matches('script, style')) out.push({ el: m, name: blockName(m), movable: true }); });
      else out.push({ el: c, name: blockName(c), movable: false });
    });
    return out;
  }
  function renderBlocks() {
    const panel = $('#panel-blocks');
    if (!S.doc) { panel.innerHTML = ''; return; }
    const list = blocksList();
    S.blocks = list;
    const hasMenu = !!S.doc.querySelector('.mobile-menu'), hasPre = !!S.doc.querySelector('.preloader'), hasFab = !!S.doc.querySelector('.fab__menu');
    panel.innerHTML = `
      <div class="hint"><b>Просто кликайте по странице.</b> Текст правится прямо на месте, фото — через панель справа. Здесь — порядок блоков страницы.</div>
      <div class="blk-list">${list.map((b, i) => {
        const hid = b.el.hasAttribute('data-adm-hidden');
        const act = S.sel && (b.el === S.sel || b.el.contains(S.sel));
        return `<div class="blk${hid ? ' is-hidden' : ''}${act ? ' is-active' : ''}">
          <button class="blk-name" data-b="go" data-i="${i}" title="Перейти к блоку">${esc(b.name)}</button>
          ${b.movable ? `<button class="ibtn" data-b="up" data-i="${i}" title="Выше">${icon('up')}</button><button class="ibtn" data-b="down" data-i="${i}" title="Ниже">${icon('down')}</button>` : ''}
          <button class="ibtn" data-b="hide" data-i="${i}" title="${hid ? 'Показать на сайте' : 'Скрыть на сайте'}">${icon(hid ? 'eyeOff' : 'eye')}</button>
          ${b.movable ? `<button class="ibtn" data-b="dup" data-i="${i}" title="Копия блока">${icon('dup')}</button><button class="ibtn danger" data-b="del" data-i="${i}" title="Удалить блок">${icon('del')}</button>` : ''}
        </div>`;
      }).join('')}</div>
      <button class="abtn block" data-b="add">${icon('plus')} Добавить блок</button>
      ${hasMenu || hasPre || hasFab ? `<div class="card"><h4>Скрытые элементы</h4>
        ${hasMenu ? `<label class="switch"><span>Показать мобильное меню для правки</span><input type="checkbox" data-show="menu" ${S.show.menu ? 'checked' : ''}></label>` : ''}
        ${hasPre ? `<label class="switch"><span>Показать заставку для правки</span><input type="checkbox" data-show="pre" ${S.show.pre ? 'checked' : ''}></label>` : ''}
        ${hasFab ? `<label class="switch"><span>Показать меню кнопки связи</span><input type="checkbox" data-show="fab" ${S.show.fab ? 'checked' : ''}></label>` : ''}
      </div>` : ''}`;
  }
  function bindBlocks() {
    const panel = $('#panel-blocks');
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-b]');
      if (!b) return;
      const kind = b.getAttribute('data-b');
      if (kind === 'add') { openTemplates(); return; }
      const it = S.blocks && S.blocks[+b.getAttribute('data-i')];
      if (!it) return;
      if (kind === 'go') { it.el.scrollIntoView({ block: 'start' }); select(it.el); }
      if (kind === 'up') elMove(it.el, -1);
      if (kind === 'down') elMove(it.el, 1);
      if (kind === 'hide') elHide(it.el);
      if (kind === 'dup') elDup(it.el);
      if (kind === 'del') elDel(it.el);
      renderBlocks();
    });
    panel.addEventListener('change', (e) => {
      const k = e.target.getAttribute('data-show');
      if (!k) return;
      S.show[k] = e.target.checked;
      applyShowStyles(S.doc);
      if (e.target.checked && k !== 'fab') { const n = S.doc.querySelector(k === 'menu' ? '.mobile-menu' : '.preloader'); if (n) n.scrollIntoView({ block: 'start' }); }
      setTimeout(positionBoxes, 50);
    });
  }
  function currentPhone() {
    const f = S.files.get('index.html') || S.files.get(S.page);
    const m = f && f.cur.match(/tel:\+?(\d{10,15})/);
    return m ? m[1] : '';
  }
  function templates(rp, phone) {
    const tel = phone ? 'tel:+' + phone : 'tel:';
    const img = (n) => rp + 'assets/img/' + n;
    const pick = (n, fb) => (existsFile('assets/img/' + n) ? n : fb);
    return [
      { name: 'Заголовок и текст', desc: 'Простой раздел с заголовком и абзацем', html: `<section class="section"><div class="container"><div class="section-head"><div><p class="eyebrow" data-reveal>Подзаголовок</p><h2 class="h-section" data-reveal="words">Новый <em>заголовок</em></h2></div><p class="lead" data-reveal>Напишите здесь текст. Кликните по любому тексту, чтобы изменить его.</p></div></div></section>` },
      { name: 'Текст и фото', desc: 'Текст с кнопкой слева, фото справа', html: `<section class="section"><div class="container loc"><div><p class="eyebrow" data-reveal>Подзаголовок</p><h2 class="h-section" data-reveal="words">Заголовок <em>блока</em></h2><p class="lead" data-reveal>Расскажите подробнее. Фото справа можно заменить.</p><div class="btn-row" data-reveal><a class="btn" href="${tel}">Позвонить</a></div></div><div class="media" data-reveal="clip" style="aspect-ratio:4/5;border-radius:var(--radius)"><img src="${img(pick('loft-balkon-vid.jpg', 'og-image.jpg'))}" width="960" height="1280" alt="Опишите фото" loading="lazy" style="width:100%;height:100%;object-fit:cover"></div></div></section>` },
      { name: 'Три карточки', desc: 'Карточки с номером, заголовком и текстом', html: `<section class="section"><div class="container"><div class="section-head"><div><p class="eyebrow" data-reveal>Подзаголовок</p><h2 class="h-section" data-reveal="words">Карточки</h2></div><p class="lead" data-reveal>Короткое пояснение.</p></div><div class="gcards" data-stagger=".1">${[1, 2, 3].map((i) => `<a class="gcard" href="#" data-reveal><span class="gcard__n">0${i}</span><div><h3>Заголовок карточки</h3><p>Короткий текст карточки.</p></div><span class="gcard__go">Подробнее</span></a>`).join('')}</div></div></section>` },
      { name: 'Вопросы и ответы', desc: 'Раскрывающиеся вопросы', html: `<section class="section bg-paper"><div class="container"><div class="section-head"><div><p class="eyebrow" data-reveal>Вопросы</p><h2 class="h-section" data-reveal="words">Частые <em>вопросы</em></h2></div><p class="lead" data-reveal>Ответы на популярные вопросы гостей.</p></div><div class="faq">${[1, 2].map(() => `<details data-reveal><summary>Новый вопрос?<i aria-hidden="true"></i></summary><div class="faq__a"><p>Ответ на вопрос.</p></div></details>`).join('')}</div></div></section>` },
      { name: 'Галерея фото', desc: 'Сетка фото с увеличением по клику', html: `<section class="section"><div class="container"><div class="section-head"><div><p class="eyebrow" data-reveal>Галерея</p><h2 class="h-section" data-reveal="words">Новые <em>фото</em></h2></div><p class="lead" data-reveal>Кликните по фото, чтобы заменить его.</p></div><div class="masonry">${['olive-stolovaya', 'loft-servirovka', 'olive-podushki'].map((n) => `<a href="${img(n + '.jpg')}" data-lb="gallery-${Date.now().toString(36)}" data-reveal><img src="${img(n + '-sm.jpg')}" width="600" height="800" alt="Опишите фото" loading="lazy"></a>`).join('')}</div></div></section>` },
      { name: 'Призыв позвонить', desc: 'Тёмная плашка с кнопкой звонка', html: `<section class="section dark" style="text-align:center"><div class="container"><p class="eyebrow" data-reveal>На связи 24/7</p><h2 class="h-section" data-reveal="words" style="margin:24px auto">Забронируйте <em>прямо сейчас</em></h2><div class="btn-row" data-reveal style="justify-content:center"><a class="btn btn--light" href="${tel}">Позвонить</a></div></div></section>` }
    ];
  }
  function openTemplates() {
    if (!S.doc) return;
    const list = templates(relPath(S.page, 'x').replace(/x$/, ''), currentPhone());
    const body = `<p class="muted">Блок появится после выбранного блока (или в конце страницы). Потом просто кликайте по нему и меняйте текст и фото.</p>
      <div class="tpl-grid">${list.map((t, i) => `<button type="button" class="tpl" data-i="${i}"><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></button>`).join('')}</div>`;
    modal({
      title: 'Добавить блок', body, wide: false, actions: [{ label: 'Отмена', value: '' }],
      onOpen: (d) => $$('.tpl', d).forEach((b) => b.addEventListener('click', () => {
        d.finish('');
        const t = list[+b.getAttribute('data-i')];
        stopEditing(); snap();
        const main = S.doc.querySelector('main') || S.doc.body;
        let ref = S.sel, after = true;
        while (ref && ref.parentElement !== main) ref = ref.parentElement;
        if (!ref) { ref = main.querySelector(':scope > .cta'); after = false; }
        const tpl = S.doc.createElement('template');
        tpl.innerHTML = t.html;
        const node = tpl.content.firstElementChild;
        if (ref && ref.parentElement === main) { if (after) ref.after(node); else ref.before(node); } else main.appendChild(node);
        markChanged(); node.scrollIntoView({ block: 'start' }); select(node);
        toast('Блок добавлен ✓');
      }))
    });
  }

  /* ---------- Дизайн ---------- */
  const DEF_THEME = {
    colors: { cream: '#F6F1E9', paper: '#FBF8F3', sand: '#ECE2D3', ink: '#1B272D', ink2: '#46545B', sea: '#1F4A5E', seaDeep: '#112C39', olive: '#66704A', coral: '#D17C57' },
    fontHead: 'Cormorant Garamond', fontBody: 'Manrope', headWeight: 500, baseSize: 17, headScale: 1, radius: 28, btnRadius: 999,
    fx: { preloader: true, cursor: true, motion: true, grain: true, pink: true }, speed: 1, customCss: ''
  };
  const COLOR_LABELS = { cream: 'Фон страницы', paper: 'Фон карточек', sand: 'Песочный фон', ink: 'Основной текст', ink2: 'Второстепенный текст', sea: 'Главный акцент', seaDeep: 'Тёмные блоки', olive: 'Второй акцент', coral: 'Кнопка звонка' };
  const COLOR_VARS = { cream: '--cream', paper: '--paper', sand: '--sand', ink: '--ink', ink2: '--ink-2', sea: '--sea', seaDeep: '--sea-deep', olive: '--olive', coral: '--coral' };
  const PRESETS = [
    { name: 'Песок и море', colors: DEF_THEME.colors },
    { name: 'Оливковая роща', colors: { cream: '#F3F2E9', paper: '#FAFAF4', sand: '#E5E4D3', ink: '#23261D', ink2: '#4F5446', sea: '#4F5A36', seaDeep: '#262C1B', olive: '#7C7A4A', coral: '#C8874F' } },
    { name: 'Терракота', colors: { cream: '#F7EFE6', paper: '#FCF7F1', sand: '#EEDCCB', ink: '#2A1E19', ink2: '#5B4A42', sea: '#9C4A2F', seaDeep: '#3A1F17', olive: '#7A6A3F', coral: '#D9894F' } },
    { name: 'Морской бриз', colors: { cream: '#F1F4F5', paper: '#F9FBFB', sand: '#DFE8EA', ink: '#17262E', ink2: '#43555E', sea: '#1D5C7A', seaDeep: '#0E2A38', olive: '#5E7A6E', coral: '#E07A5F' } }
  ];
  const FONTS = {
    'Cormorant Garamond': { spec: 'ital,wght@0,400;0,500;0,600;1,400;1,500', kind: 'serif' },
    'Playfair Display': { spec: 'ital,wght@0,400;0,500;0,600;1,400;1,500', kind: 'serif' },
    'Lora': { spec: 'ital,wght@0,400;0,500;0,600;1,400;1,500', kind: 'serif' },
    'EB Garamond': { spec: 'ital,wght@0,400;0,500;0,600;1,400;1,500', kind: 'serif' },
    'Spectral': { spec: 'ital,wght@0,400;0,500;0,600;1,400;1,500', kind: 'serif' },
    'Noto Serif': { spec: 'ital,wght@0,400;0,500;0,600;1,400;1,500', kind: 'serif' },
    'PT Serif': { spec: 'ital,wght@0,400;0,700;1,400;1,700', kind: 'serif' },
    'Prata': { spec: '', kind: 'serif' },
    'Forum': { spec: '', kind: 'serif' },
    'Manrope': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Montserrat': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Inter': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Raleway': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Jost': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Rubik': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Golos Text': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Onest': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Nunito Sans': { spec: 'wght@400;500;600;700', kind: 'sans' },
    'Unbounded': { spec: 'wght@400;500;600;700', kind: 'sans' }
  };
  const CUSTOM_MARK = '/* --- Свой CSS --- */';
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function parseTheme(text) {
    const t = clone(DEF_THEME);
    const m = String(text || '').match(/\/\* ADMIN-SETTINGS:(\{[\s\S]*?\}) \*\//);
    if (m) {
      try {
        const s = JSON.parse(m[1]);
        if (s.colors) Object.assign(t.colors, s.colors);
        if (s.fx) Object.assign(t.fx, s.fx);
        ['fontHead', 'fontBody', 'headWeight', 'baseSize', 'headScale', 'radius', 'btnRadius', 'speed'].forEach((k) => { if (s[k] != null) t[k] = s[k]; });
      } catch (e) { /* повреждённые настройки — берём по умолчанию */ }
    }
    const i = String(text || '').indexOf(CUSTOM_MARK);
    t.customCss = i >= 0 ? text.slice(i + CUSTOM_MARK.length).replace(/^\s*\n/, '').replace(/\s+$/, '') : '';
    return t;
  }
  function fontStack(name, kind) { return `'${name}', ${kind === 'serif' ? "Georgia, 'Times New Roman', serif" : "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"}`; }
  function themeCss(t) {
    const settings = { v: 1, colors: t.colors, fontHead: t.fontHead, fontBody: t.fontBody, headWeight: t.headWeight, baseSize: t.baseSize, headScale: t.headScale, radius: t.radius, btnRadius: t.btnRadius, fx: t.fx, speed: t.speed };
    const out = [`/* ADMIN-SETTINGS:${JSON.stringify(settings)} */`, '/* Этот файл управляет дизайном сайта. Его записывает админка (раздел «Дизайн»). */'];
    const fams = [];
    [t.fontHead, t.fontBody].forEach((f) => { if (f !== 'Cormorant Garamond' && f !== 'Manrope' && FONTS[f] && fams.indexOf(f) < 0) fams.push(f); });
    if (fams.length) out.push(`@import url('https://fonts.googleapis.com/css2?${fams.map((f) => 'family=' + f.replace(/ /g, '+') + (FONTS[f].spec ? ':' + FONTS[f].spec : '')).join('&')}&display=swap');`);
    const v = [];
    Object.keys(COLOR_VARS).forEach((k) => { if (t.colors[k]) v.push(`${COLOR_VARS[k]}: ${t.colors[k]};`); });
    v.push(`--serif: ${fontStack(t.fontHead, (FONTS[t.fontHead] || {}).kind || 'serif')};`);
    v.push(`--sans: ${fontStack(t.fontBody, (FONTS[t.fontBody] || {}).kind || 'sans')};`);
    v.push(`--h-weight: ${t.headWeight};`, `--base-size: ${t.baseSize}px;`, `--h-scale: ${t.headScale};`, `--radius: ${t.radius}px;`, `--btn-radius: ${t.btnRadius}px;`, `--fx-speed: ${t.speed};`);
    v.push(`--fx-preloader: ${t.fx.preloader ? 'on' : 'off'};`, `--fx-cursor: ${t.fx.cursor ? 'on' : 'off'};`, `--fx-motion: ${t.fx.motion ? 'on' : 'off'};`);
    out.push(':root {\n  ' + v.join('\n  ') + '\n}');
    if (!t.fx.preloader) out.push('.preloader { display: none !important; }');
    if (!t.fx.cursor) out.push('.cursor { display: none !important; }');
    if (!t.fx.grain) out.push('body::after { display: none !important; }');
    if (!t.fx.pink) out.push('.ph { background: none !important; color: inherit !important; -webkit-text-fill-color: currentColor !important; padding: 0 !important; border-radius: 0 !important; }\n.ph-block { outline: none !important; background-image: none !important; }');
    out.push(CUSTOM_MARK);
    if (t.customCss) out.push(t.customCss);
    return out.join('\n') + '\n';
  }
  async function loadTheme() {
    const f = await getFile(THEME_PATH);
    S.theme = parseTheme(f.cur);
  }
  const applyTheme = debounce(() => {
    const css = themeCss(S.theme);
    const f = S.files.get(THEME_PATH) || { orig: null, cur: '', sha: null };
    f.cur = css;
    S.files.set(THEME_PATH, f);
    if (S.doc) {
      let st = S.doc.querySelector(`style[data-adm-css="${THEME_PATH}"]`);
      if (!st) { st = S.doc.createElement('style'); st.setAttribute('data-adm', ''); st.setAttribute('data-adm-css', THEME_PATH); S.doc.head.appendChild(st); }
      st.textContent = css;
    }
    updateDirty();
    setTimeout(positionBoxes, 80);
  }, 120);
  function renderDesign() {
    const t = S.theme || clone(DEF_THEME);
    const fontOpts = (cur) => Object.keys(FONTS).map((f) => `<option ${f === cur ? 'selected' : ''}>${esc(f)}</option>`).join('');
    const presetOn = (p) => Object.keys(p.colors).every((k) => (t.colors[k] || '').toLowerCase() === p.colors[k].toLowerCase());
    $('#panel-design').innerHTML = `
      <p class="sec-title">Готовые палитры</p>
      <div class="presets">${PRESETS.map((p, i) => `<button class="preset${presetOn(p) ? ' is-on' : ''}" data-preset="${i}"><i>${['cream', 'sand', 'sea', 'olive', 'coral'].map((k) => `<span style="background:${p.colors[k]}"></span>`).join('')}</i>${esc(p.name)}</button>`).join('')}</div>
      <p class="sec-title">Цвета</p>
      <div class="card">${Object.keys(COLOR_LABELS).map((k) => `<div class="color"><span>${COLOR_LABELS[k]}</span><input type="color" data-color="${k}" value="${esc(t.colors[k])}"><input type="text" data-hex="${k}" value="${esc(t.colors[k])}" spellcheck="false"></div>`).join('')}</div>
      <p class="sec-title">Шрифты и размеры</p>
      <div class="card">
        <label class="fld"><span>Шрифт заголовков</span><select data-d="fontHead">${fontOpts(t.fontHead)}</select></label>
        <label class="fld"><span>Шрифт текста</span><select data-d="fontBody">${fontOpts(t.fontBody)}</select></label>
        <label class="fld"><span>Насыщенность заголовков</span><select data-d="headWeight">${[400, 500, 600, 700].map((w) => `<option value="${w}" ${+t.headWeight === w ? 'selected' : ''}>${{ 400: 'Тонкие', 500: 'Обычные', 600: 'Полужирные', 700: 'Жирные' }[w]}</option>`).join('')}</select></label>
        <div class="fld"><span>Размер текста</span><div class="range"><input type="range" min="15" max="20" step="0.5" data-d="baseSize" value="${t.baseSize}"><output>${t.baseSize}px</output></div></div>
        <div class="fld"><span>Размер заголовков</span><div class="range"><input type="range" min="0.75" max="1.25" step="0.05" data-d="headScale" value="${t.headScale}"><output>${Math.round(t.headScale * 100)}%</output></div></div>
      </div>
      <p class="sec-title">Форма</p>
      <div class="card">
        <div class="fld"><span>Скругление карточек</span><div class="range"><input type="range" min="0" max="40" step="2" data-d="radius" value="${t.radius}"><output>${t.radius}px</output></div></div>
        <label class="fld"><span>Кнопки</span><select data-d="btnRadius">${[[999, 'Круглые'], [14, 'Скруглённые'], [4, 'Почти прямые']].map(([v, l]) => `<option value="${v}" ${+t.btnRadius === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <p class="sec-title">Эффекты</p>
      <div class="card">
        <label class="switch"><span>Анимации при прокрутке</span><input type="checkbox" data-fx="motion" ${t.fx.motion ? 'checked' : ''}></label>
        <div class="fld"><span>Скорость появления</span><div class="range"><input type="range" min="0.5" max="2" step="0.1" data-d="speed" value="${t.speed}"><output>${t.speed}×</output></div></div>
        <label class="switch"><span>Заставка при входе</span><input type="checkbox" data-fx="preloader" ${t.fx.preloader ? 'checked' : ''}></label>
        <label class="switch"><span>Фирменный курсор</span><input type="checkbox" data-fx="cursor" ${t.fx.cursor ? 'checked' : ''}></label>
        <label class="switch"><span>Зернистость «бумаги»</span><input type="checkbox" data-fx="grain" ${t.fx.grain ? 'checked' : ''}></label>
        <label class="switch"><span>Розовая подсветка заглушек</span><input type="checkbox" data-fx="pink" ${t.fx.pink ? 'checked' : ''}></label>
        <p class="muted" style="margin:0;font-size:12px">Анимации и заставку целиком видно в «Предпросмотре».</p>
      </div>
      <p class="sec-title">Свой CSS</p>
      <div class="card"><textarea class="code inp" data-d="customCss" rows="8" spellcheck="false" placeholder=".hero { background: #fff; }">${esc(t.customCss)}</textarea><p>Для тонкой настройки. Применяется сразу.</p></div>
      <button class="abtn block danger" data-reset>Сбросить дизайн к исходному</button>`;
  }
  function bindDesign() {
    const p = $('#panel-design');
    p.addEventListener('click', (e) => {
      const pr = e.target.closest('[data-preset]');
      if (pr) { S.theme.colors = Object.assign({}, PRESETS[+pr.getAttribute('data-preset')].colors); applyTheme(); renderDesign(); return; }
      if (e.target.closest('[data-reset]')) {
        ask('Вернуть цвета, шрифты и эффекты к исходным? Свой CSS тоже очистится.', 'Сбросить', true).then((ok) => { if (ok) { S.theme = clone(DEF_THEME); applyTheme(); renderDesign(); } });
      }
    });
    p.addEventListener('input', (e) => {
      const t = S.theme, el = e.target;
      if (el.hasAttribute('data-color')) { const k = el.getAttribute('data-color'); t.colors[k] = el.value; const hx = $(`[data-hex="${k}"]`, p); if (hx) hx.value = el.value; }
      else if (el.hasAttribute('data-hex')) { const k = el.getAttribute('data-hex'); if (/^#[0-9a-f]{6}$/i.test(el.value.trim())) { t.colors[k] = el.value.trim(); const c = $(`[data-color="${k}"]`, p); if (c) c.value = el.value.trim(); } else return; }
      else if (el.hasAttribute('data-d')) {
        const k = el.getAttribute('data-d');
        t[k] = /^(baseSize|headScale|radius|btnRadius|headWeight|speed)$/.test(k) ? parseFloat(el.value) : el.value;
        const out = el.parentElement.querySelector('output');
        if (out) out.textContent = k === 'headScale' ? Math.round(t[k] * 100) + '%' : k === 'speed' ? t[k] + '×' : t[k] + 'px';
      } else if (el.hasAttribute('data-fx')) t.fx[el.getAttribute('data-fx')] = el.checked;
      else return;
      applyTheme();
    });
    p.addEventListener('change', (e) => { if (e.target.hasAttribute('data-fx')) { S.theme.fx[e.target.getAttribute('data-fx')] = e.target.checked; applyTheme(); } });
  }

  /* ---------- SEO ---------- */
  const SEO_FIELDS = [
    { k: 'title', label: 'Заголовок страницы в поиске (title)', max: 65 },
    { k: 'desc', label: 'Описание в поиске (description)', max: 165, area: true },
    { k: 'kw', label: 'Ключевые слова (через запятую)', area: true },
    { k: 'canon', label: 'Адрес страницы (canonical)' },
    { k: 'ogt', label: 'Заголовок для соцсетей и мессенджеров' },
    { k: 'ogd', label: 'Описание для соцсетей', area: true },
    { k: 'ogi', label: 'Картинка для соцсетей (адрес)' }
  ];
  const SEO_MAP = {
    title: { sel: 'title', text: true, make: (d) => d.createElement('title') },
    desc: { sel: 'meta[name="description"]', attr: 'content', make: (d) => { const m = d.createElement('meta'); m.setAttribute('name', 'description'); return m; } },
    kw: { sel: 'meta[name="keywords"]', attr: 'content', make: (d) => { const m = d.createElement('meta'); m.setAttribute('name', 'keywords'); return m; } },
    canon: { sel: 'link[rel="canonical"]', attr: 'href', make: (d) => { const m = d.createElement('link'); m.setAttribute('rel', 'canonical'); return m; } },
    ogt: { sel: 'meta[property="og:title"]', attr: 'content', make: (d) => { const m = d.createElement('meta'); m.setAttribute('property', 'og:title'); return m; } },
    ogd: { sel: 'meta[property="og:description"]', attr: 'content', make: (d) => { const m = d.createElement('meta'); m.setAttribute('property', 'og:description'); return m; } },
    ogi: { sel: 'meta[property="og:image"]', attr: 'content', make: (d) => { const m = d.createElement('meta'); m.setAttribute('property', 'og:image'); return m; } }
  };
  function seoGet(k) {
    const m = SEO_MAP[k], n = S.doc && S.doc.head.querySelector(m.sel);
    if (!n) return '';
    return m.text ? n.textContent : (n.getAttribute(m.attr) || '');
  }
  function seoSet(k, v) {
    const m = SEO_MAP[k], d = S.doc;
    let n = d.head.querySelector(m.sel);
    if (!n) { n = m.make(d); const after = d.head.querySelector('meta[name="viewport"]') || d.head.querySelector('meta[charset]'); if (after) after.after(n); else d.head.appendChild(n); }
    if (m.text) n.textContent = v; else n.setAttribute(m.attr, v);
  }
  function renderSeo() {
    const p = $('#panel-seo');
    if (!S.doc) { p.innerHTML = ''; return; }
    const robots = (S.doc.head.querySelector('meta[name="robots"]') || { getAttribute: () => '' }).getAttribute('content') || '';
    const lds = $$('script[type="application/ld+json"]', S.doc.head).concat($$('body script[type="application/ld+json"]', S.doc));
    const vals = {}; SEO_FIELDS.forEach((f) => { vals[f.k] = seoGet(f.k); });
    p.innerHTML = `
      <div class="hint">Настройки страницы <b>${esc(pageLabel(S.page))}</b> для Яндекса, Google и превью в мессенджерах.</div>
      <div class="snippet"><span class="s-url" id="sn-url">${esc(vals.canon || pageUrl(S.page))}</span><span class="s-title" id="sn-title">${esc(vals.title)}</span><span class="s-desc" id="sn-desc">${esc(vals.desc)}</span></div>
      <div class="card">${SEO_FIELDS.map((f) => `<label class="fld"><span>${f.label}${f.max ? `<em data-cnt="${f.k}">${vals[f.k].length}/${f.max}</em>` : ''}</span>${f.area ? `<textarea data-seo="${f.k}" rows="3">${esc(vals[f.k])}</textarea>` : `<input data-seo="${f.k}" value="${esc(vals[f.k])}">`}</label>`).join('')}
        <button class="abtn sm" data-ogpick>${icon('img')} Выбрать картинку для соцсетей</button>
        <label class="switch"><span>Показывать страницу в поиске</span><input type="checkbox" data-robots ${/noindex/i.test(robots) ? '' : 'checked'}></label>
      </div>
      <p class="sec-title">Микроразметка Schema.org (JSON-LD)</p>
      ${lds.length ? lds.map((s, i) => { let txt = s.textContent.trim(); try { txt = JSON.stringify(JSON.parse(txt), null, 2); } catch (e) { /* как есть */ } return `<div class="card"><h4>Блок ${i + 1}</h4><textarea class="code inp" data-ld="${i}" rows="12" spellcheck="false">${esc(txt)}</textarea><p>Изменения применяются, когда вы кликаете мимо поля. Ошибки в JSON подсвечиваются.</p></div>`; }).join('') : '<p class="muted">На этой странице нет микроразметки.</p>'}`;
    S.lds = lds;
  }
  function bindSeo() {
    const p = $('#panel-seo');
    let snapped = false;
    p.addEventListener('focusin', () => { snapped = false; });
    p.addEventListener('input', (e) => {
      const k = e.target.getAttribute('data-seo');
      if (!k || !S.doc) return;
      if (!snapped) { snap(); snapped = true; }
      seoSet(k, e.target.value);
      const f = SEO_FIELDS.find((x) => x.k === k);
      const cnt = $(`[data-cnt="${k}"]`, p);
      if (cnt && f) { cnt.textContent = `${e.target.value.length}/${f.max}`; cnt.classList.toggle('warn', e.target.value.length > f.max); }
      if (k === 'title') $('#sn-title').textContent = e.target.value;
      if (k === 'desc') $('#sn-desc').textContent = e.target.value;
      if (k === 'canon') $('#sn-url').textContent = e.target.value;
      markChanged();
    });
    p.addEventListener('change', (e) => {
      if (e.target.hasAttribute('data-robots')) {
        snap();
        let m = S.doc.head.querySelector('meta[name="robots"]');
        if (!m) { m = S.doc.createElement('meta'); m.setAttribute('name', 'robots'); S.doc.head.appendChild(m); }
        m.setAttribute('content', e.target.checked ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, nofollow');
        markChanged();
        toast(e.target.checked ? 'Страница будет в поиске' : 'Страница скрыта от поиска');
      }
      if (e.target.hasAttribute('data-ld')) {
        const s = S.lds[+e.target.getAttribute('data-ld')];
        try {
          JSON.parse(e.target.value);
          e.target.classList.remove('is-bad');
          snap();
          s.textContent = '\n  ' + e.target.value.trim() + '\n  ';
          markChanged();
          toast('Микроразметка обновлена ✓');
        } catch (err) { e.target.classList.add('is-bad'); toast('В JSON ошибка: ' + esc(err.message), 'err'); }
      }
    });
    p.addEventListener('click', (e) => {
      if (!e.target.closest('[data-ogpick]')) return;
      openLibrary((up) => {
        const url = siteOrigin() + '/' + up.large;
        snap(); seoSet('ogi', url); markChanged(); renderSeo();
      });
    });
  }

  /* ---------- Сайт ---------- */
  function fmtPhone(d) {
    if (/^7\d{10}$/.test(d)) { const n = d.slice(1); return { display: `+7 ${n.slice(0, 3)} ${n.slice(3, 6)}-${n.slice(6, 8)}-${n.slice(8, 10)}`, dash: `+7-${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6, 8)}-${n.slice(8, 10)}`, raw: d }; }
    return { display: '+' + d, dash: '+' + d, raw: d };
  }
  function normPhone(v) {
    let d = String(v || '').replace(/\D/g, '');
    if (d.length === 11 && d.charAt(0) === '8') d = '7' + d.slice(1);
    if (d.length === 10) d = '7' + d;
    return d;
  }
  async function replaceEverywhere(pairs, opts) {
    opts = opts || {};
    const list = await loadAllText();
    let total = 0;
    const touched = [];
    list.forEach((p) => {
      if (opts.only && !opts.only.test(p)) return;
      const f = S.files.get(p);
      let t = f.cur, n = 0;
      pairs.forEach(([a, b]) => {
        if (!a) return;
        if (opts.regex) { const re = new RegExp(a, opts.ci ? 'gi' : 'g'); const m = t.match(re); if (m) { n += m.length; t = t.replace(re, b); } }
        else if (opts.ci) { const re = new RegExp(escRe(a), 'gi'); const m = t.match(re); if (m) { n += m.length; t = t.replace(re, () => b); } }
        else { const parts = t.split(a); n += parts.length - 1; t = parts.join(b); }
      });
      if (n && !opts.dry) { f.cur = t; touched.push(p); }
      if (n) total += n;
      if (n && opts.dry) touched.push(p + ' — ' + n);
    });
    if (!opts.dry && touched.length) {
      updateDirty();
      if (touched.indexOf(THEME_PATH) >= 0) S.theme = parseTheme(S.files.get(THEME_PATH).cur);
      if (touched.indexOf(S.page) >= 0) await reloadCurrent();
      else if (touched.some((p) => /\.css$/i.test(p))) refreshInjectedCss();
    }
    return { total, touched };
  }
  function readSiteValues() {
    const idx = ((S.files.get('index.html') || {}).cur || '').replace(/<!--(?! Yandex)[\s\S]*?-->/g, '');
    const ym = idx.match(/ym\((\d+),\s*["']init["']/);
    const yv = idx.match(/<meta\s+name="yandex-verification"\s+content="([^"]+)"/i);
    const gv = idx.match(/<meta\s+name="google-site-verification"\s+content="([^"]+)"/i);
    return { origin: siteOrigin(), phone: currentPhone(), ym: ym ? ym[1] : '', yv: yv ? yv[1] : '', gv: gv ? gv[1] : '' };
  }
  async function renderSite() {
    const p = $('#panel-site');
    await getFile('index.html').catch(() => null);
    const v = readSiteValues();
    const pg = pages();
    p.innerHTML = `
      <div class="card"><h4>Телефон для связи</h4><p>Заменится во всех кнопках, ссылках WhatsApp/Telegram, текстах и микроразметке.</p>
        <label class="fld"><span>Сейчас: ${esc(v.phone ? fmtPhone(v.phone).display : 'не найден')}</span><input data-s="phone" placeholder="Новый номер, например 8 900 123-45-67"></label>
        <button class="abtn" data-site="phone">Заменить номер на всём сайте</button></div>
      <div class="card"><h4>Адрес сайта (домен)</h4><p>Нужен для поиска: sitemap, canonical, микроразметка, llms.txt.</p>
        <label class="fld"><span>Сейчас: ${esc(v.origin)}</span><input data-s="origin" placeholder="https://ваш-домен.ru"></label>
        <div class="row"><button class="abtn sm" data-site="origin-here">Подставить текущий адрес</button><button class="abtn" data-site="origin">Заменить везде</button></div></div>
      <div class="card"><h4>Яндекс Метрика</h4>
        <label class="fld"><span>Номер счётчика</span><input data-s="ym" value="${esc(v.ym)}" placeholder="например 12345678" inputmode="numeric"></label>
        <button class="abtn" data-site="ym">Подключить на всех страницах</button></div>
      <div class="card"><h4>Подтверждение прав в поисковиках</h4>
        <label class="fld"><span>Яндекс Вебмастер (код из content)</span><input data-s="yv" value="${esc(v.yv)}"></label>
        <label class="fld"><span>Google Search Console (код из content)</span><input data-s="gv" value="${esc(v.gv)}"></label>
        <button class="abtn" data-site="verify">Сохранить коды</button></div>
      <div class="card"><h4>Найти и заменить</h4><p>По всем страницам и файлам сайта: название, цены, адрес — что угодно.</p>
        <label class="fld"><span>Найти</span><input data-s="find"></label>
        <label class="fld"><span>Заменить на</span><input data-s="repl"></label>
        <label class="check"><input type="checkbox" data-s="ci"> Не учитывать регистр букв</label>
        <div class="row"><button class="abtn sm" data-site="find">Найти</button><button class="abtn" data-site="replace">Заменить везде</button></div>
        <div data-found class="muted" style="font-size:12px"></div></div>
      <div class="card"><h4>Страницы сайта</h4>
        <div class="flist">${pg.map((x) => `<div class="fitem"><span class="ext">${x === S.page ? '●' : ''}</span><button class="fname" data-site="open" data-p="${esc(x)}">${esc(pageLabel(x))} <span class="muted">${esc(x)}</span></button>${x !== 'index.html' && x !== '404.html' ? `<button class="ibtn danger" data-site="delpage" data-p="${esc(x)}" title="Удалить страницу">${icon('del')}</button>` : ''}</div>`).join('')}</div>
        <button class="abtn" data-site="newpage">${icon('plus')} Новая страница</button></div>`;
  }
  function bindSite() {
    const p = $('#panel-site');
    const val = (k) => { const n = $(`[data-s="${k}"]`, p); return n ? (n.type === 'checkbox' ? n.checked : n.value.trim()) : ''; };
    p.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-site]');
      if (!b) return;
      const k = b.getAttribute('data-site');
      try {
        if (k === 'phone') {
          const old = currentPhone(), nw = normPhone(val('phone'));
          if (!old) { toast('Не нашла текущий номер на главной', 'err'); return; }
          if (nw.length < 10) { toast('Введите номер полностью', 'err'); return; }
          const a = fmtPhone(old), c = fmtPhone(nw);
          setBusy('Меняю номер…');
          const r = await replaceEverywhere([[a.display, c.display], [a.dash, c.dash], [a.raw, c.raw]]);
          toast(`Номер заменён: ${r.total} ${plural(r.total, 'место', 'места', 'мест')} ✓`, 'ok');
          renderSite();
        }
        if (k === 'origin-here') { $('[data-s="origin"]', p).value = SITE_ROOT.href.replace(/\/+$/, ''); }
        if (k === 'origin') {
          const nw = val('origin').replace(/\/+$/, ''), old = siteOrigin();
          if (!/^https?:\/\/[^\s]+$/.test(nw)) { toast('Адрес должен начинаться с https://', 'err'); return; }
          if (nw === old) { toast('Адрес уже такой'); return; }
          setBusy('Меняю адрес сайта…');
          const r = await replaceEverywhere([[old, nw]]);
          toast(`Адрес заменён в ${r.touched.length} ${plural(r.touched.length, 'файле', 'файлах', 'файлах')} ✓`, 'ok');
          renderSite();
        }
        if (k === 'ym') {
          const id = val('ym').replace(/\D/g, '');
          setBusy('Подключаю Метрику…');
          await setMetrika(id);
          toast(id ? 'Метрика подключена на всех страницах ✓' : 'Метрика убрана', 'ok');
        }
        if (k === 'verify') {
          setBusy('Сохраняю…');
          await setVerification('yandex-verification', val('yv'), 'ВАШ_КОД_ЯНДЕКС');
          await setVerification('google-site-verification', val('gv'), 'ВАШ_КОД_GOOGLE');
          toast('Коды сохранены на главной странице ✓', 'ok');
        }
        if (k === 'find' || k === 'replace') {
          const f = val('find');
          if (!f) { toast('Введите, что искать'); return; }
          setBusy(k === 'find' ? 'Ищу…' : 'Заменяю…');
          if (k === 'find') {
            const r = await replaceEverywhere([[f, '']], { dry: true, ci: val('ci') });
            $('[data-found]', p).innerHTML = r.total ? `Найдено ${r.total}:<br>${r.touched.map(esc).join('<br>')}` : 'Ничего не найдено';
          } else {
            const r = await replaceEverywhere([[f, val('repl')]], { ci: val('ci') });
            $('[data-found]', p).textContent = r.total ? `Заменено: ${r.total}` : 'Ничего не найдено';
            if (r.total) toast(`Заменено: ${r.total} ✓`, 'ok');
          }
        }
        if (k === 'open') { await openPage(b.getAttribute('data-p')); renderSite(); }
        if (k === 'newpage') await newPage();
        if (k === 'delpage') await deletePage(b.getAttribute('data-p'));
      } catch (err) { toast(esc(err.message || String(err)), 'err'); }
      finally { setBusy(false); }
    });
  }
  function metrikaSnippet(id) {
    return `<!-- Yandex.Metrika counter -->
  <script type="text/javascript">
    (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
    m[i].l=1*new Date();
    for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
    k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
    (window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
    ym(${id}, "init", { clickmap:true, trackLinks:true, accurateTrackBounce:true, webvisor:true });
  </script>
  <!-- /Yandex.Metrika counter -->`;
  }
  /* <noscript> с картинкой ставим в начало body: в <head> он ломает разбор страницы */
  function metrikaNoscript(id) {
    return `<!-- Yandex.Metrika noscript --><noscript><div><img src="https://mc.yandex.ru/watch/${id}" style="position:absolute; left:-9999px;" alt=""></div></noscript><!-- /Yandex.Metrika noscript -->`;
  }
  async function setMetrika(id) {
    const list = (await loadAllText()).filter((p) => /\.html?$/i.test(p));
    list.forEach((p) => {
      const f = S.files.get(p);
      let t = f.cur.replace(/[ \t]*<!-- Yandex\.Metrika counter -->[\s\S]*?<!-- \/Yandex\.Metrika counter -->\s*/g, '');
      t = t.replace(/[ \t]*<!-- Yandex\.Metrika noscript -->[\s\S]*?<!-- \/Yandex\.Metrika noscript -->\s*/g, '');
      t = t.replace(/[ \t]*<!-- Яндекс\.Метрика: вставьте сюда код счётчика -->\s*/g, '');
      t = t.replace(/<\/head>/i, id ? `  ${metrikaSnippet(id)}\n</head>` : '  <!-- Яндекс.Метрика: вставьте сюда код счётчика -->\n</head>');
      if (id) t = t.replace(/(<body[^>]*>)/i, `$1\n  ${metrikaNoscript(id)}`);
      f.cur = t;
    });
    updateDirty();
    await reloadCurrent();
  }
  async function setVerification(name, code, placeholder) {
    const f = await getFile('index.html');
    let t = f.cur;
    t = t.replace(new RegExp(`[ \\t]*<!--\\s*<meta name="${escRe(name)}"[^>]*>\\s*-->\\s*\\n?`, 'g'), '');
    t = t.replace(new RegExp(`[ \\t]*<meta name="${escRe(name)}"[^>]*>\\s*\\n?`, 'g'), '');
    const tag = code ? `<meta name="${name}" content="${esc(code)}">` : `<!-- <meta name="${name}" content="${placeholder}"> -->`;
    t = t.replace(/(<meta[^>]+name="viewport"[^>]*>\s*\n)/i, `$1  ${tag}\n`);
    f.cur = t;
    updateDirty();
    if (S.page === 'index.html') await reloadCurrent();
  }
  /* Новая страница — копия существующей с исправленными путями */
  function rebasePaths(d, from, to) {
    const fix = (u) => {
      if (!u || /^(#|[a-z][a-z0-9+.-]*:|\/|\?)/i.test(u.trim())) return u;
      const url = new URL(u.trim(), 'https://x.invalid/' + from);
      const sp = safeDecode(url.pathname.slice(1));
      return relPath(to, sp) + url.search + url.hash;
    };
    $$('[src], [href], [srcset], [imagesrcset], [poster]', d).forEach((n) => {
      ['src', 'href', 'poster'].forEach((a) => { if (n.hasAttribute(a)) n.setAttribute(a, fix(n.getAttribute(a))); });
      ['srcset', 'imagesrcset'].forEach((a) => {
        if (!n.hasAttribute(a)) return;
        n.setAttribute(a, n.getAttribute(a).split(',').map((part) => { const bits = part.trim().split(/\s+/); bits[0] = fix(bits[0]); return bits.join(' '); }).join(', '));
      });
    });
  }
  async function newPage() {
    syncPage();
    const pg = pages().filter((x) => x !== '404.html');
    const body = `<label class="fld"><span>Взять за основу страницу</span><select id="np-src">${pg.map((x) => `<option value="${esc(x)}" ${x === S.page ? 'selected' : ''}>${esc(pageLabel(x))}</option>`).join('')}</select></label>
      <label class="fld"><span>Название страницы</span><input id="np-title" placeholder="Например: Апартаменты с видом на море"></label>
      <label class="fld"><span>Адрес (латиницей)</span><input id="np-slug" placeholder="naprimer: apartamenty-more"></label>
      <p class="muted">Удобно для третьего апартамента: возьмите за основу «Студию», потом поменяйте тексты и фото. Страница сама добавится в sitemap.</p>`;
    const r = await modal({ title: 'Новая страница', body, actions: [{ label: 'Отмена', value: '' }, { label: 'Создать', value: 'ok', primary: true }], onOpen: (d) => { const t = $('#np-title', d), s = $('#np-slug', d); t.addEventListener('input', () => { if (!s.dataset.touched) s.value = slugify(t.value); }); s.addEventListener('input', () => { s.dataset.touched = '1'; }); } });
    if (r.value !== 'ok') return;
    const src = $('#np-src', r.el).value, title = $('#np-title', r.el).value.trim(), slug = slugify($('#np-slug', r.el).value || title);
    if (!slug) { toast('Укажите адрес страницы', 'err'); return; }
    const path = slug + '/index.html';
    if (existsFile(path)) { toast('Страница с таким адресом уже есть', 'err'); return; }
    setBusy('Создаю страницу…');
    const f = await getFile(src);
    const d = new DOMParser().parseFromString(f.cur, 'text/html');
    rebasePaths(d, src, path);
    const origin = siteOrigin(), oldUrl = pageUrl(src, origin), newUrl = pageUrl(path, origin);
    const canon = d.head.querySelector('link[rel="canonical"]'); if (canon) canon.setAttribute('href', newUrl);
    const ogu = d.head.querySelector('meta[property="og:url"]'); if (ogu) ogu.setAttribute('content', newUrl);
    if (title) {
      let tt = d.head.querySelector('title'); if (!tt) { tt = d.createElement('title'); d.head.appendChild(tt); }
      tt.textContent = title;
      const ogt = d.head.querySelector('meta[property="og:title"]'); if (ogt) ogt.setAttribute('content', title);
      const h1 = d.querySelector('h1'); if (h1) h1.textContent = title;
    }
    if (src !== 'index.html') $$('script[type="application/ld+json"]', d).forEach((s) => { s.textContent = s.textContent.split(oldUrl).join(newUrl); });
    S.files.set(path, { orig: null, cur: '<!doctype html>\n' + d.documentElement.outerHTML + '\n', sha: null });
    if (existsFile('sitemap.xml')) {
      const sm = await getFile('sitemap.xml');
      sm.cur = sm.cur.replace(/<\/urlset>/, `  <url>\n    <loc>${newUrl}</loc>\n    <lastmod>${today()}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>\n</urlset>`);
    }
    updateDirty(); fillPageSelect();
    await openPage(path);
    setBusy(false);
    toast('Страница создана ✓ Не забудьте добавить ссылку на неё (например, скопировав карточку на главной)', 'ok');
  }
  async function deletePage(p) {
    if (!(await ask(`Удалить страницу «${esc(pageLabel(p))}» (${esc(p)})? Она пропадёт с сайта после публикации.`, 'Удалить', true))) return;
    syncPage();
    if (S.tree.has(p)) S.deleted.add(p);
    S.files.delete(p);
    if (existsFile('sitemap.xml')) {
      const sm = await getFile('sitemap.xml');
      sm.cur = sm.cur.replace(new RegExp(`\\s*<url>\\s*<loc>${escRe(pageUrl(p))}</loc>[\\s\\S]*?</url>`), '');
    }
    updateDirty(); fillPageSelect();
    if (S.page === p) await openPage('index.html');
    renderSite();
    toast('Страница будет удалена при публикации');
  }

  /* ---------- Файлы ---------- */
  let filesFilter = '';
  const renderFilesSoon = debounce(() => { if (S.tab === 'files') renderFiles(); }, 200);
  function renderFiles() {
    const p = $('#panel-files');
    const dirty = new Set(dirtyList().map((x) => x.path));
    const all = [...new Set([...S.tree.keys(), ...S.files.keys(), ...S.uploads.keys()])].filter((x) => x.indexOf('admin/') !== 0 && !S.deleted.has(x) && x.indexOf(filesFilter) >= 0).sort();
    const texts = all.filter((x) => TEXT_EXT.test(x)), bins = all.filter((x) => !TEXT_EXT.test(x));
    const row = (x, isText) => `<div class="fitem"><span class="ext">${esc((x.split('.').pop() || '').slice(0, 4))}</span><button class="fname" data-file="${esc(x)}" data-kind="${isText ? 'text' : 'bin'}" title="${isText ? 'Открыть код' : 'Заменить файл'}">${esc(x)}</button>${dirty.has(x) ? '<span class="dot" title="Изменён"></span>' : ''}</div>`;
    const focused = document.activeElement && document.activeElement.id === 'files-q';
    p.innerHTML = `<div class="hint">Полный доступ к коду: любые страницы, стили, скрипты, robots.txt, sitemap.xml, llms.txt. Картинки и иконки можно заменить.</div>
      <input class="inp" id="files-q" placeholder="Поиск файла…" value="${esc(filesFilter)}">
      <p class="sec-title">Тексты и код</p><div class="flist">${texts.map((x) => row(x, true)).join('') || '<span class="muted">Нет</span>'}</div>
      <p class="sec-title">Картинки и другие файлы</p><div class="flist">${bins.map((x) => row(x, false)).join('') || '<span class="muted">Нет</span>'}</div>`;
    if (focused) { const q = $('#files-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  function bindFiles() {
    const p = $('#panel-files');
    p.addEventListener('input', (e) => { if (e.target.id === 'files-q') { filesFilter = e.target.value.trim(); renderFiles(); } });
    p.addEventListener('click', (e) => {
      const b = e.target.closest('[data-file]');
      if (!b) return;
      const path = b.getAttribute('data-file');
      if (b.getAttribute('data-kind') === 'text') openCode(path);
      else replaceBinary(path);
    });
  }
  async function openCode(path) {
    syncPage();
    setBusy('Открываю файл…');
    let f;
    try { f = await getFile(path); } finally { setBusy(false); }
    const r = await modal({
      title: path, wide: true,
      body: `<textarea class="code" id="code-area" spellcheck="false">${esc(f.cur)}</textarea><p class="muted">Это исходный код файла. Ошибка в коде может сломать вид страницы — если что, нажмите «Отменить все правки» в меню аккаунта.</p>`,
      actions: [{ label: 'Отмена', value: '' }, { label: 'Применить', value: 'ok', primary: true }],
      onOpen: (d) => {
        const ta = $('#code-area', d);
        ta.addEventListener('keydown', (e) => {
          if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); }
        });
      }
    });
    if (r.value !== 'ok') return;
    const v = $('#code-area', r.el).value;
    if (v === f.cur) return;
    f.cur = v;
    updateDirty();
    if (path === S.page) await reloadCurrent();
    else if (/\.css$/i.test(path)) refreshInjectedCss();
    if (path === THEME_PATH) { S.theme = parseTheme(v); if (S.tab === 'design') renderDesign(); }
    toast('Изменения применены — опубликуйте, когда будете готовы');
  }
  function replaceBinary(path) {
    const inp = $('#file-any');
    inp.value = '';
    inp.accept = IMG_EXT.test(path) || /\.ico$/i.test(path) ? 'image/*,.ico' : '';
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const b64 = await blobToB64(file);
      S.uploads.set(path, { base64: b64, dataUrl: `data:${file.type || 'application/octet-stream'};base64,${b64}` });
      updateDirty();
      toast(`Файл ${esc(path)} будет заменён при публикации`);
      if (IMG_EXT.test(path) && S.doc) { patchUploads(S.doc, S.page); }
    };
    inp.click();
  }

  /* ================= Публикация ================= */
  const KIND_LABEL = { edit: 'изменён', new: 'новый', upload: 'файл', delete: 'удалён' };
  async function openPublish() {
    syncPage();
    const list = dirtyList();
    if (!list.length) { toast('Изменений пока нет — всё уже на сайте'); return; }
    const body = `<p>Будет опубликовано: <b>${list.length}</b> ${plural(list.length, 'файл', 'файла', 'файлов')}.</p>
      <ul class="chg">${list.map((it) => `<li><span class="tag ${it.kind}">${KIND_LABEL[it.kind]}</span>${esc(it.path)}</li>`).join('')}</ul>
      <label class="fld"><span>Что поменяли (необязательно)</span><input id="pub-msg" placeholder="Например: обновила цены на лето"></label>
      <p class="muted">Сайт обновится через 1–2 минуты. Карта сайта (sitemap) обновится автоматически.</p>`;
    const r = await modal({ title: 'Опубликовать на сайте', body, actions: [{ label: 'Отмена', value: '' }, { label: 'Опубликовать', value: 'ok', primary: true }], enterValue: 'ok' });
    if (r.value !== 'ok') return;
    const msg = ($('#pub-msg', r.el).value.trim() || 'Правки сайта') + ' — через админку';
    await doPublish(msg, false);
  }
  async function bumpSitemap(list) {
    if (!existsFile('sitemap.xml')) return;
    const changed = list.filter((it) => (it.kind === 'edit' || it.kind === 'new') && /\.html?$/i.test(it.path) && it.path !== '404.html');
    if (!changed.length) return;
    const sm = await getFile('sitemap.xml');
    const origin = siteOrigin();
    let t = sm.cur;
    changed.forEach((it) => {
      const loc = pageUrl(it.path, origin);
      t = t.replace(new RegExp(`(<loc>${escRe(loc)}</loc>\\s*<lastmod>)[^<]*(</lastmod>)`), `$1${today()}$2`);
    });
    sm.cur = t;
  }
  async function doPublish(msg, force) {
    setBusy('Публикую…');
    try {
      syncPage();
      await bumpSitemap(dirtyList());
      const list = dirtyList();
      if (!force) {
        const fresh = await S.be.tree();
        const map = new Map(fresh.map((e) => [e.path, e.sha]));
        const conflicts = list.filter((it) => {
          const f = S.files.get(it.path);
          const known = f ? f.sha : (S.tree.get(it.path) || {}).sha;
          const now = map.get(S.prefix + it.path);
          if (it.kind === 'new') return !!now;
          return (it.kind === 'edit' || it.kind === 'delete') && known && now && now !== known;
        });
        if (conflicts.length) {
          setBusy(false);
          const ok = await ask(`Пока вы редактировали, на GitHub изменились файлы:<br><b>${conflicts.map((c) => esc(c.path)).join('<br>')}</b><br><br>Перезаписать их вашей версией?`, 'Перезаписать', true);
          if (!ok) return;
          setBusy('Публикую…');
        }
      }
      const changes = list.map((it) => {
        const path = S.prefix + it.path;
        if (it.kind === 'upload') return { path, base64: S.uploads.get(it.path).base64 };
        if (it.kind === 'delete') return { path, delete: true };
        return { path, text: S.files.get(it.path).cur };
      });
      const res = await S.be.commit(changes, msg);
      S.uploads.clear();
      S.deleted.forEach((p) => S.files.delete(p));
      S.deleted.clear();
      await loadTree();
      S.files.forEach((f, p) => { f.orig = f.cur; f.sha = (S.tree.get(p) || {}).sha || null; });
      const cf = S.files.get(S.page);
      if (cf && S.doc) { cf.loadedText = cf.cur; cf.base = serialize(S.doc); }
      updateDirty(); fillPageSelect();
      toast(`Опубликовано ✓ Сайт обновится через 1–2 минуты.${res.url && res.url !== '#' ? ` <a href="${esc(res.url)}" target="_blank" rel="noopener">Что изменилось</a>` : ''}`, 'ok');
    } catch (e) {
      toast('Не получилось опубликовать: ' + esc(e.message || String(e)), 'err');
    } finally { setBusy(false); }
  }
  async function discardAll() {
    if (!dirtyList().length) { toast('Нечего отменять'); return; }
    if (!(await ask('Отменить все неопубликованные правки на всех страницах?', 'Отменить правки', true))) return;
    S.uploads.clear(); S.deleted.clear();
    S.files.forEach((f, p) => { if (f.orig === null) S.files.delete(p); else f.cur = f.orig; });
    S.theme = parseTheme((S.files.get(THEME_PATH) || {}).cur || '');
    fillPageSelect();
    await openPage(existsFile(S.page) ? S.page : 'index.html');
    updateDirty();
    toast('Все правки отменены');
  }

  /* ---------- История версий ---------- */
  async function openHistory() {
    setBusy('Загружаю историю…');
    let list = [];
    try { list = await S.be.history(); } catch (e) { toast(esc(e.message), 'err'); return; } finally { setBusy(false); }
    const fmt = (d) => { try { return new Date(d).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch (e) { return d; } };
    const body = `<p class="muted">Каждая публикация — отдельная версия. Можно вернуть сайт к любой из них (админка при этом не откатывается).</p>
      <div class="hist">${list.map((c, i) => `<div class="hist__item"><div><b>${esc(c.message.split('\n')[0])}</b><span>${esc(fmt(c.date))} · ${esc(c.author)}${c.url ? ` · <a href="${esc(c.url)}" target="_blank" rel="noopener">подробнее</a>` : ''}</span></div>${i === 0 ? '<span class="tag new">сейчас</span>' : `<button type="button" class="abtn sm" data-rev="${esc(c.sha)}">Вернуть</button>`}</div>`).join('')}</div>`;
    modal({
      title: 'История версий', body, wide: false, actions: [{ label: 'Закрыть', value: '' }],
      onOpen: (d) => $$('[data-rev]', d).forEach((b) => b.addEventListener('click', async () => {
        d.finish('');
        const sha = b.getAttribute('data-rev');
        if (dirtyList().length && !(await ask('Неопубликованные правки пропадут. Продолжить?', 'Продолжить', true))) return;
        if (!(await ask('Вернуть сайт к этой версии? Это создаст новую публикацию, текущую версию тоже можно будет вернуть.', 'Вернуть', false))) return;
        setBusy('Возвращаю версию…');
        try {
          await S.be.revert(sha, S.prefix + 'admin/');
          S.files.clear(); S.uploads.clear(); S.deleted.clear();
          await loadTree(); await loadTheme(); fillPageSelect();
          await openPage(existsFile(S.page) ? S.page : 'index.html');
          updateDirty();
          toast('Версия восстановлена ✓ Сайт обновится через 1–2 минуты', 'ok');
        } catch (e) { toast(esc(e.message), 'err'); } finally { setBusy(false); }
      }))
    });
  }

  /* ---------- Предпросмотр с анимациями ---------- */
  async function openPreview() {
    if (!S.page) return;
    syncPage();
    setBusy('Готовлю предпросмотр…');
    let html;
    try { html = await prepareHtml(S.files.get(S.page).cur, S.page, true); } finally { setBusy(false); }
    const d = document.createElement('dialog');
    d.className = 'preview';
    d.innerHTML = `<div class="pv"><div class="pv-bar"><b>Предпросмотр — так страницу увидят гости (до публикации)</b>
      <div class="seg"><button type="button" data-w="100%" class="is-on" title="Компьютер">${icon('desk')}</button><button type="button" data-w="820px" title="Планшет">${icon('tab')}</button><button type="button" data-w="390px" title="Телефон">${icon('phone')}</button></div>
      <button type="button" class="abtn" data-close>Закрыть</button></div><div class="pv-stage"><iframe class="pv-frame" title="Предпросмотр"></iframe></div></div>`;
    document.body.appendChild(d);
    d.showModal();
    try { sessionStorage.removeItem('ss-intro'); } catch (e) { /* ок */ }
    $('.pv-frame', d).srcdoc = html;
    const closePv = () => { try { d.close(); } catch (e) { /* уже закрыт */ } d.remove(); };
    $('[data-close]', d).addEventListener('click', closePv);
    d.addEventListener('cancel', (e) => { e.preventDefault(); closePv(); });
    $$('[data-w]', d).forEach((b) => b.addEventListener('click', () => {
      $$('[data-w]', d).forEach((x) => x.classList.toggle('is-on', x === b));
      $('.pv-frame', d).style.width = b.getAttribute('data-w');
    }));
    d.addEventListener('close', () => d.remove());
  }

  /* ================= Горячие клавиши ================= */
  function handleShortcut(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return false;
    const k = e.key.toLowerCase();
    const inField = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.ownerDocument === document;
    if (k === 's') { e.preventDefault(); openPublish(); return true; }
    if (inField) return false;
    if ((k === 'z' || k === 'я') && !e.shiftKey) { e.preventDefault(); undo(); return true; }
    if (((k === 'z' || k === 'я') && e.shiftKey) || k === 'y' || k === 'н') { e.preventDefault(); redo(); return true; }
    return false;
  }

  /* ================= Запуск ================= */
  async function startApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    setBusy('Загружаю сайт из GitHub…');
    try {
      await loadTree(true);
      if (!S.tree.size) throw new Error('В репозитории не нашлось файлов сайта.');
      $('#acc-name').textContent = S.info.login;
      $('#acc-repo').textContent = `${S.info.owner}/${S.info.repo} · ${S.info.branch}`;
      $('#acc-repo').href = S.info.url || '#';
      await loadTheme();
      fillPageSelect();
      await openPage(S.tree.has('index.html') ? 'index.html' : pages()[0]);
      switchTab('blocks');
      updateDirty();
    } catch (e) {
      setBusy(false);
      throw e;
    } finally { setBusy(false); }
  }
  function bindUi() {
    $$('[data-icon]').forEach((n) => { n.innerHTML = icon(n.getAttribute('data-icon')); });
    $('#login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const tok = $('#login-token').value.trim();
      if (tok) doLogin(tok, $('#login-remember').checked);
    });
    $$('.tabs button').forEach((b) => b.addEventListener('click', () => switchTab(b.getAttribute('data-tab'))));
    $('#page-select').addEventListener('change', (e) => openPage(e.target.value));
    $$('#device button').forEach((b) => b.addEventListener('click', () => {
      $$('#device button').forEach((x) => x.classList.toggle('is-on', x === b));
      const fw = $('#frame-wrap');
      fw.classList.remove('dev-tablet', 'dev-mobile');
      if (b.getAttribute('data-dev') !== 'desktop') fw.classList.add('dev-' + b.getAttribute('data-dev'));
      setTimeout(positionBoxes, 400);
    }));
    $('#btn-undo').addEventListener('click', undo);
    $('#btn-redo').addEventListener('click', redo);
    $('#btn-publish').addEventListener('click', openPublish);
    $('#btn-history').addEventListener('click', openHistory);
    $('#btn-preview').addEventListener('click', openPreview);
    $('#btn-logout').addEventListener('click', logout);
    $('#btn-discard').addEventListener('click', () => { $('#acc-menu').hidden = true; discardAll(); });
    $('#acc-btn').addEventListener('click', (e) => { e.stopPropagation(); $('#acc-menu').hidden = !$('#acc-menu').hidden; });
    document.addEventListener('click', (e) => { if (!e.target.closest('.acc')) $('#acc-menu').hidden = true; });
    const sideBtn = $('#btn-side');
    if (sideBtn) sideBtn.addEventListener('click', () => $('#app').classList.toggle('side-open'));
    $$('#tbar [data-fmt]').forEach((b) => {
      b.addEventListener('mousedown', (e) => e.preventDefault()); // не терять выделение в тексте
      b.addEventListener('click', () => formatSelection(b.getAttribute('data-fmt')));
    });
    document.addEventListener('keydown', (e) => {
      if (handleShortcut(e)) return;
      if (e.key === 'Escape' && !document.querySelector('dialog[open]') && S.sel) select(null);
    });
    window.addEventListener('resize', debounce(positionBoxes, 100));
    window.addEventListener('beforeunload', (e) => { if (S.be && dirtyList().length) { e.preventDefault(); e.returnValue = ''; } });
    bindInspector(); bindBlocks(); bindDesign(); bindSeo(); bindSite(); bindFiles();
  }

  bindUi();
  const saved = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
  if (saved) { $('#login-remember').checked = !!localStorage.getItem(TOKEN_KEY); doLogin(saved, !!localStorage.getItem(TOKEN_KEY)); }
  else showLogin();
})();
