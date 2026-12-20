import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const CITY_STORAGE_KEY='ttfbb-weather-city-v1';
const UNIT_STORAGE_KEY='ttfbb-weather-unit-v1';
function readStoredCity(){
 try{
  const saved=JSON.parse(localStorage.getItem(CITY_STORAGE_KEY)||'null');
  if(saved&&Number.isFinite(saved.lat)&&Number.isFinite(saved.lon)&&typeof saved.city==='string')return saved;
 }catch(error){console.warn('Saved city unavailable:',error);}
 return null;
}
const savedCity=readStoredCity();
const state = { lat:savedCity?.lat??55.7558, lon:savedCity?.lon??37.6173, city:savedCity?.city??'Москва', country:savedCity?.country??'Россия', celsius:localStorage.getItem(UNIT_STORAGE_KEY)!=='fahrenheit', data:null, scene:null, renderer:null, particles:null, particleType:'rain', clock:null };
const weatherText = {0:'Ясное небо',1:'Преимущественно ясно',2:'Переменная облачность',3:'Пасмурно',45:'Туман',48:'Изморозь',51:'Лёгкая морось',53:'Морось',55:'Сильная морось',56:'Ледяная морось',57:'Сильная ледяная морось',61:'Небольшой дождь',63:'Дождь',65:'Сильный дождь',66:'Ледяной дождь',67:'Сильный ледяной дождь',71:'Небольшой снег',73:'Снег',75:'Сильный снег',77:'Снежная крупа',80:'Ливень',81:'Сильный ливень',82:'Очень сильный ливень',85:'Снегопад',86:'Сильный снегопад',95:'Гроза',96:'Гроза с градом',99:'Сильная гроза'};
const weatherIcon = (code,day=true) => code===0?(day?'☀':'☾'):[1,2].includes(code)?(day?'◐':'☾'):[3,45,48].includes(code)?'☁':[51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)?'☂':[71,73,75,77,85,86].includes(code)?'❄':[95,96,99].includes(code)?'ϟ':'◌';
const describe = code => weatherText[code] || 'Переменная погода';
const formatTime = value => value ? new Date(value).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}) : '—:—';
const localTime = value => new Date(value).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const toast = message => { const el=$('toast'); el.textContent=message; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2600); };

function setCity(name,country,lat,lon){
 state.city=name;state.country=country||'';state.lat=lat;state.lon=lon;
 try{localStorage.setItem(CITY_STORAGE_KEY,JSON.stringify({city:state.city,country:state.country,lat:state.lat,lon:state.lon}));}
 catch(error){console.warn('Could not save selected city:',error);toast('Город выбран, но браузер не разрешил сохранить его.');}
 $('locationName').textContent=[name,country].filter(Boolean).join(', '); $('citySearch').value=''; $('searchResults').classList.remove('show'); loadWeather();
}
async function searchCity(){
 const q=$('citySearch').value.trim(); if(!q)return;
 $('searchBtn').textContent='…';
 try{
  const response=await fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(q)+'&count=6&language=ru&format=json');
  if(!response.ok)throw new Error('Поиск временно недоступен');
  const data=await response.json(); const results=data.results||[];
  if(!results.length){toast('Город не найден. Попробуйте другое название.');return;}
  $('searchResults').innerHTML=results.map((p,i)=>'<button class="search-result" data-index="'+i+'"><span>'+escapeHtml(p.name)+'</span><small>'+escapeHtml([p.admin1,p.country].filter(Boolean).join(', '))+'</small></button>').join('');
  $('searchResults').classList.add('show');
  [...$('searchResults').querySelectorAll('button')].forEach((button,i)=>button.addEventListener('click',()=>{const p=results[i];setCity(p.name,p.country,p.latitude,p.longitude)}));
 }catch(error){toast(error.message||'Не удалось выполнить поиск');}
 finally{$('searchBtn').textContent='НАЙТИ';}
}
function escapeHtml(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function loadWeather(){
 $('updatedAt').textContent='ПОЛУЧАЕМ СВЕЖИЕ ДАННЫЕ…';
 const params=new URLSearchParams({latitude:state.lat,longitude:state.lon,current:'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,cloud_cover',hourly:'temperature_2m,precipitation_probability,weather_code,visibility,uv_index',daily:'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max',timezone:'auto',forecast_days:'7'});
 try{
  const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params);
  if(!response.ok)throw new Error('Сервис прогноза временно недоступен');
  state.data=await response.json(); renderWeather(); $('updatedAt').textContent='ОБНОВЛЕНО В '+localTime(new Date())+' · ПРОГНОЗ LIVE';
 }catch(error){$('updatedAt').textContent='НЕ УДАЛОСЬ ОБНОВИТЬ ДАННЫЕ';toast(error.message||'Ошибка загрузки прогноза');}
}
function renderWeather(){
 const d=state.data,c=d.current,h=d.hourly,day=d.daily,code=c.weather_code,isDay=!!c.is_day;
 const temp=state.celsius?Math.round(c.temperature_2m):Math.round(c.temperature_2m*9/5+32);
 $('temperature').textContent=temp+'°';$('unitLabel').textContent=state.celsius?'C':'F';
 $('condition').textContent=describe(code);$('weatherSymbol').textContent=weatherIcon(code,isDay);
 $('feelsLike').textContent=Math.round(state.celsius?c.apparent_temperature:c.apparent_temperature*9/5+32)+'°';
 $('weatherDescription').textContent=descriptionFor(code,c.wind_speed_10m,c.relative_humidity_2m);
 $('locationName').textContent=[state.city,state.country].filter(Boolean).join(', ');
 $('locationDate').textContent=new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'}).format(new Date());
 $('windValue').textContent=Math.round(c.wind_speed_10m)+' км/ч';$('windDirection').textContent='НАПРАВЛЕНИЕ · '+direction(c.wind_direction_10m);
 $('windArrow').style.transform='rotate('+c.wind_direction_10m+'deg)';
 $('humidityValue').textContent=Math.round(c.relative_humidity_2m)+'%';$('humidityBar').style.width=c.relative_humidity_2m+'%';
 $('pressureValue').textContent=Math.round(c.pressure_msl)+' hPa';
 const hourIndex=Math.max(0,h.time.findIndex(t=>new Date(t)>=new Date()));
 const rain=Math.round(h.precipitation_probability[hourIndex]||0);$('rainValue').textContent=rain+'%';$('rainBar').style.width=rain+'%';
 $('visibilityValue').textContent=(h.visibility[hourIndex]/1000).toFixed(1)+' км';
 const uv=Number(day.uv_index_max[0]||0);$('uvValue').textContent=uv.toFixed(1);$('uvBar').style.left=Math.min(96,uv/12*100)+'%';$('uvLabel').textContent=uv<3?'НИЗКИЙ УРОВЕНЬ':uv<6?'УМЕРЕННЫЙ УРОВЕНЬ':uv<8?'ВЫСОКИЙ УРОВЕНЬ':'ОЧЕНЬ ВЫСОКИЙ';
 renderHourly(h,hourIndex);renderWeek(day);renderSun(day);renderComfort(c,h,day,hourIndex);
 setWeatherScene(code,isDay);
}

function renderComfort(current,hourly,daily,hourIndex){
 const temp=current.temperature_2m,feels=current.apparent_temperature,humidity=current.relative_humidity_2m,wind=current.wind_speed_10m,rain=hourly.precipitation_probability[hourIndex]||0,uv=daily.uv_index_max[0]||0,cloud=current.cloud_cover||0;
 let score=100;
 const thermal=Math.abs(feels-21);score-=Math.max(0,thermal-3)*2.5;
 score-=Math.max(0,humidity-60)*.28;score-=Math.max(0,35-humidity)*.16;
 score-=Math.max(0,wind-18)*1.15;score-=rain*.22;score-=Math.max(0,uv-6)*1.2;
 if(current.weather_code>=95)score-=18;else if([65,67,82,86].includes(current.weather_code))score-=12;else if([61,63,71,73,75,80,81,85].includes(current.weather_code))score-=7;
 score=Math.max(0,Math.min(100,Math.round(score)));
 let label,advice,color;
 if(score>=82){label='ОЧЕНЬ КОМФОРТНО';advice='Отличные условия для прогулки и дел на улице.';color='#8ce2bd';}
 else if(score>=65){label='КОМФОРТНО';advice='В целом приятная погода. Ориентируйтесь на ощущаемую температуру.';color='#b9e5a0';}
 else if(score>=45){label='УМЕРЕННО';advice='Может понадобиться дополнительный слой одежды или зонт.';color='#e9d47b';}
 else if(score>=25){label='НЕ ОЧЕНЬ КОМФОРТНО';advice='Лучше подготовиться к ветру, осадкам или температуре.';color='#efb17b';}
 else{label='НЕКОМФОРТНО';advice='По возможности сократите время на улице и оденьтесь по условиям.';color='#ed8e8e';}
 $('comfortValue').textContent=score+'/100';$('comfortLabel').textContent=label;$('comfortAdvice').textContent=advice;$('comfortBar').style.width=score+'%';$('comfortBar').style.background='linear-gradient(90deg,'+color+',#d9f4ff)';
 $('heroComfortText').textContent=label;$('heroComfort').style.borderColor=color+'66';const comfortDot=$('heroComfort').querySelector('.comfort-dot');if(comfortDot){comfortDot.style.background=color;comfortDot.style.color=color;}
 $('comfortCard').style.setProperty('--comfort-color',color);
}

function descriptionFor(code,wind,humidity){
 if(code>=95)return 'Небо наполнено энергией грозы. Следите за изменениями атмосферы.';
 if([71,73,75,77,85,86].includes(code))return 'Мягкий зимний воздух и снег меняют городской пейзаж.';
 if([51,53,55,61,63,65,80,81,82].includes(code))return 'Дождь задаёт ритм городу. Не забудьте зонт перед выходом.';
 if(code===0)return 'Чистое небо и открытый горизонт. Хороший момент, чтобы выйти на улицу.';
 if(code===3)return 'Плотная облачность укрыла небо. Свет сегодня мягкий и рассеянный.';
 return wind>30?'Ветер заметно меняет ощущение температуры. Одевайтесь по погоде.':humidity>80?'В воздухе много влаги — ощущается прохладнее.':'Атмосфера меняется каждый час. Следите за прогнозом.';
}
function direction(deg){return ['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'][Math.round(deg/45)%8];}
function renderHourly(h,start){
 const indices=Array.from({length:24},(_,i)=>start+i).filter(i=>i<h.time.length).filter((i,n)=>n%2===0).slice(0,8);
 $('hourlyTrack').innerHTML=indices.map((i,n)=>'<article class="hour-card"><span class="hour-time">'+(n===0?'СЕЙЧАС':formatTime(h.time[i]))+'</span><span class="hour-icon">'+weatherIcon(h.weather_code[i],true)+'</span><strong>'+Math.round(state.celsius?h.temperature_2m[i]:h.temperature_2m[i]*9/5+32)+'°</strong><small>ДОЖДЬ '+Math.round(h.precipitation_probability[i]||0)+'%</small></article>').join('');
}
function renderWeek(d){
 const days=['ВС','ПН','ВТ','СР','ЧТ','ПТ','СБ'];
 $('weekList').innerHTML=d.time.map((date,i)=>{const dt=new Date(date+'T12:00:00');const max=state.celsius?d.temperature_2m_max[i]:d.temperature_2m_max[i]*9/5+32;const min=state.celsius?d.temperature_2m_min[i]:d.temperature_2m_min[i]*9/5+32;return '<div class="day-row"><span class="day-name">'+(i===0?'СЕГОДНЯ':days[dt.getDay()])+'</span><span class="day-date">'+dt.toLocaleDateString('ru-RU',{day:'numeric',month:'short'})+'</span><span class="day-icon">'+weatherIcon(d.weather_code[i],true)+'</span><span class="day-condition">'+describe(d.weather_code[i])+'</span><span class="day-temps">'+Math.round(max)+'° <span>'+Math.round(min)+'°</span></span></div>';}).join('');
}
function renderSun(d){
 $('sunrise').textContent=formatTime(d.sunrise[0]);$('sunset').textContent=formatTime(d.sunset[0]);
 const now=new Date(),rise=new Date(d.sunrise[0]),set=new Date(d.sunset[0]);const progress=Math.max(0,Math.min(1,(now-rise)/(set-rise)));
 const angle=Math.PI*(1-progress);const x=50+43*Math.cos(angle),y=82-72*Math.sin(angle);
 $('orbitSun').style.left=x+'%';$('orbitSun').style.top=y+'%';
}
function setWeatherScene(code,isDay){
 let type='clouds';if([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code))type='rain';if([71,73,75,77,85,86].includes(code))type='snow';if(code>=95)type='storm';if(code===0||code===1)type='clear';
 document.body.dataset.weather=type;document.body.dataset.day=isDay?'true':'false';
 if(state.particles){state.particleType=type;state.particles.material.opacity=type==='clear'?.08:type==='clouds'?.2:.8;}
 if(type==='storm')scheduleLightning();
}
let lightningTimer;
function scheduleLightning(){clearTimeout(lightningTimer);lightningTimer=setTimeout(()=>{if(document.body.dataset.weather==='storm'){ $('heroScene').classList.add('lightning-flash');setTimeout(()=>$('heroScene').classList.remove('lightning-flash'),650);scheduleLightning();}},3500+Math.random()*6000);}
function initScene(){
 const host=$('heroScene');if(!host||!window.WebGLRenderingContext)return;
 try{
  const scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x172b40,.035);
  const camera=new THREE.PerspectiveCamera(48,host.clientWidth/host.clientHeight,.1,100);camera.position.set(0,1.3,9);
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(host.clientWidth,host.clientHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0x9bc7df,1.5));const key=new THREE.DirectionalLight(0xd8efff,2.4);key.position.set(-4,7,5);scene.add(key);
  const cloudGroup=new THREE.Group();scene.add(cloudGroup);
  const cloudMat=new THREE.MeshStandardMaterial({color:0x9cb9ce,roughness:1,transparent:true,opacity:.32,flatShading:true});
  for(let i=0;i<18;i++){const g=new THREE.SphereGeometry(.55+Math.random()*.8,12,9);const m=new THREE.Mesh(g,cloudMat);m.position.set((Math.random()-.5)*17,Math.random()*5-1,-2-Math.random()*5);m.scale.set(1.5,.65,.8);cloudGroup.add(m);}
  const count=typeCount();const positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*18;positions[i*3+1]=Math.random()*12-5;positions[i*3+2]=(Math.random()-.5)*9;}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const material=new THREE.PointsMaterial({color:0xc9efff,size:.055,transparent:true,opacity:.8,depthWrite:false,sizeAttenuation:true});
  const particles=new THREE.Points(geometry,material);scene.add(particles);
  const sun=new THREE.Mesh(new THREE.SphereGeometry(.8,32,32),new THREE.MeshBasicMaterial({color:0xffdca0}));sun.position.set(4,2,-4);scene.add(sun);
  state.scene=scene;state.renderer=renderer;state.particles=particles;
  const clock=new THREE.Clock();state.clock=clock;
  const animate=()=>{if(!state.renderer)return;requestAnimationFrame(animate);const t=clock.getElapsedTime();cloudGroup.position.x=Math.sin(t*.035)*.6;cloudGroup.children.forEach((c,i)=>{c.position.x+=Math.sin(t*.12+i)*.0008;});const p=geometry.attributes.position;const type=state.particleType;for(let i=0;i<count;i++){const y=i*3+1;if(type==='rain'||type==='storm'){p.array[y]-=.16;if(p.array[y]<-6)p.array[y]=7;}else if(type==='snow'){p.array[y]-=.025;p.array[i*3]+=Math.sin(t+i)*.002;if(p.array[y]<-6)p.array[y]=7;}else{p.array[y]+=.001;if(p.array[y]>7)p.array[y]=-5;}}p.needsUpdate=true;particles.rotation.y=Math.sin(t*.06)*.035;renderer.render(scene,camera);};
  animate();window.addEventListener('resize',()=>{const w=host.clientWidth,h=host.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);},{passive:true});
 }catch(error){console.warn('3D weather scene unavailable:',error);}
}
function typeCount(){return 1250;}
function initMotion(){
 document.documentElement.classList.add('js-motion');
 if(window.gsap&&window.ScrollTrigger){gsap.registerPlugin(ScrollTrigger);gsap.utils.toArray('.reveal').forEach(el=>gsap.fromTo(el,{y:34,autoAlpha:0},{y:0,autoAlpha:1,duration:.85,ease:'power3.out',scrollTrigger:{trigger:el,start:'top 86%',once:true}}));gsap.from('.hero-content',{y:28,opacity:0,duration:1.1,ease:'power3.out',delay:.15});gsap.to('.hero-scene',{yPercent:13,ease:'none',scrollTrigger:{trigger:'.weather-hero',start:'top top',end:'bottom top',scrub:1}});}
 else{const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('is-visible');observer.unobserve(e.target);}}),{threshold:.12});document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));}
}
function updateClock(){const now=new Date();$('localClock').textContent=now.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});}
$('searchBtn').addEventListener('click',searchCity);$('citySearch').addEventListener('keydown',e=>{if(e.key==='Enter')searchCity();if(e.key==='Escape')$('searchResults').classList.remove('show');});
document.addEventListener('click',e=>{if(!e.target.closest('.search-section'))$('searchResults').classList.remove('show');});
$('unitToggle').addEventListener('click',()=>{state.celsius=!state.celsius;try{localStorage.setItem(UNIT_STORAGE_KEY,state.celsius?'celsius':'fahrenheit');}catch(error){}$('unitToggle').innerHTML=state.celsius?'°C <span>/</span> °F':'°F <span>/</span> °C';if(state.data)renderWeather();});
$('unitToggle').innerHTML=state.celsius?'°C <span>/</span> °F':'°F <span>/</span> °C';
$('locateBtn').addEventListener('click',()=>{if(!navigator.geolocation){toast('Геолокация не поддерживается браузером');return;}toast('Определяем ваше местоположение…');navigator.geolocation.getCurrentPosition(async pos=>{try{const {latitude,longitude}=pos.coords;const r=await fetch('https://geocoding-api.open-meteo.com/v1/reverse?latitude='+latitude+'&longitude='+longitude+'&language=ru&format=json');const d=await r.json();const p=d.results?.[0];setCity(p?.name||'Моё местоположение',p?.country||'',latitude,longitude);}catch{setCity('Моё местоположение','',pos.coords.latitude,pos.coords.longitude);}},()=>toast('Разрешите доступ к геолокации в браузере.'),{enableHighAccuracy:false,timeout:10000});});
initScene();initMotion();updateClock();setInterval(updateClock,30000);loadWeather();setInterval(loadWeather,15*60*1000);
