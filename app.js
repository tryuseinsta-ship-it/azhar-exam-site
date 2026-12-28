const PALETTE = [
  ['#7c5cff','#25e5ff'], ['#25e5ff','#c6ff3d'], ['#ff3d8b','#7c5cff'],
  ['#ffb020','#ff3d8b'], ['#c6ff3d','#25e5ff'], ['#7c5cff','#ffb020'],
  ['#25e5ff','#7c5cff'], ['#ff3d8b','#ffb020'], ['#8b5cf6','#22d3ee']
];
const ICONS = {
  'الفيزياء':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(45 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-45 12 12)"/></svg>',
  'الكيمياء':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 3h6M10 3v5l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 17l-5-9V3"/><path d="M7.5 14h9" stroke-linecap="round"/></svg>',
  'الرياضيات':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 18 20 6" stroke-linecap="round"/><path d="M4 6h6M7 3v6" stroke-linecap="round"/><circle cx="17" cy="17" r="2.6"/></svg>',
  'التربية الدينية':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3c-3 2.6-4.5 5.6-4.5 8.5a4.5 4.5 0 0 0 9 0C16.5 8.6 15 5.6 12 3Z"/><path d="M4 21h16" stroke-linecap="round"/></svg>'
};
const GENERIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5Z"/><path d="M8 7h8M8 11h6" stroke-linecap="round"/></svg>';

const GRADE_URL = location.hostname.endsWith('github.io') ? 'https://azhar-science-exams.netlify.app/api/grade' : '/api/grade';
const ESSAY_PAGE = 5;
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
const num = (n) => Number(n).toLocaleString('en');
const isExamPack = (l) => /^امتحان/.test(l.label || '');
const srcOf = (q) => (q && q.src != null && INDEX.sources[q.src]) ? INDEX.sources[q.src] : null;
function srcLine(q, cls){
  const sc = srcOf(q);
  if (!sc && !(q && q.pg)) return '';
  const title = sc ? esc(sc.title) : '';
  const bits = [];
  if (q && q.pg) bits.push('صفحة ' + num(q.pg));
  if (q && q.loc) bits.push(esc(q.loc));
  if (sc && sc.publisher) bits.push(esc(sc.publisher));
  const label = [title, bits.join(' · ')].filter(Boolean).join(' — ');
  const body = sc && sc.url
    ? `<a href="${esc(sc.url)}" target="_blank" rel="noopener">${label}</a>`
    : label;
  return `<div class="src"${cls?` style="${cls}"`:''}>📖 المصدر: ${body}</div>`;
}

async function boot(){
  try {
    const res = await fetch('site.json', {cache: 'no-store'});
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const site = await res.json();
    INDEX = {totals: site.totals, sources: site.sources || [], subjects: site.subjects.map(s => ({
      name: s.name,
      fiqh: Boolean(s.fiqh),
      counts: s.counts,
      lessons: s.lessons,
      exams: s.lessons.filter(isExamPack),
      drills: s.lessons.filter(l => !isExamPack(l)),
      ext: (s.extension || []).map((x, i) => ({key: 'x:' + s.name + ':' + i, topic: x.topic, count: x.count, questions: x.questions})),
      essays: s.essays || []
    }))};
    PACKS = new Map();
    for (const s of INDEX.subjects) {
      for (const l of s.lessons) PACKS.set('l:' + l.id, {kind: 'mcq', subject: s.name, label: l.label, questions: l.questions});
      for (const x of s.ext) PACKS.set(x.key, {kind: 'mcq', subject: s.name, label: x.topic, questions: x.questions});
    }
  } catch (e) {
    app.innerHTML = '<section style="padding:50px 20px;text-align:center"><h1 style="font-size:26px;margin-bottom:14px">مش قادر أحمّل الأسئلة</h1><p style="color:#9aa3c7;line-height:1.9">اتأكد من الإنترنت وجرب تاني.</p><button class="btn btn-primary" style="margin-top:18px" onclick="location.reload()">جرب تاني</button></section>';
    return;
  }
  routeAndSync();
  window.addEventListener('hashchange', routeAndSync);
}

function syncStreak(){
  const el = document.getElementById('streakText');
  if (el) el.textContent = arDays(streakDays());
}

function route(){
  const h = location.hash.replace(/^#\/?/, '');
  if (tick) { clearInterval(tick); tick = null; }
  if (h.startsWith('exam/')) return startExam(decodeURIComponent(h.slice(5)));
  if (h.startsWith('s/')) return subjectPage(decodeURIComponent(h.slice(2)));
  if (h.startsWith('lessons/')) return lessonPicker(decodeURIComponent(h.slice(8)));
  if (h.startsWith('range/')) return rangePicker(decodeURIComponent(h.slice(6)));
  if (h.startsWith('bank/')) return bankPage(decodeURIComponent(h.slice(5)));
  if (h.startsWith('essays/')) return essaysPage(decodeURIComponent(h.slice(7)));
  if (h.startsWith('essay/')) return essayQuestion(decodeURIComponent(h.slice(6)));
  if (h === 'fiqh') return fiqhPage();
  if (h === 'me') return mePage();
  if (h === 'mistakes') return startMistakes();
  if (h === 'scores') return scoresPage();
  if (h === 'about') return aboutPage();
  if (h === 'privacy') return privacyPage();
  return homePage();
}

function routeAndSync(){
  const r = route();
  syncStreak();
  return r;
}

/* ---------- 1. القائمة الرئيسية: اختار المادة ---------- */
function homePage(){
  const t = INDEX.totals;
  const normal = INDEX.subjects.filter(s => !s.fiqh);
  const fiqh = INDEX.subjects.filter(s => s.fiqh);
  app.innerHTML = `
  <section class="hero">
    <div>
      <div class="kicker"><i></i> تانية ثانوي أزهري · القسم العلمي · 2026/2027</div>
      ${profile().name ? `<p style="color:#c3cae8;font-size:14px;margin:10px 0 0">أهلاً يا ${esc(profile().name)} 👋</p>` : ''}
      <h1 class="display">امتحن نفسك<br><span class="grad">زي الأزهر بالظبط</span></h1>
      <p class="lead">📚 اختار المادة. جوه كل مادة هتلاقي امتحانات بدرجات، وتدريبات من غير درجات حسب المتاح. نماذج الترم الأول مبنية على الكتب الرسمية.</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="#/s/${encodeURIComponent(normal[0].name)}">ابدأ بالمادة الأولى</a>
        <a class="btn btn-ghost" href="#/scores">درجاتك المحفوظة</a>
      </div>
      ${progressStrip()}
      <div class="stats">
        <div class="stat"><b>${num(t.questions)}</b><span>سؤال كامل زي البوت</span></div>
        <div class="stat"><b>${t.subjects}</b><span>مادة</span></div>
        <div class="stat"><b>${num(t.essays)}</b><span>سؤال مقالي</span></div>
      </div>
    </div>
    <aside class="hero-card">
      <h3>إزاي بتشتغل</h3>
      <div class="mini-q">
        <p>١. تختار المادة، وبعدها الامتحان أو التدريب</p>
        <p style="margin:0">٢. الامتحان ١٠ أسئلة والوقت شغال</p>
      </div>
      <div class="mini-q" style="margin:0">
        <p>٣. التصحيح بيظهر بعد التسليم</p>
        <p style="margin:0;color:#c6ff3d">٤. الدرجة بتوصل على البوت فوراً</p>
      </div>
    </aside>
  </section>

  <div class="marquee"><div class="marquee-track">
    ${normal.slice(0,9).map(s=>`<span>${esc(s.name)}</span>`).join('')}${normal.slice(0,9).map(s=>`<span>${esc(s.name)}</span>`).join('')}
  </div></div>

  <section>
    <div class="section-head">
      <div><h2>📚 اختار المادة</h2><p>نفس ترتيب البوت بالظبط: كل مادة ليها امتحاناتها وبنك أسئلتها وأسئلتها المقالية.</p></div>
    </div>
    <div class="subjects">
      ${normal.map((s, i) => subjectCard(s, i)).join('')}
      ${fiqh.length ? `<article class="subject" data-fiqh="1" style="--accent:#7c5cff;--accent-2:#25e5ff;--accent-soft:#7c5cff22;--accent-line:#7c5cff66;--accent-glow:#7c5cff55">
        <div class="icon" style="color:#7c5cff">${GENERIC}</div>
        <h3>الفقه · اختار المذهب</h3>
        <p>${fiqh.length} مذاهب · ${num(fiqh.reduce((n,s)=>n+s.counts.mcq+s.counts.essays,0))} سؤال</p>
        <div class="subject-foot"><span>اختار المذهب اللي بتدرسه</span><span class="go">←</span></div>
      </article>` : ''}
    </div>
  </section>`;
  app.querySelectorAll('[data-subject]').forEach(card => card.onclick = () => { location.hash = '#/s/' + encodeURIComponent(card.dataset.subject); });
  const f = app.querySelector('[data-fiqh]');
  if (f) f.onclick = () => { location.hash = '#/fiqh'; };
}


function progressStrip(){
  const hist = store.get('az_history', []);
  if (!hist.length) return '';
  const solved = hist.reduce((n, h) => n + (h.total || 0), 0);
  const best = hist.reduce((m, h) => Math.max(m, Math.round((h.score / Math.max(1, h.total)) * 100)), 0);
  const last = hist[0];
  return `<div class="mini-q" style="margin:14px 0 0;padding:10px 12px">
    <p style="margin:0;font-size:12.5px;color:#c3cae8;line-height:1.9">وصلتك ${arExams(hist.length)} · حليت ${num(solved)} سؤال · أعلى درجة ${best}%</p>
    <p style="margin:4px 0 0;font-size:12px;color:#9aa3c7">آخر امتحان: ${esc(last.lesson || '')} — <a href="#/scores" style="color:#9fd8ff;text-decoration:none">درجاتك المحفوظة ←</a></p>
  </div>`;
}

function subjectCard(s, i){
  const [a, b] = accent(i);
  const done = store.get('az_done_' + s.name, 0);
  const total = s.counts.mcq + s.counts.essays;
  const pct = Math.min(100, Math.round(done / Math.max(1, total) * 100));
  return `<article class="subject" data-subject="${esc(s.name)}" style="--accent:${a};--accent-2:${b};--accent-soft:${a}22;--accent-line:${a}66;--accent-glow:${a}55">
    <div class="icon" style="color:${a}">${ICONS[s.name] || GENERIC}</div>
    <h3>${esc(s.name)}</h3>
    <p>${s.counts.lessons} درس · ${num(total)} سؤال</p>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="subject-foot"><span>حليت <b>${done}</b></span><span class="go">←</span></div>
  </article>`;
}

/* ---------- 2. الفقه · اختار المذهب ---------- */
function fiqhPage(){
  const fiqh = INDEX.subjects.filter(s => s.fiqh);
  app.innerHTML = `
  <section style="padding:10px 0 40px">
    <a class="chip" href="#/">← المواد</a>
    <div class="section-head" style="margin-top:18px">
      <div><h2>الفقه · الترم الأول</h2><p>اختار المذهب اللي بتدرسه في المعهد. كل مذهب له كتابه وأسئلته.</p></div>
    </div>
    <div class="subjects">
      ${fiqh.map((s, i) => subjectCard(s, i)).join('')}
    </div>
  </section>`;
  app.querySelectorAll('[data-subject]').forEach(card => card.onclick = () => { location.hash = '#/s/' + encodeURIComponent(card.dataset.subject); });
}

/* ---------- 3. صفحة المادة (زي البوت: امتحانات بدرجات + تدريب من غير درجات) ---------- */
function subjectPage(name){
  const s = INDEX.subjects.find(x => x.name === name);
  if (!s) return homePage();
  const i = INDEX.subjects.indexOf(s);
  const [a] = accent(i);
  const st = `--accent:${a};--accent-2:#25e5ff;--accent-soft:${a}18;--accent-line:${a}55;--accent-glow:${a}44`;
  const total = s.counts.mcq + s.counts.essays;
  const card = (href, kicker, title, foot) => `<article class="subject" data-go="${esc(href)}" style="${st}">
      <p style="margin:0 0 8px;color:#9aa3c7;font-size:12px">${kicker}</p>
      <h3 style="font-size:17px;line-height:1.6">${title}</h3>
      <div class="subject-foot" style="margin-top:16px"><span>${foot}</span><span class="go">←</span></div>
    </article>`;
  app.innerHTML = `
  <section style="padding:8px 0 40px">
    <a class="chip" href="#/">← المواد</a>
    <div class="section-head" style="margin-top:18px">
      <div><h2>${esc(s.name)} · الترم الأول</h2><p>${s.counts.lessons} درس · ${num(total)} سؤال · امتحان بدرجة أو تدريب حر</p></div>
      <div class="pill" style="border-color:${a}66;background:${a}22;color:#fff">${num(total)} سؤال</div>
    </div>

    <h3 style="margin:26px 0 6px;font-size:19px">📝 امتحانات بدرجات</h3>
    <p style="color:#9aa3c7;font-size:14px;margin:0 0 14px">الدرجة بتظهر بعد التسليم وبتوصل على البوت.</p>
    <div class="subjects" style="grid-template-columns:repeat(3,1fr)">
      ${s.exams.map(l => card('#/exam/' + encodeURIComponent('l:' + l.id), 'امتحان', esc(l.label), `<b>${l.count}</b> سؤال`)).join('')}
      ${card('#/lessons/' + encodeURIComponent(s.name), 'امتحانات الدروس', 'امتحان على درس', `${s.drills.length} درس`)}
      ${card('#/range/' + encodeURIComponent(s.name), 'امتحان مخصص', 'امتحان مخصص · من درس لدرس', 'اختار النطاق')}
    </div>

    <h3 style="margin:34px 0 6px;font-size:19px">📚 تدريب من غير درجات</h3>
    <p style="color:#9aa3c7;font-size:14px;margin:0 0 14px">بنك الأسئلة الإضافي وأسئلة مقالية — من غير درجة.</p>
    <div class="subjects" style="grid-template-columns:repeat(3,1fr)">
      ${s.ext.length ? card('#/bank/' + encodeURIComponent(s.name), 'بنك إضافي · موضوعات', 'بنك أسئلة إضافي', `<b>${num(s.counts.ext)}</b> سؤال`) : ''}
      ${s.essays.length ? card('#/essays/' + encodeURIComponent(s.name), 'مقالي · ' + Math.ceil(s.essays.length / ESSAY_PAGE) + ' مجموعات', 'أسئلة مقالية', `<b>${num(s.counts.essays)}</b> سؤال`) : ''}
    </div>
  </section>`;
  app.querySelectorAll('[data-go]').forEach(c => c.onclick = () => { location.hash = c.dataset.go; });
}

/* ---------- 4. امتحانات الدروس ---------- */
function lessonPicker(name){
  const s = INDEX.subjects.find(x => x.name === name);
  if (!s) return homePage();
  const st = `--accent:#7c5cff;--accent-2:#25e5ff;--accent-soft:#7c5cff18;--accent-line:#7c5cff55;--accent-glow:#7c5cff44`;
  app.innerHTML = `
  <section style="padding:8px 0 40px">
    <a class="chip" href="#/s/${encodeURIComponent(s.name)}">← ${esc(s.name)}</a>
    <div class="section-head" style="margin-top:18px"><div><h2>${esc(s.name)} · امتحانات الدروس</h2><p>اختار الدرس اللي عايز تمتحن فيه.</p></div></div>
    <div class="subjects" style="grid-template-columns:repeat(3,1fr)">
      ${s.drills.map(l => `<article class="subject" data-go="#/exam/${encodeURIComponent('l:' + l.id)}" style="${st}">
        <p style="margin:0 0 8px;color:#9aa3c7;font-size:12px">الترم ${l.term}</p>
        <h3 style="font-size:17px;line-height:1.6">${esc(l.label)}</h3>
        <div class="subject-foot" style="margin-top:16px"><span><b>${l.count}</b> سؤال</span><span class="go">←</span></div>
      </article>`).join('') || '<p style="color:#9aa3c7">مفيش دروس هنا.</p>'}
    </div>
  </section>`;
  app.querySelectorAll('[data-go]').forEach(c => c.onclick = () => { location.hash = c.dataset.go; });
}

/* ---------- 5. امتحان مخصص · من درس لدرس ---------- */
function rangePicker(name){
  const s = INDEX.subjects.find(x => x.name === name);
  if (!s) return homePage();
  const list = s.lessons;
  app.innerHTML = `
  <section style="padding:8px 0 40px;max-width:720px">
    <a class="chip" href="#/s/${encodeURIComponent(s.name)}">← ${esc(s.name)}</a>
    <div class="section-head" style="margin-top:18px"><div><h2>${esc(s.name)} · امتحان مخصص</h2><p>من درس لدرس: اختار أول درس وآخر درس، والامتحان هيتجمع من النطاق ده.</p></div></div>
    <div class="review" style="display:grid;gap:16px">
      <label style="display:grid;gap:8px"><span style="color:#9aa3c7;font-size:14px">من درس</span>
        <select id="from" class="btn btn-ghost" style="width:100%;padding:14px">${list.map((l,i)=>`<option value="${i}">${esc(l.label)}</option>`).join('')}</select></label>
      <label style="display:grid;gap:8px"><span style="color:#9aa3c7;font-size:14px">لدرس</span>
        <select id="to" class="btn btn-ghost" style="width:100%;padding:14px">${list.map((l,i)=>`<option value="${i}"${i===list.length-1?' selected':''}>${esc(l.label)}</option>`).join('')}</select></label>
      <button class="btn btn-primary" id="goRange" style="justify-content:center">ابدأ الامتحان</button>
    </div>
  </section>`;
  document.getElementById('goRange').onclick = () => {
    const a = Number(document.getElementById('from').value), b = Number(document.getElementById('to').value);
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const pool = [];
    for (let k = lo; k <= hi; k++) pool.push(...list[k].questions);
    if (!pool.length) return flash('النطاق ده مفيش فيه أسئلة');
    beginExam({kind: 'mcq', subject: s.name, label: `${list[lo].label} → ${list[hi].label}`, questions: pool});
  };
}

/* ---------- 6. بنك أسئلة إضافي ---------- */
function bankPage(name){
  const s = INDEX.subjects.find(x => x.name === name);
  if (!s) return homePage();
  const st = `--accent:#25e5ff;--accent-2:#c6ff3d;--accent-soft:#25e5ff18;--accent-line:#25e5ff55;--accent-glow:#25e5ff44`;
  app.innerHTML = `
  <section style="padding:8px 0 40px">
    <a class="chip" href="#/s/${encodeURIComponent(s.name)}">← ${esc(s.name)}</a>
    <div class="section-head" style="margin-top:18px"><div><h2>${esc(s.name)} · بنك أسئلة إضافي</h2><p>${num(s.counts.ext)} سؤال من امتحانات الأزهر والنماذج، مرتبين بالموضوع. تدريب من غير درجات.</p></div></div>
    <div class="subjects" style="grid-template-columns:repeat(3,1fr)">
      ${s.ext.map(x => `<article class="subject" data-go="#/exam/${encodeURIComponent(x.key)}" style="${st}">
        <p style="margin:0 0 8px;color:#9aa3c7;font-size:12px">موضوع</p>
        <h3 style="font-size:17px;line-height:1.6">${esc(x.topic)}</h3>
        <div class="subject-foot" style="margin-top:16px"><span><b>${x.count}</b> سؤال</span><span class="go">←</span></div>
      </article>`).join('')}
    </div>
  </section>`;
  app.querySelectorAll('[data-go]').forEach(c => c.onclick = () => { location.hash = c.dataset.go; });
}

/* ---------- 7. أسئلة مقالية (زي البوت: مجموعات) ---------- */
function essaysPage(raw){
  const parts = raw.split('/');
  const name = parts[0];
  const set = Number(parts[1] || 0) || 0;
  const s = INDEX.subjects.find(x => x.name === name);
  if (!s) return homePage();
  const groups = Math.ceil(s.essays.length / ESSAY_PAGE);
  const idx = Math.max(0, Math.min(groups - 1, set));
  const slice = s.essays.slice(idx * ESSAY_PAGE, idx * ESSAY_PAGE + ESSAY_PAGE);
  app.innerHTML = `
  <section style="padding:8px 0 40px">
    <a class="chip" href="#/s/${encodeURIComponent(s.name)}">← ${esc(s.name)}</a>
    <div class="section-head" style="margin-top:18px">
      <div><h2>${esc(s.name)} · أسئلة مقالية</h2><p>المجموعة ${idx + 1} من ${groups}. اكتب إجابتك في الصندوق وهنصححها لك زي الأستاذ، والإجابة النموذجية تظهر لو إجابتك ناقصة أو غلط.</p></div>
    </div>
    <div class="subjects" style="grid-template-columns:repeat(2,1fr)">
      ${slice.map((q, k) => `<article class="subject" data-go="#/essay/${encodeURIComponent(s.name)}/${idx * ESSAY_PAGE + k}" style="--accent:#ff3d8b;--accent-2:#7c5cff;--accent-soft:#ff3d8b18;--accent-line:#ff3d8b55;--accent-glow:#ff3d8b44">
        <p style="margin:0 0 8px;color:#9aa3c7;font-size:12px">${idx * ESSAY_PAGE + k + 1}. سؤال مقالي</p>
        <h3 style="font-size:16px;line-height:1.8">${esc(q.q).slice(0, 140)}${q.q.length > 140 ? '…' : ''}</h3>
        <div class="subject-foot" style="margin-top:16px"><span>افتح السؤال</span><span class="go">←</span></div>
      </article>`).join('')}
    </div>
    <div style="display:flex;gap:12px;margin-top:22px;flex-wrap:wrap">
      ${idx > 0 ? `<a class="btn btn-ghost" href="#/essays/${encodeURIComponent(s.name)}/${idx - 1}">المجموعة السابقة</a>` : ''}
      ${idx + 1 < groups ? `<a class="btn btn-ghost" href="#/essays/${encodeURIComponent(s.name)}/${idx + 1}">المجموعة التالية</a>` : ''}
      <a class="btn btn-primary" href="#/s/${encodeURIComponent(s.name)}">رجوع للمادة</a>
    </div>
  </section>`;
  app.querySelectorAll('[data-go]').forEach(c => c.onclick = () => { location.hash = c.dataset.go; });
}

function essayQuestion(raw){
  const [name, nStr] = raw.split('/');
  const s = INDEX.subjects.find(x => x.name === name);
  if (!s) return homePage();
  const n = Number(nStr) || 0;
  const q = s.essays[n];
  if (!q) return essaysPage(name);
  const key = 'az_essay_' + name + '_' + n;
  const saved = store.get(key, null);
  const draft = store.get(key + '_draft', '');
  const g = saved ? saved.g : null;
  const showModel = g && (g.verdict === 'partial' || g.verdict === 'weak' || g.verdict === 'empty');
  const verdictText = g ? ({good: 'إجابة كاملة ✓', partial: 'إجابة ناقصة', weak: 'الإجابة مش دقيقة', empty: 'لسه مفيش إجابة'}[g.verdict]) : '';
  const verdictColor = g ? (g.verdict === 'good' ? '#c6ff3d' : g.verdict === 'partial' ? '#ffb020' : '#ff3d8b') : '';
  const teacher = g ? (g.verdict === 'good'
    ? 'المصحح: إجابة كاملة، ذكرت أهم النقاط اللي في الكتاب. كمّل كده.'
    : g.verdict === 'empty'
      ? 'المصحح: مشفتش إجابة. اكتب اللي فاكره الأول، وبعدها شوف الإجابة النموذجية وقارن.'
      : `المصحح: إجابتك فيها ${g.hit.length} من أهم ${g.hit.length + g.miss.length} نقطة. ${g.miss.length ? 'اللي ناقص عندك: ' + g.miss.slice(0, 6).map(w => '«' + w + '»').join(' · ') + '.' : ''}`) : '';
  app.innerHTML = `
  <section class="exam-wrap" style="padding-top:10px">
    <div>
      <a class="chip" href="#/essays/${encodeURIComponent(s.name)}/${Math.floor(n / ESSAY_PAGE)}">← رجوع للمجموعة</a>
      <div class="qcard" style="margin-top:16px">
        <div class="qmeta"><span class="pill">سؤال ${n + 1} من ${num(s.essays.length)}</span><span class="pill dim">مقالي${q.t ? ' · ' + esc(q.t) : ''}</span></div>
        <p class="qtext">${esc(q.q)}</p>
        ${showModel ? srcLine(q, 'margin-top:12px') : ''}

        <label class="essay-box" style="display:block;margin-top:16px">
          <span style="color:#9aa3c7;font-size:12px;display:block;margin-bottom:6px">اكتب إجابتك هنا</span>
          <textarea id="essayAns" rows="6" placeholder="اكتب إجابتك زي ما هتكتبها في ورقة الامتحان…">${esc(draft)}</textarea>
        </label>

        <div class="qfoot" style="gap:10px;flex-wrap:wrap;margin-top:12px">
          <button class="btn btn-primary" id="checkEssay" style="padding:12px 20px">صحّح إجابتي</button>
          ${saved ? `<button class="btn btn-ghost" id="clearEssay" style="padding:12px 18px">امسح وحاول تاني</button>` : ''}
          ${n + 1 < s.essays.length ? `<a class="btn btn-ghost" href="#/essay/${encodeURIComponent(s.name)}/${n + 1}">السؤال التالي</a>` : ''}
        </div>

        ${g ? `<div class="mini-q" style="margin:16px 0 0;border-color:${verdictColor}55;background:${verdictColor}11">
          <p style="margin:0 0 6px;color:${verdictColor};font-size:13px;font-weight:800">${verdictText}</p>
          <p style="margin:0;line-height:1.9;color:#e8ecff;font-size:13px">${esc(teacher)}</p>
        </div>` : ''}

        ${showModel ? `<div class="mini-q" style="margin:12px 0 0;background:rgba(198,255,61,.07);border-color:rgba(198,255,61,.35)">
          <p style="margin:0 0 8px;color:#c6ff3d;font-size:13px">الإجابة النموذجية</p>
          <p style="margin:0;line-height:2;color:#e8ecff;font-size:13px">${esc(q.a || 'مفيش إجابة نموذجية محفوظة للسؤال ده.')}</p>
        </div>` : (g && g.verdict === 'good' ? `<p style="color:#8f98bf;font-size:12px;margin:12px 0 0">الإجابة النموذجية مش ظاهرة لأن إجابتك كاملة — تقدر تشوفها لو حبيت بعد ما تمسح وتحاول تاني.</p>` : '')}
      </div>
    </div>
    <aside class="side">
      <div class="side-card">
        <h4>خريطة المجموعة</h4>
        <div class="qdots">
          ${s.essays.slice(Math.floor(n / ESSAY_PAGE) * ESSAY_PAGE, Math.floor(n / ESSAY_PAGE) * ESSAY_PAGE + ESSAY_PAGE).map((_, k) => {
            const abs = Math.floor(n / ESSAY_PAGE) * ESSAY_PAGE + k;
            return `<a class="qdot ${abs === n ? 'now' : ''}" href="#/essay/${encodeURIComponent(s.name)}/${abs}" style="text-decoration:none">${abs + 1}</a>`;
          }).join('')}
        </div>
      </div>
      <div class="side-card">
        <h4>طريقة التصحيح</h4>
        <p class="tip">التصحيح بيقارن إجابتك بأهم نقاط الإجابة النموذجية. الإجابة النموذجية بتظهر لو إجابتك ناقصة أو غلط، زي الأستاذ بالظبط.</p>
      </div>
    </aside>
  </section>`;

  const ta = document.getElementById('essayAns');
  if (ta) ta.oninput = () => store.set(key + '_draft', ta.value);
  const btn = document.getElementById('checkEssay');
  if (btn) btn.onclick = () => {
    const answer = (document.getElementById('essayAns').value || '').trim();
    const g2 = gradeEssay(answer, q.a || '');
    store.set(key, {g: g2, answer, at: Date.now()});
    essayQuestion(raw);
  };
  const clr = document.getElementById('clearEssay');
  if (clr) clr.onclick = () => { store.set(key, null); store.set(key + '_draft', ''); essayQuestion(raw); };
}

/* ---------- تصحيح المقالي (محلي، من غير أي API) ---------- */
const AR_STOP = new Set(('من في على عن الى إلى أن ان إن او أو ثم قد كان كانت يكون تكون هذا هذه ذلك تلك هو هي هم ما لا لم لن مع كل بعض غير بين عند حيث كما لكن بل حتى إذا اذا وهو وهي التي الذي الذين ما ماذا متى كيف أين اين هل نعم ثم جدا أيضا ايضا كذلك مثل نحو دون قبل بعد فوق تحت داخل خارج أي اي كلها جميعا').split(' '));
function normAr(t){
  return String(t || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
function keyTerms(model){
  const words = normAr(model).split(' ').filter(w => w.length >= 3 && !AR_STOP.has(w));
  const seen = new Map();
  for (const w of words) seen.set(w, (seen.get(w) || 0) + 1);
  const uniq = [...seen.keys()];
  return uniq.slice(0, 24);
}
function gradeEssay(answer, model){
  const a = normAr(answer), m = normAr(model);
  if (!a || a.length < 8) return {verdict: 'empty', coverage: 0, hit: [], miss: keyTerms(model).slice(0, 8)};
  const terms = keyTerms(model);
  const aWords = new Set(a.split(' '));
  const hit = terms.filter(t => aWords.has(t));
  const miss = terms.filter(t => !aWords.has(t));
  const coverage = terms.length ? hit.length / terms.length : 0;
  const lenRatio = m.length ? a.length / m.length : 0;
  let verdict = 'weak';
  if (coverage >= 0.5 && lenRatio >= 0.35) verdict = 'good';
  else if ((coverage >= 0.22 && lenRatio >= 0.15) || hit.length >= 4) verdict = 'partial';
  return {verdict, coverage, hit, miss, lenRatio};
}

/* ---------- 8. الامتحان ---------- */
function shuffle(a){
  const pool = a.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool;
}

async function startExam(packId){
  app.innerHTML = `<section style="padding:60px 0;text-align:center;color:#9aa3c7">بنجهز الامتحان…</section>`;
  const pack = PACKS.get(packId);
  if (!pack || !pack.questions || !pack.questions.length) { app.innerHTML = `<section style="padding:60px 0;text-align:center">مفيش أسئلة هنا. <a class="chip" href="#/">ارجع</a></section>`; return; }
  beginExam(pack);
}

function beginExam(pack){
  const picked = shuffle(pack.questions).slice(0, Math.min(10, pack.questions.length));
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
          <button class="btn btn-primary" id="nextBtn" style="padding:14px 26px">${i + 1 === picked.length ? 'سلّم الامتحان' : 'السؤال التالي'}</button>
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
        <p class="tip">الامتحان بدرجة واحدة في آخر سؤال، والدرجة بتوصل على البوت بعد التسليم.</p>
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
  const rows = picked.map((q, k) => ({q: q.q, picked: answers[k], correct: q.o[q.a], ok: answers[k] === q.a, e: q.e, src: q.src, pg: q.pg, loc: q.loc}));
  const score = rows.filter(r => r.ok).length;
  const name = store.get('az_name', '');
  renderResult({pack, rows, score, total: rows.length, seconds, sent: null, name});

  let sent = false, error = '';
  for (let attempt = 0; attempt < 2 && !sent; attempt++) {
    try {
      const r = await fetch(GRADE_URL, {
        method: 'POST', headers: {'content-type': 'application/json'},
        body: JSON.stringify({subject: pack.subject, lesson: pack.label, score, total: rows.length, seconds, name})
      });
      const j = await r.json();
      sent = Boolean(j.ok); error = j.error || '';
    } catch (e) { error = 'network'; await new Promise(res => setTimeout(res, 800)); }
  }

  const hist = store.get('az_history', []);
  hist.unshift({subject: pack.subject, lesson: pack.label, score, total: rows.length, seconds, at: Date.now(), sent});
  store.set('az_history', hist.slice(0, 60));
  const doneKey = 'az_done_' + pack.subject;
  store.set(doneKey, store.get(doneKey, 0) + rows.length);

  const wrongBank = store.get('az_wrong', []);
  const byText = new Map(wrongBank.map(w => [w.q, w]));
  rows.forEach((r, k) => {
    const src = picked[k];
    if (r.ok) byText.delete(r.q);
    else byText.set(r.q, {q: r.q, o: src.o, a: src.a, e: src.e || '', src: src.src, pg: src.pg, loc: src.loc, subject: pack.subject, topic: pack.label, at: Date.now()});
  });
  store.set('az_wrong', [...byText.values()].slice(-300));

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
        <div class="txt">${esc(r.q)}<span>${r.ok ? 'إجابتك صح' : 'الإجابة الصح: ' + esc(r.correct)}</span>${r.ok ? '' : srcLine(r)}</div>
      </div>`).join('')}
      <div style="display:flex;gap:12px;margin-top:22px;flex-wrap:wrap">
        <a class="btn btn-primary" href="#/s/${encodeURIComponent(pack.subject)}">امتحان تاني</a>
        <a class="btn btn-ghost" href="#/">خروج إلى المواد</a>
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


/* ---------- حسابي / تقدمي ---------- */
function profile(){ return store.get('az_profile', {name: ''}); }
function subjectStats(){
  const hist = store.get('az_history', []);
  const map = new Map();
  for (const h of hist) {
    const e = map.get(h.subject) || {subject: h.subject, n: 0, score: 0, total: 0};
    e.n += 1; e.score += h.score; e.total += h.total;
    map.set(h.subject, e);
  }
  return [...map.values()].map(e => ({...e, pct: Math.round(e.score / Math.max(1, e.total) * 100)})).sort((a, b) => a.pct - b.pct);
}

function arDays(n){
  if (n === 0) return '0 يوم';
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومين';
  if (n <= 10) return n + ' أيام';
  return n + ' يوم';
}
function arExams(n){
  if (n === 0) return 'مفيش امتحانات';
  if (n === 1) return 'امتحان واحد';
  if (n === 2) return 'امتحانين';
  if (n <= 10) return n + ' امتحانات';
  return n + ' امتحان';
}

function streakDays(){
  const days = new Set(store.get('az_history', []).map(h => new Date(h.at).toDateString()));
  if (!days.size) return 0;
  let n = 0; const d = new Date();
  for (;;) {
    if (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
    else if (n === 0 && d.toDateString() === new Date().toDateString()) { d.setDate(d.getDate() - 1); }
    else break;
  }
  return n;
}

function mePage(){
  const hist = store.get('az_history', []);
  const wrong = store.get('az_wrong', []);
  const pr = profile();
  const stats = subjectStats();
  const solved = hist.reduce((n, h) => n + (h.total || 0), 0);
  const right = hist.reduce((n, h) => n + (h.score || 0), 0);
  const avg = hist.length ? Math.round(right / Math.max(1, solved) * 100) : 0;
  const weak = stats.filter(s => s.n >= 1 && s.pct < 75).slice(0, 4);
  const strong = [...stats].sort((a, b) => b.pct - a.pct).filter(s => s.pct >= 75).slice(0, 3);
  app.innerHTML = `
  <section style="padding:10px 0 50px">
    <div class="section-head"><div><h2>تقدمي</h2><p>كل حاجة محفوظة على جهازك — من غير حساب ولا تسجيل.</p></div></div>

    <div class="review" style="margin-bottom:16px">
      <label style="display:grid;gap:6px">
        <span style="color:#9aa3c7;font-size:12px">اسمك (اختياري)</span>
        <input id="prName" value="${esc(pr.name || '')}" placeholder="اكتب اسمك" style="padding:11px 13px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid var(--line);color:var(--ink);font-family:inherit;font-size:14px">
      </label>
      <p style="color:#8f98bf;font-size:12px;margin:8px 0 0">الاسم بيظهر في ترحيب الصفحة الرئيسية بس، ومش بيتبعت لأي مكان.</p>
    </div>

    <div class="score-card" style="margin-bottom:18px;display:flex;align-items:center;gap:18px;flex-wrap:wrap">
      <div class="dial" style="--p:${avg}"><div class="inner"><b>${avg}%</b><span>متوسط الدقة</span></div></div>
      <div style="flex:1;min-width:180px">
        <div class="verdict" style="font-size:17px;margin:0">${hist.length ? (avg >= 85 ? 'مستواك ثابت وقوي' : avg >= 65 ? 'مستواك كويس ومحتاج تثبيت' : 'محتاج مراجعة مركّزة') : 'لسه مفيش امتحانات'}</div>
        <div class="chips" style="margin-top:8px">
          <span class="chipstat">${num(hist.length)} امتحان</span>
          <span class="chipstat">${num(solved)} سؤال</span>
          <span class="chipstat">${arDays(streakDays())} متواصل</span>
        </div>
      </div>
    </div>

    ${stats.length ? `<div class="review" style="margin-bottom:16px">
      <h3>دقتك في كل مادة</h3>
      ${stats.map(s => `<div style="margin:10px 0">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;color:#c3cae8"><span>${esc(s.subject)}</span><span>${s.pct}% · ${s.n} امتحان</span></div>
        <div class="bar" style="margin-top:5px"><i style="width:${s.pct}%;background:${s.pct >= 75 ? '#c6ff3d' : s.pct >= 50 ? '#ffb020' : '#ff3d8b'}"></i></div>
      </div>`).join('')}
    </div>` : ''}

    <div class="subjects" style="grid-template-columns:repeat(2,1fr)">
      <article class="subject" data-go="#/mistakes" style="--accent:#ff3d8b;--accent-2:#ffb020;--accent-soft:#ff3d8b18;--accent-line:#ff3d8b55;--accent-glow:#ff3d8b44">
        <p style="margin:0 0 6px;font-size:11px;color:#9aa3c7">مراجعة</p>
        <h3 style="font-size:16px">أخطائي</h3>
        <p style="font-size:11.5px">${wrong.length ? num(wrong.length) + ' سؤال غلط محفوظ — راجعهم في امتحان' : 'مفيش أخطاء محفوظة لحد الآن'}</p>
        <div class="subject-foot"><span>${wrong.length ? 'ابدأ المراجعة' : 'ابدأ امتحان الأول'}</span><span class="go">←</span></div>
      </article>
      <article class="subject" data-go="#/scores" style="--accent:#7c5cff;--accent-2:#25e5ff;--accent-soft:#7c5cff18;--accent-line:#7c5cff55;--accent-glow:#7c5cff44">
        <p style="margin:0 0 6px;font-size:11px;color:#9aa3c7">سجل</p>
        <h3 style="font-size:16px">درجاتك المحفوظة</h3>
        <p style="font-size:11.5px">${hist.length ? 'آخر ' + num(hist.length) + ' امتحان على الجهاز' : 'لسه مفيش امتحانات'}</p>
        <div class="subject-foot"><span>افتح السجل</span><span class="go">←</span></div>
      </article>
    </div>

    ${weak.length ? `<h3 style="margin:26px 0 12px;font-size:17px">محتاج تقوّي فيه</h3>
    <div class="subjects" style="grid-template-columns:repeat(2,1fr)">
      ${weak.map(w => `<article class="subject" data-go="#/s/${encodeURIComponent(w.subject)}" style="--accent:#ffb020;--accent-2:#ff3d8b;--accent-soft:#ffb02018;--accent-line:#ffb02055;--accent-glow:#ffb02044">
        <p style="margin:0 0 6px;font-size:11px;color:#9aa3c7">دقة ${w.pct}%</p>
        <h3 style="font-size:16px">${esc(w.subject)}</h3>
        <div class="subject-foot"><span>${w.n} امتحان · اتدرب تاني</span><span class="go">←</span></div>
      </article>`).join('')}
    </div>` : ''}

    ${strong.length ? `<h3 style="margin:26px 0 12px;font-size:17px">أقوى موادك</h3>
    <div class="subjects" style="grid-template-columns:repeat(2,1fr)">
      ${strong.map(w => `<article class="subject" data-go="#/s/${encodeURIComponent(w.subject)}" style="--accent:#c6ff3d;--accent-2:#25e5ff;--accent-soft:#c6ff3d18;--accent-line:#c6ff3d55;--accent-glow:#c6ff3d44">
        <p style="margin:0 0 6px;font-size:11px;color:#9aa3c7">دقة ${w.pct}%</p>
        <h3 style="font-size:16px">${esc(w.subject)}</h3>
        <div class="subject-foot"><span>كمّل</span><span class="go">←</span></div>
      </article>`).join('')}
    </div>` : ''}
  </section>`;
  app.querySelectorAll('[data-go]').forEach(c => c.onclick = () => { location.hash = c.dataset.go; });
  const inp = document.getElementById('prName');
  if (inp) inp.onchange = () => { store.set('az_profile', {name: inp.value.trim().slice(0, 30)}); flash('اتحفظ'); };
}

function startMistakes(){
  const wrong = store.get('az_wrong', []);
  if (!wrong.length) {
    app.innerHTML = `<section style="padding:40px 0;text-align:center"><h2 style="font-size:20px;margin-bottom:10px">مفيش أخطاء محفوظة</h2><p style="color:#9aa3c7;font-size:13px">حل امتحان الأول، وأي سؤال تغلط فيه هيتحفظ هنا تلقائيًا.</p><a class="chip" href="#/" style="display:inline-block;margin-top:14px">المواد</a></section>`;
    return;
  }
  const pack = {kind: 'mcq', subject: 'مراجعة الأخطاء', label: 'أخطائي', questions: wrong.map(w => ({q: w.q, o: w.o, a: w.a, e: w.e, src: w.src, pg: w.pg, loc: w.loc}))};
  beginExam(pack);
}

/* ---------- 9. درجاتك المحفوظة ---------- */
function scoresPage(){
  const hist = store.get('az_history', []);
  app.innerHTML = `
  <section style="padding:10px 0 60px">
    <div class="section-head"><div><h2>درجاتك المحفوظة</h2><p>آخر ${hist.length} ${hist.length === 1 ? 'امتحان' : 'امتحانات'} على الجهاز ده، وكلها اتبعتت على البوت.</p></div></div>
    ${hist.length ? `<div class="subjects" style="grid-template-columns:repeat(2,1fr)">${hist.map(h => `<article class="subject" style="cursor:default">
      <p style="margin:0 0 6px;font-size:12px;color:#9aa3c7">${esc(h.subject)}</p>
      <h3 style="font-size:17px">${esc(h.lesson)}</h3>
      <div class="subject-foot" style="margin-top:16px"><span><b>${h.score}/${h.total}</b></span><span>${new Date(h.at).toLocaleDateString('ar-EG')}</span></div>
    </article>`).join('')}</div>` : `<p style="color:#9aa3c7">مفيش درجات محفوظة في الصفحة دي. <a class="chip" href="#/">المواد</a></p>`}
  </section>`;
}

/* ---------- 10. إزاي بيشتغل / الخصوصية ---------- */
function aboutPage(){
  const t = INDEX.totals;
  app.innerHTML = `
  <section style="padding:10px 0 60px;max-width:780px">
    <div class="section-head"><div><h2>إزاي بيشتغل</h2><p>نفس بوت التيليجرام، بس على الويب — نفس التقسيم ونفس الأسئلة.</p></div></div>
    <div class="review">
      <p style="line-height:2;color:#c3cae8">١. <b>المواد</b>: كل مادة لها صفحتها، وجواها قسمين زي البوت: 📝 امتحانات بدرجات (الترم، امتحان على درس، امتحان مخصص من درس لدرس) و 📚 تدريب من غير درجات (بنك أسئلة إضافي وأسئلة مقالية).</p>
      <p style="line-height:2;color:#c3cae8">٢. <b>الامتحان</b>: ١٠ أسئلة اختيار من متعدد، التصحيح بعد التسليم، والدرجة بتوصل على بوت التيليجرام <b>@iloveusomuchktktbot</b>.</p>
      <p style="line-height:2;color:#c3cae8">٣. <b>المقالي</b>: مجموعات مرقمة زي البوت، بتكتب إجابتك في صندوق، والتصحيح بيقارنها بأهم نقاط الإجابة النموذجية. لو إجابتك ناقصة أو غلط تظهرلك الإجابة النموذجية زي ما الأستاذ بيصحح.</p>
      <p style="line-height:2;color:#9aa3c7">إجمالي البنك: ${num(t.questions)} سؤال في ${t.subjects} مادة (${num(t.mcq)} اختيار من متعدد + ${num(t.essays)} مقالي)، من كتب الأزهر 2026/2027.</p>
    </div>
  </section>`;
}

function privacyPage(){
  app.innerHTML = `
  <section style="padding:10px 0 60px;max-width:780px">
    <div class="section-head"><div><h2>الخصوصية</h2><p>الموقع مش بيسألك على اسمك ولا رقمك.</p></div></div>
    <div class="review">
      <p style="line-height:2;color:#c3cae8">الموقع بيبعت للبوت حاجة واحدة بس: اسم المادة، اسم الامتحان، الدرجة، عدد الأسئلة، والوقت. الدرجة دي بتظهر للأدمن في البوت زي امتحانات البوت بالظبط.</p>
      <p style="line-height:2;color:#c3cae8">سجل الدرجات اللي بتشوفه في صفحة «درجاتي» محفوظ على جهازك انت بس (متصفحك)، ومش مرفوع على أي سيرفر.</p>
      <p style="line-height:2;color:#9aa3c7">لو عايز تمسح اللي على جهازك: امسح بيانات الموقع من إعدادات المتصفح.</p>
    </div>
  </section>`;
}

boot();
