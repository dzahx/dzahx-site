'use strict';

const $ = id => document.getElementById(id);
const ranges = new Map();
function addRange(key, name, questions) {
  if (!questions.length) return;
  $('course').add(new Option(name + '（' + questions.length + '問）', key));
  ranges.set(key, questions);
}
async function loadQuestions() {
  try {
    const response = await fetch('./data/raven588-questions.json');
    if (!response.ok) throw Error(response.status);
    const {
      chapters
    } = await response.json();
    const all = [];
    for (const chapter of chapters) {
      const questions = chapter.questions.map(q => ({
        ...q,
        chapter: chapter.name,
        answer: q.english
      }));
      addRange(chapter.id, chapter.name, questions);
      // Only expose volumes explicitly assigned in the source data.
      const volumes = new Set(questions.map(q => q.volume).filter(v => v != null));
      for (const v of volumes) addRange(chapter.id + '-' + v, chapter.name + ' Vol.' + v, questions.filter(q => q.volume === v));
      all.push(...questions);
    }
    if (!all.length) throw Error('Empty question bank');
    addRange('all', '全範囲', all);
    const course = new URLSearchParams(location.search).get('course');
    if (ranges.has(course)) $('course').value = course;
    $('course').onchange = () => {
      const selected = ranges.get($('course').value);
      $('pairs').replaceChildren();
      for (const q of selected) {
        const li = document.createElement('li'),
          en = document.createElement('span'),
          ja = document.createElement('div');
        en.lang = 'en';
        en.textContent = q.english;
        ja.textContent = q.japanese;
        li.append(en, ja);
        $('pairs').append(li);
      }
      $('list').querySelector('summary').textContent = '英文・和訳一覧（' + selected.length + '問）';
    };
    $('course').onchange();
    $('loading').hidden = true;
    $('start').disabled = false;
    if (ranges.has(course)) $('start').click();
  } catch (error) {
    $('loading').textContent = '問題を読み込めません。HTTPS または localhost から開いてください。';
  }
}
loadQuestions();
const contractions = {
  "it's": "it is",
  "doesn't": "does not",
  "didn't": "did not",
  "won't": "will not",
  "isn't": "is not",
  "wasn't": "was not",
  "hasn't": "has not",
  "hadn't": "had not",
  "he'll": "he will",
  "he's": "he is",
  "he'd": "he had"
};
function norm(s) {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/\bit's been\b/g, 'it has been').replace(/\b(?:it's|doesn't|didn't|won't|isn't|wasn't|hasn't|hadn't|he'll|he's|he'd)\b/g, m => contractions[m]).replace(/[.,!?;:]/g, '').trim().replace(/\s+/g, ' ');
}
function matches(s, question) {
  const input = norm(s);
  const expanded = norm(s.replace(/\bhe['’]s\b/gi, 'he has'));
  return [question.answer, ...(question.alternatives || [])].some(answer => {
    const target = norm(answer);
    return input === target || expanded === target;
  });
}
let queue = [],
  i = 0,
  records = [],
  attempts = 0,
  solved = false,
  revealed = false,
  timer = null,
  rec = null,
  epoch = 0;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;
let listening = false,
  restart = null,
  stopWatch = null;
function cancel() {
  listening = false;
  clearTimeout(restart);
  clearTimeout(stopWatch);
  $('stop').disabled = true;
  $('answer').readOnly = false;
  epoch++;
  clearTimeout(timer);
  timer = null;
  if (rec) {
    const old = rec;
    rec = null;
    try {
      old.abort();
    } catch (e) {}
  }
  if (synth) synth.cancel();
  $('mic').disabled = !SR || solved;
  $('status').textContent = SR ? '' : '音声認識非対応：手入力を利用してください。';
}
function speak(text, lang, done) {
  if (!synth) {
    if (done) done();
    return;
  }
  const e = epoch;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = .9;
  u.onend = u.onerror = () => {
    if (e === epoch && done) done();
  };
  synth.speak(u);
}
function instruction(q = queue[i]) {
  return q.hint ? q.japanese + '（' + q.hint + '）' : q.japanese;
}
function show() {
  cancel();
  attempts = 0;
  solved = false;
  revealed = false;
  $('mic').disabled = !SR;
  $('quiz').hidden = false;
  $('result').hidden = true;
  $('progressText').textContent = `QUESTION ${i + 1} / ${queue.length}`;
  $('progress').max = queue.length;
  $('progress').value = i + 1;
  $('prompt').textContent = instruction();
  const q = queue[i];
  $('chapter').textContent = q.chapter + (q.volume ? ' Vol.' + q.volume : '') + ' ｜ 英文全体を答えてください';
  $('answer').value = '';
  $('feedback').textContent = '';
  $('check').disabled = false;
  $('model').disabled = false;
}
function begin(list) {
  cancel();
  queue = list.slice();
  i = 0;
  records = [];
  $('list').open = false;
  show();
  $('quiz').scrollIntoView();
}
function next() {
  if ($('quiz').hidden) return;
  records.push({
    q: queue[i],
    first: solved && attempts === 1 && !revealed,
    solved: solved && !revealed
  });
  cancel();
  i++;
  if (i < queue.length) show();else finish();
}
function finish() {
  $('quiz').hidden = true;
  $('result').hidden = false;
  $('result').scrollIntoView();
  const first = records.filter(r => r.first).length;
  const correct = records.filter(r => r.solved).length;
  $('score').textContent = `初回正解 ${first} / ${records.length}（${Math.round(first / records.length * 100)}%）・再挑戦込み ${correct} / ${records.length}`;
  const missed = records.filter(r => !r.first);
  $('details').replaceChildren();
  for (const r of missed) {
    const p = document.createElement('p');
    p.textContent = `${instruction(r.q)}：${r.q.answer}`;
    $('details').append(p);
  }
  $('review').disabled = !missed.length;
}
function check() {
  if (listening || rec) return;
  if (solved || !$('answer').value.trim()) return;
  cancel();
  attempts++;
  const q = queue[i];
  if (matches($('answer').value, q)) {
    solved = true;
    $('feedback').className = 'good';
    $('feedback').textContent = 'Excellent! 正解です。';
    $('check').disabled = true;
    $('mic').disabled = true;
    const advance = () => {
      if ($('auto').checked) timer = setTimeout(next, 850);
    };
    if ($('voice').checked) speak('Excellent!', 'en-US', advance);else advance();
  } else {
    $('feedback').className = 'bad';
    $('feedback').textContent = '模範解答と一致しません。もう一度挑戦してください。';
    if ($('voice').checked) speak('Try again.', 'en-US');
  }
}
$('start').onclick = () => {
  const c = $('course').value;
  const list = ranges.get(c).slice();
  if ($('order').value === 'random') for (let j = list.length - 1; j > 0; j--) {
    const k = Math.floor(Math.random() * (j + 1));
    [list[j], list[k]] = [list[k], list[j]];
  }
  begin(list);
};
$('next').onclick = next;
$('check').onclick = check;
$('answer').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing && !e.shiftKey) {
    e.preventDefault();
    check();
  }
};
$('model').onclick = () => {
  cancel();
  $('check').disabled = solved;
  if (!solved) revealed = true;
  $('feedback').className = '';
  $('feedback').textContent = queue[i].answer;
  speak(queue[i].answer, 'en-US');
};
$('review').onclick = () => begin(records.filter(r => !r.first).map(r => r.q));
$('stop').onclick = () => {
  listening = false;
  clearTimeout(restart);
  $('stop').disabled = true;
  $('status').textContent = '音声入力終了処理中…';
  if (rec) {
    try {
      rec.stop();
    } catch (e) {
      cancel();
      ready();
    }
    stopWatch = setTimeout(() => {
      if (rec) {
        cancel();
        ready();
      }
    }, 2500);
  } else ready();
};
function ready() {
  clearTimeout(stopWatch);
  $('mic').disabled = !SR || solved;
  $('stop').disabled = true;
  $('check').disabled = solved;
  $('answer').readOnly = false;
  $('status').textContent = '入力終了。必要なら英文を修正し、判定を押してください。';
}
$('mic').onclick = () => {
  if (!SR || solved || listening) return;
  cancel();
  const e = epoch;
  listening = true;
  let committed = '',
    failures = 0;
  $('answer').value = '';
  $('answer').readOnly = true;
  $('check').disabled = true;
  $('mic').disabled = true;
  $('stop').disabled = false;
  const join = (a, b) => [a, b].filter(Boolean).join(' ').trim();
  function launch() {
    if (e !== epoch || !listening) return;
    const r = new SR();
    rec = r;
    r.lang = 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 5;
    let finalText = '',
      draft = '',
      fatal = false;
    r.onstart = () => {
      if (e === epoch) $('status').textContent = '聞き取り中… 話し終えたら音声入力終了を押してください。';
    };
    r.onresult = ev => {
      if (e !== epoch) return;
      let finals = [],
        interims = [];
      for (let j = 0; j < ev.results.length; j++) {
        const result = ev.results[j];
        const choices = Array.from(result, x => x.transcript.trim());
        // Include speech already captured before a recognition restart.
        const prefix = join(committed, [...finals, ...interims].join(' '));
        const hit = j === ev.results.length - 1
          ? choices.find(x => matches(join(prefix, x), queue[i]))
          : null;
        (result.isFinal ? finals : interims).push(hit || choices[0]);
      }
      finalText = finals.join(' ');
      draft = interims.join(' ');
      $('answer').value = join(committed, join(finalText, draft));
      if (finalText || draft) failures = 0;
    };
    r.onerror = ev => {
      if (e !== epoch) return;
      if (ev.error !== 'no-speech') {
        fatal = true;
        listening = false;
        $('status').textContent = '音声認識エラー：' + ev.error;
      }
    };
    r.onend = () => {
      if (e !== epoch) return;
      rec = null;
      committed = join(committed, join(finalText, draft));
      $('answer').value = committed;
      if (listening && !fatal) {
        if (!finalText && !draft) failures++;
        if (failures >= 5) {
          listening = false;
          ready();
          $('status').textContent = '音声認識が繰り返し終了しました。再開始または手入力してください。';
          return;
        }
        $('status').textContent = '認識を再開中…';
        restart = setTimeout(launch, 350);
      } else {
        ready();
        if (fatal) $('status').textContent = '音声認識が停止しました。再開始または手入力してください。';
      }
    };
    try {
      r.start();
    } catch (err) {
      rec = null;
      listening = false;
      ready();
      $('status').textContent = 'マイクを開始できません：' + err.message;
    }
  }
  launch();
};
if (!SR) $('mic').disabled = true;
