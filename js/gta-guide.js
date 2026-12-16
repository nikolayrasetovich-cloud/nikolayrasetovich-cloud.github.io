(() => {
  "use strict";
  const STORE = "ttfbb_gta_guide_v1";
  const totals = { letters:50, spaceship:50, cards:54, figures:100, jammers:50, ld:100, props:10, media:9 };
  const meta = {
    letters:{title:"50 обрывков письма",mode:"STORY MODE",description:"Собери все 50 обрывков, чтобы открыть финальную цепочку задания «Звезда Вайнвуда».",singular:"Обрывок письма"},
    spaceship:{title:"50 частей космического корабля",mode:"STORY MODE",description:"Собери все 50 частей и заверши цепочку Омеги. Искать можно любым героем.",singular:"Часть корабля"},
    cards:{title:"54 игральные карты",mode:"GTA ONLINE",description:"Собери полный набор игральных карт по всему штату.",singular:"Игральная карта"},
    figures:{title:"100 фигурок",mode:"GTA ONLINE",description:"Найди все фигурки Action Figures, разбросанные по карте.",singular:"Фигурка"},
    jammers:{title:"50 глушителей сигнала",mode:"GTA ONLINE",description:"Найди и уничтожь все Signal Jammers.",singular:"Глушитель"},
    ld:{title:"100 предметов LD Organics",mode:"GTA ONLINE",description:"Собери все 100 спрятанных предметов коллекции LD Organics.",singular:"Предмет LD Organics"},
    props:{title:"10 предметов реквизита",mode:"GTA ONLINE",description:"Найди весь реквизит Соломона: фиксированные места и транспорт.",singular:"Предмет реквизита"},
    media:{title:"9 медианосителей",mode:"GTA ONLINE",description:"Найди все медианосители для Media Player.",singular:"Медианоситель"}
  };
  let data = {};
  let activeCollection = "letters";
  let selectedMarker = null;
  try { data = JSON.parse(localStorage.getItem(STORE) || "{}"); } catch (_) { data = {}; }
  if (!data.flags) data.flags = {};
  if (!data.items) data.items = {};
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(data)); } catch(e) { console.warn("Не удалось сохранить прогресс",e); } };
  const checked = key => !!data.flags[key];
  const setFlag = (key,value) => { data.flags[key]=!!value; save(); updateStats(); };
  const storyKeys = ["story-main","story-strangers","story-hobbies","story-random",...Array.from({length:16},(_,i)=>"misc-"+["properties","vehicle","chop","booty","service","store","cinema","friend-bar","friend-cinema","friend-club","friend-darts","letters","spaceship","stunts","bridges","knife"][i])];
  const onlineKeys = ["online-playing-cards","online-figures","online-jammers","online-ld","online-props","online-media","online-treasure","online-slashers","online-shipwreck","online-stunts","online-career","online-awards"];
  const countItems = key => (data.items[key] || []).filter(Boolean).length;
  function syncCollectionFlags(){
    const links = {letters:"misc-letters",spaceship:"misc-spaceship",cards:"online-playing-cards",figures:"online-figures",jammers:"online-jammers",ld:"online-ld",props:"online-props",media:"online-media"};
    let changed=false;
    for(const [collection,key] of Object.entries(links)){
      const complete=countItems(collection)===totals[collection];
      if(complete && !data.flags[key]){data.flags[key]=true;changed=true;}
      if(!complete && data.flags[key] && (collection==="letters"||collection==="spaceship"||collection==="cards"||collection==="figures"||collection==="jammers"||collection==="ld"||collection==="props"||collection==="media")){data.flags[key]=false;changed=true;}
    }
    if(changed) save();
  }
  function updateStats(){
    syncCollectionFlags();
    const storyDone = storyKeys.filter(checked).length;
    const collectDone = Object.keys(totals).reduce((n,k)=>n+countItems(k),0);
    const totalCollect = Object.values(totals).reduce((a,b)=>a+b,0);
    const onlineDone = onlineKeys.filter(checked).length;
    const total = storyKeys.length + totalCollect + onlineKeys.length;
    const done = storyDone + collectDone + onlineDone;
    const percent = Math.round(done/total*100);
    $("#overallPercent").textContent=percent+"%"; $("#ringPercent").textContent=percent+"%"; $("#overallRing").style.setProperty("--progress",percent+"%");
    $("#storyDone").textContent=storyDone+"/"+storyKeys.length; $("#collectDone").textContent=collectDone+"/"+totalCollect; $("#onlineDone").textContent=onlineDone+"/"+onlineKeys.length;
    const sp = Math.round(storyDone/storyKeys.length*100); $("#storyPercent").textContent=sp+"%"; $("#storyBar").style.width=sp+"%"; $("#storyCount").textContent=storyDone+" из "+storyKeys.length+" пунктов отмечено";
  }
  $$('input[type="checkbox"][data-key]').forEach(input=>{input.checked=checked(input.dataset.key);input.addEventListener("change",()=>setFlag(input.dataset.key,input.checked));});
  function renderCollection(){
    const info=meta[activeCollection], total=totals[activeCollection], arr=data.items[activeCollection]||[];
    const mapLink=$("#openMapLink");
    if(mapLink) mapLink.href = (activeCollection==="letters" || activeCollection==="spaceship") ? "https://maps.tildrix.dev/ru/gta-5" : "https://maps.tildrix.dev/ru/gta-online";
    $("#collectionMode").textContent=info.mode; $("#collectionTitle").textContent=info.title; $("#collectionDescription").textContent=info.description;
    const count=countItems(activeCollection), pct=Math.round(count/total*100);
    $("#collectionCount").textContent=count+" / "+total; $("#collectionBar").style.width=pct+"%";
    const query=$("#markerSearch").value.trim();
    const grid=$("#markerGrid"); grid.innerHTML="";
    for(let i=1;i<=total;i++){
      const label=String(i).padStart(2,"0");
      if(query && !label.includes(query) && !String(i).includes(query)) continue;
      const done=!!arr[i-1];
      const btn=document.createElement("button"); btn.type="button"; btn.className="marker-pin"+(done?" collected":"")+(selectedMarker===i?" selected":"");
      btn.setAttribute("aria-label",info.singular+" №"+i+(done?", собрано":", не собрано"));
      btn.innerHTML="<b>"+label+"</b><small>"+(done?"СОБРАНО":"МЕТКА")+"</small>";
      btn.addEventListener("click",()=>{selectedMarker=i;renderCollection();renderDetail();});
      grid.append(btn);
    }
    if(!grid.children.length){grid.innerHTML='<p class="empty-markers">Ничего не найдено.</p>';}
    renderDetail();
  }
  function renderDetail(){
    const box=$("#markerDetail");
    if(!selectedMarker){box.innerHTML='<i class="fa-solid fa-location-crosshairs"></i><span>Выбери номер метки, чтобы открыть карточку предмета.</span>';return;}
    const info=meta[activeCollection], done=!!(data.items[activeCollection]||[])[selectedMarker-1];
    box.innerHTML='<i class="fa-solid fa-location-dot"></i><span><strong>'+info.singular+' №'+String(selectedMarker).padStart(2,"0")+'</strong><br>'+(done?"Уже отмечен как собранный.":"Когда найдёшь предмет на карте, отметь его здесь.")+'</span><button type="button" class="'+(done?"is-done":"")+'" id="toggleMarker">'+(done?'<i class="fa-solid fa-check"></i> СОБРАНО':'<i class="fa-solid fa-check"></i> СОБРАЛ')+'</button>';
    $("#toggleMarker").addEventListener("click",()=>{const arr=data.items[activeCollection]||(data.items[activeCollection]=[]);arr[selectedMarker-1]=!arr[selectedMarker-1];save();updateStats();renderCollection();});
  }
  $$(".gta-tab").forEach(tab=>tab.addEventListener("click",()=>{
    $$(".gta-tab").forEach(t=>t.classList.toggle("active",t===tab));
    $$(".gta-panel").forEach(p=>p.classList.toggle("active",p.id==="panel-"+tab.dataset.tab));
    if(tab.dataset.tab==="collectibles") renderCollection();
  }));
  $$(".collectible-tab").forEach(tab=>tab.addEventListener("click",()=>{
    $$(".collectible-tab").forEach(t=>t.classList.toggle("active",t===tab));
    activeCollection=tab.dataset.collection;selectedMarker=null;$("#markerSearch").value="";renderCollection();
  }));
  $("#markerSearch").addEventListener("input",renderCollection);
  $("#markAll").addEventListener("click",()=>{data.items[activeCollection]=Array(totals[activeCollection]).fill(true);save();updateStats();renderCollection();});
  $("#clearCollection").addEventListener("click",()=>{if(!confirm("Сбросить отметки только для этого набора?"))return;data.items[activeCollection]=[];save();updateStats();renderCollection();});
  $("#resetProgress").addEventListener("click",()=>{if(!confirm("Сбросить весь прогресс GTA V и GTA Online на этом устройстве?"))return;data={flags:{},items:{}};save();$$('input[type="checkbox"][data-key]').forEach(i=>i.checked=false);selectedMarker=null;updateStats();renderCollection();});
  updateStats();renderCollection();
})();