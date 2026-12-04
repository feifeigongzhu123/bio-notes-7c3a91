/* 辽宁高考生物考点音频库 · 前端 */
(function () {
  const D = window.BIO_DATA;
  const $ = (s) => document.querySelector(s);
  const sidebar = $('#sidebar'), detail = $('#detail'), player = $('#player');
  const search = $('#search'), hits = $('#hits'), now = $('#nowplaying');
  const modal = $('#modal'), qMeta = $('#qMeta'), qStem = $('#qStem'),
    qOpts = $('#qOpts'), qResult = $('#qResult'), qSubmit = $('#qSubmit'), qReset = $('#qReset');
  const smodal = $('#smodal'), sMeta = $('#sMeta'), sIntro = $('#sIntro'), sBody = $('#sBody');
  const PMAP = {};
  D.points.forEach((p) => (PMAP[p.id] = p));
  let active = null, playingCard = null, showAns = false;
  let modalKey = null, modalState = null;
  let visPid = null, visIdx = 0, visAuto = false, visArmed = false, visCtl = null;

  const AKEY = 'bio_attempts_v1';
  let attempts = {};
  try { attempts = JSON.parse(localStorage.getItem(AKEY) || '{}') || {}; } catch (e) { attempts = {}; }
  function saveAttempts() {
    try { localStorage.setItem(AKEY, JSON.stringify(attempts)); } catch (e) { /* file:// 可能禁用 */ }
  }

  const SKEY = 'bio_subjective_v1';
  let subState = {};
  try { subState = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) { subState = {}; }
  function saveSubState() {
    try { localStorage.setItem(SKEY, JSON.stringify(subState)); } catch (e) { /* ignore */ }
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dur = (s) => (s == null ? '--:--' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
  const letters = (a) => (String(a || '').match(/[A-D]/g) || []);

  function renderToc() {
    sidebar.innerHTML = '<h2>考点目录</h2>' + D.tree.map((m, i) => {
      const cnt = m.chapters.reduce((a, c) => a + c.points.length, 0);
      const open = i === 0 ? ' open' : '';
      return `<details class="mod"${open}><summary>${esc(m.name)}<span class="cnt">${cnt}</span></summary>` +
        m.chapters.map((c) => `<div class="chap"><div class="chap-name">${esc(c.name.split('·').pop())}</div>` +
          c.points.map((pid) => {
            const p = PMAP[pid];
            return `<button class="pbtn${p.guide && p.guide.exists ? '' : ' nodata'}" data-id="${pid}">` +
              `<span class="dot"></span><span>${esc(p.name)}</span><span class="n">${p.count}</span></button>`;
          }).join('') + '</div>').join('') + '</details>';
    }).join('');
    sidebar.querySelectorAll('.pbtn').forEach((b) => b.addEventListener('click', () => go(b.dataset.id)));
  }

  function markActive(id) {
    sidebar.querySelectorAll('.pbtn').forEach((b) => b.classList.toggle('active', b.dataset.id === id));
  }

  function card(title, who, a, missingText) {
    if (!a) {
      return `<div class="card missing"><h3>${title}</h3><div class="who">${who}</div>` +
        `<div class="who">${missingText}</div></div>`;
    }
    const script = `<details class="script"><summary>查看文字稿</summary><p>${esc(a.text)}</p></details>`;
    if (a.exists === false) {
      return `<div class="card missing"><h3>${title}</h3><div class="who">${who}</div>` +
        `<div class="who">音频待生成，可先看文字稿。</div>${script}</div>`;
    }
    return `<div class="card" data-audio="${a.file}" data-dur="${a.dur || 0}">
      <h3>${title}</h3><div class="who">${who}</div>
      <div class="audio-row">
        <button class="play" aria-label="播放">▶</button>
        <div class="bar"><i></i></div>
        <div class="time">0:00 / ${dur(a.dur)}</div>
      </div>${script}
    </div>`;
  }

  function rowAction(it) {
    const q = it.q, at = attempts[it.key];
    if (!q && it.sub) {
      const st = subState[it.key] || {};
      const done = Object.values(st).filter((x) => x && x.revealed).length;
      return `<button class="mini" data-sub="${it.key}">${done ? `作答 ${done}/${it.sub.subs.length}` : '作答'}</button>`;
    }
    if (!q) return '<span class="mini disabled">主观题</span>';
    if (q.interactive === false) return '<span class="mini disabled">图片题</span>';
    if (at) {
      return `<span class="done ${at.ok ? 'ok' : 'bad'}">${at.ok ? '✓ 做对' : '✗ 做错'}</span>` +
        `<button class="mini" data-q="${it.key}">重做</button>`;
    }
    return `<button class="mini primary" data-q="${it.key}">做题</button>`;
  }

  function render(id) {
    const p = PMAP[id];
    if (!p) return;
    if (player.src) { player.pause(); player.removeAttribute('src'); player.load(); }
    playingCard = null; now.textContent = '';
    visPid = null; visIdx = 0; visArmed = false; visCtl = null;
    active = id; markActive(id);

    const types = Object.entries(p.types).sort((a, b) => b[1] - a[1]);
    const chips = types.map(([t, n]) => `<span class="chip">${t} <b>${n}</b></span>`).join('');
    const related = (p.related || []).map((x) => `<span class="chip rel">关联：${esc(x)}</span>`).join('');
    const doneN = p.items.filter((it) => it.q && it.q.interactive !== false).length;

    const rows = p.items.map((it) => {
      const tags = (it.analysis !== '官方解析' ? '<span class="tag warn">无解析</span>' : '');
      const leg = it.legacy !== '新课标（2019版）' ? `<div class="leg">${esc(it.legacy)}</div>` : '';
      const ans = showAns && it.answer ? ` <span class="ans">答案 ${esc(it.answer)}</span>` : '';
      return `<tr><td class="no">${it.year}·${it.no}</td>
        <td>${it.qtype}${tags}</td>
        <td class="ang">${esc(it.angleTail)}${ans}
          <div class="evi">${esc(it.evidence)}</div>
          ${it.related ? `<div class="evi">关联：${esc(it.related)}</div>` : ''}</td>
        <td>${rowAction(it)}</td>
        <td style="white-space:nowrap;color:#6b7787">${esc(it.paper)}${leg}</td></tr>`;
    }).join('');

    detail.innerHTML = `
      <div class="crumb">${esc(p.module)}　›　${esc(p.chapter.split('·').pop())}</div>
      <h2 class="pt">${esc(p.name)}</h2>
      <div class="meta">
        <span class="chip">考查 <b>${p.count}</b> 次</span>
        <span class="chip">覆盖 <b>${p.yearList.length}</b> 个年份</span>
        <span class="chip">${p.first === p.last ? p.first : p.first + '—' + p.last}</span>
        <span class="chip ${p.guide && p.guide.exists ? 'green' : ''}">${p.guide && p.guide.exists ? '含考点导学' : '导学音频待生成'}</span>
        ${p.noAnalysis ? '<span class="chip">含 2025 无解析题</span>' : ''}
      </div>
      <div class="section-t">角度分布</div>
      <div class="meta" style="margin-top:0">${chips}${related}</div>
      ${p.visual ? `
      <div class="section-t">导学动画
        <label class="toggle"><input type="checkbox" id="visAuto" ${visAuto ? 'checked' : ''}> 自动连播</label>
      </div>
      <div class="vis">
        <div class="vis-main">
          <div class="vis-stage" id="visStage"></div>
          <div class="vis-cap" id="visCap"></div>
        </div>
        <aside class="vis-side">
          <div class="vis-steps" id="visSteps">
            ${p.visual.steps.map((s, i) => `<button class="vstep" data-vstep="${i}"><span>${i + 1}</span>${esc(s.label)}</button>`).join('')}
          </div>
          <button class="btn primary" id="visPlay">▶ 播放本步</button>
        </aside>
      </div>` : ''}
      ${p.visual ? '' : `
      <div class="section-t">音频导学</div>
      <div class="cards">
        ${card('考点导学（该考点暂无动画）', p.chapter.split('·').pop() + '　·　' + p.count + ' 次考查', p.guide, '该考点的导学音频尚未生成。')}
      </div>`}
      <div class="section-t">真题清单（${p.count} 条，可作答 ${doneN} 条）
        <label class="toggle"><input type="checkbox" id="showans" ${showAns ? 'checked' : ''}> 显示答案</label>
      </div>
      <table><thead><tr><th style="width:96px">年份·题号</th><th style="width:86px">题型</th>
        <th>考察角度与题干要点</th><th style="width:132px">作答</th><th style="width:160px">卷别</th></tr></thead>
        <tbody>${rows}</tbody></table>`;

    bindAudio();
    bindVisual(p);
    const cb = $('#showans');
    if (cb) cb.addEventListener('change', () => { showAns = cb.checked; render(active); });
    detail.querySelectorAll('[data-q]').forEach((b) => {
      b.addEventListener('click', () => openQuestion(b.dataset.q, true));
    });
    detail.querySelectorAll('[data-sub]').forEach((b) => {
      b.addEventListener('click', () => openSubjective(b.dataset.sub));
    });
    location.hash = id;
  }

  /* ---------- 导学动画 ---------- */
  function bindVisual(p) {
    const v = p.visual;
    if (!v) return;
    visPid = p.id;
    const stage = $('#visStage'), cap = $('#visCap'), stepsEl = $('#visSteps'),
      play = $('#visPlay'), auto = $('#visAuto');

    function paint(i) {
      visIdx = i;
      const s = v.steps[i];
      stage.innerHTML = s.svg;
      cap.innerHTML = `<div class="vlabel">第 ${i + 1} 步 · ${esc(s.label)}</div>` +
        `<div class="vtext">${s.caption}</div>` +
        (s.eq ? `<div class="veq">${esc(s.eq)}</div>` : '');
      stepsEl.querySelectorAll('[data-vstep]').forEach((b) =>
        b.classList.toggle('on', Number(b.dataset.vstep) === i));
      play.textContent = s.exists ? '▶ 播放本步' : '本步音频待生成';
      play.disabled = !s.exists;
    }

    function playStep(i) {
      const s = v.steps[i];
      if (!s || !s.exists) return;
      paint(i);
      visArmed = true;
      player.src = s.audio;
      player.play();
      now.textContent = '正在播放：' + p.name + '·第 ' + (i + 1) + ' 步';
    }

    stepsEl.querySelectorAll('[data-vstep]').forEach((b) =>
      b.addEventListener('click', () => paint(Number(b.dataset.vstep))));
    play.addEventListener('click', () => playStep(visIdx));
    auto.addEventListener('change', () => {
      visAuto = auto.checked;
      if (visAuto && player.paused) playStep(visIdx);
    });
    visCtl = { paint, playStep, count: v.steps.length };
    paint(0);
  }

  /* ---------- 做题 ---------- */
  function findItem(key) {
    for (const p of D.points) {
      for (const it of p.items) if (it.key === key) return { p, it };
    }
    return null;
  }

  function openQuestion(key, fresh) {
    const found = findItem(key);
    if (!found || !found.it.q) return;
    const { p, it } = found;
    modalKey = key;
    const prev = attempts[key];
    modalState = {
      p, it, q: it.q,
      picked: new Set(fresh || !prev ? [] : prev.picked || []),
      submitted: fresh ? false : !!(prev && prev.submitted),
      ok: prev ? !!prev.ok : false,
    };
    if (fresh) { delete attempts[key]; saveAttempts(); }
    qMeta.textContent = `${it.year} 年 · 第 ${it.no} 题 · ${it.qtype} · ${it.paper}　｜　${p.name}`;
    qStem.textContent = it.q.stem || it.evidence;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    paintQuestion();
  }

  function paintQuestion() {
    const s = modalState, q = s.q;
    const correct = letters(q.answer);
    const multi = s.it.qtype === '多选';
    qOpts.innerHTML = ['A', 'B', 'C', 'D'].map((L) => {
      const cls = [];
      if (!s.submitted && s.picked.has(L)) cls.push('sel');
      if (s.submitted) {
        if (correct.includes(L)) cls.push('correct');
        else if (s.picked.has(L)) cls.push('wrong');
      }
      let exp = '';
      if (s.submitted) {
        const text = q.explanations && q.explanations[L];
        const m = String(text || '').match(/[，,；;]?\s*[A-D]\s*(正确|错误)\s*[。；;]?\s*$/);
        let verdict = m ? '说法' + m[1] : (correct.includes(L) ? '符合题意' : '不符合题意');
        if (s.picked.has(L) && !correct.includes(L)) verdict += '·你选的';
        exp = `<span class="verdict">${verdict}</span>` +
          (text ? `<span class="exp">${esc(text)}</span>`
                : `<span class="exp">${q.source === '题干（无官方解析）' ? '2025 卷官方未公布逐项解析。' : '官方未提供该选项的单独解析。'}</span>`);
      }
      return `<button class="opt ${cls.join(' ')}" data-opt="${L}" ${s.submitted ? 'disabled' : ''}>
        <span class="letter">${L}</span><span>${esc(q.options[L] || '')}${exp}</span></button>`;
    }).join('');

    qOpts.querySelectorAll('[data-opt]').forEach((b) => {
      b.addEventListener('click', () => {
        if (s.submitted) return;
        const L = b.dataset.opt;
        if (multi) { s.picked.has(L) ? s.picked.delete(L) : s.picked.add(L); }
        else { s.picked = new Set([L]); }
        paintQuestion();
      });
    });

    qSubmit.hidden = s.submitted;
    qReset.hidden = !s.submitted;
    qSubmit.disabled = s.picked.size === 0;
    qSubmit.textContent = multi ? '提交答案（多选）' : '提交答案';

    if (!s.submitted) {
      qResult.innerHTML = multi
        ? '<div class="verdict-box note">多选题：选出所有正确项后提交；提交前不显示答案。</div>'
        : '<div class="verdict-box note">先自己判断，提交后显示正确答案与每个选项的解析。</div>';
      return;
    }
    const okBox = s.ok
      ? '<div class="verdict-box ok">回答正确</div>'
      : `<div class="verdict-box bad">回答错误，正确答案：${esc(q.answer || '—')}</div>`;
    let note = '';
    if (s.it.status === '存疑') note += '<div class="result-note">原卷解析写“故选 BD”，但本题为单选，答案存疑。</div>';
    if (q.source === '题干（无官方解析）') note += '<div class="result-note">2025 卷官方未公布逐项解析，仅提供答案字母。</div>';
    const hasAudio = q.audio && q.dur;
    qResult.innerHTML = okBox + explainBlock(q) + note +
      (hasAudio ? `<button class="btn jjbtn" id="playQQ">▶ 听本题讲解（${dur(q.dur)}）</button>` : '');
    const pq = $('#playQQ');
    if (pq) pq.addEventListener('click', () => {
      visArmed = false;
      player.src = q.audio;
      player.play();
      now.textContent = '正在播放：第 ' + s.it.no + ' 题讲解';
    });
  }

  function explainBlock(q) {
    const correct = letters(q.answer);
    const exps = q.explanations || {};
    const stem = q.stem || '';
    const asksWrong = /错误的是|不正确的是|叙述错误|错误的一项是/.test(stem);
    const strip = (x) => String(x).replace(/[，,；;]?\s*[A-D]\s*(正确|错误)\s*[。；;]?\s*$/, '').trim();
    const tagOf = (x) => {
      const m = String(x).match(/[，,；;]?\s*[A-D]\s*(正确|错误)\s*[。；;]?\s*$/);
      return m ? m[1] : '';
    };
    const list = [];
    correct.forEach((L) => {
      if (exps[L]) list.push(`${L} 项${tagOf(exps[L]) ? '说法' + tagOf(exps[L]) : '符合题意'}：${strip(exps[L])}`);
    });
    ['A', 'B', 'C', 'D'].forEach((L) => {
      if (!correct.includes(L) && exps[L]) list.push(`${L} 项${tagOf(exps[L]) ? '说法' + tagOf(exps[L]) : '不符合题意'}：${strip(exps[L])}`);
    });
    const ans = String(q.answer || '').replace(/（存疑）/g, '');
    let text = `正确答案是 ${ans}。`;
    if (asksWrong) text += '本题要求选“错误”项。';
    if (list.length) {
      text += list.join('；') + '。';
    } else {
      text += '本题官方未公布逐项解析，可对照原卷与答案自行复盘。';
    }
    if (String(q.answer || '').includes('存疑')) text += '注意：原卷答案本身存疑。';
    text = text.replace(/(?<=[\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, '');
    return `<div class="explain"><div class="exp-h">本题讲解</div><p>${esc(text)}</p></div>`;
  }

  function submitQuestion() {
    const s = modalState;
    if (!s || s.submitted || s.picked.size === 0) return;
    const correct = new Set(letters(s.q.answer));
    const ok = correct.size === s.picked.size && [...correct].every((x) => s.picked.has(x));
    s.ok = ok; s.submitted = true;
    attempts[modalKey] = { picked: [...s.picked], ok, submitted: true, ts: Date.now() };
    saveAttempts();
    paintQuestion();
    if (active) render(active);
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = '';
    modalKey = null; modalState = null;
  }

  qSubmit.addEventListener('click', submitQuestion);
  qReset.addEventListener('click', () => { if (modalKey) openQuestion(modalKey, true); });
  /* ---------- 主观题：分步作答 ---------- */
  function openSubjective(key) {
    const found = findItem(key);
    if (!found || !found.it.sub) return;
    const { p, it } = found;
    sMeta.textContent = `${it.year} 年 · 第 ${it.no} 题 · ${it.qtype} · ${it.paper}　｜　${p.name}`;
    sIntro.innerHTML = (it.sub.figure ? '<div class="sub-note">本题含图或表，请对照原卷。</div>' : '') +
      (it.sub.intro
        ? `<div class="sub-intro">${esc(it.sub.intro)}</div>`
        : `<div class="sub-intro">${esc(it.evidence)}</div>`);
    smodal.hidden = false;
    document.body.style.overflow = 'hidden';
    paintSubjective(key);
  }

  function paintSubjective(key) {
    const found = findItem(key);
    const subs = found.it.sub.subs;
    const st = subState[key] || (subState[key] = {});
    const done = Object.values(st).filter((x) => x && x.revealed).length;
    sBody.innerHTML = `<div class="sub-progress">共 ${subs.length} 问，已对照答案 ${done} 问。先自己写，再对照参考答案。</div>` +
      subs.map((s, i) => {
        const cur = st[i] || {};
        return `<div class="sub">
          <div class="sub-q">${esc(s.q)}</div>
          <textarea data-si="${i}" placeholder="先自己写答案，再对照参考答案">${esc(cur.text || '')}</textarea>
          <div class="sub-actions">
            <button class="mini" data-reveal="${i}">${cur.revealed ? '收起答案' : '对照参考答案'}</button>
          </div>
          ${cur.revealed ? `<div class="sub-a"><b>参考答案：</b>${esc(s.a)}
            ${s.tip ? `<div class="sub-tip">${esc(s.tip)}</div>` : ''}</div>` : ''}
        </div>`;
      }).join('');

    sBody.querySelectorAll('textarea').forEach((t) => {
      t.addEventListener('input', () => {
        const i = t.dataset.si;
        st[i] = Object.assign({}, st[i], { text: t.value });
        saveSubState();
      });
    });
    sBody.querySelectorAll('[data-reveal]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = b.dataset.reveal;
        st[i] = Object.assign({}, st[i], { revealed: !(st[i] && st[i].revealed) });
        saveSubState();
        paintSubjective(key);
      });
    });
  }

  modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
  smodal.querySelectorAll('[data-sclose]').forEach((b) => b.addEventListener('click', () => {
    smodal.hidden = true;
    document.body.style.overflow = '';
    if (active) render(active);
  }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !smodal.hidden) {
      smodal.hidden = true;
      document.body.style.overflow = '';
      if (active) render(active);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal();
    if (e.key === '/' && document.activeElement !== search) { e.preventDefault(); search.focus(); }
  });

  /* ---------- 音频 ---------- */
  function bindAudio() {
    detail.querySelectorAll('.card[data-audio]').forEach((c) => {
      const a = c.querySelector('.play'), bar = c.querySelector('.bar'),
        fill = c.querySelector('.bar i'), time = c.querySelector('.time');
      c.querySelector('.bar').addEventListener('click', (e) => {
        if (!player.duration) return;
        const r = bar.getBoundingClientRect();
        player.currentTime = ((e.clientX - r.left) / r.width) * player.duration;
      });
      a.addEventListener('click', () => {
        if (playingCard === c && !player.paused) { player.pause(); return; }
        visArmed = false;
        player.src = c.dataset.audio;
        player.play();
        playingCard = c;
      });
      player.addEventListener('timeupdate', () => {
        if (playingCard !== c || !player.duration) return;
        fill.style.width = (player.currentTime / player.duration) * 100 + '%';
        time.textContent = dur(Math.floor(player.currentTime)) + ' / ' + dur(Math.floor(player.duration));
      });
    });
  }

  player.addEventListener('play', () => {
    detail.querySelectorAll('.card').forEach((c) => c.classList.remove('is-playing'));
    if (playingCard) {
      playingCard.classList.add('is-playing');
      playingCard.querySelector('.play').textContent = '❚❚';
      playingCard.querySelector('.play').classList.add('playing');
    }
    if (active && !visArmed) now.textContent = '正在播放：' + PMAP[active].name;
  });
  player.addEventListener('pause', () => {
    if (playingCard) {
      playingCard.querySelector('.play').textContent = '▶';
      playingCard.querySelector('.play').classList.remove('playing');
    }
    if (!visArmed) now.textContent = '';
  });
  player.addEventListener('ended', () => {
    if (visArmed && visCtl && visAuto && visIdx + 1 < visCtl.count) {
      visCtl.playStep(visIdx + 1);
      return;
    }
    visArmed = false;
    if (playingCard) {
      playingCard.querySelector('.time').textContent = '0:00 / ' + dur(Math.floor(player.duration || 0));
      playingCard.querySelector('.bar i').style.width = '0%';
    }
    now.textContent = '';
  });

  function go(id) { render(id); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    let n = 0;
    sidebar.querySelectorAll('.pbtn').forEach((b) => {
      const p = PMAP[b.dataset.id];
      const hay = (p.name + p.chapter + p.items.map((i) => i.angleTail + i.evidence + (i.q ? i.q.stem : '')).join('')).toLowerCase();
      const ok = !q || hay.includes(q);
      b.style.display = ok ? '' : 'none';
      if (ok) n++;
    });
    hits.textContent = q ? n + ' 个考点' : '';
    sidebar.querySelectorAll('details.mod').forEach((d) => { if (q) d.open = true; });
  });

  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (PMAP[id] && id !== active) render(id);
  });

  renderToc();
  const first = location.hash.slice(1);
  const def = D.points.find((p) => p.guide && p.guide.exists) || D.points[0];
  render(PMAP[first] ? first : def.id);
})();
