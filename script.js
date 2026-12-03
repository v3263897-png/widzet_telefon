/* ===== ДАННЫЕ ПО УМОЛЧАНИЮ ===== */
const DEFAULT_SCHEDULE = {
  1: ["РОВ","Английский","История","Алгебра","Русс.яз","Литература","Алгебра","Физра"],
  2: ["Геометрия","Геометрия","История","Физика","География","Химия","Обзр"],
  3: ["География","Общество","Биология","Вероят","Английский","Физика"],
  4: ["Рмг","Алгебра","Биология","Информатика","Информатика","Русский","Литература"],
  5: ["Физика","Физ-ра","Труд","Английский","Русский","Литература","Химия"]
};
const DEFAULT_BELLS = [
  [480, 520], [530, 570], [580, 620], [635, 675],
  [690, 730], [740, 780], [790, 830], [840, 880]
];

const STORAGE_KEY = 'schedule_data_v1';

let SCHEDULE = JSON.parse(JSON.stringify(DEFAULT_SCHEDULE));
let BELLS = DEFAULT_BELLS.map(b => [...b]);

(function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.schedule && typeof d.schedule === 'object') SCHEDULE = d.schedule;
    if (Array.isArray(d.bells) && d.bells.length) BELLS = d.bells;
  } catch (e) {}
})();

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schedule: SCHEDULE, bells: BELLS }));
  } catch (e) {}
}

/* ===== УТИЛИТЫ ===== */
const DAY_NAMES = ["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
const pad = n => String(n).padStart(2, '0');
const fmtStart = min => `${Math.floor(min/60)}:${pad(min%60)}`;
const fmtTimer = sec => {
  sec = Math.max(0, sec);
  return `${pad(Math.floor(sec/60))}:${pad(sec%60)}`;
};
const minToTime = m => `${pad(Math.floor(m/60))}:${pad(m%60)}`;
const timeToMin = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
const escapeAttr = s => String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');

function deviceTZ() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return tz.split('/').pop().replace(/_/g, ' ').toUpperCase();
  } catch (e) { return ''; }
}
const TZ_NAME = deviceTZ();

/* ===== ЛОГИКА ===== */
function calcState(now) {
  const dow = now.getDay();
  const totalSec = now.getHours()*3600 + now.getMinutes()*60 + now.getSeconds();
  const minNow = Math.floor(totalSec / 60);
  const lessons = SCHEDULE[dow];
  if (!lessons || !lessons.length || !BELLS.length) return { type: 'off' };

  const total = Math.min(lessons.length, BELLS.length);
  const startOfDay = BELLS[0][0];
  const endOfDay = BELLS[total - 1][1];

  if (minNow < startOfDay) {
    return { type: 'before', label: 'До уроков', subject: lessons[0],
      remainSec: startOfDay*60 - totalSec, progress: 0, lessonIdx: -1, endMin: startOfDay };
  }
  if (minNow >= endOfDay) return { type: 'done' };

  for (let i = 0; i < total; i++) {
    const s = BELLS[i][0], e = BELLS[i][1];
    if (minNow >= s && minNow < e) {
      return { type: 'lesson', label: `Урок ${i+1}`, subject: lessons[i],
remainSec: e*60 - totalSec, progress: ((minNow - s)/(e - s))*100,
        lessonIdx: i, endMin: e };
    }
    if (i < total - 1) {
      const ns = BELLS[i+1][0];
      if (minNow >= e && minNow < ns) {
        return { type: 'break', label: 'Перемена', subject: lessons[i+1],
          remainSec: ns*60 - totalSec, progress: ((minNow - e)/(ns - e))*100,
          lessonIdx: i, endMin: ns };
      }
    }
  }
  return { type: 'done' };
}

function renderList(state, dow) {
  const lessons = SCHEDULE[dow] || [];
  const listEl = document.getElementById('lessons');
  if (!lessons.length) {
    listEl.innerHTML = '<div class="empty">— Уроков нет —</div>';
    return;
  }
  listEl.innerHTML = lessons.map((subj, i) => {
    let cls = 'lesson';
    if (state.type === 'lesson' && state.lessonIdx === i) cls += ' current';
    else if (state.type === 'break' && state.lessonIdx + 1 === i) cls += ' current break-row';
    else if (state.type === 'before' && i === 0) cls += ' current';
    else if (state.type === 'done') cls += ' past';
    else if (state.type === 'lesson' && i < state.lessonIdx) cls += ' past';
    else if (state.type === 'break' && i <= state.lessonIdx) cls += ' past';

    const bell = BELLS[i];
    const timeStr = bell ? fmtStart(bell[0]) : '';
    return `<div class="${cls}">
      <div class="num">${i+1}</div>
      <div class="lsubject">${escapeAttr(subj)}</div>
      <div class="time">${timeStr}</div>
    </div>`;
  }).join('');
}

/* ===== РЕНДЕР ===== */
function render() {
  const now = new Date();
  const dow = now.getDay();

  document.getElementById('clock-now').textContent =
    `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  document.getElementById('clock-tz').textContent = TZ_NAME || 'LOCAL';

  document.getElementById('day').textContent = DAY_NAMES[dow];
  document.getElementById('date').textContent =
    now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

  const state = calcState(now);
  const statusEl  = document.getElementById('status');
  const subjectEl = document.getElementById('subject');
  const timerEl   = document.getElementById('timer');
  const subEl     = document.getElementById('sub');
  const untilEl   = document.getElementById('until');
  const progEl    = document.getElementById('progress');

  statusEl.className = 'status';
  progEl.className = 'progress-fill';
  untilEl.className = 'until';
  untilEl.innerHTML = '';

  if (state.type === 'off') {
    statusEl.textContent = 'Сегодня';
    subjectEl.textContent = 'Уроков нет';
    timerEl.textContent = '—';
    subEl.textContent = 'отдых';
    progEl.style.width = '0%';
  } else if (state.type === 'done') {
    statusEl.textContent = 'Готово';
    subjectEl.textContent = 'На сегодня всё';
    timerEl.textContent = '✓';
    subEl.textContent = 'до завтра';
    progEl.style.width = '100%';
  } else {
    if (state.type === 'break') statusEl.classList.add('break');
    else statusEl.classList.add('lesson');

    statusEl.textContent = state.label;
    subjectEl.textContent = state.type === 'break' ? `→ ${state.subject}` : state.subject;
    timerEl.textContent = fmtTimer(state.remainSec);

    if (state.type === 'lesson') {
      subEl.textContent = 'до звонка';
      untilEl.classList.add('lesson');
      untilEl.innerHTML = `Звонок в&nbsp;<span class="time-val">${fmtStart(state.endMin)}</span>`;
    } else if (state.type === 'break') {
      subEl.textContent = 'до конца перемены';
      untilEl.classList.add('break');
      untilEl.innerHTML = `Урок в&nbsp;<span class="time-val">${fmtStart(state.endMin)}</span>`;
    } else {
      subEl.textContent = 'до первого урока';
      untilEl.innerHTML = `Начало в&nbsp;<span class="time-val">${fmtStart(state.endMin)}</span>`;
    }

    progEl.style.width = `${Math.max(0, Math.min(100, state.progress))}%`;
    if (state.type === 'break') progEl.classList.add('break');
  }

  renderList(state, dow);
}

/* ===== РЕДАКТОР ===== */
let editState = null;
let editDay = 1;
function openEditor() {
  editState = {
    schedule: JSON.parse(JSON.stringify(SCHEDULE)),
    bells: BELLS.map(b => [...b])
  };
  const d = new Date().getDay();
    editDay = (d === 0 || d === 6) ? 1 : d;
  if (!editState.schedule[editDay]) editState.schedule[editDay] = [];
  renderEditor();
  document.getElementById('modal').classList.add('open');
}

function closeEditor() {
  document.getElementById('modal').classList.remove('open');
}

function renderEditor() {
  renderDayTabs();
  renderLessonsEditor();
  renderBellsEditor();
}

function renderDayTabs() {
  const days = [
    { n: 1, l: 'Пн' }, { n: 2, l: 'Вт' }, { n: 3, l: 'Ср' },
    { n: 4, l: 'Чт' }, { n: 5, l: 'Пт' }
  ];
  document.getElementById('day-tabs').innerHTML = days.map(d =>
    `<button class="day-tab ${d.n === editDay ? 'active' : ''}" data-day="${d.n}">${d.l}</button>`
  ).join('');
  document.querySelectorAll('.day-tab').forEach(btn => {
    btn.onclick = () => {
      editDay = +btn.dataset.day;
      if (!editState.schedule[editDay]) editState.schedule[editDay] = [];
      renderEditor();
    };
  });
}
function renderLessonsEditor() {
  const list = editState.schedule[editDay] || [];
  const el = document.getElementById('lessons-editor');
  if (!list.length) {
    el.innerHTML = '<div style="color:#524e48;text-align:center;padding:20px;font-size:12px;">Уроков нет</div>';
  } else {
    el.innerHTML = list.map((subj, i) => 
      `<div class="lesson-row">
        <div class="num">${i+1}</div>
        <input type="text" data-idx="${i}" value="${escapeAttr(subj)}" placeholder="Предмет">
        <button class="icon-btn" data-up="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="icon-btn danger" data-del="${i}">×</button>
      </div>`
    ).join('');
    el.querySelectorAll('input[type="text"]').forEach(inp => {
      inp.oninput = () => { editState.schedule[editDay][+inp.dataset.idx] = inp.value; };
    });
    el.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        editState.schedule[editDay].splice(+btn.dataset.del, 1);
        renderEditor();
      };
    });
    el.querySelectorAll('[data-up]').forEach(btn => {
      btn.onclick = () => {
        const i = +btn.dataset.up;
        if (i > 0) {
          const arr = editState.schedule[editDay];
          [arr[i-1], arr[i]] = [arr[i], arr[i-1]];
          renderEditor();
        }
      };
    });
  }
}

function renderBellsEditor() {
  const el = document.getElementById('bells-editor');
  el.innerHTML = editState.bells.map((b, i) => 
    `<div class="bell-row">
      <div class="num">${i+1}</div>
      <input type="time" data-idx="${i}" data-field="start" value="${minToTime(b[0])}">
      <span class="sep">—</span>
      <input type="time" data-idx="${i}" data-field="end" value="${minToTime(b[1])}">
      <button class="icon-btn danger" data-del="${i}">×</button>
    </div>`
  ).join('');
  el.querySelectorAll('input[type="time"]').forEach(inp => {
    inp.oninput = () => {
      const v = inp.value;
      if (!v) return;
      const i = +inp.dataset.idx;
      const m = timeToMin(v);
      if (inp.dataset.field === 'start') editState.bells[i][0] = m;
      else editState.bells[i][1] = m;
    };
  });
  el.querySelectorAll('[data-del]').forEach(btn => {
    btn.onclick = () => {
      if (editState.bells.length <= 1) return;
      editState.bells.splice(+btn.dataset.del, 1);
      renderEditor();
    };
  });
}
document.getElementById('edit-btn').onclick = openEditor;
document.getElementById('close-btn').onclick = closeEditor;

document.querySelectorAll('.tab').forEach(t => {
  t.onclick = () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(x => x.classList.add('hidden'));
    t.classList.add('active');
    document.getElementById('tab-' + t.dataset.tab).classList.remove('hidden');
  };
});
document.getElementById('add-lesson').onclick = () => {
  if (!editState.schedule[editDay]) editState.schedule[editDay] = [];
  editState.schedule[editDay].push('');
  renderEditor();
};

document.getElementById('add-bell').onclick = () => {
  const last = editState.bells[editState.bells.length - 1];
  const start = last[1] + 10;
  const end = start + 40;
  editState.bells.push([start, end]);
  renderEditor();
};

document.getElementById('save-btn').onclick = () => {
  SCHEDULE = editState.schedule;
  BELLS = editState.bells;
  saveData();
  closeEditor();
  render();
};

document.getElementById('reset-btn').onclick = () => {
  if (!confirm('Сбросить расписание и звонки к исходным?')) return;
  editState = {
    schedule: JSON.parse(JSON.stringify(DEFAULT_SCHEDULE)),
    bells: DEFAULT_BELLS.map(b => [...b])
  };
  renderEditor();
};
window.__tick = setInterval(render, 1000);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    render();
    clearInterval(window.__tick);
    window.__tick = setInterval(render, 1000);
  }
});
window.addEventListener('focus', render);
window.addEventListener('pageshow', render);

render();
