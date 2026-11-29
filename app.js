(function () {
  const DATA = window.CARD_DATA;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  if (typeof mermaid !== 'undefined') {
    mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });
  }

  const state = {
    page: 'home',
    catGroup: 'math',
    catBook: '',
    currentCard: null,
    currentIndex: 0,
    favs: loadSet('kc_fav'),
    read: loadSet('kc_read'),
    prevPage: 'home',
  };

  function loadSet(key) {
    try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch (e) { return new Set(); }
  }
  function saveSet(key, set) {
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  }
  function groupOf(id) { return DATA.groups.find((g) => g.id === id); }
  function cardById(id) { return DATA.cards.find((c) => c.id === id); }
  function decodeHtml(s) {
    const t = document.createElement('textarea');
    t.innerHTML = s;
    return t.value;
  }
  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 1600);
  }

  function stars(n) { return '⭐'.repeat(Math.min(n, 3)); }

  function cardHtml(c) {
    const g = groupOf(c.group);
    return `<div class="list-card" data-id="${escapeHtml(c.id)}">
      <div class="card-top">
        <span class="card-badge" style="background:${g.color}">${escapeHtml(g.name)}</span>
        <span class="card-title">${escapeHtml(c.title)}</span>
        <span class="card-stars">${stars(c.stars)}</span>
      </div>
      <div class="card-summary">${escapeHtml(c.summary)}</div>
      ${c.book ? `<div class="card-book">${escapeHtml(c.book)}</div>` : ''}
    </div>`;
  }

  function bindCards(root) {
    $$('.list-card', root).forEach((el) => {
      el.addEventListener('click', () => openCard(el.dataset.id));
    });
  }

  function renderHome() {
    $('#heroStats').innerHTML = `
      <div><b>${DATA.cards.length}</b>张卡片</div>
      <div><b>${DATA.groups.length}</b>大分类</div>
      <div><b>277</b>张图表</div>`;
    $('#subjectGrid').innerHTML = DATA.groups.map((g) => `
      <div class="subject-card" data-group="${g.id}">
        <div class="subject-icon" style="background:${g.color}">${g.icon}</div>
        <div class="subject-info">
          <div class="subject-name">${escapeHtml(g.name)}</div>
          <div class="subject-count">${g.count} 张知识卡片</div>
        </div>
      </div>`).join('');
    $$('.subject-card').forEach((el) => {
      el.addEventListener('click', () => {
        state.catGroup = el.dataset.group;
        state.catBook = '';
        renderCat();
        switchPage('cat');
      });
    });
    const daily = DATA.cards.filter((c) => state.read.has(c.id));
    const pool = daily.length >= 3 ? daily : DATA.cards.filter((c) => c.stars >= 3);
    const picks = pool.slice().sort(() => Math.random() - 0.5).slice(0, 5);
    $('#dailyList').innerHTML = picks.map(cardHtml).join('');
    bindCards($('#dailyList'));
  }

  function renderCat() {
    $('#catTabs').innerHTML = DATA.groups.map((g) =>
      `<button class="cat-tab ${g.id === state.catGroup ? 'active' : ''}" data-group="${g.id}">${g.icon} ${escapeHtml(g.name)}</button>`
    ).join('');
    $$('.cat-tab').forEach((el) => {
      el.addEventListener('click', () => {
        state.catGroup = el.dataset.group;
        state.catBook = '';
        renderCat();
      });
    });
    const cards = DATA.cards.filter((c) => c.group === state.catGroup);
    const books = Array.from(new Set(cards.map((c) => c.book).filter(Boolean)));
    $('#catBooks').innerHTML = `<button class="cat-book ${state.catBook === '' ? 'active' : ''}" data-book="">全部</button>` +
      books.map((b) => `<button class="cat-book ${state.catBook === b ? 'active' : ''}" data-book="${escapeHtml(b)}">${escapeHtml(b)}</button>`).join('');
    $$('.cat-book').forEach((el) => {
      el.addEventListener('click', () => { state.catBook = el.dataset.book; renderCat(); });
    });
    const list = state.catBook ? cards.filter((c) => c.book === state.catBook) : cards;
    $('#catList').innerHTML = list.map(cardHtml).join('');
    bindCards($('#catList'));
  }

  function renderFav() {
    const list = DATA.cards.filter((c) => state.favs.has(c.id));
    $('#favList').innerHTML = list.map(cardHtml).join('');
    $('#favEmpty').classList.toggle('hidden', list.length > 0);
    bindCards($('#favList'));
  }

  function renderMe() {
    $('#meStats').innerHTML = `
      <div><b>${state.read.size}</b>已读卡片</div>
      <div><b>${state.favs.size}</b>收藏</div>
      <div><b>${DATA.cards.length}</b>总数</div>`;
  }

  function renderMath(latex, display) {
    if (typeof katex === 'undefined') return '<code>' + escapeHtml(latex) + '</code>';
    try {
      return katex.renderToString(latex, {
        displayMode: display,
        throwOnError: false,
        strict: 'ignore',
        trust: false,
        output: 'html'
      });
    } catch (e) {
      return '<code>' + escapeHtml(latex) + '</code>';
    }
  }

  function renderMarkdown(md) {
    const mathStore = [];
    const protect = (expr, display) => {
      const token = 'KATEXTOKEN' + mathStore.length + 'END';
      mathStore.push({ token, html: renderMath(expr, display) });
      return token;
    };

    // 块公式 $$...$$（优先），兼容旧版 \[...\]
    let text = md.replace(/\$\$([\s\S]*?)\$\$/g, (m, expr) => protect(expr, true));
    text = text.replace(/\\\[([\s\S]*?)\\\]/g, (m, expr) => protect(expr, true));
    // 行内公式 $...$（优先），兼容旧版 \(...\)
    text = text.replace(/\$([^\$\n]+?)\$/g, (m, expr) => protect(expr, false));
    text = text.replace(/\\\(([\s\S]*?)\\\)/g, (m, expr) => protect(expr, false));

    let html;
    if (typeof marked === 'undefined') {
      html = '<pre>' + escapeHtml(text) + '</pre>';
    } else {
      html = marked.parse(text);
    }

    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    wrap.querySelectorAll('pre > code.language-mermaid, pre > code.mermaid').forEach((code) => {
      const box = document.createElement('div');
      box.className = 'mermaid-wrap';
      const m = document.createElement('div');
      m.className = 'mermaid';
      m.textContent = code.textContent;
      box.appendChild(m);
      code.parentElement.replaceWith(box);
    });

    let result = wrap.innerHTML;
    mathStore.forEach((item) => {
      result = result.split(item.token).join(item.html);
    });
    return result;
  }

  function openCard(id) {
    const card = cardById(id);
    if (!card) return;
    state.prevPage = state.page;
    state.currentCard = card;
    state.currentIndex = DATA.cards.indexOf(card);
    state.read.add(id);
    saveSet('kc_read', state.read);
    $('#navTitle').textContent = card.title;
    document.body.classList.add('detail-mode');
    $$('.page').forEach((p) => p.classList.remove('active'));
    $('#page-detail').classList.add('active');
    $('#pages').scrollTop = 0;
    $('#detailContent').innerHTML = renderMarkdown(card.content);
    $('#detailFav').textContent = state.favs.has(id) ? '★' : '☆';
    $('#detailFav').classList.toggle('on', state.favs.has(id));
    if (typeof mermaid !== 'undefined') {
      mermaid.run({ querySelector: '#page-detail .mermaid' }).catch((e) => console.warn('mermaid:', e));
    }
  }

  function closeDetail() {
    document.body.classList.remove('detail-mode');
    $('#page-detail').classList.remove('active');
    switchPage(state.prevPage || 'home');
    $('#navTitle').textContent = '高中理科知识卡片';
  }

  function switchPage(name) {
    state.page = name;
    $$('.page').forEach((p) => p.classList.remove('active'));
    $('#page-' + name).classList.add('active');
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.page === name));
    $('#pages').scrollTop = 0;
    if (name === 'home') renderHome();
    if (name === 'cat') renderCat();
    if (name === 'fav') renderFav();
    if (name === 'me') renderMe();
  }

  function search(q) {
    const kw = q.trim().toLowerCase();
    const box = $('#searchResults');
    if (!kw) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const hits = DATA.cards.filter((c) =>
      (c.title + ' ' + c.summary + ' ' + c.book + ' ' + c.groupName + ' ' + c.content).toLowerCase().includes(kw)
    ).slice(0, 30);
    box.innerHTML = hits.length ? hits.map(cardHtml).join('') : '<div style="padding:16px;text-align:center;color:#888;font-size:13px">没有找到相关卡片</div>';
    box.classList.remove('hidden');
    bindCards(box);
  }

  $$('.tab').forEach((t) => t.addEventListener('click', () => switchPage(t.dataset.page)));
  $('#backBtn').addEventListener('click', closeDetail);
  $('#detailBack').addEventListener('click', closeDetail);
  $('#searchBtn').addEventListener('click', () => {
    switchPage('home');
    $('#searchInput').focus();
    $('#searchInput').scrollIntoView({ behavior: 'smooth' });
  });
  $('#searchInput').addEventListener('input', (e) => search(e.target.value));
  $('#detailFav').addEventListener('click', () => {
    const id = state.currentCard.id;
    if (state.favs.has(id)) {
      state.favs.delete(id);
      $('#detailFav').textContent = '☆';
      $('#detailFav').classList.remove('on');
      toast('已取消收藏');
    } else {
      state.favs.add(id);
      $('#detailFav').textContent = '★';
      $('#detailFav').classList.add('on');
      toast('收藏成功');
    }
    saveSet('kc_fav', state.favs);
  });
  function step(delta) {
    const next = state.currentIndex + delta;
    if (next < 0 || next >= DATA.cards.length) { toast(delta > 0 ? '已经是最后一张' : '已经是第一张'); return; }
    openCard(DATA.cards[next].id);
  }
  $('#prevCard').addEventListener('click', () => step(-1));
  $('#nextCard').addEventListener('click', () => step(1));
  $('#clearDataBtn').addEventListener('click', () => {
    if (confirm('确定清除阅读记录和收藏吗？')) {
      state.read.clear(); state.favs.clear();
      saveSet('kc_read', state.read); saveSet('kc_fav', state.favs);
      renderMe(); toast('已清除');
    }
  });
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });
  $('#installBtn').addEventListener('click', () => {
    if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; }
    else toast('请在浏览器菜单中选择「添加到主屏幕」');
  });

  renderHome();
  renderCat();
  renderFav();
  renderMe();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
