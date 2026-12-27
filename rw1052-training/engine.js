'use strict';
const $ = id => document.getElementById(id);
const {items, groups} = window.trainingMaterial;
const modes = {
 word:'A　日本語 → 英単語',
 sentence:'B　例文英作文（発展）',
 poly:'C　多義語の例文',
 grammar:'D　英文法の例文'
};
const banks = {word:[],sentence:[],poly:[],grammar:[]};
for(const item of items) {
  const {examples,...common}=item;
  if(item.group<=26) banks.word.push({...common,mode:'word',chapter:modes.word,
    answer:item.word,japanese:item.meaning});
  const type=item.group<=26?'sentence':item.group===27?'poly':'grammar';
  for(const [n,e] of examples.entries()) {
    banks[type].push({...common,id:item.id+(type==='poly'?'-'+(n+1):''),
      mode:'sentence',chapter:type==='grammar'?groups[item.group-1]:modes[type],
      answer:e.en,japanese:e.ja,alternatives:e.alternatives,sense:e.sense});
  }
}
const ranges = new Map();
function showRanges(){
  const type=$('course').value, all=banks[type];
  ranges.clear();
  $('range').replaceChildren();
  function add(key,label,qs){
    ranges.set(key,qs);
    $('range').add(new Option(label+'（'+qs.length+'問）',key));
  }
  const tag=g=>'G'+String(g).padStart(2,'0');
  if(type==='poly'){
    add('G27','G27　多義語全体',all);
    for(const item of items.filter(x=>x.group===27)){
      add(item.id,item.id+'　'+item.word,all.filter(q=>q.id.startsWith(item.id+'-')));
    }
  }else{
    const grammar=type==='grammar';
    for(let g=grammar?28:1;g<=(grammar?30:26);g++){
      add(tag(g),tag(g)+'　'+groups[g-1],all.filter(q=>q.group===g));
    }
    if(grammar){
      for(const [key,name,pattern] of [['verbs','提案・要求などの動詞','[動]'],['adjectives','仮定法現在の形容詞','[形]'],['should','感情の should','[形・']]){
        add(key,'G30　'+name,all.filter(q=>q.group===30 && q.meaning.startsWith(pattern)));
      }
    }
    add('all',grammar?'G28〜30　文法全体':'G01〜26　全グループ',all);
  }
  updateList();
}
function selected(){return ranges.get($('range').value);}
function updateList(){
  $('pairs').replaceChildren();
  $('list').querySelector('summary').textContent='学習一覧（'+selected().length+'問）';
  if($('list').open) fillList();
}
function fillList(){
  if(!$('list').open || $('pairs').childElementCount) return;
  const frag=document.createDocumentFragment();
  for(const q of selected()){
    const row=document.createElement('li'), ja=document.createElement('div');
    row.lang='en';
    row.textContent=q.answer+'　'+(q.mode==='word'?'':q.word+' ')+q.ipa;
    ja.lang='ja';ja.textContent=q.japanese;
    row.append(ja);frag.append(row);
  }
  $('pairs').append(frag);
}
$('list').ontoggle=fillList;
for(const [key,name] of Object.entries(modes)) $('course').add(new Option(name,key));
$('course').value='word';
showRanges();
$('loading').hidden=true;
$('start').disabled=false;
function resetSelection(){
  cancel();
  $('quiz').hidden=$('result').hidden=true;
  $('start').textContent='学習を始める';
}
$('course').onchange=()=>{resetSelection();showRanges();};
$('range').onchange=()=>{resetSelection();updateList();};
function hints(q){
  const word=$('accent').value==='en-GB' && q.mode==='word' && q.alternatives.length ? q.alternatives[0] : q.word;
  const suffix=word===q.word?q.suffix:word.slice(-q.suffix.length);
  const lines=['頭文字 '+word[0].toUpperCase(),'語尾 -'+suffix,word.replace(/[^a-z]/gi,'').length+'文字'];
  if(q.sense) lines.push('語義 '+q.sense);
  $('hint').replaceChildren();
  for(const line of lines){
    const tag=document.createElement('span');
    tag.textContent=line;
    $('hint').append(tag);
  }
}
$('accent').onchange=()=>{if(!$('quiz').hidden)hints(queue[i]);};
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
  return s.toLowerCase().replace(/\b19th\b/g,'nineteenth').replace(/\b24\b/g,'twenty four').replace(/\b50\b/g,'fifty').replace(/\b5,?000\b/g,'five thousand').replace(/\b5\b/g,'five').replace(/\b2\b/g,'two').replace(/[-‐‑]/g,' ').replace(/\bwi fi\b/g,'wifi').replace(/\bcan['’]t\b/g,'cannot').replace(/[’‘]/g, "'").replace(/\bit's been\b/g, 'it has been').replace(/\b(?:it's|doesn't|didn't|won't|isn't|wasn't|hasn't|hadn't|he'll|he's|he'd)\b/g, m => contractions[m]).replace(/[.,!?;:]/g, '').trim().replace(/\s+/g, ' ');
}
function matches(s, question) {
  if (question.mode === 'word') {
    const clean = value => value.trim().toLowerCase().replace(/[.!?,]+$/, '');
    return [question.answer, ...question.alternatives].some(a=>clean(a)===clean(s));
  }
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
  hints(queue[i]);
  $('answer').rows = queue[i].mode==='word' ? 1 : 3;
  $('answer').placeholder=queue[i].mode==='word' ? '英単語を入力' : '英文を入力';
  $('start').textContent='選択した設定で最初から';
  const q = queue[i];
  $('chapter').textContent = q.id+'　'+q.chapter;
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
  if (i < queue.length) { show(); if ($('quiz').getBoundingClientRect().top < -20) $('quiz').scrollIntoView(); } else finish();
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
  $('start').textContent='もう一度始める';
}
function check() {
  if (listening || rec || $('quiz').hidden) return;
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
    if ($('voice').checked) speak('Excellent!', $('accent').value);
    advance();
  } else {
    $('feedback').className = 'bad';
    $('feedback').textContent = '模範解答と一致しません。もう一度挑戦してください。';
    if ($('voice').checked) speak('Try again.', $('accent').value);
  }
}
$('start').onclick = () => {
  const list = selected().slice();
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
  
  const q=queue[i];
  const model=$('accent').value==='en-GB' && q.alternatives.length ? q.alternatives[0] : q.answer;
  $('feedback').textContent=[model,...[q.answer,...q.alternatives].filter(x=>x!==model)].join('\n別表記　')+'\n見出し語　'+q.word+'　'+q.ipa;
  speak(model, $('accent').value);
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
  $('status').textContent = '入力終了。必要なら解答を修正し、判定を押してください。';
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
    r.lang = $('accent').value;
    r.continuous = queue[i].mode==='sentence';
    r.interimResults = true;
    r.maxAlternatives = 5;
    let finalText = '',
      draft = '',
      fatal = false;
    r.onstart = () => {
      if (e === epoch) $('status').textContent = r.continuous ? '聞き取り中… 話し終えたら音声入力終了を押してください。' : '聞き取り中… 英単語を一つ発話してください。';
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
      if (queue[i].mode==='word') listening=false;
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
        if (fatal) $('status').textContent = '音声認識が停止しました。マイクの許可と接続を確認するか、手入力してください。';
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

// Kindle links start a complete group or mode without requesting the microphone.
function openBookRange() {
  const params = new URLSearchParams(location.search);
  if (params.getAll('mode').length !== 1 || params.getAll('group').length !== 1) return;
  const type = new Map([['A','word'], ['B','sentence'], ['C','poly'], ['D','grammar']])
    .get(params.get('mode').toUpperCase());
  if (!type) return;
  const group = params.get('group').toUpperCase();
  const all = group === 'ALL';
  if (!all && !banks[type].some(q => q.id.split('-')[0] === group)) return;
  $('course').value = type;
  showRanges();
  $('range').value = type === 'poly' ? 'G27' : all ? 'all' : group;
  updateList();
  $('start').click();
}
openBookRange();
