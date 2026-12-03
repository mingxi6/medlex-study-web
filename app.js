(() => {
  'use strict';
  const DATA = window.MEDLEX_DATA;
  const KEY = 'medlex-yjr-progress-v1';
  if (!DATA || !Array.isArray(DATA.cards)) return;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const byId = new Map(DATA.cards.map(c => [c.id, c]));
  const chapterById = new Map(DATA.chapters.map(c => [c.id, c]));
  let progress = readProgress();
  const state = {view:'memory', chapter:'all', direction:'en-zh', deck:[], index:0,
    revealed:false, selected:null, options:[], optionLabels:[], optionDirection:'en-zh',
    query:'', detailId:null, slideQuery:'', slideId:null, limit:100, documentId:'w_notes'};

  function readProgress(){
    try {const value=JSON.parse(localStorage.getItem(KEY)||'{}');return value && typeof value==='object' ? value : {};}
    catch {return {};}
  }
  function saveProgress(){
    try {localStorage.setItem(KEY,JSON.stringify(progress));}
    catch {toast('浏览器未允许保存记录；本次仍可继续练习。');}
  }
  function getRecord(id){return progress[id]||{seen:0,correct:0,wrong:0,streak:0,due:0,interval:0,isWrong:false};}
  function updateRecord(id,isCorrect){
    const r={...getRecord(id)};r.seen++;r.last=Date.now();
    if(isCorrect){r.correct++;r.streak++;r.interval=r.streak===1?1:r.streak===2?3:r.streak===3?7:Math.min(30,Math.round((r.interval||7)*1.7));r.due=Date.now()+r.interval*86400000;r.isWrong=false;}
    else {r.wrong++;r.streak=0;r.interval=0;r.due=Date.now()+300000;r.isWrong=true;}
    progress[id]=r;saveProgress();updateStats();
  }
  function scopeCards(){return DATA.cards.filter(c=>state.chapter==='all'||c.chapter===state.chapter);}
  function shuffle(list){const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  function newDeck(){
    let cards=scopeCards();
    if(state.view==='wrong')cards=cards.filter(c=>getRecord(c.id).isWrong);
    if(state.chapter==='w_vocab'&&state.view==='quiz')state.deck=cards.map(c=>c.id);
    else {
      const due=shuffle(cards.filter(c=>getRecord(c.id).seen&&getRecord(c.id).due<=Date.now()));
      const unseen=shuffle(cards.filter(c=>!getRecord(c.id).seen));
      const later=shuffle(cards.filter(c=>getRecord(c.id).seen&&getRecord(c.id).due>Date.now()));
      state.deck=[...due,...unseen,...later].map(c=>c.id);
    }
    state.index=0;state.revealed=false;state.selected=null;state.options=[];state.optionLabels=[];
    setupOptions();
  }
  function current(){return byId.get(state.deck[state.index]);}
  function actualDirection(){return ['填空','原题词义匹配','原题校对'].includes(current()?.kind)?'en-zh':state.direction==='mixed'?(state.index%2?'zh-en':'en-zh'):state.direction;}
  function answerValue(c,dir){return c.kind==='填空'?c.answerWord:c.kind==='原题词义匹配'?c.definitionEn:dir==='en-zh'?(c.quizMeaning||c.meaning):c.term;}
  function setupOptions(){
    if(!['quiz','wrong'].includes(state.view)||!current())return;
    const c=current();state.optionDirection=actualDirection();
    if(c.kind==='原题词义匹配'){
      const group=DATA.cards.filter(x=>x.chapter==='w_vocab'&&x.group===c.group&&x.definitionEn).sort((a,b)=>a.originalKey.localeCompare(b.originalKey));
      state.options=group.map(x=>x.definitionEn);state.optionLabels=group.map(x=>x.originalKey);return;
    }
    const value=x=>answerValue(x,state.optionDirection);
    const correct=value(c);
    const isBlank=c.kind==='填空',isMatch=c.kind==='原题词义匹配';
    const eligible=x=>x.id!==c.id&&value(x)!==correct&&(isBlank?x.kind==='填空':isMatch?x.kind==='原题词义匹配':!['填空','原题词义匹配'].includes(x.kind));
    const local=shuffle(scopeCards().filter(x=>eligible(x)&&((isBlank||isMatch)?x.group===c.group:true)));
    const other=shuffle(DATA.cards.filter(eligible));
    const options=[correct];
    for(const item of [...local,...other]){const text=value(item);if(!options.includes(text))options.push(text);if(options.length===4)break;}
    state.options=shuffle(options);state.optionLabels=state.options.map((_,i)=>'ABCD'[i]);
  }
  function updateStats(){
    const records=Object.values(progress);
    $('#total-cards').textContent=DATA.cards.length;
    $('#learned-count').textContent=records.filter(r=>r.streak>=1&&!r.isWrong).length;
    $('#due-count').textContent=records.filter(r=>r.seen&&r.due<=Date.now()).length;
    $('#wrong-count').textContent=records.filter(r=>r.isWrong).length;
    $('#scope-count').textContent=`${scopeCards().length} 词`;
    $('#source-count').textContent=`${DATA.slides.length} 页课件`;
  }
  function top(){window.scrollTo({top:0,behavior:'instant'});$('#app-top').focus({preventScroll:true});}
  function toast(message){const old=$('.toast');if(old)old.remove();const el=document.createElement('div');el.className='toast';el.textContent=message;document.body.append(el);setTimeout(()=>el.remove(),3500);}
  function answerHtml(c){
    if(!c)return '';
    const link=c.slideId?` <a href="#" data-open-slide="${esc(c.slideId)}">查看原课件页 →</a>`:'';
    const heading=c.kind==='填空'?`${c.answerWord} · ${c.fullSentence||c.term}`:`${c.term} · ${c.meaning}`;
    return `<div class="answer-panel"><span>答案与辨析</span><strong>${esc(heading)}</strong>${c.fullTranslation?`<p><b>全文翻译：</b>${esc(c.fullTranslation)}</p>`:''}<p>${esc(c.explanation||'该词义以来源页为准。')}</p>${c.warning?`<p class="source-warning">原文核对：${esc(c.warning)}</p>`:''}<div class="source-ref">${esc(c.source)} · ${esc(c.origin)}${link}</div></div>`;
  }
  function currentMark(){return state.deck.length?Math.min(state.index+1,state.deck.length):0;}
  function sessionHeader(title,subtitle){return `<div class="session-top"><div><h2 class="section-title">${title}</h2><p class="section-subtitle">${subtitle}</p></div><button class="tiny-button" data-action="restart">重排本章</button></div>`;}
  function renderMemory(){
    const c=current();
    if(!c)return empty('本章还没有可练习的词','切换到其他章节，或打开“课件原页”核对内容。');
    const r=getRecord(c.id);
    const status=r.isWrong?'上次答错':r.streak?'已记住 · '+r.streak+' 次':'尚未记忆';
    return `${sessionHeader('记忆模式','先看词，再自己说出意思；点击显示答案后记录记忆情况。')}
      <article class="panel study-card"><div class="card-topline"><span>${esc(chapterById.get(c.chapter)?.label)}</span><span>${currentMark()} / ${state.deck.length} · ${status}</span></div>
      <div class="term">${esc(c.term)}</div><div class="card-prompt">先回忆中文释义，再显示答案。</div>
      ${state.revealed?answerHtml(c):''}</article><div class="card-actions">
      ${state.revealed?'<button class="button soft" data-action="remember">记住了 · 下一个</button><button class="button warning" data-action="forget">没记住 · 加入错题</button>':'<button class="button primary" data-action="reveal">显示答案 <span aria-hidden="true">↗</span></button>'}
      <button class="button soft" data-action="skip">跳过此词</button></div><div class="progress-line"><div style="width:${100*currentMark()/state.deck.length}%"></div></div><p class="status-line">按空格显示答案；下一题会自动回到页面顶部。</p>`;
  }
  function renderQuiz(){
    const c=current();
    if(!c){const isWrong=state.view==='wrong';return empty(isWrong?'目前没有错题':'本章没有可练习的词',isWrong?'答错的词会自动进入这里；答对后会移出错题。':'请选择其他章节。');}
    const title=state.view==='wrong'?'错题回看':'选择练习';
    const dir=state.optionDirection;
    const stem=c.kind==='原题词义匹配'?`${c.rowNumber}. ${c.term}`:dir==='en-zh'?c.term:(c.quizMeaning||c.meaning);
    const options=state.options.map((o,i)=>{
      const answered=state.selected!==null;
      const correct=o===answerValue(c,dir);
      const cls=answered?(correct?' correct':i===state.selected?' incorrect':''):'';
      return `<button class="option${cls}" data-option="${i}" ${answered?'disabled':''}><b>${esc(state.optionLabels[i]||'')}</b><span>${esc(o)}</span></button>`;
    }).join('');
    return `${sessionHeader(title,c.kind==='填空'?'保留原句填空，选择空格里的英文词。':c.kind==='原题词义匹配'?'按原题词义配对，选择对应的英文释义。':dir==='en-zh'?'选择正确的中文释义。':'选择对应的英文词。')}
    <article class="panel study-card"><div class="card-topline"><span>${esc(chapterById.get(c.chapter)?.label)}</span><span>${currentMark()} / ${state.deck.length} · ${c.kind==='原题词义匹配'?'原表配对':c.kind==='填空'?'原句填空':dir==='en-zh'?'英译中':'中译英'}</span></div>
    <div class="term ${dir==='zh-en'?'translation':''} ${['填空','原题词义匹配'].includes(c.kind)?'sentence-term':''}">${esc(stem)}</div><div class="card-prompt">${c.kind==='原题词义匹配'?'保留原题组全部英文释义与原答案字母；在下方选择对应释义。':c.kind==='原题校对'?'原表该项存在明显错配；请选择正确的中文词义。':'从四个选项中选择一个答案。'}</div>
    <div class="quiz-options ${c.kind==='原题词义匹配'?'original-options':''}">${options}</div>${state.selected!==null?answerHtml(c):''}</article>
    <div class="card-actions">${state.selected!==null?'<button class="button primary" data-action="next">下一题 →</button>':''}<button class="button soft" data-action="skip">跳过此题</button></div>
    ${inlineOriginal(c)}
    <div class="progress-line"><div style="width:${100*currentMark()/state.deck.length}%"></div></div><p class="status-line">按 1–4 选答案，按 Enter 进入下一题。下一题自动回到页面顶部。</p>`;
  }
  function inlineOriginal(c){
    const doc=(DATA.documents||[]).find(d=>d.id===c.chapter);if(!doc)return '';
    const section=doc.sections.find(s=>c.source.includes(s.title));if(!section)return '';
    return `<details class="panel inline-original"><summary>展开本题所在原题组 · 全文翻译与原表答案</summary><h3>${esc(section.title)}</h3><div class="document-rows">${section.rows.map((r,i)=>`<article class="document-row"><span class="row-number">${i+1}</span><div><strong>${esc(r.en)}</strong><p>${esc(r.zh)}</p>${r.definition?`<small>原英文释义：${esc(r.definition)}</small>`:''}${r.answer?`<small>原表答案：${esc(r.answer)}</small>`:''}${r.warning?`<small class="source-warning">${esc(r.warning)}</small>`:''}</div></article>`).join('')}</div></details>`;
  }
  function empty(title,message){return `<div class="panel empty"><div class="empty-icon">✳</div><h2>${esc(title)}</h2><p>${esc(message)}</p><button class="button primary" data-view="memory">开始记忆</button></div>`;}
  function renderLibrary(){
    return `<div class="session-top"><div><h2 class="section-title">全部单词</h2><p class="section-subtitle">点击词条查看详细释义、构词线索与课件来源。</p></div></div>
      <div class="library-bar"><input id="library-search" class="search" type="search" placeholder="搜索英文、中文或解释" value="${esc(state.query)}" aria-label="搜索词条"></div>
      <div id="library-list"></div><div id="library-detail"></div>`;
  }
  function renderLibraryList(){
    const host=$('#library-list');if(!host)return;
    const q=state.query.trim().toLowerCase();
    const hits=scopeCards().filter(c=>!q||[c.term,c.meaning,c.explanation].some(x=>x.toLowerCase().includes(q)));
    host.innerHTML=`<p class="section-subtitle">找到 ${hits.length} 个词条 · 当前显示前 ${Math.min(hits.length,state.limit)} 个</p>`+
      (hits.length?`<div class="word-list">${hits.slice(0,state.limit).map(c=>`<button class="word-row" data-detail="${c.id}"><span><strong>${esc(c.term)}</strong><small>${esc(c.meaning)}</small></span><span class="pill ${getRecord(c.id).isWrong?'wrong':''}">${getRecord(c.id).isWrong?'错题':esc(chapterById.get(c.chapter)?.label.split(' · ')[0])}</span></button>`).join('')}</div>${hits.length>state.limit?'<div class="card-actions"><button class="button soft" data-action="more">显示更多</button></div>':''}`:empty('没有匹配的词','试试较短的英文词根或中文关键词。'));
    const detail=$('#library-detail');if(!detail)return;
    const selected=byId.get(state.detailId);
    detail.innerHTML=selected?`<div class="panel detail-panel"><h2>${esc(selected.term)}</h2>${answerHtml(selected)}</div>`:'';
  }
  function renderTranslations(){
    const q=state.query.trim().toLowerCase();
    const hits=scopeCards().filter(c=>!q||[c.term,c.meaning,c.explanation].some(x=>x.toLowerCase().includes(q)));
    return `<div class="session-top"><div><h2 class="section-title">全部翻译</h2><p class="section-subtitle">当前章节的英文词、中文翻译和选择理由一次展开，可下载中英对照表。</p></div><button class="tiny-button" data-action="export-translation">导出中英对照</button></div>
    <div class="library-bar"><input id="translation-search" class="search" type="search" placeholder="搜索所有翻译" value="${esc(state.query)}" aria-label="搜索翻译"></div>
    <div id="translation-list">${translationRows(hits)}</div>`;
  }
  function translationRows(hits){return `<p class="section-subtitle">${hits.length} 个词条 · 已全部显示</p><div class="translation-list">${hits.map(c=>`<details class="translation-row"><summary><strong>${esc(c.term)}</strong><span>${esc(c.meaning)}</span></summary><p>${esc(c.explanation)}</p><small>${esc(c.source)}${c.slideId?` · <a href="#" data-open-slide="${esc(c.slideId)}">看原页</a>`:''}</small></details>`).join('')}</div>`;}
  function renderDocuments(){
    const docs=DATA.documents||[];
    const chosen=docs.find(d=>d.id===state.documentId)||docs[0];
    if(!chosen)return empty('暂无 Word 文档','请检查词库数据。');
    const q=state.query.trim().toLowerCase();
    const sections=chosen.sections.map(s=>({...s,rows:s.rows.filter(r=>!q||Object.values(r).some(v=>String(v).toLowerCase().includes(q)))})).filter(s=>s.rows.length);
    return `<div class="session-top"><div><h2 class="section-title">Word 全文翻译</h2><p class="section-subtitle">三份汇编逐条呈现英文原文、中文对应内容和原表注释；发现原文笔误的条目另有标记。</p></div></div>
      <div class="document-tabs">${docs.map(d=>`<button data-document="${esc(d.id)}" class="tiny-button ${d.id===chosen.id?'selected':''}">${esc(d.title.replace('.docx',''))}</button>`).join('')}</div>
      <div class="library-bar"><input id="document-search" class="search" type="search" placeholder="搜索中英文原文" value="${esc(state.query)}" aria-label="搜索 Word 原文"></div>
      <div class="document-sections">${sections.map(s=>`<section class="panel document-section"><h3>${esc(s.title)}</h3><div class="document-rows">${s.rows.map((r,i)=>`<article class="document-row"><span class="row-number">${i+1}</span><div><strong>${esc(r.en)}</strong><p>${esc(r.zh)}</p>${r.definition?`<small>原英文定义：${esc(r.definition)}</small>`:''}${r.answer?`<small>原表答案：${esc(r.answer)}</small>`:''}${r.warning?`<small class="source-warning">原文核对：${esc(r.warning)}</small>`:''}</div></article>`).join('')}</div></section>`).join('')||'<p class="section-subtitle">没有匹配的内容。</p>'}</div>`;
  }
  function visibleSlides(){const q=state.slideQuery.trim().toLowerCase();return DATA.slides.filter(s=>(state.chapter==='all'||s.chapter===state.chapter)&&(!q||s.text.toLowerCase().includes(q)||chapterById.get(s.chapter).label.toLowerCase().includes(q)));}
  function renderSources(){
    const slides=visibleSlides();
    if(!slides.some(s=>s.id===state.slideId))state.slideId=slides[0]?.id||null;
    return `<div class="session-top"><div><h2 class="section-title">课件原页</h2><p class="section-subtitle">九份 PPT 的 129 页原图与可搜索文字，词义不确定时可直接回查。</p></div></div>
      <div class="library-bar"><input id="slide-search" class="search" type="search" placeholder="搜索课件文字" value="${esc(state.slideQuery)}" aria-label="搜索课件原文"></div><div class="slide-grid"><div id="slide-list" class="panel slide-list"></div><div id="slide-view" class="panel slide-view"></div></div>`;
  }
  function renderSlideParts(){
    const list=$('#slide-list'),view=$('#slide-view');if(!list||!view)return;
    const slides=visibleSlides();
    if(!slides.some(s=>s.id===state.slideId))state.slideId=slides[0]?.id||null;
    list.innerHTML=slides.length?slides.map(s=>`<button data-slide="${s.id}" class="${state.slideId===s.id?'active':''}">${esc(chapterById.get(s.chapter).label)} · 第 ${s.page} 页</button>`).join(''):'<p class="section-subtitle">没有匹配的课件页。</p>';
    const s=slides.find(x=>x.id===state.slideId);
    view.innerHTML=s?`<h3>${esc(chapterById.get(s.chapter).label)} · PDF 第 ${s.page} 页</h3><img src="${esc(s.image)}" alt="${esc(chapterById.get(s.chapter).label)} 第 ${s.page} 页课件原图" loading="lazy"><pre>${esc(s.text||'此页无可提取文字，请查看上方原图。')}</pre>`:'<p>请选择课件页。</p>';
  }
  function render(){
    updateStats();
    document.querySelectorAll('.nav-button').forEach(b=>b.classList.toggle('active',b.dataset.view===state.view));
    $('#direction-control').style.display=['quiz','wrong'].includes(state.view)?'block':'none';
    const host=$('#content');
    host.innerHTML=state.view==='memory'?renderMemory():['quiz','wrong'].includes(state.view)?renderQuiz():state.view==='library'?renderLibrary():state.view==='translate'?renderTranslations():state.view==='documents'?renderDocuments():renderSources();
    if(state.view==='library')renderLibraryList();
    if(state.view==='sources')renderSlideParts();
  }
  function switchView(view){
    state.view=view;state.query='';state.slideQuery='';state.detailId=null;state.limit=100;
    if(['memory','quiz','wrong'].includes(view))newDeck();
    render();top();$('.sidebar').classList.remove('open');
  }
  function next(){
    state.index++;state.revealed=false;state.selected=null;
    if(state.index>=state.deck.length){
      if(state.view==='wrong')newDeck();
      else {newDeck();toast('这一轮已经完成，已重新排列题目。');}
    }
    setupOptions();render();top();
  }
  function choose(index){
    if(state.selected!==null||!current())return;
    state.selected=index;
    const c=current();const answer=answerValue(c,state.optionDirection);
    const correct=state.options[index]===answer;
    updateRecord(c.id,correct);render();
    if(!correct)toast('已加入错题回看。');
  }
  function download(name,content,type){const blob=new Blob([content],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  function exportTranslations(){
    const q=state.query.trim().toLowerCase();
    const cards=scopeCards().filter(c=>!q||[c.term,c.meaning,c.explanation].some(x=>x.toLowerCase().includes(q)));
    const csv=s=>`"${String(s??'').replace(/"/g,'""')}"`;
    const rows=[['章节','英文','中文','解释','来源'],...cards.map(c=>[chapterById.get(c.chapter).label,c.term,c.meaning,c.explanation,c.source])];
    download('医学英语中英对照词表.csv','\ufeff'+rows.map(r=>r.map(csv).join(',')).join('\r\n'),'text/csv;charset=utf-8');
    toast(`已导出 ${cards.length} 个词条。`);
  }
  function init(){
    const select=$('#chapter-select');
    select.innerHTML='<option value="all">全部章节</option><optgroup label="PPT 课件">'+DATA.chapters.filter(c=>c.id.startsWith('ch')).map(c=>`<option value="${c.id}">${esc(c.label)}（${c.cards} 题）</option>`).join('')+'</optgroup><optgroup label="中医指定单元">'+DATA.chapters.filter(c=>c.id.startsWith('u')).map(c=>`<option value="${c.id}">${esc(c.label)}（${c.cards} 题）</option>`).join('')+'</optgroup><optgroup label="新加入的 Word 文档">'+DATA.chapters.filter(c=>c.id.startsWith('w_')).map(c=>`<option value="${c.id}">${esc(c.label)}（${c.cards} 题）</option>`).join('')+'</optgroup>';
    select.addEventListener('change',e=>{state.chapter=e.target.value;state.detailId=null;state.limit=100;if(['memory','quiz','wrong'].includes(state.view))newDeck();render();top();});
    $('#direction-select').addEventListener('change',e=>{state.direction=e.target.value;state.selected=null;setupOptions();render();top();});
    $('#mobile-nav').addEventListener('click',()=>$('.sidebar').classList.toggle('open'));
    $('#export-progress').addEventListener('click',()=>{download('医学英语学习记录.json',JSON.stringify({exportedAt:new Date().toISOString(),progress},null,2),'application/json');toast('学习记录已导出。');});
    $('#reset-progress').addEventListener('click',()=>{if(confirm('清除当前浏览器的全部记忆和错题记录？')){progress={};saveProgress();newDeck();render();toast('本机学习记录已清除。');}});
    document.body.addEventListener('click',e=>{
      const nav=e.target.closest('[data-view]');if(nav){switchView(nav.dataset.view);return;}
      const doc=e.target.closest('[data-document]');if(doc){state.documentId=doc.dataset.document;state.query='';render();top();return;}
      const source=e.target.closest('[data-open-slide]');if(source){e.preventDefault();const slide=DATA.slides.find(s=>s.id===source.dataset.openSlide);if(slide){state.chapter=slide.chapter;$('#chapter-select').value=slide.chapter;state.slideId=slide.id;switchView('sources');}return;}
      const option=e.target.closest('[data-option]');if(option){choose(Number(option.dataset.option));return;}
      const detail=e.target.closest('[data-detail]');if(detail){state.detailId=detail.dataset.detail;renderLibraryList();$('#library-detail')?.scrollIntoView({behavior:'smooth',block:'center'});return;}
      const slide=e.target.closest('[data-slide]');if(slide){state.slideId=slide.dataset.slide;renderSlideParts();return;}
      const action=e.target.closest('[data-action]')?.dataset.action;
      if(action==='reveal'){state.revealed=true;render();}
      if(action==='remember'){updateRecord(current().id,true);next();}
      if(action==='forget'){updateRecord(current().id,false);next();}
      if(action==='next'||action==='skip')next();
      if(action==='restart'){newDeck();render();top();}
      if(action==='more'){state.limit+=100;renderLibraryList();}
      if(action==='export-translation')exportTranslations();
    });
    document.body.addEventListener('input',e=>{
      if(e.target.id==='library-search'){state.query=e.target.value;state.limit=100;renderLibraryList();}
      if(e.target.id==='translation-search'){state.query=e.target.value;const q=state.query.trim().toLowerCase();$('#translation-list').innerHTML=translationRows(scopeCards().filter(c=>!q||[c.term,c.meaning,c.explanation].some(x=>x.toLowerCase().includes(q))));}
      if(e.target.id==='document-search'){state.query=e.target.value;const pos=e.target.selectionStart;render();const box=$('#document-search');box.focus();box.setSelectionRange(pos,pos);}
      if(e.target.id==='slide-search'){state.slideQuery=e.target.value;renderSlideParts();}
    });
    document.addEventListener('keydown',e=>{
      if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName))return;
      if(state.view==='memory'&&e.code==='Space'&&!state.revealed){e.preventDefault();state.revealed=true;render();}
      if(['quiz','wrong'].includes(state.view)){
        if(state.selected===null&&/^[1-4]$/.test(e.key)){choose(Number(e.key)-1);}
        else if(state.selected!==null&&e.key==='Enter'){next();}
      }
    });
    newDeck();render();
  }
  init();
})();
