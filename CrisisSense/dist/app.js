import {icon} from './icons.js';
import {analyze, assign, findMatches, levels, linkReports, types} from './triage.js';
import {areas, channels, createState, report, symbols, teams} from './scenario.js';
import {mapBase,mapMarkup,createScene,rotate} from './map.js';
import {period,advance,remaining,englishText} from './live.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format = (time,options) => new Date(time).toLocaleString('en-IN',{...options,timeZone:'Asia/Kolkata'});
const clock = time => format(time,{hour:'2-digit',minute:'2-digit',hour12:false});
const ago = time => {
  const delta = Math.max(0, Math.floor((Date.now()-time)/60000));
  return delta<1?'Just now':delta<60?delta+' min ago':delta<1440?Math.floor(delta/60)+' hr ago':Math.floor(delta/1440)+' d ago';
};
// Keep the old multilingual exercise intact in its separate session key.
const key='crisis-sense-drill-3d-en';
let state;
try { state=JSON.parse(sessionStorage.getItem(key)); } catch { /* Memory-only mode. */ }
state ||= createState();
const active = () => state.incidents.filter(i => i.status!=='Resolved');
const matches = () => findMatches(state.incidents,state.dismissed);
const get = id => state.incidents.find(i=>i.id===Number(id));
const pages = {overview:['Overview','LayoutDashboard'], teams:['Response teams','Users'], log:['Activity log','History']};
let page='overview', filter='All', query='', order='Priority', statusFilter='All open cases';
let timer, drag=null, expanded=false, scene=null;
const startView={zoom:1,yaw:.32,tilt:.72,panX:0,panY:0};
const view={...startView,paused:state.paused??matchMedia('(prefers-reduced-motion: reduce)').matches};
let countdown=state.countdown||period;
let panMode=false;
const modal=$('#dialog');
// Only predefined fragments and escaped user text may enter HTML templates.
const button=(action,name,label,cls='plain',extra='')=>`<button type="button" class="${cls}" data-action="${action}" ${extra}>${name?icon(name):''}${label}</button>`;
const tool=(action,name,label,cls='tool')=>button(action,name,'',cls,`title="${label}" aria-label="${label}"`);
const badge=i=>`<span class="badge ${i.priority}">${i.priority}</span>`;
const glyph=i=>`<span class="glyph ${i.priority}">${icon(symbols[i.type],22)}</span>`;
const options=(list,value)=>list.map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('');
function notify(text) {
  clearTimeout(timer);
  $('#toast').textContent=text;
  timer=setTimeout(()=>$('#toast').textContent='',4000);
}
function persist() {
  state.countdown=countdown;state.paused=view.paused;
  try { sessionStorage.setItem(key,JSON.stringify(state)); return true; } catch { return false; }
}
function update(message,id) {
  state.log.unshift({id,message,time:Date.now()});
  const saved=persist();
  modal.close();
  render();
  const nextFocus = document.querySelector('button[data-case="'+id+'"]') || $('#main');
  nextFocus.focus({preventScroll:true});
  notify(message+(saved?'':' · Changes last until refresh'));
}
function show(title,html,wide=false) {
  modal.className=wide?'wide':'';
  modal.innerHTML=`<div class="dialogHead"><h2 id="dialogTitle">${esc(title)}</h2>${tool('close','X','Close')}</div><div class="dialogBody">${html}</div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop=0;
  modal.querySelector('input,textarea,select')?.focus();
}
function row(i) {
  return `<button class="caseRow" data-case="${i.id}">${glyph(i)}
    <span class="rowCopy"><strong>${esc(i.title)}</strong>
    <span class="meta">${icon('MapPin',14)}${esc(i.area)}<b>·</b><time data-time="${i.time}">${ago(i.time)}</time></span></span>
    <span class="rowEnd">${badge(i)}<span class="state ${i.status.replace(' ','')}">${i.status}</span></span></button>`;
}
function filtered() {
  return state.incidents.filter(i=>
    (statusFilter==='All open cases'?i.status!=='Resolved':i.status===statusFilter) &&
    (filter==='All'||filter===i.priority) &&
    [i.title,i.area,i.team,i.type,i.id,...i.sources.flatMap(s=>[s.id,s.text,s.channel])].join(' ').toLowerCase().includes(query.toLowerCase().trim())
  ).sort((a,b)=>(order==='Priority'?levels.indexOf(a.priority)-levels.indexOf(b.priority):0) ||
    (order==='Oldest first'?a.time-b.time:b.time-a.time));
}
function summaries() {
  const open=active(), resolved=state.incidents.length-open.length;
  const data=[
    ['Radio','Active incidents',open.length,'teal',open,'All'],
    ['TriangleAlert','Critical',open.filter(i=>i.priority==='Critical').length,'red',open.filter(i=>i.priority==='Critical'),'Critical'],
    ['Users','Teams deployed',open.filter(i=>i.team).length,'blue',open.filter(i=>i.team),'Teams'],
    ['CircleCheck','Resolved',resolved,'green',state.incidents.filter(i=>i.status==='Resolved'),'Resolved']
  ];
  return '<section class="stats" aria-label="Simulation summary">'+data.map(([ico,name,num,color,items,action])=>{
    const bins=Array(12).fill(0);
    for (const i of items) bins[Math.min(11,Math.max(0,11-Math.floor((Date.now()-i.time)/360000))) ]++;
    const chart=bins.map((n,j)=>`<rect x="${j*8}" y="${34-n*29/Math.max(...bins,1)}" width="5" height="${4+n*29/Math.max(...bins,1)}" rx="2.5" opacity="${n?'.78':'.2'}"/>`).join('');
    return `<button class="card metric ${color}" data-metric="${action}">
      <span class="statIcon">${icon(ico,23)}</span>
      <span class="statText"><span>${name}</span><strong>${num}${action==='Teams'?'<small> / '+teams.length+'</small>':''}</strong></span>
      <svg class="hist" viewBox="0 0 94 40" aria-hidden="true"><title>Cases grouped by report age, newest on the right</title>${chart}</svg></button>`;
  }).join('')+'</section>';
}
function queue() {
  const filters=['All',...levels.filter(p=>p!=='Review'||state.incidents.some(i=>i.priority===p))];
  return `<section class="card queue"><div class="panelHead"><h2>Incident queue <span id="total"></span></h2>
    <div class="inline">${tool('search','Search','Search incidents')}${tool('filter','SlidersHorizontal','Sort and filter incidents',(statusFilter!=='All open cases'||order!=='Priority')?'tool active':'tool')}</div></div>
    <div id="searchBox" ${query?'':'hidden'}><label class="search">${icon('Search')}<input id="query" type="search" maxlength="100" aria-label="Search incidents" placeholder="Search title, area, report or ID" value="${esc(query)}">${tool('clear','X','Close search')}</label></div>
    <div class="filters">${filters.map(p=>`<button data-filter="${p}" aria-pressed="${filter===p}">${p==='All'?'All':p}</button>`).join('')}</div>
    <div id="cases"></div></section>`;
}
function mapPanel() {
  return `<section class="card mapPanel"><div class="panelHead"><h2>${icon('Box',21)} Incident map</h2>
    <div class="inline"><div class="modes">${button('orbit','Rotate3d','Orbit','mode')}${button('pan','Move','Pan','mode')}</div>
    ${tool('expand','Maximize2','Expand map')}</div></div>
    <div class="map" id="map" tabindex="0" aria-label="3D simulation. Drag or use arrow keys to rotate. Switch to Pan to move the view. Use plus and minus to zoom.">
    <div id="drawing">${mapBase}</div>
    <div class="location3d">${icon('MapPin',15)} Haldia, WB</div>
    <div class="zoom">${tool('in','Plus','Zoom in')}${tool('out','Minus','Zoom out')}${tool('center','LocateFixed','Reset map')}</div>
    <div class="legend">${levels.filter(p=>p!=='Review'||state.incidents.some(i=>i.priority===p)).map(p=>`<span class="${p}">${p}</span>`).join('')}</div>
    <span class="scheme">3D simulation</span></div>
    <div class="simbar">${tool('pause','Pause','Pause simulation','mapPause')}${icon('Radio',18)}<span id="feed"></span>${button('next','Plus','Next event','next')}</div></section>`;
}
function echo() {
  const pairs=matches(), pair=pairs[0];
  return `<section class="card echo"><div class="spark">${icon('Sparkles',22)}</div><div><h2>Echo Check <span class="ai">AI</span></h2>
    ${pair?`<p>${pairs.length===1?'2 reports may describe the same incident':'Possible duplicate reports'} in <strong>${esc(pair.a.area)}</strong>.${pair.conflict?' Reported headcounts differ.':''}</p>`:'<p>No overlapping reports found in the current drill.</p>'}</div>
    ${pair?button('compare','','Compare','secondary purple'):tool('help','CircleHelp','How Echo Check works')}</section>`;
}
function drawCases() {
  const items=filtered();
  $('#cases').innerHTML=items.map(row).join('')||`<div class="empty">No matching incidents.${button('resetFilters','','Clear filters','secondary')}</div>`;
  $('#total').textContent=items.length;
  $('#markers').innerHTML=mapMarkup(items,esc);
  if(!scene) scene=createScene($('#map'),view);
  scene.place();syncCamera();
}
function drawTeams() {
  return `<div class="teamGrid">${teams.map(([name,kind,ico])=>{
    const item=active().find(i=>i.team===name);
    return `<article class="card team"><div class="inline"><span class="statIcon">${icon(ico,23)}</span><div><h2>${name}</h2><small>${kind}</small></div></div>
     <p class="state ${item?item.status.replace(' ',''):'Onscene'}">${item?item.status:'Available'}</p>
     ${item?`<button data-case="${item.id}" class="link">#${item.id} · ${esc(item.title)}</button>`:button('choose','','Assign incident','secondary',`data-team="${name}"`)}</article>`;
  }).join('')}</div>`;
}
function logPage() {
  return `<section class="card log"><div class="panelHead"><h2>Simulation timeline</h2>${button('reset','RotateCcw','Reset drill','secondary')}</div>
    ${state.log.map(e=>`<div class="entry"><time>${format(e.time,{day:'numeric',month:'short'})} · ${clock(e.time)}</time><span>${esc(e.message)}</span>${get(e.id)?`<button class="link" data-case="${e.id}">#${e.id}</button>`:`<small>#${e.id}</small>`}</div>`).join('')}</section>`;
}
function render() {
  if(expanded) expand();
  scene?.destroy();scene=null;drag=null;
  page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'overview';
  expanded=false;
  document.body.classList.remove('mapping');
  $('#nav').innerHTML=Object.entries(pages).map(([k,[name,ico]])=>`<a href="#${k}" ${page===k?'aria-current="page"':''}>${icon(ico,18)}${name}</a>`).join('');
  $('#tools').innerHTML=`<button class="demo" data-action="pause"></button>${tool('help','CircleHelp','About this drill')}<button class="avatar" data-action="profile" aria-label="Operator settings">UB</button>`;
  if (filter==='Review'&&!state.incidents.some(i=>i.priority==='Review')) filter='All';
  const title=page==='overview'?'Command center':pages[page][0];
  $('#main').innerHTML=`<div class="titlebar"><div><h1>${title}</h1><div class="subtitle">${icon('MapPin',16)} Haldia, West Bengal <b>·</b> <span id="date"></span></div></div>
    <div class="actions">${button('export','Download','Export briefing','secondary')}${button('new','Plus','New report','primary')}</div></div>
    ${page==='overview'?summaries()+'<div class="workspace">'+queue()+'<div class="right">'+mapPanel()+echo()+'</div></div>':page==='teams'?drawTeams():logPage()}`;
  tick();syncLive();
  if(page==='overview') drawCases();
}
function tick() {
  $('#date').textContent=format(Date.now(),{day:'numeric',month:'short',year:'numeric'})+' · '+clock(Date.now())+' IST';
  document.querySelectorAll('[data-time]').forEach(el=>el.textContent=ago(Number(el.dataset.time)));
}
function syncCamera(fast=false) {
  if(!scene)return;
  const map=$('#map');
  view.panX=Math.max(-map.clientWidth*view.zoom*.55,Math.min(map.clientWidth*view.zoom*.55,view.panX));
  view.panY=Math.max(-map.clientHeight*view.zoom*.55,Math.min(map.clientHeight*view.zoom*.55,view.panY));
  $('[data-action="out"]').disabled=view.zoom<=.7;
  $('[data-action="in"]').disabled=view.zoom>=2.5;
  $('[data-action="pan"]').setAttribute('aria-pressed',panMode);
  $('[data-action="orbit"]').setAttribute('aria-pressed',!panMode);
  map.classList.toggle('panMode',panMode);
  scene.schedule(fast);
}
function resetView() { Object.assign(view,startView);panMode=false;syncCamera(); }
function syncLive(){
  const toggle=$('.demo');
  const description=view.paused?'Resume simulation':'Pause simulation';
  toggle.title=description;
  toggle.setAttribute('aria-label',description);
  toggle.innerHTML=`<span>${view.paused?'Paused':'Live simulation'}</span>${icon(view.paused?'Play':'Pause',14)}`;
  const extra=$('.mapPause');
  if(extra){
    extra.title=description;extra.setAttribute('aria-label',description);
    extra.innerHTML=icon(view.paused?'Play':'Pause',15);
  }
  document.body.classList.toggle('paused',view.paused);
  feedText();
}
function feedText(){
  if(!$('#feed'))return;
  const done=!remaining(state)||state.next>=1189;
  $('#feed').textContent=done?'Drill complete · Reset to replay':view.paused?'Simulated feed paused':'Next simulated report in '+countdown+'s';
  $('[data-action="next"]').disabled=done;
}
function nextEvent(){
  const event=advance(state);
  if(!event)return;
  countdown=period;persist();
  if(page==='overview'){
    const focus=document.activeElement;
    const caseId=focus?.dataset?.case;
    const metric=focus?.dataset?.metric;
    const fromMap=focus?.classList.contains('marker');
    $('.stats').outerHTML=summaries();
    $('.echo').outerHTML=echo();
    if(expanded){$('.stats').inert=true;$('.echo').inert=true;}
    drawCases();feedText();
    if(caseId)document.querySelector((fromMap?'#markers ':'#cases ')+'[data-case="'+caseId+'"]')?.focus({preventScroll:true});
    if(metric)document.querySelector('[data-metric="'+metric+'"]')?.focus({preventScroll:true});
  } else render();
  notify('Simulated report · '+event.title+' · '+event.area);
}
function liveTick(){
  tick();
  if(view.paused||document.hidden||modal.open||!remaining(state)||state.next>=1189)return;
  if(--countdown<=0)nextEvent();
  else feedText();
}
function clearFilters() { filter='All'; query=''; statusFilter='All open cases'; order='Priority'; }
function refresh() {
  clearFilters();
  if(page!=='overview') location.hash='overview';
  else render();
}
function sourceCard(source) {
  return `<article class="source"><small>#${source.id} · ${esc(source.channel)} · ${clock(source.time)} IST</small>
    <p dir="auto">${esc(source.text)}</p><strong>People reported · ${source.count??'Unknown'}</strong></article>`;
}
function reasoning(ai) {
  return `<div class="reason"><h3>${icon('Sparkles')} Triage suggestion</h3>
    <p><strong>${ai.type} · ${ai.priority}</strong></p>
    <p>${ai.evidence.length?'Category terms include '+esc(ai.evidence.join(', '))+'.':'The model did not find a clear category.'}
    ${ai.flags.length?'Priority cues include '+esc(ai.flags.join(', '))+'.':'The category sets the default review priority.'}</p>
    <small>Check context and negation before accepting. This simulation can misread reports.</small></div>`;
}
function details(id,preferredTeam) {
  const item=get(id);
  const available=teams.map(t=>t[0]).filter(name=>!state.incidents.some(i=>i.id!==item.id&&i.team===name));
  const pair=matches().find(p=>p.a.id===item.id||p.b.id===item.id);
  const counts=new Set(item.sources.map(s=>s.count).filter(n=>n!=null));
  const team=preferredTeam||item.team;
  const status=preferredTeam?'Assigned':item.status;
  show('Incident #'+id,`<div class="caseTitle">${glyph(item)}<div><h2>${esc(item.title)}</h2><small>${item.area} · ${item.sources.length} report(s)</small></div>${badge(item)}</div>
    ${pair?button('compare','GitCompareArrows','Compare possible duplicate','secondary purple',`data-pair="${pair.id}"`):''}
    ${counts.size>1?'<div class="warning">Linked reports disagree on headcount. Each estimate is shown below.</div>':''}
    ${item.sources.map(sourceCard).join('')}${item.sources.length>1?'<small>Suggestion based on the most recent message only.</small>':''}${reasoning(analyze(item.sources[0].text))}
    <form id="edit" data-id="${id}"><div class="duo">
    <label>Category<select name="type">${options(types,item.type)}</select></label>
    <label>Priority<select name="priority">${options(levels,item.priority)}</select></label>
    <label>Team<select name="team"><option value="">Unassigned</option>${options(available,team)}</select></label>
    <label>Status<select name="status">${options(['Pending','Assigned','On scene','Resolved'],status)}</select></label></div>
    <small>Resolving an incident releases its team. All assignments are simulated.</small>
    <p role="alert" class="error"></p><div class="bottom">${button('close','','Cancel','secondary')}<button class="primary">Save changes</button></div></form>`);
}
function compare(id) {
  const pair=matches().find(p=>!id||p.id===id);
  if(!pair) return;
  const {a,b,conflict}=pair;
  show('Echo Check',`<p>Both cases are tagged <strong>${a.type}</strong> in <strong>${a.area}</strong>, reported ${Math.round(Math.abs(a.time-b.time)/60000)} minutes apart. Check the accounts before linking.</p>
    <div class="duo">${[a,b].map(i=>`<section><h3>${esc(i.title)}</h3>${i.sources.map(sourceCard).join('')}</section>`).join('')}</div>
    ${conflict?'<div class="warning">Headcounts differ. Verify the number of people involved. Both estimates will be kept separately.</div>':''}
    <p>Linking keeps all source messages, the higher priority and any assigned team. Reset the drill to undo this decision.</p>
    ${a.team&&b.team?'<p class="warning">Both have teams. Release one assignment before linking.</p>':''}
    <div class="bottom">${button('separate','','Keep separate','secondary',`data-pair="${pair.id}"`)}
    ${button('link','Link2','Link reports','primary',`data-pair="${pair.id}" ${a.team&&b.team?'disabled':''}`)}</div>`,true);
}
function newReport() {
  show('New report',`<form id="newReport"><small>Use fictional details only. This drill will never contact responders.</small>
    <label>Report title<input name="title" required maxlength="75" placeholder="Short description of the incident"></label>
    <div class="duo"><label>Area<select name="area" required><option value="">Select area</option>${options(Object.keys(areas))}</select></label>
    <label>Source<select name="channel">${options(channels)}</select></label></div>
    <label>Original message<textarea name="text" required minlength="3" maxlength="1200" rows="4" placeholder="Enter a fictional report in English"></textarea></label>
    <label>Number of people reported (optional)<input type="number" min="0" max="100000" name="count" placeholder="Unknown"></label>
    <div id="suggestion" aria-live="polite"></div><p role="alert" class="error"></p>
    <div class="bottom">${button('sample','','Load sample','secondary')}<button class="primary">Add to queue</button></div></form>`);
}
function suggest() {
  const text=$('textarea').value.trim();
  $('#suggestion').innerHTML=!englishText(text)?'<p class="warning">Please enter the report in English.</p>':text.length>=3?reasoning(analyze(text)):'';
}
function exportBriefing() {
  const data=['CrisisSense | Haldia simulation · '+format(Date.now(),{dateStyle:'medium',timeStyle:'short'})+' IST',
    'Training only. No services contacted. All people counts are unverified.',
    'Active: '+active().length+' | Pending Echo Check pairs: '+matches().length,''];
  for(const item of [...state.incidents].sort((a,b)=>levels.indexOf(a.priority)-levels.indexOf(b.priority))) {
    data.push(`#${item.id} · ${item.title} · ${item.area} · ${item.type} · ${item.priority} · ${item.status} · ${item.team||'No team'}`);
    for(const s of item.sources) data.push(`  #${s.id} [${s.channel}, ${clock(s.time)} IST, people: ${s.count??'unknown'}] ${s.text.replace(/\s+/g,' ')}`);
    data.push('');
  }
  data.push('Pairs to verify',...matches().map(p=>p.id+(p.conflict?' · conflicting counts':'')));
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([data.join('\n')],{type:'text/plain;charset=utf-8'}));
  link.download='CrisisSense-briefing.txt';link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function expand() {
  expanded=!expanded;
  const panel=$('.mapPanel');
  panel.classList.toggle('expanded',expanded);
  document.body.classList.toggle('mapping',expanded);
  for(const el of document.querySelectorAll('header,.titlebar,.stats,.queue,.echo,footer,.skip')) el.inert=expanded;
  const control=$('[data-action="expand"]');
  control.innerHTML=icon(expanded?'Minimize2':'Maximize2');
  control.setAttribute('aria-label',control.title=expanded?'Collapse map':'Expand map');
  control.focus();syncCamera();
}
function handleAction(action,el) {
  switch(action) {
    case 'pause':
      view.paused=!view.paused;persist();syncLive();scene?.schedule();return;
    case 'next': return nextEvent();
    case 'pan':case 'orbit':panMode=action==='pan';return syncCamera();
    case 'new': return newReport();
    case 'export': return exportBriefing();
    case 'close': return modal.close();
    case 'sample': {
      const f=$('#newReport').elements;
      f.title.value='Water near the school'; f.area.value='Durgachak'; f.channel.value='SMS';
      f.text.value='Flood water is rising by the school. Seven people are trapped on the roof.';f.count.value=7;
      return suggest();
    }
    case 'help': case 'profile':
      return show(action==='profile'?'Operator · UB':'About this simulation',`
        <p>Practice coordinating a fictional storm response in Haldia, West Bengal. The drill adds up to six fictional reports, one every 90 seconds while this tab is visible and dialogs are closed. Pause it from the header or use Next event to advance manually. This dashboard does not connect to emergency services.</p>
        <h3>Try the drill</h3><ol><li>Use Echo Check to compare reports with different headcounts.</li><li>Open an incident, review its priority and choose a team.</li><li>Add a sample report or enter a fictional message. Export a briefing for the next shift.</li></ol>
        <h3>How it works</h3><p>A local Naive Bayes model estimates the category using a small synthetic training set. Explicit rules suggest review priority. Echo Check compares category, named area and a 45-minute window. It does not verify a match.</p>
        <p>Drag to orbit the 3D city. Choose Pan to move the view. The arrow keys also work when the map has focus. All locations and vehicle lights are simulated. The small bar charts group cases by report age, newest on the right. Data stays in this tab's session. Exported text includes original reports.</p>
        <div class="bottom">${button('reset','RotateCcw','Reset drill','secondary')}${button('close','','Got it','primary')}</div>`);
    case 'reset': return show('Reset simulation?',`<p>Replace this tab’s reports, assignments and activity with the original training scenario?</p><div class="bottom">${button('close','','Cancel','secondary')}${button('confirmReset','','Reset drill','primary')}</div>`);
    case 'confirmReset':
      state=createState();countdown=period;persist();modal.close();clearFilters();resetView();render();return notify('Original simulation restored.');
    case 'choose':
      return show('Assign '+el.dataset.team,`<p>Choose an unassigned case, then confirm the assignment.</p>${active().filter(i=>!i.team).map(i=>row(i).replace('data-case=',`data-preferred="${el.dataset.team}" data-case=`)).join('')||'<p>No unassigned cases.</p>'}`);
    case 'compare': return compare(el.dataset.pair);
    case 'link': case 'separate': {
      const pair=matches().find(p=>p.id===el.dataset.pair);
      if (!pair) return;
      if (action==='separate') {
        state.dismissed.push(pair.id);
        return update('Kept #'+pair.a.id+' and #'+pair.b.id+' separate',pair.a.id);
      }
      const linked=linkReports(pair.a,pair.b);
      state.incidents=[linked,...state.incidents.filter(i=>i!==pair.a&&i!==pair.b)];
      return update('Linked #'+pair.a.id+' and #'+pair.b.id+' under #'+linked.id,linked.id);
    }
    case 'search':
      $('#searchBox').hidden=false;return $('#query').focus();
    case 'clear':
      query='';$('#query').value='';$('#searchBox').hidden=true;drawCases();return $('[data-action="search"]').focus();
    case 'filter': return show('Sort and filter',`<form id="filters">
      <label>Sort by<select name="sort">${options(['Priority','Newest first','Oldest first'],order)}</select></label>
      <label>Incident status<select name="status">${options(['All open cases','Pending','Assigned','On scene','Resolved'],statusFilter)}</select></label>
      <small>Choose Resolved to review closed cases.</small>
      <div class="bottom">${button('resetFilters','','Clear filters','secondary')}<button class="primary">Apply</button></div></form>`);
    case 'resetFilters':modal.close();return refresh();
    case 'expand': return expand();
    case 'in':view.zoom=Math.min(2.5,view.zoom+.3);return syncCamera();
    case 'out':view.zoom=Math.max(.7,view.zoom-.3);return syncCamera();
    case 'center':return resetView();
  }
}
document.addEventListener('click',e=>{
  const el=e.target.closest('button');
  if (!el) return;
  const d=el.dataset;
  if (d.case) return details(d.case,d.preferred);
  if (d.filter) {
    filter=d.filter;
    document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',b===el));
    resetView();return drawCases();
  }
  if (d.metric) {
    if (d.metric==='Teams') {location.hash='teams';return;}
    clearFilters();
    if (d.metric==='Resolved') statusFilter='Resolved';
    else filter=d.metric;
    render();$('.queue').scrollIntoView({block:'nearest'});$('.filters [aria-pressed=true]').focus({preventScroll:true});return;
  }
  if (d.action) handleAction(d.action,el);
});
document.addEventListener('input',e=>{
  if (e.target.id==='query') {query=e.target.value;drawCases();}
  if (e.target.name==='text') suggest();
});
modal.addEventListener('change',e=>{
  const f=$('#edit')?.elements;
  if (!f) return;
  if (e.target===f.team) f.status.value=f.team.value?'Assigned':'Pending';
  if (e.target===f.status&&['Pending','Resolved'].includes(f.status.value)) f.team.value='';
});
modal.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target, data=Object.fromEntries(new FormData(form));
  if (form.id==='filters') {
    order=data.sort;statusFilter=data.status;modal.close();render();return;
  }
  if (form.id==='newReport') {
    const title=data.title.trim(),text=data.text.trim();
    if(!englishText(title+text)) { $('.error').textContent='Use English for both the title and the report.';return; }
    if (!title||text.length<3) { $('.error').textContent='Add a title and a message of at least 3 characters.';return; }
    if (state.next>=1189) { $('.error').textContent='Drill limit reached. Export the briefing and reset to continue.';return; }
    const item=report({...data,title,text,id:state.next++,count:data.count===''?null:Number(data.count)});
    state.incidents.unshift(item);
    clearFilters();resetView();
    if(page!=='overview') location.hash='overview';
    update('Report received · '+item.title,item.id);
  } else if (form.id==='edit') {
    const id=Number(form.dataset.id);
    try {
      state.incidents=assign(state.incidents,id,data.team,data.status);
      const item=get(id);
      item.type=data.type; item.priority=data.priority;
      update([item.title,item.priority,item.status,item.team].filter(Boolean).join(' · '),id);
    } catch (err) { $('.error').textContent=err.message; }
  }
});
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#map')||e.target.closest('button')||drag)return;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId};
  $('#map').setPointerCapture(e.pointerId);
});
function moveCamera(dx,dy){
  if(panMode){view.panX+=dx;view.panY+=dy;}
  else rotate(view,dx,dy);
  syncCamera(Boolean(drag));
}
document.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  moveCamera(e.clientX-drag.x,e.clientY-drag.y);
  drag.x=e.clientX;drag.y=e.clientY;
});
for(const name of ['pointerup','pointercancel','lostpointercapture']){
  document.addEventListener(name,e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;syncCamera();
  });
}
document.addEventListener('keydown',e=>{
  if(modal.open)return;
  if(e.key==='Escape'&&expanded)expand();
  if(e.target.id!=='map')return;
  const delta={ArrowUp:[0,-22],ArrowDown:[0,22],ArrowLeft:[-22,0],ArrowRight:[22,0]};
  if(Object.hasOwn(delta,e.key)){e.preventDefault();moveCamera(...delta[e.key]);}
  if(['+','=','-'].includes(e.key)){e.preventDefault();handleAction(e.key==='-'?'out':'in');}
});
window.addEventListener('hashchange',()=>{if(location.hash==='#main') return; if(expanded)expand();modal.close();render();});
window.addEventListener('pagehide',persist);
setInterval(liveTick,1000);
persist();render();
