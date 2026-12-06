'use strict';
const $ = id => document.getElementById(id);
const KEY='pagekin-android-preview-v1';
const steps=[['premise','故事前提'],['character_dynamics','人物图谱'],['world_building','世界观'],['synopsis','情节大纲']];
const fields=['title','genre','topic','count','words','guidance',...steps.map(s=>s[0])];
const chapterFields=['chapterTitle','blueprint','draft','review','notes'];
const newChapter=()=>({chapterTitle:'',blueprint:'',draft:'',review:'',notes:''});
const newProject=()=>({title:'未命名小说',genre:'',topic:'',count:'20',words:'2000',guidance:'',premise:'',character_dynamics:'',world_building:'',synopsis:'',chapters:[newChapter()]});
let state; let projectIndex=0, chapterIndex=0, pending=null, candidate=null;
function status(message){$('status').textContent=message;}
try { state=JSON.parse(localStorage.getItem(KEY)||'null'); if(!state || !Array.isArray(state.projects) || !state.projects.length) state={base:'',model:'',projects:[newProject()]}; }
catch(e){state={base:'',model:'',projects:[newProject()]};status('读取本地存档失败；请勿覆盖重要数据。'); $('workspace').disabled=true; throw e;}
const p=()=>state.projects[projectIndex];
const c=()=>p().chapters[chapterIndex];
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));return true;}catch(e){status('本地保存失败：存储空间不足或不可用。请立即导出。');return false;}}
for(const [key,name] of steps){const label=document.createElement('label');label.textContent=name;const ta=document.createElement('textarea');ta.id=key;ta.rows=5;label.append(ta);const b=document.createElement('button');b.textContent='AI 生成'+name;b.dataset.generate=key;b.dataset.target=key;$('planning').append(label,b);}
function options(select,items,index){select.replaceChildren(...items.map((name,i)=>{const opt=document.createElement('option');opt.value=String(i);opt.textContent=name;return opt;}));select.value=String(index);}
function render(){options($('projects'),state.projects.map(x=>x.title||'未命名小说'),projectIndex);options($('chapters'),p().chapters.map((x,i)=>'第'+(i+1)+'章 '+x.chapterTitle),chapterIndex);for(const f of fields)$(f).value=p()[f]??'';for(const f of chapterFields)$(f).value=c()[f]??'';}
$('base').value=state.base;$('model').value=state.model;
for(const f of ['base','model'])$(f).addEventListener('input',()=>{state[f]=$(f).value;save();});
for(const f of fields)$(f).addEventListener('input',()=>{p()[f]=$(f).value;save();if(f==='title')options($('projects'),state.projects.map(x=>x.title||'未命名小说'),projectIndex);});
for(const f of chapterFields)$(f).addEventListener('input',()=>{c()[f]=$(f).value;save();if(f==='chapterTitle')options($('chapters'),p().chapters.map((x,i)=>'第'+(i+1)+'章 '+x.chapterTitle),chapterIndex);});
$('projects').onchange=()=>{projectIndex=Number($('projects').value);chapterIndex=0;render();};
$('chapters').onchange=()=>{chapterIndex=Number($('chapters').value);render();};
$('new').onclick=()=>{state.projects.push(newProject());projectIndex=state.projects.length-1;chapterIndex=0;save();render();};
$('addChapter').onclick=()=>{p().chapters.push(newChapter());chapterIndex=p().chapters.length-1;save();render();};
function values(){const a=p(), b=c(), i=chapterIndex, before=a.chapters.slice(0,i), after=a.chapters.slice(i+1);const architecture=steps.map(([key,name])=>name+'：\n'+a[key]).join('\n\n');const summaries=before.map((x,j)=>'第'+(j+1)+'章 '+x.chapterTitle+'\n'+(x.notes||x.blueprint)).join('\n').slice(-18000);return {...a,number_of_chapters:a.count,word_number:a.words,global_guidance:a.guidance,writing_style:a.guidance,novel_config:JSON.stringify({genre:a.genre,topic:a.topic,count:a.count,words:a.words,guidance:a.guidance}),architecture,novel_architecture:architecture,chapter_info:JSON.stringify({chapter:i+1,title:b.chapterTitle,blueprint:b.blueprint}),chapter_list:before.map((x,j)=>'第'+(j+1)+'章 '+x.blueprint).join('\n').slice(-16000),n:String(i+1),m:String(i+1),future_blueprints:after.map(x=>x.blueprint).join('\n').slice(0,10000),global_summary:summaries,character_states:a.character_dynamics,short_summary:before.slice(-3).map(x=>x.notes||x.blueprint).join('\n').slice(-10000),previous_ending:(before.at(-1)?.draft||'').slice(-800),draft_content:b.draft,chapter_content:b.draft,chapter_number:String(i+1),chapter_title:b.chapterTitle,narrative_pov:'遵循作者设定',plot_structure_guide:'依据故事前提安排因果和节奏'};}
function generate(key,target){if(pending||candidate)return;const base=$('base').value.trim(),model=$('model').value.trim();if(!/^https:\/\//i.test(base)||!model){status('请先填写 HTTPS Base URL 和模型名称。');return;}if(!window.PagekinAndroid){status('安卓原生网络接口未就绪。');return;}let messages;try{messages=key==='test'?[{role:'user',content:'请回复 OK'}]:PagekinPrompts.makePrompt(key==='draft'?(chapterIndex===0?'first_chapter_draft':'next_chapter_draft'):key,values());}catch(e){status('提示词加载失败：'+e.message);return;}pending={id:Date.now().toString(36),target};$('workspace').disabled=true;status('正在请求模型，请保持应用开启…');window.PagekinAndroid.generate(pending.id,base,$('key').value,JSON.stringify({model,messages,stream:false}));}
window.pagekinResult=(id,ok,value)=>{if(id==='share'){status(value);return;}if(!pending||id!==pending.id)return;const target=pending.target;pending=null;if(!ok||target==='test'){$('workspace').disabled=false;status(ok?'模型连接成功：'+value:value);return;}candidate={target};$('candidate').value=value;$('result').hidden=false;$('result').scrollIntoView();status('生成完成，请检查结果再采用。');};
document.querySelectorAll('[data-generate]').forEach(b=>b.onclick=()=>generate(b.dataset.generate,b.dataset.target));
$('test').onclick=()=>generate('test','test');
function closeCandidate(){candidate=null;$('candidate').value='';$('result').hidden=true;$('workspace').disabled=false;}
$('accept').onclick=()=>{if(!candidate)return;const target=candidate.target, record=fields.includes(target)?p():c();const old=record[target];record[target]=$('candidate').value;if(!save()){record[target]=old;return;}closeCandidate();render();status('已保存到本地。');};
$('discard').onclick=()=>{closeCandidate();status('已放弃，原文未改变。');};
$('export').onclick=()=>{const text=p().title+'\n\n'+p().chapters.map((x,i)=>'第'+(i+1)+'章 '+x.chapterTitle+'\n\n'+x.draft).join('\n\n');if(window.PagekinAndroid)window.PagekinAndroid.share(text);};
render();
