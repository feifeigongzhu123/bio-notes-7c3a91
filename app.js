(function () {
  const DATA = window.BIO_DATA;
  const params = new URLSearchParams(location.search);
  const cid = params.get('ch') || 'b1c1';
  const D = DATA && DATA.chapters && DATA.chapters[cid];
  if (!D) { location.replace('index.html'); return; }

  const $ = (s) => document.querySelector(s);
  const stage = $('#stage'), tabsEl = $('#tabs'), listEl = $('#list'), panelEl = $('#panel'),
    counterEl = $('#counter'), player = $('#player');

  $('#bookName').textContent = D.book;
  $('#chapterName').textContent = D.chapter;
  document.title = D.chapter + ' · 生物复习';

  const TABS = [
    { key: 'points', label: '考点', items: D.points },
    { key: 'textbook', label: '教材题', items: D.textbook || [] },
    { key: 'real', label: '真题', items: D.real || [] },
  ];
  const st = { tab: 0, idx: 0, mode: 'browse', sel: 0, submitted: false, subIdx: 0, revealed: {} };
  if (params.has('tab')) { st.tab = Number(params.get('tab')) || 0; st.idx = Number(params.get('idx')) || 0; }
  if (params.get('mode') === 'answer') { st.mode = 'answer'; st.sel = Number(params.get('sel')) || 0; st.submitted = params.get('submitted') === '1'; }
  if (params.get('sub') !== null) { st.subIdx = Number(params.get('sub')) || 0; }
  if (params.get('show') === '1') { st.revealed[st.subIdx] = true; }

  function fit() {
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.transform = `scale(${s})`;
  }
  window.addEventListener('resize', fit);
  fit();

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  const cur = () => TABS[st.tab];
  const item = () => cur().items[st.idx];
  const isPoints = () => cur().key === 'points';
  const isTextbook = () => cur().key === 'textbook';
  const isReal = () => cur().key === 'real';
  const kind = () => (isPoints() ? 'point' : item().kind);
  const isQuizItem = () => kind() === 'choice';
  const isSubjectiveItem = () => kind() === 'subjective';
  const nowEl = $('#now');
  const viewer = $('#viewer'), viewerBody = $('#viewerBody'), viewerTitle = $('#viewerTitle');
  let nowLabel = '';

  function openPages() {
    if (!D.pages || !D.pages.length) return;
    viewerTitle.textContent = '教材原页 · ' + D.chapter;
    viewerBody.innerHTML = D.pages.map((x) =>
      `<figure><img src="${esc(x.src)}" alt="${esc(x.label)}"><figcaption>${esc(x.label)}</figcaption></figure>`).join('');
    viewerBody.classList.remove('zoom');
    $('#viewerZoom').textContent = '放大';
    viewer.classList.add('on');
    viewer.setAttribute('aria-hidden', 'false');
  }

  function closePages() {
    viewer.classList.remove('on');
    viewer.setAttribute('aria-hidden', 'true');
    viewerBody.innerHTML = '';
  }

  if (viewer) {
    viewer.addEventListener('click', (e) => { if (e.target === viewer) closePages(); });
    $('#viewerClose').addEventListener('click', closePages);
    $('#viewerZoom').addEventListener('click', () => {
      const on = viewerBody.classList.toggle('zoom');
      $('#viewerZoom').textContent = on ? '适应' : '放大';
    });
    viewerBody.addEventListener('click', (e) => {
      if (e.target.tagName === 'IMG') {
        const on = viewerBody.classList.toggle('zoom');
        $('#viewerZoom').textContent = on ? '适应' : '放大';
      }
    });
  }

  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }

  function setNow(txt) { if (nowEl) nowEl.textContent = txt; }

  function play(src, label) {
    if (!src || !/^audio\//.test(src)) { setNow('这段没有音频'); return; }
    nowLabel = label || '';
    player.pause();
    player.src = src;
    player.volume = 1;
    player.muted = false;
    player.load();
    player.play().then(() => {
      setNow(`${nowLabel}　${fmt(player.currentTime)} / ${fmt(player.duration)}`);
    }).catch((e) => {
      setNow(`播放失败：${e.name}，请检查手机音量`);
    });
  }

  player.addEventListener('timeupdate', () => {
    if (!nowLabel) return;
    setNow(`${nowLabel}　${fmt(player.currentTime)} / ${fmt(player.duration)}`);
  });
  player.addEventListener('ended', () => { if (nowLabel) setNow(`${nowLabel}　播放完毕`); });
  player.addEventListener('error', () => { if (nowLabel) setNow(`${nowLabel}　音频加载失败`); });

  function renderTabs() {
    tabsEl.innerHTML = TABS.map((t, i) =>
      `<button class="tab ${i === st.tab ? 'on' : ''}" data-tab="${i}">${t.label}</button>`).join('');
    tabsEl.querySelectorAll('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => switchTab(Number(b.dataset.tab))));
  }

  function switchTab(i) {
    player.pause();
    nowLabel = '';
    setNow('▶ 点“听老师讲”播放');
    st.tab = i; st.idx = 0; st.mode = 'browse'; st.sel = 0; st.submitted = false; st.subIdx = 0; st.revealed = {};
    render();
  }

  function renderList() {
    const list = cur().items;
    if (!list.length) { listEl.innerHTML = ''; return; }
    listEl.innerHTML = list.map((it, i) => {
      let title;
      if (isPoints()) title = esc(it.title);
      else {
        const k = it.kind === 'subjective' ? '主观' : (isReal() ? '真题' : '选择');
        title = `第 ${i + 1} 题 <span class="tag">${k}</span>`;
      }
      const sub = isPoints() ? it.definition : (it.stem || it.intro);
      return `<div class="item ${i === st.idx ? 'on' : ''}" data-i="${i}">
        <div class="num">${i + 1}</div>
        <div class="txt"><b>${title}</b><span>${esc(sub)}</span></div>
      </div>`;
    }).join('');
    listEl.querySelectorAll('[data-i]').forEach((el) =>
      el.addEventListener('click', () => {
        st.idx = Number(el.dataset.i); st.mode = 'browse'; st.submitted = false; st.revealed = {}; render();
      }));
    const on = listEl.querySelector('.item.on');
    if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function pointPanel(p) {
    return `<div class="topline"><div class="kicker">考点 ${st.idx + 1} / ${D.points.length}　·　${esc(p.sec || '')}</div>
      <button class="btn small" data-play="${esc(p.audio)}" data-label="${esc(p.title)}">▶ 听老师讲</button></div>
      <h2>${esc(p.title)}</h2>
      <div class="block def"><div class="b-title">定义</div><div class="b-body">${esc(p.definition)}</div></div>
      <div class="block confusion"><div class="b-title">易混辨析</div><div class="b-body">${esc(p.confusion)}</div></div>
      <div class="block application"><div class="b-title">应用场景</div><div class="b-body">${esc(p.application)}</div></div>
      <div class="block exams"><div class="b-title">高考真题（“真题”栏可作答）</div>${(p.exams || []).map((x) => `<div class="exam"><b>${esc(x.tag)}</b>${esc(x.note)}</div>`).join('')}</div>
`;
  }

  function selectedArr() {
    return Array.isArray(st.sel) ? st.sel : [st.sel];
  }

  function answersOf(c) {
    return Array.isArray(c.answer) ? c.answer : [c.answer];
  }

  function sameSet(a, b) {
    return a.length === b.length && a.every((x) => b.includes(x));
  }

  function choicePanel(c, real) {
    const ans = answersOf(c);
    const multi = !!c.multi || Array.isArray(c.answer);
    const sel = selectedArr();
    const count = cur().items.length;
    const kicker = real
      ? `高考真题 ${st.idx + 1} / ${count}　·　${esc(c.source || '')}`
      : `教材题 ${st.idx + 1} / ${count}　·　选择题`;
    const opts = c.options.map((o, i) => {
      let cls = 'opt';
      if (st.mode === 'answer') {
        if (st.submitted) {
          if (ans.includes(i)) cls += ' ok';
          else if (sel.includes(i)) cls += ' bad';
        } else if (sel.includes(i)) cls += ' sel';
      }
      const mark = st.submitted
        ? (ans.includes(i) ? '<span class="mark">正确</span>' : (sel.includes(i) ? '<span class="mark">你选的</span>' : '')) : '';
      return `<div class="${cls}" data-opt="${i}" role="button" tabindex="0"><span class="letter">${'ABCD'[i]}</span><span>${esc(o)}</span>${mark}</div>`;
    }).join('');
    let extra = '';
    if (st.mode === 'answer' && st.submitted) {
      const ok = sameSet(sel, ans);
      const letters = ans.map((i) => 'ABCD'[i]).join('、');
      extra = `<div class="verdict ${ok ? 'ok' : 'bad'}">${ok ? '回答正确' : '回答错误，正确答案：' + letters}</div>
        <div class="notes">${c.notes.map((n, i) => `<div class="note ${ans.includes(i) ? 'ok' : 'bad'}"><b>${'ABCD'[i]}</b>　${esc(n)}</div>`).join('')}</div>`;
    }
    const hint = st.mode === 'browse'
      ? `<div class="detail">点${multi ? '一个或多个' : '一个'}选项开始作答。</div>`
      : (st.submitted ? '' : '<div class="detail">点选项可改选，然后点“提交答案”。</div>');
    const submit = st.mode === 'answer' && !st.submitted
      ? '<div class="actions"><button class="btn submit" data-submit>提交答案</button></div>' : '';
    const btn = c.audio
      ? `<button class="btn ghost small" data-play="${esc(c.audio)}" data-label="${esc(real ? (c.source || '真题') : '第 ' + (st.idx + 1) + ' 题')}">▶ 听讲解</button>` : '';
    return `<div class="topline"><div class="kicker">${kicker}</div>${btn}</div>
      <h2>${esc(c.stem)}</h2>
      <div class="opts">${opts}</div>${hint}${extra}${submit}`;
  }

  function subjectivePanel(s, real) {
    const subs = s.subs.map((x, i) => {
      const show = st.mode === 'answer' && i === st.subIdx;
      const revealed = show && st.revealed[i];
      return `<div class="sub ${show ? 'on' : ''} ${revealed ? 'show' : ''}" data-sub="${i}" role="button" tabindex="0">
        <div class="q">${esc(x.q)}</div>
        ${revealed ? `<div class="a"><b>${real ? '参考答案：' : '参考答案（依据教材整理）：'}</b>${esc(x.a)}</div>` : ''}
      </div>`;
    }).join('');
    const hint = st.mode === 'browse'
      ? '<div class="detail">点任意一个设问，查看参考答案。</div>'
      : '<div class="detail">点当前设问可收起答案；点其他设问切换。</div>';
    const count = cur().items.length;
    const kicker = real
      ? `高考真题 ${st.idx + 1} / ${count}　·　${esc(s.source || '')}`
      : `教材题 ${st.idx + 1} / ${count}　·　主观题`;
    const btn = s.audio
      ? `<button class="btn ghost small" data-play="${esc(s.audio)}" data-label="${esc(real ? (s.source || '真题') : '主观题 ' + (st.idx + 1))}">▶ 听讲解</button>` : '';
    return `<div class="topline"><div class="kicker">${kicker}</div>${btn}</div>
      <h2>${esc(s.intro)}</h2>
      <div class="subs">${subs}</div>${hint}`;
  }

  function emptyPanel(title, note) {
    return `<div class="kicker">${esc(cur().label)}</div>
      <h2>${esc(title)}</h2>
      <div class="block application"><div class="b-title">说明</div><div class="b-body">${esc(note)}</div></div>`;
  }

  function pickOpt(i) {
    if (st.submitted) return;
    const c = item();
    const multi = !!c.multi || Array.isArray(c.answer);
    if (st.mode === 'browse') {
      st.mode = 'answer';
      st.sel = multi ? [i] : i;
    } else if (multi) {
      const a = Array.isArray(st.sel) ? st.sel.slice() : [];
      const p = a.indexOf(i);
      if (p >= 0) a.splice(p, 1); else a.push(i);
      st.sel = a;
    } else {
      st.sel = i;
    }
    render();
  }

  function submitAnswer() {
    if (st.mode !== 'answer' || st.submitted) return;
    st.submitted = true;
    render();
  }

  function pickSub(i) {
    if (st.mode === 'browse') {
      st.mode = 'answer'; st.subIdx = i; st.revealed[i] = true;
    } else {
      const same = st.subIdx === i && st.revealed[i];
      st.subIdx = i; st.revealed[i] = !same;
    }
    render();
  }

  function renderPanel() {
    const list = cur().items;
    if (!list.length) {
      const note = isTextbook()
        ? (D.textbookNote || '本章教材复习与提高为图片版或 OCR 不完整，暂未录入。')
        : '本章真题以非选择题为主，电视版暂未录入。';
      panelEl.classList.remove('compact');
      panelEl.innerHTML = emptyPanel('本章暂无内容', note);
      if (isTextbook() && D.pages && D.pages.length) {
        panelEl.insertAdjacentHTML('beforeend',
          '<div class="actions"><button class="btn ghost" data-pages>看教材原页</button></div>');
        panelEl.querySelector('[data-pages]').addEventListener('click', openPages);
      }
      return;
    }
    const it = item();
    panelEl.classList.toggle('compact', isQuizItem() && (isReal() || (it.stem || '').length > 70));
    panelEl.classList.toggle('long', isQuizItem() && ((it.stem || '').length > 100 || (it.options || []).some((o) => o.length > 45)));
    if (isPoints()) panelEl.innerHTML = pointPanel(it);
    else if (isSubjectiveItem()) panelEl.innerHTML = subjectivePanel(it, isReal());
    else panelEl.innerHTML = choicePanel(it, isReal());
    panelEl.querySelectorAll('[data-play]').forEach((b) =>
      b.addEventListener('click', () => play(b.dataset.play, b.dataset.label)));
    panelEl.querySelectorAll('[data-opt]').forEach((el) =>
      el.addEventListener('click', () => pickOpt(Number(el.dataset.opt))));
    panelEl.querySelectorAll('[data-sub]').forEach((el) =>
      el.addEventListener('click', () => pickSub(Number(el.dataset.sub))));
    const submitBtn = panelEl.querySelector('[data-submit]');
    if (submitBtn) submitBtn.addEventListener('click', submitAnswer);
    if (isTextbook() && D.pages && D.pages.length) {
      const btn = '<button class="btn ghost small" data-pages>教材原页</button>';
      const top = panelEl.querySelector('.topline');
      if (top) top.insertAdjacentHTML('beforeend', btn);
      else panelEl.insertAdjacentHTML('beforeend', `<div class="actions">${btn}</div>`);
      panelEl.querySelector('[data-pages]').addEventListener('click', openPages);
    }
  }

  function render() {
    renderTabs();
    renderList();
    renderPanel();
    const n = cur().items.length;
    counterEl.textContent = n ? `${st.idx + 1} / ${n}` : '0 / 0';
  }

  function enter() {
    if (!cur().items.length) return;
    if (st.mode === 'browse') {
      if (isPoints()) { play(item().audio, item().title); return; }
      st.mode = 'answer'; st.sel = 0; st.submitted = false; st.subIdx = 0; st.revealed = {};
      render();
      return;
    }
    if (isQuizItem()) { submitAnswer(); return; }
    if (isSubjectiveItem()) {
      st.revealed[st.subIdx] = !st.revealed[st.subIdx];
      render();
    }
  }

  function back() {
    if (st.mode === 'answer') {
      st.mode = 'browse'; st.submitted = false; st.revealed = {};
      render();
    }
  }

  function move(d) {
    if (!cur().items.length) return;
    if (st.mode === 'browse') {
      const n = cur().items.length;
      st.idx = (st.idx + d + n) % n;
    } else if (isQuizItem()) {
      if (!(item().multi || Array.isArray(item().answer))) st.sel = (st.sel + d + 4) % 4;
    } else if (isSubjectiveItem()) {
      const n = item().subs.length;
      st.subIdx = (st.subIdx + d + n) % n;
    }
    render();
  }

  document.addEventListener('keydown', (e) => {
    const k = e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter', 'Escape', 'Backspace'].includes(k)) e.preventDefault();
    if (k === 'ArrowUp') move(-1);
    else if (k === 'ArrowDown') move(1);
    else if (k === 'ArrowLeft' && st.mode === 'browse') switchTab((st.tab + TABS.length - 1) % TABS.length);
    else if (k === 'ArrowRight' && st.mode === 'browse') switchTab((st.tab + 1) % TABS.length);
    else if (k === 'Enter' || k === ' ') enter();
    else if (k === 'Escape' || k === 'Backspace') back();
    else if (k === 'r' || k === 'R') {
      const it = item();
      if (it) play(it.audio, isPoints() ? it.title : (it.source || `第 ${st.idx + 1} 题`));
    }
  });

  render();
})();
