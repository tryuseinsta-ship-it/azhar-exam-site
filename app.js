const PALETTE = [
  ['#7c5cff','#25e5ff'], ['#25e5ff','#c6ff3d'], ['#ff3d8b','#7c5cff'],
  ['#ffb020','#ff3d8b'], ['#c6ff3d','#25e5ff'], ['#7c5cff','#ffb020'],
  ['#25e5ff','#7c5cff'], ['#ff3d8b','#ffb020'], ['#8b5cf6','#22d3ee']
];
const ICONS = {
  'الفيزياء':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(45 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-45 12 12)"/></svg>',
  'الكيمياء':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3h6M10 3v5l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 17l-5-9V3"/><path d="M7.5 14h9" stroke-linecap="round"/></svg>',
  'الأحياء':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3c0 6 10 6 10 12M17 3c0 6-10 6-10 12M7 21c0-2 10-2 10-4M17 21c0-2-10-2-10-4" stroke-linecap="round"/></svg>',
  'الرياضيات':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 18 20 6" stroke-linecap="round"/><path d="M4 6h6M7 3v6" stroke-linecap="round"/><circle cx="17" cy="17" r="2.6"/></svg>',
  'اللغة العربية':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Z"/><path d="M17 7h2v13h-2" stroke-linecap="round"/></svg>',
  'التربية الدينية':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3c-3 2.6-4.5 5.6-4.5 8.5a4.5 4.5 0 0 0 9 0C16.5 8.6 15 5.6 12 3Z"/><path d="M4 21h16" stroke-linecap="round"/></svg>'
};
const GENERIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z"/><path d="M8 7h8M8 11h6" stroke-linecap="round"/></svg>';

const GRADE_URL = location.hostname.endsWith('github.io') ? 'https://azhar-science-exams.netlify.app/api/grade' : '/api/grade';
const app = document.getElementById('app');
const store = {
  get(k, d){ try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
let INDEX = null;
let PACKS = new Map();
let exam = null;
let tick = null;

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const accent = (i) => PALETTE[i % PALETTE.length];

function subjectCard(s, i){
  const [a, b] = accent(i);
  const done = store.get('az_done_' + s.name, 0);
  const pct = Math.min(100, Math.round(done / Math.max(1, s.questions) * 100));
  return `<article class="subject" data-subject="${esc(s.name)}" style="--accent:${a};--accent-2:${b};--accent-soft:${a}22;--accent-line:${a}66;--accent-glow:${a}55">
    <div class="icon" style="color:${a}">${ICONS[s.name] || GENERIC}</div>
    <h3>${esc(s.name)}</h3>
    <p>${s.lessons.length} درس · ${s.questions} سؤال</p>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="subject-foot"><span>حليت <b>${done}</b></span><span class="go">←</span></div>
  </article>`;
}

async function boot(){
  try {
    const res = await fetch('site.json', {cache: 'no-store'});
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const site = await res.json();
    INDEX = {totals: site.totals, subjects: site.subjects.map(s => ({name: s.name, questions: s.questions, lessons: s.lessons.map(l => ({id: l.id, label: l.label, term: l.term, count: l.count}))}))};
    PACKS = new Map();
    for (const s of site.subjects) for (const l of s.lessons) PACKS.set(l.id, {id: l.id, subject: s.name, label: l.label, term: l.term, questions: l.questions});
  } catch (e) {
    app.innerHTML = '<section style="padding:50px 20px;text-align:center"><h1 style="font-size:26px;margin-bottom:14px">مش قادر أحمّل الأسئلة</h1><p style="color:#9aa3c7;line-height:1.9">اتأكد من الإنترنت وجرب تاني.</p><button class="btn btn-primary" style="margin-top:18px" onclick="location.reload()">جرب تاني</button></section>';
    return;
  }
  route();
  window.addEventListener('hashchange', route);
}

function route(){
  const h = location.hash.replace(/^#\/?/, '');
  if (tick) { clearInterval(tick); tick = null; }
  if (h.startsWith('exam/')) return startExam(decodeURIComponent(h.slice(5)));
  if (h.startsWith('s/')) return subjectPage(decodeURIComponent(h.slice(2)));
  if (h === 'scores') return scoresPage();
  if (h === 'about') return aboutPage();
  return homePage();
}

function homePage(){
  const t = INDEX.totals;
  app.innerHTML = `
  <section class="hero">
    <div>
      <div class="kicker"><i></i> ثانية ثانوي أزهري · علوم · 2026/2027</div>
      <h1 class="display">امتحن نفسك<br><span class="grad">زي الأزهر بالظبط</span></h1>
      <p class="lead">كل أسئلة المنهج من كتب الأزهر، امتحانات بدرجة وتدريب من غير درجات، تصحيح فوري، ودرجتك بتوصلك على بوت التيليجرام أول ما تخلص.</p>
      <div class="cta-row">
        <button class="btn btn-primary" id="ctaStart">ابدأ امتحان دلوقتي</button>
        <a class="btn btn-ghost" href="#/scores">شوف درجاتي</a>
      </div>
      <div class="stats">
        <div class="stat"><b>${t.questions.toLocaleString('en')}</b><span>سؤال متحقق</span></div>
        <div class="stat"><b>${t.subjects}</b><span>مادة</span></div>
        <div class="stat"><b>${t.lessons}</b><span>درس</span></div>
      </div>
    </div>
    <aside class="hero-card">
      <h3>إزاي بتشتغل</h3>
      <div class="mini-q">
        <p>١. تختار المادة والدرس</p>
        <p style="margin:0">٢. بتحل ١٠ أسئلة والوقت شغال</p>
      </div>
      <div class="mini-q" style="margin:0">
        <p>٣. بتشوف درجتك وتصحيح كل سؤال</p>
        <p style="margin:0;color:#c6ff3d">٤. الدرجة بتوصل على البوت فوراً</p>
      </div>
    </aside>
  </section>

  <div class="marquee"><div class="marquee-track">
    ${INDEX.subjects.slice(0,9).map(s=>`<span>${esc(s.name)}</span>`).join('')}${INDEX.subjects.slice(0,9).map(s=>`<span>${esc(s.name)}</span>`).join('')}
  </div></div>

  <section>
    <div class="section-head">
      <div><h2>اختار مادتك</h2><p>كل مادة مقسمة لدروس، وكل درس فيه امتحان بدرجة وتدريب حر.</p></div>
    </div>
    <div class="subjects">${INDEX.subjects.map(subjectCard).join('')}</div>
  </section>`;
  app.querySelectorAll('[data-subject]').forEach(card => card.onclick = () => { location.hash = '#/s/' + encodeURIComponent(card.dataset.subject); });
  const start = document.getElementById('ctaStart');
  if (start) start.onclick = () => {
    const first = INDEX.subjects[0];
    location.hash = '#/s/' + encodeURIComponent(first.name);
  };
}

function subjectPage(name){
  const s = INDEX.subjects.find(x => x.name === name);
  if (!s) return homePage();
  const i = INDEX.subjects.indexOf(s);
  const [a] = accent(i);
  app.innerHTML = `
  <section style="padding:8px 0 20px">
    <a class="chip" href="#/">← كل المواد</a>
    <div class="section-head" style="margin-top:18px">
      <div><h2>${esc(s.name)}</h2><p>${s.lessons.length} درس · ${s.questions} سؤال · امتحان بدرجة أو تدريب حر</p></div>
      <div class="pill" style="border-color:${a}66;background:${a}22;color:#fff">${s.questions} سؤال</div>
    </div>
    <div class="subjects" style="grid-template-columns:repeat(3,1fr)">
      ${s.lessons.map(l => `<article class="subject" data-pack="${esc(l.id)}" style="--accent:${a};--accent-2:#25e5ff;--accent-soft:${a}18;--accent-line:${a}55;--accent-glow:${a}44">
        <p style="margin:0 0 8px;color:#9aa3c7;font-size:12px">الترم ${l.term}</p>
        <h3 style="font-size:17px;line-height:1.6">${esc(l.label)}</h3>
        <div class="subject-foot" style="margin-top:16px"><span><b>${l.count}</b> سؤال</span><span class="go">←</span></div>
      </article>`).join('')}
    </div>
  </section>`;
  app.querySelectorAll('[data-pack]').forEach(c => c.onclick = () => { location.hash = '#/exam/' + encodeURIComponent(c.dataset.pack); });
}

async function startExam(packId){
  app.innerHTML = `<section style="padding:60px 0;text-align:center;color:#9aa3c7">بنجهز الامتحان…</section>`;
  const pack = PACKS.get(packId);
  if (!pack || !pack.questions || !pack.questions.length) { app.innerHTML = `<section style="padding:60px 0;text-align:center">مش قادر أجيب أسئلة الدرس ده. <a class="chip" href="#/">ارجع</a></section>`; return; }
  const pool = pack.questions.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const picked = pool.slice(0, Math.min(10, pool.length));
  exam = {pack, picked, i: 0, answers: new Array(picked.length).fill(null), startedAt: Date.now()};
  renderQuestion();
  tick = setInterval(updateTimer, 1000);
}

function updateTimer(){
  const t = document.getElementById('examClock');
  if (!t || !exam) return;
  const s = Math.floor((Date.now() - exam.startedAt) / 1000);
  t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function renderQuestion(){
  const {pack, picked, i, answers} = exam;
  const q = picked[i];
  const chosen = answers[i];
  app.innerHTML = `
  <section class="exam-wrap">
    <div>
      <div class="exam-bar">
        <div class="who"><b>${esc(pack.subject)}</b><span>${esc(pack.label)}</span></div>
        <div class="timer"><div class="ring" style="--p:${Math.round((i) / picked.length * 100)}"><b id="examClock">0:00</b></div></div>
      </div>
      <div class="qcard">
        <div class="qmeta"><span class="pill">سؤال ${i + 1} من ${picked.length}</span><span class="pill dim">اختيار من متعدد</span></div>
        <p class="qtext">${esc(q.q)}</p>
        <div class="opts">
          ${q.o.map((o, k) => `<div class="opt${chosen === k ? ' sel' : ''}" data-opt="${k}"><b>${['أ','ب','ج','د','هـ','و'][k] || k + 1}</b><span>${esc(o)}</span></div>`).join('')}
        </div>
        <div class="qfoot">
          <button class="btn btn-primary" id="nextBtn" style="padding:14px 26px">${i + 1 === picked.length ? 'سلّم الامتحان' : 'التالي ←'}</button>
          <div class="progress"><i style="width:${Math.round((i + 1) / picked.length * 100)}%"></i></div>
        </div>
      </div>
    </div>
    <aside class="side">
      <div class="side-card">
        <h4>خريطة الامتحان</h4>
        <div class="qdots">
          ${picked.map((_, k) => `<div class="qdot ${answers[k] !== null ? 'done' : ''} ${k === i ? 'now' : ''}">${k + 1}</div>`).join('')}
        </div>
      </div>
      <div class="side-card">
        <h4>نصيحة</h4>
        <p class="tip">الامتحان بدرجة واحدة في آخر سؤال. لو قفلت الصفحة قبل التسليم مش هتتحسب، بس تقدر تبدأ تاني.</p>
      </div>
    </aside>
  </section>`;
  updateTimer();
  app.querySelectorAll('[data-opt]').forEach(o => o.onclick = () => {
    exam.answers[i] = Number(o.dataset.opt);
    renderQuestion();
  });
  document.getElementById('nextBtn').onclick = () => {
    if (exam.answers[i] === null) { flash('اختار إجابة الأول'); return; }
    if (i + 1 < picked.length) { exam.i++; renderQuestion(); }
    else finishExam();
  };
}

function flash(msg){
  let n = document.getElementById('toast');
  if (!n) { n = el(`<div id="toast" style="position:fixed;bottom:26px;left:50%;transform:translateX(-50%);background:#ff3d8b;color:#fff;padding:12px 22px;border-radius:14px;font-size:14px;z-index:99;box-shadow:0 20px 40px -20px #ff3d8b"></div>`); document.body.appendChild(n); }
  n.textContent = msg; n.style.opacity = '1';
  clearTimeout(n._t); n._t = setTimeout(() => { n.style.opacity = '0'; }, 1800);
}

async function finishExam(){
  if (tick) { clearInterval(tick); tick = null; }
  const {pack, picked, answers, startedAt} = exam;
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  const rows = picked.map((q, k) => ({q: q.q, picked: answers[k], correct: q.a, ok: answers[k] === q.a, e: q.e}));
  const score = rows.filter(r => r.ok).length;
  const name = store.get('az_name', '');
  renderResult({pack, rows, score, total: rows.length, seconds, sent: null, name});

  let sent = false, error = '';
  try {
    const r = await fetch(GRADE_URL, {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({subject: pack.subject, lesson: pack.label, score, total: rows.length, seconds, name})
    });
    const j = await r.json();
    sent = Boolean(j.ok); error = j.error || '';
  } catch (e) { error = 'network'; }

  const hist = store.get('az_history', []);
  hist.unshift({subject: pack.subject, lesson: pack.label, score, total: rows.length, seconds, at: Date.now(), sent});
  store.set('az_history', hist.slice(0, 60));
  const doneKey = 'az_done_' + pack.subject;
  store.set(doneKey, store.get(doneKey, 0) + rows.length);

  renderResult({pack, rows, score, total: rows.length, seconds, sent, error, name});
}

function renderResult({pack, rows, score, total, seconds, sent, error, name}){
  const pct = Math.round(score / total * 100);
  const mins = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const verdict = pct >= 90 ? 'وحش يا بطل' : pct >= 75 ? 'شغل حلو جداً' : pct >= 50 ? 'كويس، كمّل' : 'محتاج مراجعة';
  const tg = sent === null
    ? `<div class="tg"><div class="ico">…</div><div><b>ببعت درجتك على البوت…</b><span>@iloveusomuchktktbot</span></div></div>`
    : sent
      ? `<div class="tg"><div class="ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7fe9ff" stroke-width="1.9"><path d="M21 3 3 10.5l6 2.4 2.4 6L21 3Z" stroke-linejoin="round"/></svg></div><div><b>وصلت درجتك على البوت</b><span>@iloveusomuchktktbot · ${new Date().toLocaleTimeString('ar-EG', {hour:'2-digit', minute:'2-digit'})}</span></div></div>`
      : `<div class="tg" style="background:rgba(255,61,139,.1);border-color:rgba(255,61,139,.4)"><div class="ico" style="background:rgba(255,61,139,.18)">!</div><div><b>الدرجة ما اتبعتتش</b><span>جرّب تبعتها تاني من تحت</span></div></div>`;
  app.innerHTML = `
  <section class="result">
    <div class="score-card">
      <div class="dial" style="--p:${pct}"><div class="inner"><b>${score}/${total}</b><span>الدرجة النهائية</span></div></div>
      <div class="verdict">${verdict}</div>
      <div class="sub-verdict">${esc(pack.subject)} · ${esc(pack.label)}</div>
      <div class="chips"><span class="chipstat">الوقت ${mins}</span><span class="chipstat">الدقة ${pct}%</span><span class="chipstat">+${score * 10} نقطة</span></div>
      ${tg}
      ${sent === false ? `<button class="btn btn-ghost" id="retrySend" style="margin-top:14px;width:100%;justify-content:center">ابعت الدرجة تاني</button>` : ''}
    </div>
    <div class="review">
      <h3>مراجعة سريعة</h3>
      ${rows.map(r => `<div class="rev-row">
        <div class="mark ${r.ok ? 'ok' : 'no'}">${r.ok ? '✓' : '✕'}</div>
        <div class="txt">${esc(r.q)}<span>${r.ok ? 'إجابتك صح' : 'الإجابة الصح: ' + esc(r.correct)}</span></div>
      </div>`).join('')}
      <div style="display:flex;gap:12px;margin-top:22px;flex-wrap:wrap">
        <a class="btn btn-primary" href="#/s/${encodeURIComponent(pack.subject)}">امتحان تاني</a>
        <a class="btn btn-ghost" href="#/">كل المواد</a>
      </div>
    </div>
  </section>`;
  const retry = document.getElementById('retrySend');
  if (retry) retry.onclick = async () => {
    retry.disabled = true; retry.textContent = 'بيبعت…';
    try {
      const r = await fetch(GRADE_URL, {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({subject: pack.subject, lesson: pack.label, score, total, seconds, name})});
      const j = await r.json();
      renderResult({pack, rows, score, total, seconds, sent: Boolean(j.ok), name});
    } catch { renderResult({pack, rows, score, total, seconds, sent: false, name}); }
  };
}

function scoresPage(){
  const hist = store.get('az_history', []);
  app.innerHTML = `<section style="padding:10px 0 60px">
    <div class="section-head"><div><h2>درجاتي</h2><p>آخر ${hist.length} امتحان على الجهاز ده، وكلها اتبعتت على البوت.</p></div></div>
    ${hist.length ? `<div class="subjects" style="grid-template-columns:repeat(2,1fr)">${hist.map(h => `<article class="subject" style="cursor:default">
      <p style="margin:0 0 6px;font-size:12px;color:#9aa3c7">${esc(h.subject)}</p>
      <h3 style="font-size:17px">${esc(h.lesson)}</h3>
      <div class="subject-foot" style="margin-top:16px"><span><b>${h.score}/${h.total}</b></span><span>${new Date(h.at).toLocaleDateString('ar-EG')}</span></div>
    </article>`).join('')}</div>` : `<p style="color:#9aa3c7">لسه مفيش امتحانات. <a class="chip" href="#/">ابدأ واحد</a></p>`}
  </section>`;
}

function aboutPage(){
  app.innerHTML = `<section style="padding:10px 0 60px;max-width:760px">
    <div class="section-head"><div><h2>إزاي بيشتغل</h2><p>نفس أسئلة بوت التيليجرام، بس على الويب.</p></div></div>
    <div class="review">
      <p style="line-height:2;color:#c3cae8">كل الأسئلة متحقق منها من كتب الأزهر للصف الثاني الثانوي (علوم) 2026/2027، وعددها ${INDEX.totals.questions.toLocaleString('en')} سؤال في ${INDEX.totals.lessons} درس.</p>
      <p style="line-height:2;color:#c3cae8">الامتحان ١٠ أسئلة عشوائية من الدرس، والتصحيح فوري. أول ما تسلّم، درجتك بتروح على بوت التيليجرام <b>@iloveusomuchktktbot</b> في نفس المحادثة اللي بتستخدمها.</p>
      <p style="line-height:2;color:#9aa3c7">الموقع مش بيحفظ اسمك ولا درجاتك على السيرفر — بس بيبعت الدرجة على البوت. سجل الدرجات اللي بتشوفه هنا محفوظ على جهازك.</p>
    </div>
  </section>`;
}

boot();
