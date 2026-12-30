import {DIMENSIONS, DEFAULT_WEIGHTS, LABELS, terms, connections, validatePack} from './engine.js';

const KEY = 'dreamweb-alpha-v1';
const $ = selector => document.querySelector(selector);
const escapeHTML = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = value => { try {const u = new URL(value); return ['http:','https:'].includes(u.protocol) ? u.href : null;} catch {return null;} };
const initial = {dreams:[],packs:[],activePack:'hellenic',weights:{...DEFAULT_WEIGHTS}};
function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (!stored || typeof stored !== 'object') return structuredClone(initial);
    return {dreams:Array.isArray(stored.dreams) ? stored.dreams.filter(d => d && typeof d.id === 'string').slice(0,2000) : [],
      packs:Array.isArray(stored.packs) ? stored.packs.map(p => {try{return validatePack(p)}catch{return null}}).filter(Boolean).slice(0,20) : [],
      activePack:typeof stored.activePack === 'string' ? stored.activePack : 'hellenic',
      weights:Object.fromEntries(DIMENSIONS.map(d => [d,Number.isFinite(Number(stored.weights?.[d])) ? Math.min(100,Math.max(0,Number(stored.weights[d]))) : DEFAULT_WEIGHTS[d]]))};
  } catch {return structuredClone(initial);}
}
let state = loadState();
let selectedConnection = null;
let toastTimer;
function toast(message) { const el=$('#toast'); el.textContent=message; el.classList.add('visible'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('visible'),3500); }
function save() { try {localStorage.setItem(KEY,JSON.stringify(state));return true;} catch {toast('Browser storage is unavailable or full. Export your journal.');return false;} }
function activePack() {return state.packs.find(p=>p.id===state.activePack) || state.packs[0] || null;}
function tagsMarkup(values) {return terms(values).slice(0,8).map(t=>'<span class="tag">'+escapeHTML(t)+'</span>').join('');}
function resetForm() {$('#dream-form').reset();$('#dream-id').value='';$('#dream-date').value=new Date().toLocaleDateString('en-CA');$('#save-dream').innerHTML='Save dream <span>↗</span>';}
function switchTab(name) {
  document.querySelectorAll('.tab').forEach(button=>{const on=button.dataset.tab===name;button.classList.toggle('active',on);button.setAttribute('aria-selected',String(on));});
  document.querySelectorAll('.screen').forEach(screen=>{const on=screen.id==='tab-'+name;screen.classList.toggle('active',on);screen.hidden=!on;});
  if (name==='web') renderWeb();
  if (name==='library') renderLibrary();
}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));

function renderJournal() {
  $('#dream-count').textContent=state.dreams.length+' ENTRIES';
  const host=$('#dream-list');
  host.replaceChildren();
  if (!state.dreams.length) {host.innerHTML='<div class="empty">Your personal mythology begins with a single recollection.</div>';return;}
  state.dreams.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).forEach(d=>{
    const div=document.createElement('article');div.className='entry';
    div.innerHTML='<div class="entry-top"><div><h3>'+escapeHTML(d.title)+'</h3><time>'+escapeHTML(d.date)+'</time></div><div class="entry-buttons"><button class="icon-btn edit" type="button">Edit</button><button class="icon-btn remove" type="button">Delete</button></div></div><p>'+escapeHTML(d.body)+'</p><div class="tags">'+tagsMarkup([...DIMENSIONS.flatMap(k=>terms(d[k]))])+'</div>';
    div.querySelector('.edit').addEventListener('click',()=>{
      $('#dream-id').value=d.id;
      ['title','date','body'].forEach(k=>$('#dream-'+k).value=d[k]||'');
      DIMENSIONS.forEach(k=>$('#dream-'+k).value=terms(d[k]).join(', '));
      $('#save-dream').textContent='Update dream ↗';switchTab('journal');$('#dream-title').focus();window.scrollTo({top:0,behavior:'smooth'});
    });
    div.querySelector('.remove').addEventListener('click',()=>{
      if (!confirm('Delete this dream from your local archive? This cannot be undone.'))return;
      state.dreams=state.dreams.filter(x=>x.id!==d.id);save();renderAll();toast('Entry deleted.');
    });
    host.append(div);
  });
}
$('#dream-form').addEventListener('submit', event=>{
  event.preventDefault();
  const id=$('#dream-id').value || (crypto.randomUUID?.() || 'dream-'+Date.now());
  const dream={id,title:$('#dream-title').value.trim(),date:$('#dream-date').value,body:$('#dream-body').value.trim()};
  DIMENSIONS.forEach(k=>dream[k]=terms($('#dream-'+k).value));
  if(!dream.title||!dream.body||!dream.date) return toast('Please add a title, date and dream.');
  const ix=state.dreams.findIndex(d=>d.id===id);
  if(ix>=0)state.dreams[ix]=dream;else state.dreams.push(dream);
  save();resetForm();renderAll();toast(ix>=0?'Dream updated.':'Dream added to your private archive.');
});
$('#reset-dream').addEventListener('click',resetForm);
function download(filename,data) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('#export-dreams').addEventListener('click',()=>download('dreamweb-journal.json',{format:'dreamweb-journal',version:1,exported:new Date().toISOString(),dreams:state.dreams}));
async function readJson(file) {if(!file||file.size>3_000_000)throw Error('JSON file must be under 3 MB.');return JSON.parse(await file.text());}
$('#import-dreams').addEventListener('change',async event=>{
  try{
    const data=await readJson(event.target.files[0]);
    if(!Array.isArray(data.dreams)||data.dreams.length>2000)throw Error('Invalid DreamWeb journal.');
    const validated=data.dreams.map((d,i)=>{
      if(!d||typeof d.title!=='string'||typeof d.body!=='string'||typeof d.date!=='string')throw Error('Invalid dream at '+i);
      const item={id:typeof d.id==='string'&&d.id.length<120?d.id:(crypto.randomUUID?.()||'import-'+i+'-'+Date.now()),title:d.title.slice(0,120),date:d.date.slice(0,10),body:d.body.slice(0,12000)};
      DIMENSIONS.forEach(k=>item[k]=terms(d[k]));return item;
    });
    if(!confirm('Import '+validated.length+' dreams? Entries with matching IDs will be replaced.'))return;
    const merged=new Map(state.dreams.map(d=>[d.id,d]));validated.forEach(d=>merged.set(d.id,d));state.dreams=[...merged.values()].slice(-2000);
    save();renderAll();toast('Journal imported.');
  }catch(e){toast('Import failed: '+e.message);}finally{event.target.value='';}
});
function renderPacks() {
  const host=$('#pack-list');host.replaceChildren();
  if(!state.packs.length)host.innerHTML='<div class="empty">No packs loaded yet. Import a JSON pack.</div>';
  state.packs.forEach(p=>{
    const item=document.createElement('div');item.className='pack-card';
    item.innerHTML='<div class="pack-card-top"><div><h3>'+escapeHTML(p.name)+'</h3><p>'+escapeHTML(p.description)+'</p></div><button class="button '+(p.id===state.activePack?'primary':'secondary')+'" type="button">'+(p.id===state.activePack?'Active':'Activate')+'</button></div><div class="pack-meta">'+p.entries.length+' STORIES · VERSION '+escapeHTML(p.version)+'</div>';
    item.querySelector('button').addEventListener('click',()=>{state.activePack=p.id;selectedConnection=null;save();renderAll();toast('Activated '+p.name);});
    host.append(item);
  });
  const sliders=$('#weight-controls');sliders.replaceChildren();
  DIMENSIONS.forEach(k=>{
    const row=document.createElement('div');row.className='weight-row';
    const top=document.createElement('div');
    const name=document.createElement('span');name.textContent=LABELS[k];const output=document.createElement('output');output.textContent=state.weights[k];top.append(name,output);
    const input=document.createElement('input');input.type='range';input.min='0';input.max='100';input.step='5';input.value=state.weights[k];input.setAttribute('aria-label',LABELS[k]);
    input.addEventListener('input',()=>{state.weights[k]=Number(input.value);output.textContent=input.value;save();renderWeb();});
    row.append(top,input);sliders.append(row);
  });
}
$('#reset-weights').addEventListener('click',()=>{state.weights={...DEFAULT_WEIGHTS};save();renderAll();toast('Default weights restored.');});
$('#import-pack').addEventListener('change',async event=>{
  try{
    const input=await readJson(event.target.files[0]);const pack=validatePack(input);
    const existing=state.packs.findIndex(p=>p.id===pack.id);
    if(existing>=0){if(!confirm('Replace the installed '+pack.name+' pack?'))return;state.packs[existing]=pack;}
    else {if(state.packs.length>=20)throw Error('Maximum of 20 packs.');state.packs.push(pack);}
    state.activePack=pack.id;save();renderAll();toast('Pack imported: '+pack.name);
  }catch(e){toast('Pack import failed: '+e.message);}finally{event.target.value='';}
});
function renderLibrary(){
  const pack=activePack();const q=$('#library-search').value.trim().toLowerCase();const host=$('#library-list');host.replaceChildren();
  if(!pack){host.innerHTML='<div class="empty">Import a pack to begin exploring cultural texts.</div>';return;}
  const entries=pack.entries.filter(e=>[e.title,e.summary,e.reading,e.sourceTitle,...DIMENSIONS.flatMap(k=>e[k])].join(' ').toLowerCase().includes(q));
  if(!entries.length){host.innerHTML='<div class="empty">No matching entries.</div>';return;}
  entries.forEach(e=>{
    const item=document.createElement('article');item.className='library-item';
    item.innerHTML='<div class="eyebrow">'+escapeHTML(pack.name)+'</div><h3>'+escapeHTML(e.title)+'</h3><p>'+escapeHTML(e.summary)+'</p><p class="reading">'+escapeHTML(e.reading)+'</p><div class="tags">'+tagsMarkup(DIMENSIONS.flatMap(k=>e[k]))+'</div>';
    const source=document.createElement('div');source.className='source';const u=safeUrl(e.sourceUrl);
    if(u){const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.textContent=e.sourceTitle||'Read source ↗';source.append(a);}
    else source.textContent=e.sourceTitle||'Curated entry';item.append(source);host.append(item);
  });
}
$('#library-search').addEventListener('input',renderLibrary);

function renderWeb(){
  const host=$('#graph-area'),list=$('#connection-list');host.replaceChildren();list.replaceChildren();
  const pack=activePack();
  const matches=connections(state.dreams,pack,state.weights);
  $('#graph-stats').textContent=matches.length+' CONNECTIONS';
  if(!state.dreams.length){host.innerHTML='<div class="empty">Journal a dream, then return to see your web.</div>';list.innerHTML='<div class="empty">Connections appear as you annotate dreams.</div>';return;}
  if(!pack){host.innerHTML='<div class="empty">Import an interpretive pack.</div>';return;}
  if(!matches.length){list.innerHTML='<div class="empty">No matching annotations yet. Try terms shared with the active pack.</div>';}
  const top=matches.slice(0,30);
  top.forEach((c,i)=>{
    const button=document.createElement('button');button.type='button';button.className='connection';
    const score=document.createElement('span');score.className='score';score.textContent=(c.score*100).toFixed(1)+'%';
    const title=document.createElement('strong');title.textContent=c.entryTitle;
    const small=document.createElement('small');small.textContent='From “'+c.dreamTitle+'”';
    button.append(score,title,small);
    button.addEventListener('click',()=>{selectedConnection=c.dreamId+'|'+c.entryId;renderWeb();});
    if(selectedConnection===c.dreamId+'|'+c.entryId){button.classList.add('active');const detail=document.createElement('div');detail.className='connection-detail';detail.append(document.createTextNode(c.entry.summary+' '));
      const strong=document.createElement('strong');strong.textContent='Interpretive lens: ';detail.append(strong,document.createTextNode(c.entry.reading));
      DIMENSIONS.forEach(k=>{const match=c.dimensions[k];const line=document.createElement('div');line.textContent=LABELS[k]+': '+(match.score*100).toFixed(0)+'%'+(match.common.length?' · '+match.common.join(', '):'');detail.append(line);});
      const u=safeUrl(c.entry.sourceUrl);if(u){const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Explore primary source ↗';detail.append(a);}
      button.append(detail);
    }list.append(button);
  });
  const ns='http://www.w3.org/2000/svg';const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 680 440');svg.setAttribute('role','img');svg.setAttribute('aria-label','Dreams in violet, stories in gold; connections based on matching annotations');
  const dreamNodes=state.dreams.slice(0,16),storyIds=[...new Set(matches.slice(0,65).map(c=>c.entryId))].slice(0,16);
  const nodes=[...dreamNodes.map((d,i)=>({id:d.id,type:'dream',label:d.title,x:170+120*Math.cos(i*2.399),y:220+165*Math.sin(i*2.399)})),...storyIds.map((id,i)=>{const e=pack.entries.find(p=>p.id===id);return {id,type:'story',label:e.title,x:485+125*Math.cos(i*2.399),y:220+165*Math.sin(i*2.399)};})];
  const nodeMap=new Map(nodes.map(n=>[n.type+'|'+n.id,n]));
  matches.slice(0,80).forEach(c=>{const a=nodeMap.get('dream|'+c.dreamId),b=nodeMap.get('story|'+c.entryId);if(!a||!b)return;const line=document.createElementNS(ns,'line');line.setAttribute('x1',a.x);line.setAttribute('y1',a.y);line.setAttribute('x2',b.x);line.setAttribute('y2',b.y);line.setAttribute('stroke','#b59a7c');line.setAttribute('stroke-opacity',String(Math.min(.75,.16+c.score)));line.setAttribute('stroke-width',String(.5+4*c.score));svg.append(line);});
  nodes.forEach(n=>{
    const g=document.createElementNS(ns,'g');g.classList.add('graph-node');g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-label',n.label);
    const circle=document.createElementNS(ns,'circle');circle.setAttribute('cx',n.x);circle.setAttribute('cy',n.y);circle.setAttribute('r',n.type==='dream'?12:9);circle.setAttribute('fill',n.type==='dream'?'#a99bcf':'#cca96d');circle.setAttribute('fill-opacity','.8');
    const label=document.createElementNS(ns,'text');label.setAttribute('x',n.x);label.setAttribute('y',n.y+25);label.setAttribute('text-anchor','middle');label.setAttribute('class','graph-text'+(n.type==='story'?' story':''));label.textContent=n.label.length>22?n.label.slice(0,20)+'…':n.label;
    const select=()=>{const found=matches.find(c=>n.type==='dream'?c.dreamId===n.id:c.entryId===n.id);if(found){selectedConnection=found.dreamId+'|'+found.entryId;renderWeb();}};
    g.addEventListener('click',select);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});g.append(circle,label);svg.append(g);
  });host.append(svg);
}
function renderAll(){renderJournal();renderPacks();renderLibrary();renderWeb();}
async function bootstrap(){
  resetForm();
  try {
    const response=await fetch('./packs/hellenic.json');
    if(!response.ok)throw Error('HTTP '+response.status);
    const builtIn=validatePack(await response.json());
    if(!state.packs.some(p=>p.id===builtIn.id)) {state.packs.unshift(builtIn);save();}
  }catch(e){toast('Could not load built-in pack: '+e.message);}
  renderAll();
}
bootstrap();