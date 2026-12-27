'use strict';
const $ = id => document.getElementById(id);
const {items,pairs,groups}=window.trainingMaterial;
const modes={word:'A　日本語 → 形容詞',sentence:'B　日本語 → 連語',opposite:'C　反意語',grammar:'D　用法・文法・多義語'};
const byId=new Map(items.map(v=>[v.id,v]));
const banks={
 word:items.slice(0,1130).map(v=>({...v,mode:'word',chapter:modes.word,japanese:v.meaning,answer:v.learning.wordAnswers[0],alternatives:v.learning.wordAnswers.slice(1),speech:v.learning.wordSpeechText})),
 sentence:items.slice(0,1130).map(v=>({...v,mode:'sentence',chapter:modes.sentence,japanese:v.ja,answer:v.learning.phraseAnswers[0],alternatives:v.learning.phraseAnswers.slice(1),speech:v.learning.phraseSpeechText})),
 opposite:pairs.map(p=>{const v=byId.get(p.target),source=byId.get(p.id);return {...v,id:p.id,group:source.group,mode:'opposite',chapter:modes.opposite,japanese:source.word,answer:v.learning.wordAnswers[0],alternatives:[],speech:v.learning.wordSpeechText,sense:p.sense};}),
 grammar:items.slice(1130).map(v=>({...v,mode:'grammar',chapter:v.group,japanese:v.word,answer:v.meaning,alternatives:[],speech:v.learning.wordSpeechText}))
};
const ranges=new Map();
function showRanges(){
 const type=$('course').value,all=banks[type];
 $('guide').textContent={word:'日本語の語義から形容詞を答えます。',sentence:'キーボード入力を基本とします。音声入力後は修正して判定できます。',opposite:'語義の範囲を確認して反意語を答えます。',grammar:'見出し語の用法・語義を説明してから解説を表示し、自己採点します。'}[type];
 ranges.clear();$('range').replaceChildren();
 function add(key,label,qs){if(!qs.length)return;ranges.set(key,qs);$('range').add(new Option(label+'（'+qs.length+'問）',key));}
 add('all','全問',all);
 groups.forEach((g,k)=>add(String(k),g,all.filter(q=>q.group===g)));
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
 const target=q.mode==='sentence'?q.answer:q.word;
 const lines=['頭文字 '+target[0].toUpperCase(),target.replace(/[^a-z]/gi,'').length+'文字'];
 if(q.mode==='opposite') {lines[0]='頭文字 '+q.answer[0].toUpperCase();lines[1]=q.answer.length+'文字';}
 if(q.sense)lines.push('語義の範囲　'+q.sense);
 
 $('hint').replaceChildren(...lines.map(x=>{const s=document.createElement('span');s.textContent=x;return s;}));
}
$('accent').onchange=()=>{if(!$('quiz').hidden)hints(queue[i]);};
const variants=new Map([['favourable','favorable'],['favourite','favorite'],['behaviour','behavior'],['flavour','flavor'],['honourable','honorable'],['neighbour','neighbor'],
 ['civilised','civilized'],['industrialised','industrialized'],['specialised','specialized'],
 ['colour','color'],['coloured','colored'],['colourful','colorful'],['honour','honor'],
 ['honoured','honored'],['humour','humor'],['humourous','humorous'],['labour','labor'],
 ['labourer','laborer'],['centre','center'],['centred','centered'],['theatre','theater'],
 ['metre','meter'],['litre','liter'],['defence','defense'],['offence','offense']]);
function norm(s){
 return s.normalize('NFKC').toLowerCase().replace(/[.!?,;:。！？、]+$/gu,'').trim().split(/\s+/).map(w=>variants.get(w)||w).join(' ');
}
function grade(s,q){
 const candidates=[q.answer,...(q.alternatives||[])].map(norm);
 const input=norm(s.trim());
 if(candidates.includes(input))return 'correct';
 const strip=x=>x.replace(/^(a|an|the) /,'');
 if(q.mode==='sentence' && candidates.some(x=>strip(input)===strip(x))){
  return strip(input)===input?'missing':strip(candidates[0])===candidates[0]?'extra':'article';
 }
 return 'wrong';
}
// Only an unchanged browser recognition result may use these exact forms.
function speechGrade(s,q) {
 const ordinary=grade(s,q);
 if(ordinary!=='wrong') return ordinary;
 if(q.mode!=='sentence' || !(q.learning.speechForms||[]).map(norm).includes(norm(s))) return 'wrong';
 return norm(q.answer).startsWith('a ') && !norm(s).startsWith('a ') ? 'missing' : 'correct';
}
function currentGrade(s,q) {
 return speechSnapshot===s ? speechGrade(s,q) : grade(s,q);
}
function matches(s,q){return grade(s,q)==='correct';}

let speechSnapshot = null;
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
$('answer').addEventListener('input',()=>{speechSnapshot=null;});
function show() {
  speechSnapshot=null;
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
  $('answer').rows = queue[i].mode==='sentence' ? 3 : 1;
  $('answer').placeholder=queue[i].mode==='sentence' ? '連語を入力' : '英単語を入力';
  $('start').textContent='選択した設定で最初から';
  const q = queue[i];
  $('mic').hidden=$('stop').hidden=q.mode==='grammar';
  $('self').hidden=true;
  $('check').hidden=q.mode==='grammar';
  $('answer').hidden=q.mode==='grammar';
  $('answer').previousElementSibling.hidden=q.mode==='grammar';
  $('answer').placeholder=q.mode==='grammar'?'説明を入力できます':'English answer';
  $('chapter').textContent = '#'+String(q.id).padStart(4,'0')+'　'+q.chapter;
  $('answer').value = '';
  $('feedback').textContent = '';
  const media=$('media');media.replaceChildren();
  for(const [label,url] of Object.entries(q.videos||{})){
    if(!/^https:\/\/(youtu\.be|www\.youtube\.com)\//.test(url))continue;
    const a=document.createElement('a');a.href=url;a.textContent=label+' ↗';a.target='_blank';a.rel='noopener noreferrer';media.append(a);
  }
  if(q.learning.audioNotice){const p=document.createElement('p');p.textContent=q.learning.audioNotice;media.append(p);}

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
$('selfYes').onclick=()=>{if(['grammar','sentence'].includes(queue[i]?.mode)){solved=true;attempts=queue[i].mode==='grammar'?1:Math.max(1,attempts);revealed=false;next();}};
$('selfNo').onclick=()=>{if(['grammar','sentence'].includes(queue[i]?.mode)){solved=false;next();}};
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
  if (currentGrade($('answer').value, q)==='correct') {
    solved = true;
    $('feedback').className = 'good';
    $('feedback').textContent = 'Excellent! 正解です。';
    $('check').disabled = true;
    $('mic').disabled = true;
    const advance = () => {
      if ($('auto').checked && q.mode!=='sentence') timer = setTimeout(next, 850);
    };
    if(q.mode==='sentence') $('self').hidden=false;
    if ($('voice').checked) speak('Excellent!', $('accent').value);
    advance();
  } else {
    $('feedback').className = 'bad';
    $('feedback').textContent = ({missing:'語彙は正解相当です。教材の冠詞がありません。',extra:'語彙は正解相当です。教材では冠詞を付けません。',article:'語彙は正解相当です。教材と冠詞が違います。'})[currentGrade($('answer').value,q)] || '模範解答と一致しません。もう一度挑戦してください。';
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
  const model=q.speech || q.answer;
  if(q.mode==='grammar'){
    $('feedback').textContent=q.word+'　'+(q.ipa||'IPA未確認')+'\n'+q.answer+'\n'+q.grammar.join('\n');
    $('self').hidden=false; speak(q.speech || q.word, $('accent').value); return;
  }
  if(q.mode==='sentence') $('self').hidden=false;
  $('feedback').textContent=[model,...[q.answer,...q.alternatives].filter(x=>x!==model)].join('\n別表記　')+'\n見出し語（米音案）　'+q.word+'　'+(q.ipa||'IPA未確認');
  if(q.learning.audioNotice) $('feedback').textContent+='\n'+q.learning.audioNotice;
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
          ? choices.find(x => speechGrade(join(prefix,x),queue[i])==='correct') || choices.find(x => speechGrade(join(prefix,x),queue[i])==='missing')
          : null;
        (result.isFinal ? finals : interims).push(hit || choices[0]);
      }
      finalText = finals.join(' ');
      draft = interims.join(' ');
      $('answer').value = join(committed, join(finalText, draft));
        speechSnapshot = $('answer').value;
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
      speechSnapshot = committed;
      if (queue[i].mode!=='sentence') listening=false;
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

// Deep links never start the microphone.
function resolveLink(params){
 const type={A:'word',B:'sentence',C:'opposite',D:'grammar'}[(params.get('mode')||'').toUpperCase()];
 if(!Object.hasOwn(banks,type))return null;
 const group=params.get('group'),id=params.has('id')?Number(params.get('id')):null;
 const all=banks[type].filter(q=>group===null || q.group===group);
 if(!all.length || (id!==null && !all.some(q=>q.id===id)))return null;
 return {type,group,id,all};
}
const params=new URLSearchParams(location.search),route=resolveLink(params);
if(route){
 $('course').value=route.type;showRanges();
 if(route.group!==null){$('range').value=String(groups.indexOf(route.group));updateList();}
 const all=selected(),k=all.findIndex(q=>q.id===route.id);
 if(all.length)begin(k>0?all.slice(k).concat(all.slice(0,k)):all);
}else if(params.has('mode') || params.has('id') || params.has('group')){
 $('guide').textContent='指定された学習範囲が見つかりません。学習モードを選択してください。';
}
