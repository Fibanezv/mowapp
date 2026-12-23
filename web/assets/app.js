const root = document.querySelector('#app');
const toastNode = document.querySelector('#toast');
const state = { me: null, page: 'dashboard', data: {}, weatherIndex: 0, weather: {}, calendarMonth: new Date(), modal: null, authMode: 'login', menuOpen: false, loading: false, error: '' };

const icons = {
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  plots:'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  tasks:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>',
  activities:'<path d="M12 22V12M12 12c-5 0-8-3-8-8 5 0 8 3 8 8ZM12 16c0-5 3-8 8-8 0 5-3 8-8 8Z"/>',
  inventory:'<path d="M3 7l9-4 9 4v11l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v11"/>',
  customers:'<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M17 4a4 4 0 0 1 0 8M18 15a6 6 0 0 1 4 6"/>',
  orders:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06-2 2-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21h-2.8v-.1a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06-2-2 .06-.06A1.7 1.7 0 0 0 7.55 15a1.7 1.7 0 0 0-1.55-1H6v-2.8h.1a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06 2-2 .06.06a1.7 1.7 0 0 0 1.87.34 1.7 1.7 0 0 0 1-1.55V5h2.8v.1a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06 2 2-.06.06a1.7 1.7 0 0 0-.34 1.87 1.7 1.7 0 0 0 1.55 1h.1V14h-.1a1.7 1.7 0 0 0-1.55 1Z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  droplet:'<path d="M12 22a8 8 0 0 0 8-8c0-4-8-12-8-12S4 10 4 14a8 8 0 0 0 8 8Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
};
const icon = (name) => `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.dashboard}</svg>`;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = (value, opts={day:'numeric',month:'short',year:'numeric'}) => { if(!value) return '—'; const d=new Date(value); return Number.isNaN(+d) ? '—' : new Intl.DateTimeFormat('es-ES',opts).format(d); };
const money = (cents) => new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format((Number(cents)||0)/100);
const num = (value, decimals=0) => new Intl.NumberFormat('es-ES',{maximumFractionDigits:decimals}).format(Number(value)||0);
const rows = (value) => Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : Array.isArray(value?.data) ? value.data : [];
const todayISO = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const toast = (message) => { toastNode.textContent=message; toastNode.classList.add('show'); clearTimeout(toastNode.timer); toastNode.timer=setTimeout(()=>toastNode.classList.remove('show'),4000); };

async function api(path, options={}) {
  const headers = {'Accept':'application/json', ...(options.body ? {'Content-Type':'application/json'} : {})};
  if (options.method && options.method !== 'GET' && state.me?.csrf_token) headers['X-CSRF-Token']=state.me.csrf_token;
  const response = await fetch(path,{credentials:'same-origin',...options,headers:{...headers,...options.headers}});
  let body=null; try {body=await response.json();} catch {}
  if (!response.ok) {const detail=typeof body?.detail==='string'?body.detail:Array.isArray(body?.detail)?body.detail.map(x=>x.msg).join(' · '):null;const e=new Error(body?.error || body?.message || detail || `Error ${response.status}`);e.status=response.status;throw e;}
  return body;
}

async function init(){
  try {state.me=await api('/api/me'); state.page=(location.hash.slice(1) || 'dashboard'); await navigate(state.me.user.force_password_change?'settings':state.page,false);}
  catch(e){if(e.status===401){state.me=null;renderAuth();}else{root.innerHTML=`<main class="auth-panel"><div class="auth-card"><h1>No se pudo cargar Mowapp</h1><p>${esc(e.message)}</p><button class="btn btn-dark" id="retry">Reintentar</button></div></main>`;document.querySelector('#retry').onclick=init;}}
}

function renderAuth(error='',success=''){
  const signup=state.authMode==='register';
  root.innerHTML=`<div class="auth-layout"><section class="auth-hero"><div class="brand"><span class="brand-mark">m</span> mowapp</div><div><div class="eyebrow" style="color:#dce98a">Tu campo, bajo control</div><h1>Una visión más clara de cada cultivo.</h1><p>Organiza parcelas, labores, tareas, almacén y ventas en un mismo lugar. La gestión que acompaña el ritmo real del campo.</p></div><small>Gestión agrícola para equipos que miran hacia delante.</small></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">Mowapp</div><h2>${signup?'Crea tu espacio':'Bienvenido de nuevo'}</h2><p>${signup?'Empieza a organizar tu explotación.':'Accede a tu espacio de trabajo.'}</p>${error?`<div class="error" role="alert">${esc(error)}</div>`:''}${success?`<div class="success" role="status">${esc(success)}</div>`:''}<form id="auth-form">${signup?`<div class="field"><label for="auth-org">Nombre de la empresa o explotación</label><input id="auth-org" name="organization_name" autocomplete="organization" required></div><div class="field"><label for="auth-name">Tu nombre</label><input id="auth-name" name="name" autocomplete="name" required></div>`:''}<div class="field"><label for="auth-email">Correo electrónico</label><input id="auth-email" name="email" type="email" autocomplete="email" required></div><div class="field"><label for="auth-password">Contraseña</label><input id="auth-password" name="password" type="password" autocomplete="${signup?'new-password':'current-password'}" minlength="${signup?12:1}" required></div>${signup?'<small>Usa al menos 12 caracteres.</small>':''}<button class="btn btn-primary" type="submit">${signup?'Crear cuenta':'Entrar a Mowapp'} ${icon('arrow')}</button></form><div class="auth-switch">${signup?'¿Ya tienes una cuenta?':'¿Aún no tienes cuenta?'} <button id="auth-switch">${signup?'Inicia sesión':'Crea tu espacio'}</button></div></div></section></div>`;
  document.querySelector('#auth-switch').onclick=()=>{state.authMode=signup?'login':'register';renderAuth();};
  document.querySelector('#auth-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button[type=submit]');button.disabled=true;const data=Object.fromEntries(new FormData(e.target));try{await api(signup?'/api/register':'/api/login',{method:'POST',body:JSON.stringify(data)});state.me=await api('/api/me');await navigate(state.me.user.force_password_change?'settings':'dashboard');}catch(err){renderAuth(err.message);}finally{button.disabled=false;}};
}

const pageMeta={dashboard:['Visión general','Tu explotación de un vistazo','dashboard'],plots:['Parcelas y cultivos','Cada terreno, conectado con su actividad','plots'],campaigns:['Campañas y siembras','Planifica cada ciclo de cultivo','activities'],tasks:['Agenda de campo','Planifica y sigue cada tarea','tasks'],activities:['Registro de labores','Todo lo que ocurre en cada cultivo','activities'],inventory:['Almacén','Existencias y movimientos bajo control','inventory'],customers:['Clientes','Relaciones comerciales organizadas','customers'],orders:['Ventas y pedidos','Del campo al cliente, sin perder el hilo','orders'],settings:['Administración','Tu espacio y equipo','settings']};
const navGroups=[['Espacio de trabajo',['dashboard','plots','campaigns','tasks','activities']],['Operaciones',['inventory','customers','orders']],['Cuenta',['settings']]];
const role=()=>state.me?.user?.role||'viewer';
const canManage=()=>['owner','manager'].includes(role());
const canField=()=>['owner','manager','worker'].includes(role());
const canSales=()=>['owner','manager','sales'].includes(role());
function shell(content){
  const user=state.me?.user||{}; const org=state.me?.organization||{}; const meta=pageMeta[state.page]||pageMeta.dashboard;
  root.innerHTML=`<div class="app-shell"><aside class="sidebar ${state.menuOpen?'open':''}" id="sidebar"><div class="brand"><span class="brand-mark">m</span> mowapp</div><button class="btn btn-quiet mobile-menu" id="menu-close" aria-label="Cerrar menú">×</button>${navGroups.map(([title,items])=>`<div class="nav-label">${title}</div><nav class="nav">${items.filter(p=>!['customers','orders'].includes(p)||canSales()).map(p=>`<button data-page="${p}" class="${state.page===p?'active':''}" ${state.page===p?'aria-current="page"':''}>${icon(pageMeta[p][2])}<span>${pageMeta[p][0]}</span></button>`).join('')}</nav>`).join('')}<div class="sidebar-foot"><strong>${esc(org.name||'Mi espacio')}</strong><span>${esc(user.email||'')}</span><button id="logout">Cerrar sesión</button></div></aside><div class="workspace"><header class="topbar"><button class="btn btn-quiet mobile-menu" id="menu-toggle" aria-label="Abrir menú">☰</button><div class="topbar-left">Mowapp / ${meta[0]}</div><div class="topbar-right"><span class="topdate">${fmtDate(new Date(),{weekday:'long',day:'numeric',month:'long'})}</span><span class="avatar" title="${esc(user.name||'Usuario')}">${esc((user.name||'U').slice(0,1).toUpperCase())}</span></div></header><main class="content"><div class="page-head"><div><div class="eyebrow">${esc(org.name||'Tu espacio')}</div><h1>${meta[0]}</h1><p class="intro">${meta[1]}</p></div><div class="actions" id="page-actions"></div></div>${state.error?`<div class="error-banner" role="alert">${esc(state.error)}</div>`:''}${content}</main></div></div>`;
  const sidebar=document.querySelector('#sidebar'),menuButton=document.querySelector('#menu-toggle');
  const syncMenu=()=>{sidebar.inert=window.matchMedia('(max-width:850px)').matches&&!state.menuOpen;menuButton.setAttribute('aria-expanded',String(state.menuOpen));menuButton.setAttribute('aria-label',state.menuOpen?'Cerrar menú':'Abrir menú');};
  syncMenu();window.onresize=syncMenu;
  document.querySelectorAll('[data-page]').forEach(el=>el.onclick=()=>navigate(el.dataset.page));
  document.querySelector('#logout').onclick=async()=>{try{await api('/api/logout',{method:'POST'});}catch{}state.me=null;state.data={};state.authMode='login';renderAuth();};
  menuButton.onclick=()=>{state.menuOpen=!state.menuOpen;sidebar.classList.toggle('open',state.menuOpen);syncMenu();if(state.menuOpen)sidebar.querySelector('[data-page]')?.focus();};
  document.querySelector('#menu-close').onclick=()=>{state.menuOpen=false;sidebar.classList.remove('open');syncMenu();menuButton.focus();};
}

async function load(...names){
  state.error=''; state.loading=true;
  const results=await Promise.allSettled(names.map(n=>api(`/api/${n}`)));
  results.forEach((r,i)=>{if(r.status==='fulfilled')state.data[names[i]]=r.value;else if(r.reason.status===401){state.me=null;renderAuth();}else state.error=`No se pudo cargar ${names[i]}: ${r.reason.message}`;});
  state.loading=false;
}
async function navigate(page,history=true){
  if(state.me?.user?.force_password_change)page='settings';
  state.page=pageMeta[page]?page:'dashboard';state.menuOpen=false;if(history)location.hash=state.page;
  if(state.page==='dashboard')await load('overview','plots','tasks','activities');
  else if(state.page==='settings'){
    if(role()==='owner'&&!state.me.user.force_password_change){
      try{state.data.members=await api('/api/admin/members');}catch(e){state.error=`No se pudo cargar el equipo: ${e.message}`;}
    }
  }
  else if(state.page==='orders')await load('orders','customers','inventory');
  else if(state.page==='activities')await load('activities','plots','plantings');
  else if(state.page==='campaigns')await load('campaigns','plantings','plots');
  else if(state.page==='plots')await load('plots','plantings');
  else if(state.page==='inventory')await load('inventory','activities','plots','plantings');
  else if(state.page==='tasks')await load('tasks','plots');
  else await load(state.page);
  if(!state.me)return;
  renderPage();
}
function renderPage(){
  const content=state.me.user.force_password_change?renderPasswordOnly():{dashboard:renderDashboard,plots:renderPlots,campaigns:renderCampaigns,tasks:renderTasks,activities:renderActivities,inventory:renderInventory,customers:renderCustomers,orders:renderOrders,settings:renderSettings}[state.page]();
  shell(content); bindPage();
}
function setActions(html){document.querySelector('#page-actions').innerHTML=html;}
function empty(title,detail,action='',onclick=''){return `<div class="empty"><div aria-hidden="true" style="font-size:1.8rem">✳</div><strong>${esc(title)}</strong><span>${esc(detail)}</span>${action?`<br><button class="btn" data-action="${onclick}">${esc(action)}</button>`:''}</div>`;}
function metric(label,value,foot,ic){return `<article class="metric"><div class="metric-label">${label}</div><div class="metric-value">${value}</div><div class="metric-foot">${foot}</div><div class="metric-icon">${icon(ic)}</div></article>`;}
function plotName(id){return rows(state.data.plots).find(x=>String(x.id)===String(id))?.name||'Sin parcela';}
function plantingName(id){const p=rows(state.data.plantings).find(x=>String(x.id)===String(id));return p?`${p.crop_name}${p.variety?' · '+p.variety:''}`:'Sin cultivo vinculado';}
function activeCrop(p){const current=rows(state.data.plantings).filter(x=>x.plot_id===p.id&&x.status==='active').sort((a,b)=>String(b.planted_at||'').localeCompare(String(a.planted_at||'')));return current[0]?.crop_name||p.crop||'Cultivo sin definir';}
function customerName(id){return rows(state.data.customers).find(x=>String(x.id)===String(id))?.name||'Cliente';}
function statusChip(status){const map={open:'Pendiente',pending:'Pendiente',in_progress:'En curso',done:'Completada',completed:'Completada',paid:'Pagado',partial:'Cobro parcial',draft:'Borrador',cancelled:'Cancelado',active:'Activa'};return `<span class="chip ${['pending','open'].includes(status)?'warn':''}">${esc(map[status]||status||'—')}</span>`;}

function renderDashboard(){
  const overview=state.data.overview||{},stats=overview.stats||{},plots=rows(state.data.plots),tasks=rows(state.data.tasks),upcoming=rows(overview.upcoming_tasks).length?rows(overview.upcoming_tasks):tasks.filter(t=>t.status!=='done'&&t.status!=='completed').sort((a,b)=>new Date(a.due_at)-new Date(b.due_at)).slice(0,5);
  return `<section class="grid metrics" aria-label="Indicadores">${metric('Parcelas',num(stats.plots??plots.length),'Registradas en tu espacio','plots')}${metric('Tareas abiertas',num(stats.open_tasks??tasks.filter(t=>t.status!=='done').length),'Por hacer o en curso','tasks')}${metric('Alertas de almacén',stats.low_stock==null?'—':num(stats.low_stock),'Existencias bajo mínimo','inventory')}${metric('Ventas registradas',stats.orders_total_cents==null?'—':money(stats.orders_total_cents),canSales()?'Importe total de pedidos':'Solo equipo comercial','orders')}</section><section class="grid dashboard-grid"><div class="card-stack"><article class="card"><div class="card-head"><div><h2>Agenda de campo</h2><p>Próximas tareas por fecha</p></div><button class="btn btn-quiet" data-go="tasks">Ver agenda ${icon('arrow')}</button></div>${upcoming.length?`<div class="list">${upcoming.map(t=>`<div class="list-row"><div><strong>${esc(t.title)}</strong><small>${esc(plotName(t.plot_id))} · ${fmtDate(t.due_at)}</small></div>${statusChip(t.status)}</div>`).join('')}</div>`:empty('Agenda despejada','Tus tareas programadas aparecerán aquí.',canManage()?'Crear tarea':'', 'new-task')}</article><article class="card"><div class="card-head"><div><h2>Actividad reciente</h2><p>El pulso de tu explotación</p></div><button class="btn btn-quiet" data-go="activities">Ver registro ${icon('arrow')}</button></div>${rows(state.data.activities).length?`<div class="list">${rows(state.data.activities).slice(0,4).map(a=>`<div class="list-row"><div><strong>${esc(kindLabel(a.kind))}</strong><small>${esc(plotName(a.plot_id))} · ${fmtDate(a.performed_at)}</small></div></div>`).join('')}</div>`:empty('Aún no hay actividad','Registra la primera labor para empezar el historial de tus cultivos.')}</article></div><div class="card-stack"><article class="card weather"><div class="card-head"><div><div class="weather-kicker">Clima por ubicación</div><h2>El tiempo en tus cultivos</h2></div><div class="carousel-controls"><button id="weather-prev" aria-label="Ubicación anterior">‹</button><button id="weather-next" aria-label="Ubicación siguiente">›</button></div></div><div id="weather-content" class="weather-current">${weatherContent()}</div><div class="carousel-dots" id="weather-dots">${plots.map((p,i)=>`<button data-weather-index="${i}" class="${i===state.weatherIndex?'active':''}" aria-label="Ver tiempo en ${esc(p.name)}"></button>`).join('')}</div></article><article class="card"><div class="card-head"><div><h2>Atención hoy</h2><p>Alertas y seguimiento</p></div></div>${rows(overview.alerts).length?`<div class="list">${rows(overview.alerts).slice(0,5).map(a=>`<div class="list-row"><div><strong>${esc(a.title||a.message||'Alerta')}</strong><small>${esc(a.description||'')}</small></div><button class="btn btn-quiet" data-go="${esc(a.target||'tasks')}">Ver detalle</button></div>`).join('')}</div>`:empty('Todo al día','Las alertas importantes aparecerán aquí.')}</article></div></section>`;
}
function weatherContent(){
  const plots=rows(state.data.plots);if(!plots.length)return empty('Añade una parcela','El tiempo se muestra por la ubicación de cada parcela.');
  state.weatherIndex=Math.max(0,Math.min(state.weatherIndex,plots.length-1));const p=plots[state.weatherIndex];const w=state.weather[p.id];
  if(w==='loading')return `<div class="weather-kicker">${esc(p.name)}</div><div class="skeleton" style="margin-top:20px;width:55%"></div>`;
  if(w?.error)return `<div class="weather-kicker">${esc(p.name)}</div>${empty('Tiempo no disponible',w.error)}`;
  if(!w)return `<div class="weather-kicker">${esc(p.name)}</div>${empty('Consultar el tiempo','Selecciona una parcela para consultar su clima actual.')}`;
  return `<div class="weather-kicker">${esc(p.name)} · ${esc(p.location_name||'Ubicación de parcela')}</div><div class="weather-temp">${w.temperature_c==null?'—':num(w.temperature_c,1)+'°'}</div><strong>${w.stale?'Última lectura disponible':'Condiciones actuales'}</strong><div class="weather-meta"><span>☂ ${w.precipitation_probability==null?'—':num(w.precipitation_probability)+' %'} lluvia</span><span>➤ ${w.wind_kmh==null?'—':num(w.wind_kmh,1)+' km/h'} viento</span></div><small style="display:block;margin-top:11px;color:#bfd7c3"><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">Datos: Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">CC BY 4.0</a> · ${fmtDate(w.observed_at,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}${w.stale?' · Dato anterior':''}</small>`;
}
async function fetchWeather(){const plots=rows(state.data.plots);if(!plots.length)return;const p=plots[state.weatherIndex];if(!state.me.weather?.configured){state.weather[p.id]={error:'Servicio meteorológico pendiente de configurar'};updateWeather();return;}state.weather[p.id]='loading';updateWeather();try{state.weather[p.id]=await api(`/api/weather?plot_id=${encodeURIComponent(p.id)}`);}catch(e){state.weather[p.id]={error:e.message};}updateWeather();}
function updateWeather(){const w=document.querySelector('#weather-content');if(!w)return;w.innerHTML=weatherContent();document.querySelector('#weather-dots').innerHTML=rows(state.data.plots).map((p,i)=>`<button data-weather-index="${i}" class="${i===state.weatherIndex?'active':''}" aria-label="Ver tiempo en ${esc(p.name)}"></button>`).join('');document.querySelectorAll('[data-weather-index]').forEach(b=>b.onclick=()=>{state.weatherIndex=Number(b.dataset.weatherIndex);updateWeather();if(!state.weather[rows(state.data.plots)[state.weatherIndex].id])fetchWeather();});}

function renderPlots(){const plots=rows(state.data.plots);return `${plots.length?`<section class="grid plot-grid">${plots.map(p=>`<article class="card plot-card" data-open-plot="${esc(p.id)}" tabindex="0" role="button" aria-label="Abrir ${esc(p.name)}"><div class="plot-art">${icon('plots')}</div><div class="plot-body"><div class="eyebrow">${esc(p.kind||'Parcela')}</div><h3>${esc(p.name)}</h3><small>${esc(p.location_name||'Ubicación sin definir')}</small><div class="plot-meta"><span class="chip">${esc(activeCrop(p))}</span><span class="chip gray">${p.area_ha!=null?num(p.area_ha,2)+' ha':'Área pendiente'}</span></div></div></article>`).join('')}</section>`:empty('Tu campo empieza aquí','Crea tu primera parcela para asociar cultivos, labores y tareas.',canManage()?'Crear parcela':'','new-plot')}`;}
function renderCampaigns(){const cs=rows(state.data.campaigns),ps=rows(state.data.plantings);return `<section class="grid dashboard-grid"><article class="card"><div class="card-head"><div><h2>Campañas</h2><p>Organiza cada temporada</p></div>${canManage()?`<button class="btn" data-action="new-campaign">${icon('plus')} Campaña</button>`:''}</div>${cs.length?`<div class="list">${cs.map(c=>`<div class="list-row"><div><strong>${esc(c.name)}</strong><small>${fmtDate(c.start_date)} → ${fmtDate(c.end_date)}</small></div></div>`).join('')}</div>`:empty('Sin campañas','Crea una campaña para agrupar tus siembras.',canManage()?'Crear campaña':'','new-campaign')}</article><article class="card"><div class="card-head"><div><h2>Siembras y cultivos</h2><p>Qué crece en cada parcela</p></div>${canManage()?`<button class="btn" data-action="new-planting">${icon('plus')} Siembra</button>`:''}</div>${ps.length?`<div class="list">${ps.map(p=>`<div class="list-row"><div><strong>${esc(p.crop_name)}${p.variety?' · '+esc(p.variety):''}</strong><small>${esc(plotName(p.plot_id))} · ${fmtDate(p.planted_at)}</small></div>${statusChip(p.status)}</div>`).join('')}</div>`:empty('No hay siembras','Registra los cultivos activos de tus parcelas.',canManage()?'Registrar siembra':'','new-planting')}</article></section>`;}
function renderTasks(){const tasks=rows(state.data.tasks),plots=rows(state.data.plots);return `<section class="grid dashboard-grid"><article class="card"><div class="card-head"><div><h2>Calendario</h2><p>Tareas de todas tus parcelas</p></div><div class="actions"><button class="btn" id="cal-prev" aria-label="Mes anterior">‹</button><strong id="cal-label"></strong><button class="btn" id="cal-next" aria-label="Mes siguiente">›</button></div></div><div id="calendar-grid">${calendarHTML(tasks)}</div></article><article class="card"><div class="card-head"><div><h2>Tareas pendientes</h2><p>${tasks.filter(t=>t.status!=='done'&&t.status!=='completed').length} por completar</p></div></div>${tasks.some(t=>t.status!=='done')?`<div class="list">${tasks.filter(t=>t.status!=='done').sort((a,b)=>new Date(a.due_at)-new Date(b.due_at)).map(t=>`<div class="list-row"><div><strong>${esc(t.title)}</strong><small>${esc(plots.find(p=>p.id===t.plot_id)?.name||'General')} · ${fmtDate(t.due_at)}</small></div><div class="actions">${statusChip(t.status)}${t.status!=='done'&&canField()?`<button class="btn" data-task-done="${esc(t.id)}" aria-label="Completar tarea ${esc(t.title)}">✓</button>`:''}</div></div>`).join('')}</div>`:empty('No hay tareas','Programa labores y recordatorios de campo.',canManage()?'Crear tarea':'','new-task')}</article></section>`;}
function calendarHTML(tasks){const m=state.calendarMonth,y=m.getFullYear(),mo=m.getMonth(),first=new Date(y,mo,1),offset=(first.getDay()+6)%7,days=new Date(y,mo+1,0).getDate(),total=Math.ceil((offset+days)/7)*7;return `<div class="calendar">${['L','M','X','J','V','S','D'].map(x=>`<div class="weekday">${x}</div>`).join('')}${Array.from({length:total},(_,i)=>{const date=new Date(y,mo,1-offset+i),key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`,items=tasks.filter(t=>String(t.due_at||'').slice(0,10)===key);return `<div class="calendar-day ${date.getMonth()!==mo?'outside':''} ${key===todayISO()?'today':''}"><time datetime="${key}">${date.getDate()}</time>${items.slice(0,2).map(t=>`<span class="dot" title="${esc(t.title)}">${esc(t.title)}</span>`).join('')}${items.length>2?`<small>+${items.length-2}</small>`:''}</div>`;}).join('')}</div>`;}
function kindLabel(kind){return ({labor:'Labor',riego:'Riego',cosecha:'Cosecha',insumo:'Insumo',incidencia:'Incidencia'})[kind]||kind||'Actividad';}
function renderActivities(){const a=rows(state.data.activities);return `<article class="card"><div class="card-head"><div><h2>Historial de campo</h2><p>Labores, horas, riego, insumos, incidencias y cosechas</p></div></div>${a.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Actividad</th><th>Parcela y cultivo</th><th>Fecha</th><th>Horas</th><th>Agua</th><th>Cantidad</th></tr></thead><tbody>${a.map(x=>`<tr><td><strong>${esc(kindLabel(x.kind))}</strong><small>${esc(x.notes||'')}</small></td><td><strong>${esc(plotName(x.plot_id))}</strong><small>${esc(plantingName(x.planting_id))}</small></td><td>${fmtDate(x.performed_at)}</td><td>${x.duration_minutes==null?'—':num(x.duration_minutes/60,1)+' h'}</td><td>${x.water_liters==null?'—':num(x.water_liters,1)+' l'}</td><td>${x.quantity==null?'—':`${num(x.quantity,2)} ${esc(x.quantity_unit||'unidad sin indicar')}`}</td></tr>`).join('')}</tbody></table></div>`:empty('Sin actividad registrada','Anota lo que sucede en cada parcela para construir su historial.',canField()?'Registrar actividad':'','new-activity')}</article>`;}
function renderInventory(){const items=rows(state.data.inventory);return `<article class="card"><div class="card-head"><div><h2>Existencias</h2><p>Abre un producto para registrar entradas y salidas, y consultar su trazabilidad.</p></div></div>${items.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Producto</th><th>Disponible</th><th>Mínimo</th><th>Control</th><th>Estado</th></tr></thead><tbody>${items.map(x=>`<tr data-item="${esc(x.id)}" tabindex="0" aria-label="Abrir movimientos de ${esc(x.name)}"><td><strong>${esc(x.name)}</strong>${x.crop_name?`<small>Cultivo: ${esc(x.crop_name)}</small>`:''}</td><td>${num(x.quantity,2)} ${esc(x.unit||'')}</td><td>${num(x.min_quantity,2)} ${esc(x.unit||'')}</td><td>${x.track_lots?'<span class="chip">Por lotes</span>':'General'}</td><td><span class="chip ${Number(x.quantity)<=Number(x.min_quantity)?'warn':''}">${Number(x.quantity)<=Number(x.min_quantity)?'Reponer':'Disponible'}</span></td></tr>`).join('')}</tbody></table></div>`:empty('Almacén vacío','Añade insumos y productos para controlar existencias.',canManage()?'Añadir producto':'','new-inventory')}</article>`;}
function renderCustomers(){const c=rows(state.data.customers);return `<article class="card"><div class="card-head"><div><h2>Directorio de clientes</h2><p>Información comercial centralizada</p></div></div>${c.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Cliente</th><th>Correo</th><th>Teléfono</th></tr></thead><tbody>${c.map(x=>`<tr><td><strong>${esc(x.name)}</strong></td><td>${esc(x.email||'—')}</td><td>${esc(x.phone||'—')}</td></tr>`).join('')}</tbody></table></div>`:empty('Aún no hay clientes','Registra clientes para empezar a organizar tus pedidos.','Nuevo cliente','new-customer')}</article>`;}
function renderOrders(){const o=rows(state.data.orders);return `<article class="card"><div class="card-head"><div><h2>Pedidos</h2><p>Ventas y estado de cobro</p></div></div>${o.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Pedido</th><th>Cliente</th><th>Fecha</th><th>Importe</th><th>Pendiente</th><th>Estado</th><th></th></tr></thead><tbody>${o.map(x=>`<tr data-order="${esc(x.id)}" tabindex="0" aria-label="Ver líneas del pedido ${esc(x.id.slice(0,8))}"><td><strong>#${esc(x.id.slice(0,8))}</strong></td><td>${esc(customerName(x.customer_id))}</td><td>${fmtDate(x.created_at)}</td><td>${money(x.total_cents)}</td><td>${money(x.total_cents-x.paid_cents)}</td><td>${statusChip(x.status)}</td><td>${x.total_cents>x.paid_cents?`<button class="btn" data-order-payment="${esc(x.id)}">Registrar cobro</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:empty('Sin pedidos todavía','Crea tu primer pedido para seguir la actividad comercial.','Nuevo pedido','new-order')}</article>`;}
function renderSettings(){const user=state.me.user,org=state.me.organization;return `${user.force_password_change?'<div class="error-banner">Cambia la contraseña temporal antes de continuar.</div>':''}<section class="grid"><article class="card"><div class="card-head"><h2>Espacio de trabajo</h2><button class="btn" id="change-password">Cambiar contraseña</button></div><div class="list"><div class="list-row"><div><small>Empresa o explotación</small><strong>${esc(org.name)}</strong></div></div><div class="list-row"><div><small>Usuario</small><strong>${esc(user.name)} · ${esc(user.email)}</strong></div></div><div class="list-row"><div><small>Rol</small><strong>${esc(user.role)}</strong></div></div></div></article></section>${role()==='owner'?renderTeam():''}`;}
function renderPasswordOnly(){return `<div class="error-banner">Cambia la contraseña temporal para activar tu acceso.</div><article class="card" style="max-width:590px"><div class="card-head"><h2>Protege tu cuenta</h2></div><p class="intro">${esc(state.me.user.name)}, elige una contraseña nueva de al menos 12 caracteres. Después inicia sesión de nuevo.</p><button class="btn btn-primary" id="change-password" style="margin-top:20px">Cambiar contraseña</button></article>`;}
function renderTeam(){const members=rows(state.data.members);return `<article class="card" style="margin-top:18px"><div class="card-head"><div><h2>Equipo</h2><p>Usuarios con acceso a este espacio</p></div><button class="btn" id="add-member">${icon('plus')} Añadir usuario</button></div>${members.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th></tr></thead><tbody>${members.map(m=>`<tr><td><strong>${esc(m.name)}</strong></td><td>${esc(m.email)}</td><td>${esc(m.role)}</td></tr>`).join('')}</tbody></table></div>`:empty('Equipo vacío','Añade usuarios para colaborar.')}</article>`;}

function bindPage(){
  const action={dashboard:'',plots:'new-plot',campaigns:'',tasks:'new-task',activities:'new-activity',inventory:'new-inventory',customers:'new-customer',orders:'new-order'}[state.page];
  if(action && ((['new-plot','new-task','new-inventory'].includes(action)&&canManage())||(action==='new-activity'&&canField())||(['new-customer','new-order'].includes(action)&&canSales())))setActions(`<button class="btn btn-primary" data-action="${action}">${icon('plus')} ${({'new-plot':'Nueva parcela','new-task':'Nueva tarea','new-activity':'Registrar actividad','new-inventory':'Añadir producto','new-customer':'Nuevo cliente','new-order':'Nuevo pedido'})[action]}</button>`);
  document.querySelectorAll('[data-action]').forEach(el=>el.onclick=()=>openForm(el.dataset.action));
  document.querySelectorAll('[data-go]').forEach(el=>el.onclick=()=>navigate(el.dataset.go));
  document.querySelectorAll('[data-open-plot]').forEach(el=>{el.onclick=()=>openPlot(el.dataset.openPlot);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openPlot(el.dataset.openPlot);}};});
  document.querySelectorAll('[data-item]').forEach(el=>{el.onclick=()=>openInventory(el.dataset.item);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openInventory(el.dataset.item);}};});
  document.querySelectorAll('[data-task-done]').forEach(el=>el.onclick=async()=>{el.disabled=true;try{await api(`/api/tasks/${encodeURIComponent(el.dataset.taskDone)}`,{method:'PATCH',body:JSON.stringify({status:'done'})});toast('Tarea completada');await navigate('tasks');}catch(e){toast(e.message);el.disabled=false;}});
  document.querySelectorAll('[data-order]').forEach(el=>{el.onclick=e=>{if(!e.target.closest('button'))openOrder(el.dataset.order);};el.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&!e.target.closest('button')){e.preventDefault();openOrder(el.dataset.order);}};});
  document.querySelectorAll('[data-order-payment]').forEach(el=>el.onclick=e=>{e.stopPropagation();openPayment(el.dataset.orderPayment);});
  if(state.page==='dashboard'){
    document.querySelector('#weather-prev').onclick=()=>slideWeather(-1);document.querySelector('#weather-next').onclick=()=>slideWeather(1);updateWeather();if(rows(state.data.plots).length&&!state.weather[rows(state.data.plots)[state.weatherIndex].id])fetchWeather();
  }
  if(state.page==='tasks'){document.querySelector('#cal-prev').onclick=()=>moveMonth(-1);document.querySelector('#cal-next').onclick=()=>moveMonth(1);updateCalendar();}
  if(state.page==='settings'){document.querySelector('#change-password').onclick=openPasswordChange;const add=document.querySelector('#add-member');if(add)add.onclick=openMemberForm;}
}
function slideWeather(delta){const plots=rows(state.data.plots);if(!plots.length)return;state.weatherIndex=(state.weatherIndex+delta+plots.length)%plots.length;updateWeather();if(!state.weather[plots[state.weatherIndex].id])fetchWeather();}
function moveMonth(delta){state.calendarMonth=new Date(state.calendarMonth.getFullYear(),state.calendarMonth.getMonth()+delta,1);updateCalendar();}
function updateCalendar(){const label=document.querySelector('#cal-label');if(!label)return;label.textContent=new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric'}).format(state.calendarMonth);document.querySelector('#calendar-grid').innerHTML=calendarHTML(rows(state.data.tasks));}

function modal(title,body,large=false){
  const trigger=state.modal?state.modalTrigger:document.activeElement;closeModal();state.modalTrigger=trigger;const wrap=document.createElement('div');wrap.className='backdrop';wrap.innerHTML=`<section class="modal ${large?'modal-lg':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-header"><h2>${esc(title)}</h2><button type="button" data-close aria-label="Cerrar">×</button></div>${body}</section>`;document.body.append(wrap);state.modal=wrap;root.inert=true;wrap.querySelector('[data-close]').onclick=closeModal;wrap.addEventListener('click',e=>{if(e.target===wrap)closeModal();});document.addEventListener('keydown',escapeModal);wrap.querySelector('input,button,textarea')?.focus();
}
function escapeModal(e){if(e.key==='Escape'){closeModal();return;}if(e.key==='Tab'&&state.modal){const els=[...state.modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')].filter(x=>x.offsetParent!==null);if(!els.length)return;const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
function closeModal(){if(state.modal){state.modal.remove();state.modal=null;root.inert=false;const trigger=state.modalTrigger;state.modalTrigger=null;if(trigger?.isConnected)trigger.focus();}document.removeEventListener('keydown',escapeModal);}
function field(name,label,type='text',required=false,extra=''){return `<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" ${required?'required':''} ${extra}></div>`;}
function selectField(name,label,options,required=false){return `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}" ${required?'required':''}>${options.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></div>`;}
function plotOptions(){return [['','Selecciona una parcela'],...rows(state.data.plots).map(p=>[p.id,p.name])];}
function plantingOptions(plotId){return rows(state.data.plantings).filter(p=>String(p.plot_id)===String(plotId)&&p.status==='active').map(p=>[p.id,`${p.crop_name}${p.variety?' · '+p.variety:''}`]);}
const cropKey = value => String(value||'').trim().toLocaleLowerCase('es-ES');
function cropOptions(){const unique=new Map();for(const planting of rows(state.data.plantings)){const name=String(planting.crop_name||'').trim();if(name&&!unique.has(cropKey(name)))unique.set(cropKey(name),name);}return [...unique.values()].sort((a,b)=>a.localeCompare(b,'es')).map(name=>[name,name]);}
function customerOptions(){return [['','Selecciona un cliente'],...rows(state.data.customers).map(c=>[c.id,c.name])];}
function campaignOptions(){return [['','Sin campaña'],...rows(state.data.campaigns).map(c=>[c.id,c.name])];}
const formConfig={
  'new-plot':{title:'Nueva parcela',path:'plots',fields:()=>`${field('name','Nombre de la parcela','text',true)}${selectField('kind','Tipo',[['parcela','Parcela'],['huerto','Huerto'],['plantacion','Plantación']],true)}${field('crop','Cultivo principal')}${field('location_name','Localidad o referencia')}${field('centroid_lat','Latitud','number',false,'step="any" min="-90" max="90"')}${field('centroid_lon','Longitud','number',false,'step="any" min="-180" max="180"')}`},
  'new-campaign':{title:'Nueva campaña',path:'campaigns',fields:()=>`${field('name','Nombre de la campaña','text',true)}${field('start_date','Fecha de inicio','date')}${field('end_date','Fecha de fin','date')}`},
  'new-planting':{title:'Registrar siembra',path:'plantings',fields:()=>`${selectField('plot_id','Parcela',plotOptions(),true)}${selectField('campaign_id','Campaña',campaignOptions())}${field('crop_name','Cultivo','text',true)}${field('variety','Variedad')}${field('planted_at','Fecha de plantación','date')}`},
  'new-task':{title:'Nueva tarea',path:'tasks',fields:()=>`${field('title','Qué hay que hacer','text',true)}${selectField('plot_id','Parcela',plotOptions())}${field('due_at','Fecha prevista','date',true)}${selectField('priority','Prioridad',[['normal','Normal'],['high','Alta'],['low','Baja']])}`},
  'new-activity':{title:'Registrar actividad',path:'activities',fields:()=>`${selectField('plot_id','Parcela',plotOptions(),true)}${selectField('planting_id','Cultivo de la parcela',[['','Selecciona primero una parcela']])}${selectField('kind','Tipo',[['labor','Labor'],['riego','Riego'],['insumo','Insumo'],['incidencia','Incidencia'],['cosecha','Cosecha']],true)}${field('performed_at','Fecha','date',true)}${field('duration_minutes','Duración (minutos)','number',false,'min="0" max="1440" step="1"')}${field('water_liters','Agua utilizada (litros)','number',false,'min="0" step="0.01"')}${field('quantity','Cantidad','number',false,'min="0" step="0.01"')}${field('quantity_unit','Unidad de cantidad','text',false,'placeholder="kg, t, uds, cajas…" maxlength="20"')}<div class="field full"><label for="f-notes">Notas</label><textarea id="f-notes" name="notes" placeholder="Detalles útiles para el seguimiento"></textarea></div>`},
  'new-inventory':{title:'Añadir producto',path:'inventory',fields:()=>`${field('name','Producto','text',true)}${field('unit','Unidad (kg, l, uds...)','text',true)}${field('min_quantity','Mínimo de aviso','number',true,'min="0" step="0.01"')}<label class="check-row full"><input type="checkbox" name="track_lots" id="f-track_lots"> Controlar existencias por lote</label><div class="full" id="crop-association" hidden>${selectField('crop_name','Cultivo asociado para trazabilidad (opcional)',[['','Sin cultivo asociado'],...cropOptions()])}<p class="hint">Para vincular una entrada a una cosecha, asocia este artículo a uno de tus cultivos.</p></div><p class="hint full">El producto se crea con cero existencias. Después registra una entrada para reflejar el stock inicial.</p>`},
  'new-customer':{title:'Nuevo cliente',path:'customers',fields:()=>`${field('name','Nombre','text',true)}${field('email','Correo electrónico','email')}${field('phone','Teléfono','tel')}`},
  'new-order':{title:'Nuevo pedido',path:'orders',fields:()=>`${selectField('customer_id','Cliente',customerOptions(),true)}<div class="full"><h3>Líneas del pedido</h3><p class="hint">Puedes vender sin vincular almacén. Si eliges un artículo y lote, el pedido descontará el stock al guardarse.</p><div id="order-lines"></div><button type="button" class="btn" id="add-order-line" style="margin-top:9px">${icon('plus')} Añadir línea</button><div class="error-banner" style="margin:16px 0 0">El stock vinculado se descontará al crear el pedido. La anulación y devolución automática todavía no están disponibles.</div></div>`}
};
function syncActivityPlanting(form){
  const plotId=form.querySelector('#f-plot_id')?.value,select=form.querySelector('#f-planting_id');if(!select)return;
  const options=plantingOptions(plotId);
  select.innerHTML=`<option value="">${options.length?'Selecciona el cultivo activo':'Sin cultivo activo vinculado'}</option>${options.map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('')}`;
  select.required=options.length>0;
  select.disabled=options.length===0;
}
function initOrderLines(form){
  const box=form.querySelector('#order-lines'),inventory=rows(state.data.inventory).filter(item=>item.track_lots),lotCache=new Map();
  form.orderLotCache=lotCache;
  const itemOptions=inventory.map(item=>`<option value="${esc(item.id)}">${esc(item.name)} · ${esc(item.unit)}</option>`).join('');
  const add=()=>{
    const n=box.children.length+1;
    box.insertAdjacentHTML('beforeend',`<div class="order-line"><div class="field line-description"><label>Concepto ${n}<input data-line="description" required maxlength="200"></label></div><div class="field"><label><span class="line-qty-label">Cantidad</span><input data-line="quantity" type="number" required min="0.001" step="0.001"></label></div><div class="field"><label>Precio unitario (€)<input data-line="unit_price" type="number" required min="0" step="0.01"></label></div><button type="button" class="btn line-remove" data-remove-line aria-label="Quitar línea">×</button><div class="field line-item"><label>Artículo de almacén (opcional)<select data-line="inventory_item_id" ${inventory.length?'':'disabled'}><option value="">Sin descontar almacén</option>${itemOptions}</select></label></div><div class="field line-lot"><label>Lote con saldo<select data-line="lot_code" disabled><option value="">Elige primero un artículo</option></select></label></div><p class="hint line-stock-hint">${inventory.length?'Un lote por línea.':'No hay artículos controlados por lotes; puedes crear el pedido sin vincular stock.'}</p></div>`);
    const row=box.lastElementChild,itemSelect=row.querySelector('[data-line="inventory_item_id"]'),lotSelect=row.querySelector('[data-line="lot_code"]'),hint=row.querySelector('.line-stock-hint');
    row.querySelector('[data-remove-line]').onclick=()=>{if(box.children.length>1)row.remove();};
    itemSelect.onchange=async()=>{
      const itemId=itemSelect.value;lotSelect.disabled=true;lotSelect.required=false;lotSelect.innerHTML='<option value="">Selecciona un artículo</option>';
      if(!itemId){row.querySelector('.line-qty-label').textContent='Cantidad';hint.textContent='Esta línea no descontará existencias.';return;}
      hint.textContent='Consultando lotes disponibles…';
      try{
        let lots=lotCache.get(itemId);
        if(!lots){lots=rows(await api(`/api/inventory/lots?item_id=${encodeURIComponent(itemId)}`));lotCache.set(itemId,lots);}
        if(!row.isConnected||itemSelect.value!==itemId)return;
        const unit=inventory.find(item=>String(item.id)===String(itemId))?.unit||'';
        row.querySelector('.line-qty-label').textContent=`Cantidad (${unit})`;
        lotSelect.innerHTML=`<option value="">Selecciona un lote</option>${lots.map(lot=>`<option value="${esc(lot.lot_code)}">${esc(lot.lot_code)} · ${num(lot.quantity,2)} ${esc(unit)} disponibles</option>`).join('')}`;
        lotSelect.disabled=!lots.length;lotSelect.required=lots.length>0;
        hint.textContent=lots.length?'La cantidad de esta línea se descontará del lote elegido.':'Este artículo no tiene lotes con saldo; elige otro o deja la línea sin vincular.';
      }catch(err){if(!row.isConnected||itemSelect.value!==itemId)return;hint.textContent=`No se pudieron cargar los lotes: ${err.message}`;}
    };
  };
  add();form.querySelector('#add-order-line').onclick=add;
}
function collectOrderLines(form){
  const inventory=rows(state.data.inventory),reserved=new Map();
  return [...form.querySelectorAll('.order-line')].map(row=>{
    const value=name=>row.querySelector(`[data-line="${name}"]`).value;
    const line={description:value('description').trim(),quantity:Number(value('quantity')),unit_price_cents:Math.round(Number(value('unit_price'))*100)};
    const itemId=value('inventory_item_id'),lotCode=value('lot_code');
    if(itemId){
      if(!lotCode)throw new Error(`Selecciona un lote para «${line.description}» o deja la línea sin artículo de almacén.`);
      const item=inventory.find(x=>String(x.id)===String(itemId)),lots=form.orderLotCache?.get(itemId)||[],lot=lots.find(x=>x.lot_code===lotCode);
      if(!item||!lot)throw new Error('No se pudo verificar el saldo del lote elegido. Vuelve a seleccionarlo.');
      const key=`${itemId}:${lotCode}`,total=(reserved.get(key)||0)+line.quantity;reserved.set(key,total);
      if(total>Number(lot.quantity))throw new Error(`Las líneas del lote ${lotCode} suman ${num(total,3)} ${item.unit}; hay ${num(lot.quantity,3)} disponibles.`);
      line.inventory_item_id=itemId;line.lot_code=lotCode;
    }
    return line;
  });
}
function openForm(name){
  const cfg=formConfig[name];if(!cfg)return;
  if((name==='new-activity'||name==='new-task'||name==='new-planting')&&!rows(state.data.plots).length){toast('Crea primero una parcela para asociar el registro.');navigate('plots');return;}
  if(name==='new-order'&&!rows(state.data.customers).length){toast('Crea primero un cliente para el pedido.');navigate('customers');return;}
  const mapSection=name==='new-plot'?`<div class="full"><h3>Delimita tu parcela</h3><p class="hint">Haz clic sobre el mapa para añadir vértices. Puedes introducir coordenadas manualmente en formato [longitud, latitud].</p><div class="map" id="plot-edit-map"></div><div class="map-toolbar"><button type="button" class="btn" id="clear-polygon">Borrar trazado</button><span class="hint">Mínimo 3 puntos</span></div><div class="field"><label for="f-polygon">Vértices del polígono (JSON)</label><textarea id="f-polygon" name="polygon" placeholder="[[-3.7, 40.4], [-3.69, 40.4], [-3.69, 40.41]]"></textarea></div></div>`:'';
  modal(cfg.title,`<form id="entry-form"><div class="form-grid">${cfg.fields()}${mapSection}</div><div id="form-error" class="error" style="display:none;margin-top:12px" role="alert"></div><div class="form-actions"><button type="button" class="btn" id="cancel-form">Cancelar</button><button type="submit" class="btn btn-primary">${name==='new-order'?'Crear pedido':'Guardar'}</button></div></form>`,name==='new-plot'||name==='new-order');
  state.modal.querySelector('#cancel-form').onclick=closeModal;
  if(name==='new-plot'){initMap('plot-edit-map',null,true);state.modal.querySelector('#clear-polygon').onclick=()=>{state.modal.querySelector('#f-polygon').value='';window.clearCurrentDraw?.();};}
  if(name==='new-order')initOrderLines(state.modal.querySelector('#entry-form'));
  if(name==='new-inventory'){const toggle=state.modal.querySelector('#f-track_lots'),association=state.modal.querySelector('#crop-association'),select=state.modal.querySelector('#f-crop_name');const update=()=>{association.hidden=!toggle.checked;select.disabled=!toggle.checked;if(!toggle.checked)select.value='';};toggle.onchange=update;update();}
  if(name==='new-activity'){
    state.modal.querySelector('#f-performed_at').value=todayISO();
    const form=state.modal.querySelector('#entry-form'),plot=form.querySelector('#f-plot_id'),quantity=form.querySelector('#f-quantity'),unit=form.querySelector('#f-quantity_unit');
    plot.onchange=()=>syncActivityPlanting(form);
    quantity.oninput=()=>{unit.required=quantity.value!=='';if(!unit.required){unit.value='';quantity.required=false;}};
    unit.oninput=()=>{quantity.required=unit.value!=='';};
    syncActivityPlanting(form);
  }
  if(name==='new-task')state.modal.querySelector('#f-due_at').value=todayISO();
  state.modal.querySelector('#entry-form').onsubmit=async e=>{e.preventDefault();const form=e.target,submit=form.querySelector('[type=submit]');submit.disabled=true;const raw=Object.fromEntries(new FormData(form));let data={...raw};
    try{
      for(const [key,val] of Object.entries(data))if(val==='')delete data[key];
      if(name==='new-plot'){
        if(data.polygon)data.polygon=parsePolygon(data.polygon);else delete data.polygon;
        for(const k of ['centroid_lat','centroid_lon'])if(data[k]!=null)data[k]=Number(data[k]);
      }
      if(name==='new-task'&&data.due_at)data.due_at=new Date(data.due_at+'T12:00:00').toISOString();
      if(name==='new-activity'){
        if(data.performed_at)data.performed_at=new Date(data.performed_at+'T12:00:00').toISOString();
        for(const k of ['duration_minutes','water_liters','quantity'])if(data[k]!=null)data[k]=Number(data[k]);
      }
      if(name==='new-inventory'){data.min_quantity=Number(data.min_quantity);data.track_lots=Boolean(raw.track_lots);if(!data.track_lots)delete data.crop_name;}
      if(name==='new-order')data.lines=collectOrderLines(form);
      const request={method:'POST',body:JSON.stringify(data)};
      if(name==='new-order'){
        if(form.orderSubmissionBody!==request.body){form.orderSubmissionBody=request.body;form.orderIdempotencyKey=crypto.randomUUID();}
        request.headers={'Idempotency-Key':form.orderIdempotencyKey};
      }
      await api(`/api/${cfg.path}`,request);closeModal();toast('Guardado correctamente');await navigate(name==='new-plot'?'plots':name==='new-planting'?'campaigns':cfg.path);
    }catch(err){const x=state.modal?.querySelector('#form-error');if(x){x.textContent=err.message;x.style.display='block';}}finally{submit.disabled=false;}
  };
}
function parsePolygon(input){let obj=JSON.parse(input);let pts=Array.isArray(obj)?obj:obj?.coordinates?.[0];if(!Array.isArray(pts)||pts.length<3)throw new Error('El polígono necesita al menos tres coordenadas.');pts=pts.map(x=>{if(!Array.isArray(x)||x.length<2||!Number.isFinite(Number(x[0]))||!Number.isFinite(Number(x[1]))||Math.abs(Number(x[0]))>180||Math.abs(Number(x[1]))>90)throw new Error('Coordenadas no válidas. Usa [longitud, latitud].');return [Number(x[0]),Number(x[1])];});if(pts[0][0]!==pts.at(-1)[0]||pts[0][1]!==pts.at(-1)[1])pts.push([...pts[0]]);return {type:'Polygon',coordinates:[pts]};}

function openPlot(id){const p=rows(state.data.plots).find(x=>String(x.id)===String(id));if(!p)return;const poly=p.polygon?.coordinates?.[0]||[];const activePlantings=rows(state.data.plantings).filter(x=>x.plot_id===id&&x.status==='active').sort((a,b)=>String(b.planted_at||'').localeCompare(String(a.planted_at||'')));modal(p.name,`<div class="detail-grid"><div><div class="detail-label">Cultivo activo</div><div class="detail-value">${esc(activePlantings.length?activePlantings.map(x=>x.crop_name+(x.variety?' · '+x.variety:'')).join(', '):p.crop||'Sin definir')}</div></div><div><div class="detail-label">Tipo</div><div class="detail-value">${esc(p.kind||'Parcela')}</div></div><div><div class="detail-label">Superficie</div><div class="detail-value">${p.area_ha==null?'Pendiente':num(p.area_ha,2)+' ha'}</div></div><div><div class="detail-label">Ubicación</div><div class="detail-value">${esc(p.location_name||'Pendiente')}</div></div><div class="wide"><div class="detail-label" style="margin-bottom:8px">Delimitación</div><div class="map" id="plot-detail-map"></div><p class="hint" style="margin-top:9px">${poly.length?`${poly.length-1} vértices registrados`:'Sin polígono registrado'}</p></div></div><div class="form-actions"><button class="btn btn-primary" id="add-plot-activity">Registrar actividad</button></div>`,true);initMap('plot-detail-map',p,false);state.modal.querySelector('#add-plot-activity').onclick=async()=>{closeModal();await navigate('activities');openForm('new-activity');const select=state.modal?.querySelector('#f-plot_id');if(select){select.value=id;select.dispatchEvent(new Event('change'));}};}
async function openInventory(id){
  const item=rows(state.data.inventory).find(x=>String(x.id)===String(id));if(!item)return;
  const harvests=item.crop_name?rows(state.data.activities).filter(a=>a.kind==='cosecha'&&a.quantity!=null&&a.quantity_unit===item.unit&&rows(state.data.plantings).some(p=>String(p.id)===String(a.planting_id)&&cropKey(p.crop_name)===cropKey(item.crop_name))):[];
  modal(item.name,`<p class="intro">Disponible: <strong>${num(item.quantity,2)} ${esc(item.unit)}</strong> · Mínimo: ${num(item.min_quantity,2)} ${esc(item.unit)}</p>${item.track_lots?`<p class="hint">Control por lote activo.${item.crop_name?' Cultivo asociado: '+esc(item.crop_name):' Sin cultivo asociado; no se puede vincular una entrada a una cosecha.'}</p>`:''}<div id="lot-balances"></div><div id="movement-history" style="margin:18px 0">Cargando movimientos…</div>${canManage()?`<form id="movement-form"><h3>Registrar movimiento</h3><div class="form-grid">${selectField('direction','Tipo',[['in','Entrada'],['out','Salida']],true)}${field('amount',`Cantidad (${esc(item.unit)})`,'number',true,'min="0.001" step="0.001"')}${field('reason','Motivo','text',true)}<div class="full" id="lot-field"></div><div class="full" id="harvest-field"></div></div><div id="movement-error" class="error" role="alert" style="display:none;margin-top:12px"></div><p class="hint">Las salidas vinculadas a pedidos aparecen automáticamente en este historial.</p><div class="form-actions"><button class="btn btn-primary" type="submit">Guardar movimiento</button></div></form>`:''}`,true);
  const dialog=state.modal;
  const results=await Promise.allSettled([api(`/api/inventory/${encodeURIComponent(id)}/movements`),item.track_lots?api(`/api/inventory/lots?item_id=${encodeURIComponent(id)}`):Promise.resolve([])]);
  if(!dialog.isConnected)return;
  const history=dialog.querySelector('#movement-history');
  if(results[0].status==='fulfilled'){
    const movements=rows(results[0].value);
    history.innerHTML=`<h3>Historial de movimientos</h3>${movements.length?`<div class="list">${movements.map(m=>{const source=harvests.find(a=>String(a.id)===String(m.source_activity_id));return `<div class="list-row"><div><strong>${esc(m.reason)}</strong><small>${fmtDate(m.created_at,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}${m.lot_code?' · Lote '+esc(m.lot_code):''}${source?' · Cosecha en '+esc(plotName(source.plot_id)):''}</small>${m.order_id?(canSales()?`<button class="movement-order-link" type="button" data-linked-order="${esc(m.order_id)}">Ver pedido #${esc(String(m.order_id).slice(0,8))} →</button>`:`<small>Pedido #${esc(String(m.order_id).slice(0,8))}</small>`):''}</div><span class="chip ${Number(m.delta)<0?'warn':''}">${Number(m.delta)>0?'+':''}${num(m.delta,2)} ${esc(item.unit)}</span></div>`;}).join('')}</div>`:empty('Sin movimientos','Las entradas y salidas aparecerán aquí.')}`;
    history.querySelectorAll('[data-linked-order]').forEach(button=>button.onclick=async()=>{const orderId=button.dataset.linkedOrder;closeModal();await navigate('orders');openOrder(orderId);});
  }else history.innerHTML=`<div class="error">${esc(results[0].reason.message)}</div>`;
  const lotResult=results[1],lots=lotResult.status==='fulfilled'?rows(lotResult.value):[];
  if(item.track_lots){const box=dialog.querySelector('#lot-balances');box.innerHTML=lotResult.status==='fulfilled'?`<h3>Lotes disponibles</h3>${lots.length?`<div class="lot-grid">${lots.map(l=>`<div class="lot-balance"><strong>${esc(l.lot_code)}</strong><span>${num(l.quantity,2)} ${esc(item.unit)}</span></div>`).join('')}</div>`:empty('Sin saldo por lote','Registra una entrada para crear el primer lote.')}`:`<div class="error">No se pudieron cargar los lotes: ${esc(lotResult.reason.message)}</div>`;}
  const form=dialog.querySelector('#movement-form');if(!form)return;
  const updateMovementFields=()=>{
    const direction=form.querySelector('#f-direction').value,lotBox=form.querySelector('#lot-field'),harvestBox=form.querySelector('#harvest-field');
    if(item.track_lots){
      lotBox.innerHTML=direction==='in'?field('lot_code','Código del lote','text',true,'maxlength="80" placeholder="Ej. COSECHA-2026-01"'):`<div class="field"><label for="f-lot_code">Lote de salida</label><select id="f-lot_code" name="lot_code" required><option value="">Selecciona un lote con saldo</option>${lots.map(l=>`<option value="${esc(l.lot_code)}">${esc(l.lot_code)} · ${num(l.quantity,2)} ${esc(item.unit)} disponibles</option>`).join('')}</select></div>`;
    }else lotBox.innerHTML='';
    harvestBox.innerHTML=item.track_lots&&direction==='in'?(item.crop_name?(harvests.length?selectField('source_activity_id','Origen: cosecha registrada (opcional)',[['','Sin cosecha vinculada'],...harvests.map(a=>[a.id,`${plotName(a.plot_id)} · ${plantingName(a.planting_id)} · ${fmtDate(a.performed_at)}`])]):'<p class="hint">No hay cosechas registradas de este cultivo y con la unidad del artículo.</p>'):'<p class="hint">Para vincular una cosecha, crea un artículo con un cultivo asociado.</p>'):'';
  };
  form.querySelector('#f-direction').onchange=updateMovementFields;updateMovementFields();
  form.onsubmit=async e=>{
    e.preventDefault();const raw=Object.fromEntries(new FormData(form)),amount=Number(raw.amount),delta=raw.direction==='out'?-amount:amount,button=form.querySelector('[type=submit]');
    if(item.track_lots&&lotResult.status!=='fulfilled'){toast('No se puede registrar el movimiento sin consultar los lotes.');return;}
    const selected=lots.find(l=>l.lot_code===raw.lot_code);
    if(item.track_lots&&raw.direction==='out'&&selected&&amount>Number(selected.quantity)){const box=form.querySelector('#movement-error');box.textContent='La salida supera el saldo disponible en ese lote.';box.style.display='block';return;}
    button.disabled=true;
    try{
      const body={item_id:id,delta,reason:raw.reason};if(item.track_lots)body.lot_code=raw.lot_code;if(raw.direction==='in'&&raw.source_activity_id)body.source_activity_id=raw.source_activity_id;
      await api('/api/inventory/movements',{method:'POST',body:JSON.stringify(body)});toast('Movimiento registrado');closeModal();await navigate('inventory');openInventory(id);
    }catch(err){const box=dialog.querySelector('#movement-error');if(box){box.textContent=err.message;box.style.display='block';}}finally{button.disabled=false;}
  };
}
async function openOrder(id){
  const order=rows(state.data.orders).find(x=>String(x.id)===String(id));if(!order)return;
  modal(`Pedido #${order.id.slice(0,8)}`,`<p class="intro">${esc(customerName(order.customer_id))} · ${fmtDate(order.created_at)} · ${money(order.total_cents)}</p><div id="order-detail-lines" style="margin-top:20px">Cargando líneas…</div>`,true);
  const dialog=state.modal;
  try{
    const lines=rows(await api(`/api/orders/${encodeURIComponent(id)}/lines`));if(!dialog.isConnected)return;
    const items=rows(state.data.inventory);
    dialog.querySelector('#order-detail-lines').innerHTML=lines.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Concepto</th><th>Cantidad</th><th>Precio unidad</th><th>Almacén</th><th>Lote</th></tr></thead><tbody>${lines.map(line=>{const item=items.find(x=>String(x.id)===String(line.inventory_item_id));return `<tr><td><strong>${esc(line.description)}</strong></td><td>${num(line.quantity,3)}${line.unit||item?.unit?' '+esc(line.unit||item?.unit):''}</td><td>${money(line.unit_price_cents)}</td><td>${item?esc(item.name):'Sin vínculo'}</td><td>${line.lot_code?`<span class="chip">${esc(line.lot_code)}</span>`:'—'}</td></tr>`;}).join('')}</tbody></table></div><p class="hint">Las líneas vinculadas ya descontaron sus lotes al crear este pedido. La anulación y devolución automática quedan pendientes.</p>`:empty('Sin líneas','No se encontraron líneas para este pedido.');
  }catch(err){if(dialog.isConnected)dialog.querySelector('#order-detail-lines').innerHTML=`<div class="error">${esc(err.message)}</div>`;}
}
function openPayment(id){
  const order=rows(state.data.orders).find(x=>String(x.id)===String(id));if(!order)return;
  const due=order.total_cents-order.paid_cents,key=crypto.randomUUID();
  modal('Registrar cobro',`<p class="intro">Pedido #${esc(order.id.slice(0,8))} · Saldo pendiente: <strong>${money(due)}</strong></p><div id="payment-history" style="margin-top:16px">Cargando historial…</div><form id="payment-form" style="margin-top:20px"><div class="field"><label for="payment-amount">Importe recibido (€)</label><input id="payment-amount" name="amount" type="number" min="0.01" max="${(due/100).toFixed(2)}" step="0.01" required></div><p class="hint">Registra únicamente un cobro que ya has recibido. Esta acción no procesa pagos bancarios.</p><div id="payment-error" class="error" role="alert" style="display:none"></div><div class="form-actions"><button type="submit" class="btn btn-primary">Guardar cobro</button></div></form>`);
  api(`/api/orders/${encodeURIComponent(id)}/payments`).then(data=>{const target=state.modal?.querySelector('#payment-history');if(!target)return;const list=rows(data);target.innerHTML=list.length?`<h3>Cobros registrados</h3><div class="list">${list.map(p=>`<div class="list-row"><div><small>${fmtDate(p.created_at)}</small></div><strong>${money(p.amount_cents)}</strong></div>`).join('')}</div>`:'<p class="hint">Aún no hay cobros registrados.</p>';}).catch(e=>{const target=state.modal?.querySelector('#payment-history');if(target)target.innerHTML=`<div class="error">${esc(e.message)}</div>`;});
  state.modal.querySelector('#payment-form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('[type=submit]');submit.disabled=true;try{const cents=Math.round(Number(new FormData(e.target).get('amount'))*100);await api(`/api/orders/${encodeURIComponent(id)}/payments`,{method:'POST',headers:{'Idempotency-Key':key},body:JSON.stringify({amount_cents:cents})});closeModal();toast('Cobro registrado');await navigate('orders');}catch(err){const box=state.modal?.querySelector('#payment-error');if(box){box.textContent=err.message;box.style.display='block';}}finally{submit.disabled=false;}};
}
function openPasswordChange(){modal('Cambiar contraseña',`<form id="password-form"><div class="form-grid">${field('current_password','Contraseña actual','password',true)}${field('new_password','Nueva contraseña','password',true,'minlength="12"')}</div><p class="hint">La nueva contraseña debe tener al menos 12 caracteres.</p><div id="password-error" class="error" role="alert" style="display:none"></div><div class="form-actions"><button type="submit" class="btn btn-primary">Actualizar contraseña</button></div></form>`);state.modal.querySelector('#password-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;try{await api('/api/change-password',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});closeModal();state.me=null;state.data={};state.authMode='login';location.hash='';renderAuth('','Contraseña actualizada; inicia sesión de nuevo.');}catch(err){const x=state.modal?.querySelector('#password-error');if(x){x.textContent=err.message;x.style.display='block';}}finally{button.disabled=false;}};}
function openMemberForm(){modal('Añadir usuario',`<form id="member-form"><div class="form-grid">${field('name','Nombre','text',true)}${field('email','Correo electrónico','email',true)}${selectField('role','Rol',[['manager','Gestión'],['worker','Campo'],['sales','Ventas'],['viewer','Consulta']],true)}</div><p class="hint">Se generará una contraseña temporal. Mowapp la mostrará una sola vez para que puedas entregarla de forma segura.</p><div id="member-error" class="error" role="alert" style="display:none"></div><div class="form-actions"><button type="submit" class="btn btn-primary">Crear usuario</button></div></form>`);state.modal.querySelector('#member-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;try{const result=await api('/api/admin/members',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});modal('Usuario creado',`<p>El usuario ya tiene acceso al espacio. Copia ahora su contraseña temporal y entrégasela por un canal seguro.</p><div class="field"><label for="temporary-password">Contraseña temporal</label><input id="temporary-password" value="${esc(result.temporary_password)}" readonly></div><p class="hint">Esta contraseña dejará de estar visible al cerrar esta ventana. El usuario deberá cambiarla al entrar.</p><div class="form-actions"><button class="btn btn-primary" id="temp-done">Entendido</button></div>`);state.modal.querySelector('#temp-done').onclick=async()=>{closeModal();await navigate('settings');};}catch(err){const x=state.modal?.querySelector('#member-error');if(x){x.textContent=err.message;x.style.display='block';}}finally{button.disabled=false;}};}
let leafletPromise=null;
function ensureLeaflet(){if(window.L)return Promise.resolve(window.L);if(!leafletPromise){leafletPromise=new Promise((resolve,reject)=>{const link=document.createElement('link');link.rel='stylesheet';link.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';link.integrity='sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';link.crossOrigin='anonymous';document.head.append(link);const script=document.createElement('script');script.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';script.integrity='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';script.crossOrigin='anonymous';script.onload=()=>resolve(window.L);script.onerror=()=>reject(new Error('No se pudo cargar el mapa'));document.head.append(script);});}return leafletPromise;}
let mapLibrePromise=null;
function ensureMapLibre(){if(window.maplibregl)return Promise.resolve(window.maplibregl);if(!mapLibrePromise){mapLibrePromise=new Promise((resolve,reject)=>{const link=document.createElement('link');link.rel='stylesheet';link.href='/assets/vendor/maplibre-gl-5.12.0/maplibre-gl.css';document.head.append(link);const script=document.createElement('script');script.src='/assets/vendor/maplibre-gl-5.12.0/maplibre-gl.js';script.onload=()=>resolve(window.maplibregl);script.onerror=()=>reject(new Error('No se pudo cargar MapLibre'));document.head.append(script);});}return mapLibrePromise;}
function mapUnavailable(box,p,editable){const pts=p?.polygon?.coordinates?.[0]||[];box.innerHTML=`<div class="map-fallback"><div><strong>Mapa no disponible</strong><span>${editable?'Puedes introducir los vértices en el campo de coordenadas.':pts.length?`Polígono registrado: ${esc(pts.map(x=>`${num(x[1],5)}, ${num(x[0],5)}`).join(' · '))}`:'Esta parcela aún no tiene un polígono registrado.'}</span></div></div>`;}
function setPlotCoordinates(lng,lat,pts){const input=state.modal?.querySelector('#f-polygon');if(input)input.value=JSON.stringify(pts);const latInput=state.modal?.querySelector('#f-centroid_lat'),lonInput=state.modal?.querySelector('#f-centroid_lon');if(latInput&&!latInput.value){latInput.value=lat.toFixed(6);lonInput.value=lng.toFixed(6);}}
async function initVectorMap(box,p,editable,style){
  const M=await ensureMapLibre();if(!box.isConnected)return;
  box.innerHTML='';const lat=Number(p?.centroid_lat),lon=Number(p?.centroid_lon),center=Number.isFinite(lat)&&Number.isFinite(lon)&&p?.centroid_lat!=null?[lon,lat]:[-3.7,40.2];
  const map=new M.Map({container:box,style,center,zoom:p?.centroid_lat!=null?13:5,dragRotate:false,pitchWithRotate:false});
  map.addControl(new M.NavigationControl({showCompass:false}),'top-left');
  const existing=p?.polygon?.coordinates?.[0]||[],pts=[];
  const geometry=()=>{const features=[];if(pts.length>=3)features.push({type:'Feature',geometry:{type:'Polygon',coordinates:[[...pts,pts[0]]]},properties:{}});else if(pts.length===2)features.push({type:'Feature',geometry:{type:'LineString',coordinates:pts},properties:{}});for(const point of pts)features.push({type:'Feature',geometry:{type:'Point',coordinates:point},properties:{}});return {type:'FeatureCollection',features};};
  const draw=()=>map.getSource('mowapp-plot')?.setData(geometry());
  window.clearCurrentDraw=()=>{pts.length=0;draw();};
  map.on('load',()=>{
    if(!box.isConnected){map.remove();return;}
    map.addSource('mowapp-plot',{type:'geojson',data:geometry()});
    map.addLayer({id:'mowapp-fill',type:'fill',source:'mowapp-plot',filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':'#a8c982','fill-opacity':0.5}});
    map.addLayer({id:'mowapp-outline',type:'line',source:'mowapp-plot',filter:['any',['==',['geometry-type'],'Polygon'],['==',['geometry-type'],'LineString']],paint:{'line-color':'#386c46','line-width':3}});
    map.addLayer({id:'mowapp-points',type:'circle',source:'mowapp-plot',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':5,'circle-color':'#e4ed9a','circle-stroke-color':'#275a3b','circle-stroke-width':2}});
    if(existing.length){pts.push(...existing.slice(0,-1).map(v=>[Number(v[0]),Number(v[1])]));draw();const bounds=new M.LngLatBounds();pts.forEach(v=>bounds.extend(v));map.fitBounds(bounds,{padding:25,maxZoom:17,duration:0});}
    map.resize();
  });
  if(editable)map.on('click',e=>{pts.push([Number(e.lngLat.lng.toFixed(6)),Number(e.lngLat.lat.toFixed(6))]);draw();setPlotCoordinates(e.lngLat.lng,e.lngLat.lat,pts);});
  setTimeout(()=>{if(box.isConnected)map.resize();},70);
}
async function initMap(id,p,editable){const box=state.modal?.querySelector(`#${id}`);if(!box)return;const style=state.me?.map?.style_url,tile=state.me?.map?.tile_url;if(!style&&!tile){mapUnavailable(box,p,editable);return;}box.innerHTML='<div class="skeleton" style="height:100%"></div>';
  if(style){try{await initVectorMap(box,p,editable,style);}catch(e){mapUnavailable(box,p,editable);}return;}
  try{const L=await ensureLeaflet();if(!box.isConnected)return;box.innerHTML='';const lat=Number(p?.centroid_lat),lon=Number(p?.centroid_lon),center=Number.isFinite(lat)&&Number.isFinite(lon)&&p?.centroid_lat!=null?[lat,lon]:[40.2,-3.7];const map=L.map(box).setView(center,p?.centroid_lat!=null?13:5);L.tileLayer(tile,{attribution:state.me?.map?.attribution||'',maxZoom:19}).addTo(map);const layer=L.featureGroup().addTo(map);window.currentDrawLayer=layer;const existing=p?.polygon?.coordinates?.[0];if(existing?.length){L.polygon(existing.map(v=>[v[1],v[0]]),{color:'#386c46',fillColor:'#a8c982'}).addTo(layer);map.fitBounds(layer.getBounds(),{padding:[25,25]});}
    if(editable){const pts=[];window.clearCurrentDraw=()=>{pts.length=0;layer.clearLayers();};map.on('click',e=>{pts.push([Number(e.latlng.lng.toFixed(6)),Number(e.latlng.lat.toFixed(6))]);layer.clearLayers();pts.forEach(v=>L.circleMarker([v[1],v[0]],{radius:5,color:'#275a3b',fillColor:'#e4ed9a',fillOpacity:1}).addTo(layer));if(pts.length>=3)L.polygon(pts.map(v=>[v[1],v[0]]),{color:'#386c46',fillColor:'#a8c982'}).addTo(layer);setPlotCoordinates(e.latlng.lng,e.latlng.lat,pts);});}
    setTimeout(()=>map.invalidateSize(),70);
  }catch(e){box.innerHTML=`<div class="map-fallback"><div><strong>Mapa no disponible</strong><span>Introduce las coordenadas manualmente.</span></div></div>`;}
}
window.addEventListener('hashchange',()=>{if(state.me&&location.hash.slice(1)!==state.page)navigate(location.hash.slice(1),false);});
init();





