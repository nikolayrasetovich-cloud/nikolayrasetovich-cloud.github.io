(() => {
  "use strict";
  const STORE = "ttfbb_gta_guide_v1";
  const totals = { letters:50, spaceship:50, cards:54, figures:100, jammers:50, ld:100, props:10, media:9, snowmen:25 };
  const meta = {
    letters:{title:"50 обрывков письма",mode:"STORY MODE",description:"Собери все 50 обрывков, чтобы открыть финальную цепочку задания «Звезда Вайнвуда».",singular:"Обрывок письма"},
    spaceship:{title:"50 частей космического корабля",mode:"STORY MODE",description:"Собери все 50 частей и заверши цепочку Омеги. Искать можно любым героем.",singular:"Часть корабля"},
    cards:{title:"54 игральные карты",mode:"GTA ONLINE",description:"Собери полный набор игральных карт по всему штату.",singular:"Игральная карта"},
    figures:{title:"100 фигурок",mode:"GTA ONLINE",description:"Найди все фигурки Action Figures, разбросанные по карте.",singular:"Фигурка"},
    jammers:{title:"50 глушителей сигнала",mode:"GTA ONLINE",description:"Найди и уничтожь все Signal Jammers.",singular:"Глушитель"},
    ld:{title:"100 предметов LD Organics",mode:"GTA ONLINE",description:"Собери все 100 спрятанных предметов коллекции LD Organics.",singular:"Предмет LD Organics"},
    props:{title:"10 предметов реквизита",mode:"GTA ONLINE",description:"Найди весь реквизит Соломона: фиксированные места и транспорт.",singular:"Предмет реквизита"},
    media:{title:"9 медианосителей",mode:"GTA ONLINE",description:"Найди все медианосители для Media Player.",singular:"Медианоситель"},
    snowmen:{title:"25 снеговиков",mode:"GTA ONLINE / SEASONAL",description:"Сезонная коллекция: снеговики появляются только во время праздничного события.",singular:"Снеговик"}
  };
  const locations = {
    letters: [
      ["LSIA Terminal 4","Los Santos International Airport","У входа в подземную станцию метро Terminal 4 на New Empire Way.","-162.43, 73.43"],
      ["Sightings Bar & Restaurant","Los Santos International Airport","На нижней крыше ресторана аэропорта. Удобнее добраться на вертолёте.","-158.28, 43.94"],
      ["Буксир Olifantus","Elysian Island","На носовой части сухого дока буксира Olifantus.","-158.17, 57.69"],
      ["Контейнеры Buccaneer Way","Terminal","На вершине контейнера в грузовом терминале.","-155.34, 45.80"],
      ["Тоннель Popular Street","Cypress Flats","В подземном тоннеле под Popular Street.","-152.09, 69.48"],
      ["Авторазборка El Burro","El Burro Heights","Внутри остова автобуса на территории свалки автомобилей.","-149.56, 80.28"],
      ["Grove Street","Davis","За одним из домов на Grove Street.","-147.43, 59.92"],
      ["Davis Mega Mall","Davis","Внутри контейнера на парковке торгового центра.","-144.07, 58.84"],
      ["Скейт-парк Vespucci","Vespucci Beach","Внутри бетонной чаши скейт-парка у пляжа.","-139.39, 39.22"],
      ["Остров у NOOSE","Palomino Highlands","На острове к юго-востоку от штаб-квартиры NOOSE.","-138.94, 99.55"],
      ["Канал Palomino Avenue","Vespucci Canals","На небольшом островке внутри канального тоннеля под Palomino Avenue.","-137.52, 44.12"],
      ["Pearl's Seafood","Del Perro Beach","На балконе ресторана Pearl's Seafood на пирсе Del Perro.","-136.50, 32.96"],
      ["Мост Vespucci Boulevard","La Mesa","На мосту Vespucci Boulevard возле швейной фабрики Darnell Bros.","-134.15, 67.98"],
      ["Кран Mile High Club","Pillbox Hill","На самой верхней площадке строительного крана. Поднимись по лестницам с земли.","-133.32, 57.15"],
      ["Backlot City, Stage 12","Backlot City","На блоках кондиционеров за павильоном Stage 12.","-126.63, 41.24"],
      ["Стройка STD Contractors","Alta","В глубокой яме на строительной площадке.","-125.60, 60.07"],
      ["Начало ливневого канала","East Vinewood","В месте, где начинаются каналы отвода воды, южнее ипподрома.","-122.42, 74.41"],
      ["Кладбище Hill Valley Church","Pacific Bluffs","На островке посреди пруда на кладбище.","-122.22, 34.34"],
      ["Скейт-парк Hawaiian Snow","Hawick","На рампе half-pipe над магазином Hawaiian Snow.","-122.27, 62.61"],
      ["Pacific Bluffs Country Club","Pacific Bluffs","На стойке бара возле бассейна.","-118.89, 15.91"],
      ["Мотель West Vinewood","West Vinewood","На мангале во внутреннем дворике мотеля.","-118.65, 53.91"],
      ["Трибуны Vinewood Racetrack","Vinewood Racetrack","На трибунах ипподрома.","-117.05, 73.79"],
      ["Лабиринт Kortz Center","Pacific Bluffs","В центре живой изгороди-лабиринта за Kortz Center.","-116.34, 26.10"],
      ["Lake Vinewood Estates","Vinewood Hills","В игровой комнате на открытом воздухе у одного из домов.","-107.09, 56.87"],
      ["Знак VINEWOOD","Vinewood Hills","На букве I знаменитой надписи. Используй лестницу сбоку конструкции.","-102.31, 68.54"],
      ["Фруктовая лавка With a Paddle","Richman Glen","У фруктового киоска возле центра активностей With a Paddle.","-99.82, 36.83"],
      ["Big O Fruit Juice","Vinewood Hills","У киоска с соками на Smith Ridge, севернее обсерватории.","-96.73, 52.70"],
      ["Скалистый остров Palmer-Taylor","Pacific Ocean","На скалистом островке к востоку от электростанции.","-96.01, 102.63"],
      ["Заброшенная шахта","Great Chaparral","У входа в заброшенную шахту.","-89.70, 50.39"],
      ["Пещера Coveted Cove","RON Alternates Wind Farm","В прибрежной пещере восточнее ветряков; после входа осмотри левый берег.","-87.99, 102.37"],
      ["Щит фермы Larry Tupper","Grand Senora Desert","За рекламным щитом возле заброшенной фермы западнее Redwood Lights Track.","-87.26, 61.40"],
      ["Ипподром Redwood Lights","Grand Senora Desert","В северо-западном углу территории ипподрома.","-84.70, 72.05"],
      ["Болото Lago Zancudo","Lago Zancudo","В болоте на стороне реки, обращённой к Fort Zancudo.","-81.67, 25.02"],
      ["Водопропускной мост Route 68","Great Chaparral","Под мостом Route 68 над сухим руслом, недалеко от Ammu-Nation.","-80.31, 46.60"],
      ["Кладбище Hill Valley Church (север)","Great Chaparral","На кладбище церкви в северной части Great Chaparral.","-78.95, 54.73"],
      ["Stoner Cement Works","Harmony","На крыше цементного завода севернее Harmony.","-78.70, 62.62"],
      ["Скала южнее аэродрома Sandy Shores","Grand Senora Desert","На вершине большой скалы. Проще всего добраться на вертолёте.","-76.77, 77.23"],
      ["Заброшенный мотель","Sandy Shores","В пустом бассейне заброшенного мотеля.","-68.66, 81.13"],
      ["Утёс Raton Canyon","Raton Canyon","На высоком утёсе с видом на Cassidy Creek.","-58.69, 35.98"],
      ["Северо-западный берег Alamo Sea","Alamo Sea","На берегу немного севернее лодки.","-57.83, 58.81"],
      ["Millars Boat Shop","Galilee","У восточной стены здания рыбного хозяйства.","-58.23, 77.83"],
      ["Ферма Union Grain","Grapeseed","Внутри укрытия для посевов; проверь второй ряд с северо-западной стороны.","-50.49, 44.61"],
      ["Маяк El Gordo","Mount Gordo","С восточной стороны маяка.","-47.26, 85.51"],
      ["Остановка Procopio Truck Stop","Procopio Beach","На ступеньках общественного туалета.","-45.87, 107.67"],
      ["Dignity Village","Procopio Beach","В дверном проёме рядом с аптечкой.","-41.70, 50.62"],
      ["Лесопилка Paleto Forest","Paleto Forest","Между деревьями севернее лесопилки.","-40.26, 65.16"],
      ["Станция канатной дороги Mount Chiliad","Mount Chiliad","Внутри станции канатной дороги на вершине горы.","-29.63, 53.11"],
      ["Дом на Procopio Drive","Paleto Bay","На террасе дома над пляжем у южного конца Procopio Drive.","-29.41, 79.30"],
      ["Антенна лагеря альтруистов","Chiliad Mountain State Wilderness","Возле радиоантенны рядом со строениями над лагерем альтруистов.","-26.32, 79.72"],
      ["Заброшенный дом за Beeker's Garage","Paleto Bay","Внутри заброшенного дома позади мастерской Beeker's Garage.","-24.75, 59.79"]
    ],
    spaceship: [
      ["Южный ангар LSIA","Los Santos International Airport","За самым южным ангаром аэропорта.","-169.11, 41.52"],
      ["Военно-морской порт Los Santos","Elysian Island","Под водой в юго-восточном углу военного порта.","-165.37, 67.86"],
      ["Скальный остров восточнее Terminal","Pacific Ocean","На среднем скальном острове южнее Palomino Highlands, к востоку от порта.","-159.36, 81.44"],
      ["Газовые резервуары","Elysian Island","На трубе между двумя круглыми резервуарами Los Santos State Gas Company; поднимись по лестнице с запада.","-158.68, 63.65"],
      ["Канализационная труба Cypress Flats","Cypress Flats","В трубе на пляже напротив граффити Vagos.","-156.45, 74.95"],
      ["Башни Rancho","Rancho","На территории Rancho Towers на Dutch London Street.","-149.51, 64.10"],
      ["Нефтяное поле Murrieta","El Burro Heights","В зелёном контейнере рядом с синим на нефтяном поле.","-142.43, 83.59"],
      ["Central Los Santos Medical Center","Strawberry","На вертолётной площадке больницы.","-139.96, 62.93"],
      ["Лагерь под Olympic Freeway","Strawberry","В лагере бездомных под эстакадой Olympic Freeway.","-136.67, 59.09"],
      ["Рекламный щит Liquor Hole","Vespucci Canals","На рекламном щите над магазином Liquor Hole.","-135.99, 46.05"],
      ["Плотина El Rancho Boulevard","Murrieta Heights","На технических мостиках небольшой плотины у El Rancho Boulevard.","-135.09, 76.35"],
      ["Водозаборная башня Lake Vinewood","Vinewood Hills","На вершине башни у берега озера. Нужен вертолёт.","-107.86, 59.99"],
      ["Пещера Tongva Hills","Tongva Hills","В пещере юго-западнее центра With a Paddle.","-99.70, 31.73"],
      ["Кофейня Bean Machine","Textile City","В кофейне Bean Machine на Simmet Alley.","-129.81, 65.52"],
      ["Крыша Penris Building","Pillbox Hill","На крыше за вывеской Penris Building; удобнее на вертолёте.","-127.53, 61.71"],
      ["Станция Pillbox North","Pillbox Hill","В недостроенной станции метро. Попасть можно через ливневые тоннели; рядом со столом и чертежом.","-127.44, 61.10"],
      ["Съёмочная площадка Richards Majestic","Backlot City","На балконе декорации. Войди через южные ворота и поднимись по лестнице.","-126.90, 42.04"],
      ["Сад Rockford Plaza","Burton","В небольшом саду на втором этаже Rockford Plaza.","-122.79, 55.60"],
      ["Бассейн на крыше у Los Santos Customs","Burton","В пустом бассейне на крыше рядом с Los Santos Customs; нужен вертолёт.","-121.59, 53.05"],
      ["Пруд Los Santos Golf Club","Rockford Hills","На маленьком островке посреди пруда на поле для гольфа.","-120.36, 42.14"],
      ["Пирс Land Act Dam","Tataviam Mountains","Под водой под пирсом плотины Land Act Dam.","-118.85, 82.78"],
      ["Трубы Land Act Reservoir","Tataviam Mountains","В конце осушенных труб севернее водохранилища.","-111.53, 86.77"],
      ["Плотина Lake Vinewood","Vinewood Hills","На дне озера у края плотины.","-110.35, 59.16"],
      ["Природная арка Tataviam","Tataviam Mountains","У естественной каменной арки на северо-востоке горного массива.","-108.12, 100.07"],
      ["Parsons Rehabilitation Center","Richman Glen","Возле дерева рядом с небольшим фонтаном реабилитационного центра.","-107.05, 37.10"],
      ["Крыша Galileo Observatory","Vinewood Hills","На крыше обсерватории перед западным куполом.","-103.79, 53.09"],
      ["Современный дом Tongva Hills","Tongva Hills","У телескопа на заднем дворе современного дома на склоне.","-98.83, 18.92"],
      ["Пещера Coveted Cove","RON Alternates Wind Farm","Под водой в прибрежной пещере восточнее ветряков; внутрь удобно заплыть на гидроцикле.","-88.39, 103.52"],
      ["Утёс Mount Haan Road","Grand Senora Desert","На скале у грунтового подъёма Mount Haan Road, западнее Stoner Cement Works.","-93.13, 70.43"],
      ["Виноградник Marlowe","Tongva Hills","На территории виноградника Marlowe Vineyards.","-91.85, 31.21"],
      ["Водопад Tongva Hills","Tongva Hills","В мелком бассейне у подножия водопада.","-89.16, 38.42"],
      ["Дом Welcome Aliens","Grand Senora Desert","На заднем дворе дома с баннером пришельцев, восточнее Redwood Lights Track.","-88.44, 78.27"],
      ["Заброшенный дом в пустыне","Grand Senora Desert","На обрушившемся заднем крыльце заброшенного дома восточнее Great Chaparral.","-87.88, 61.29"],
      ["Парусник Marquis у Route 68","Grand Senora Desert","Перед выброшенным на берег парусником Marquis юго-западнее аэродрома Sandy Shores.","-78.65, 71.48"],
      ["Спутниковая станция","Grand Senora Desert","На верхней площадке лестницы самой северной спутниковой тарелки.","-77.90, 86.74"],
      ["Бар Beam Me Up","Sandy Shores","На территории бара Beam Me Up к востоку от города.","-77.32, 53.29"],
      ["Tremor's Rock","Sandy Shores","На скале Tremor's Rock в Senora National Park, южнее медицинского центра.","-72.83, 59.86"],
      ["Бухта Boat House","Alamo Sea","На дне озера в бухте севернее The Boat House.","-70.10, 86.18"],
      ["Железнодорожный мост Zancudo River","Zancudo River","У воды возле железнодорожного моста на северо-восточном конце реки.","-68.55, 50.55"],
      ["Мост Zancudo River","Zancudo River","Под мостом севернее Hill Valley Church.","-65.58, 94.61"],
      ["Уступ Mount Josiah","Mount Josiah","На уступе недалеко от вершины Mount Josiah; пригодится вертолёт.","-64.62, 79.96"],
      ["Мост Raton Canyon","Raton Canyon","Под мостом рядом с водопадом.","-56.33, 51.33"],
      ["Мост Cassidy Creek","Raton Canyon","На опорных балках под мостом; удобнее искать с вертолёта.","-56.31, 113.13"],
      ["Полуостров Paleto Cove","Paleto Cove","Под деревом на полуострове севернее Sonar Collections Dock.","-54.27, 31.23"],
      ["Водный канал Paleto Forest","Paleto Forest","Внутри бетонного водного канала.","-51.51, 93.48"],
      ["Пожарная станция Paleto Bay","Paleto Bay","На третьем этаже учебной башни; перелезь через ограждение у ворот.","-42.48, 38.36"],
      ["Ферма Donkey Punch","Paleto Bay","В глубине большого амбара с логотипом Zancudo Grain Growers северо-восточнее города.","-39.87, 90.05"],
      ["Ферма Braddock","Grapeseed","На территории Braddock Farm севернее Grapeseed.","-38.92, 51.69"],
      ["Коровья ферма Grapeseed","Grapeseed","В центре фермы с коровами.","-32.93, 53.42"],
      ["Лодочный сарай Cape Catfish","Cape Catfish","Внутри лодочного сарая на восточном побережье.","-27.64, 65.11"]
    ]
  };
  const mapUrls = {
    letters:"https://gtamapfinder.com/gta5?cat=letter_scraps",
    spaceship:"https://gtamapfinder.com/gta5?cat=spaceship_parts",
    cards:"https://gtadb.net/gta-online-map/interactive/",
    figures:"https://gtadb.net/gta-online-map/interactive/",
    jammers:"https://gtadb.net/gta-online-map/interactive/",
    ld:"https://gtadb.net/gta-online-map/interactive/",
    props:"https://gtadb.net/gta-online-map/interactive/",
    media:"https://gtadb.net/gta-online-map/interactive/",
    snowmen:"https://gtadb.net/gta-online-map/interactive/"
  };
  const mapNames = {
    cards:"Playing Cards",figures:"Action Figures",jammers:"Signal Jammers",
    ld:"LD Organics",props:"Movie Props",media:"Media Sticks",snowmen:"Snowmen"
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
  const onlineKeys = ["online-playing-cards","online-figures","online-jammers","online-ld","online-props","online-media","online-snowmen","online-treasure","online-slashers","online-shipwreck","online-stunts","online-career","online-awards"];
  const countItems = key => (data.items[key] || []).filter(Boolean).length;
  function syncCollectionFlags(){
    const links = {letters:"misc-letters",spaceship:"misc-spaceship",cards:"online-playing-cards",figures:"online-figures",jammers:"online-jammers",ld:"online-ld",props:"online-props",media:"online-media",snowmen:"online-snowmen"};
    let changed=false;
    for(const [collection,key] of Object.entries(links)){
      const complete=countItems(collection)===totals[collection];
      if(complete && !data.flags[key]){data.flags[key]=true;changed=true;}
      if(!complete && data.flags[key] && (collection==="letters"||collection==="spaceship"||collection==="cards"||collection==="figures"||collection==="jammers"||collection==="ld"||collection==="props"||collection==="media"||collection==="snowmen")){data.flags[key]=false;changed=true;}
    }
    if(changed) save();
  }
  function updateStats(){
    syncCollectionFlags();
    const storyDone = storyKeys.filter(checked).length;
    const collectDone = Object.keys(totals).reduce((n,k)=>n+countItems(k),0);
    const totalCollect = Object.values(totals).reduce((a,b)=>a+b,0);
    const onlineDone = onlineKeys.filter(checked).length;
    const percent = Math.round(((storyDone/storyKeys.length)+(collectDone/totalCollect)+(onlineDone/onlineKeys.length))/3*100);
    $("#overallPercent").textContent=percent+"%"; $("#ringPercent").textContent=percent+"%"; $("#overallRing").style.setProperty("--progress",percent+"%");
    $("#storyDone").textContent=storyDone+"/"+storyKeys.length; $("#collectDone").textContent=collectDone+"/"+totalCollect; $("#onlineDone").textContent=onlineDone+"/"+onlineKeys.length;
    const sp = Math.round(storyDone/storyKeys.length*100); $("#storyPercent").textContent=sp+"%"; $("#storyBar").style.width=sp+"%"; $("#storyCount").textContent=storyDone+" из "+storyKeys.length+" пунктов отмечено";
  }
  $('input[type="checkbox"][data-key]').forEach(input=>{input.checked=checked(input.dataset.key);input.addEventListener("change",()=>setFlag(input.dataset.key,input.checked));});
  const sfInputs=$('input[type="checkbox"][data-sf]');
  const sfCounted=new Set(["tonya-1","tonya-2","tonya-3","tonya-4","tonya-5","bev-2","bev-3","bev-4","bev-6","dom-1","dom-2","dom-3","dom-4","hao","mary","barry-1","barry-4","omega-1","omega-2","dreyfuss"]);
  const sfStoreKey="ttfbb_gta_sf_v1";
  let sfDone={};try{sfDone=JSON.parse(localStorage.getItem(sfStoreKey)||"{}");}catch(_){sfDone={};}
  function updateStrangerProgress(){
    const done=sfInputs.filter(i=>!!sfDone[i.dataset.sf]).length;
    const counted=sfInputs.filter(i=>sfCounted.has(i.dataset.sf)&&!!sfDone[i.dataset.sf]).length;
    $("#strangerDone").textContent=done+" / 24";
    $("#strangerCounted").textContent=counted+" / 20";
    data.flags["story-strangers"]=done===24;save();updateStats();
  }
  sfInputs.forEach(input=>{input.checked=!!sfDone[input.dataset.sf];input.addEventListener("change",()=>{sfDone[input.dataset.sf]=input.checked;localStorage.setItem(sfStoreKey,JSON.stringify(sfDone));updateStrangerProgress();});});
  updateStrangerProgress();
  function renderCollection(){
    const info=meta[activeCollection], total=totals[activeCollection], arr=data.items[activeCollection]||[];
    const mapLink=$("#openMapLink");
    if(mapLink) mapLink.href = mapUrls[activeCollection];
    $("#collectionMode").textContent=info.mode; $("#collectionTitle").textContent=info.title; $("#collectionDescription").textContent=info.description;
    const count=countItems(activeCollection), pct=Math.round(count/total*100);
    $("#collectionCount").textContent=count+" / "+total; $("#collectionBar").style.width=pct+"%";
    const query=$("#markerSearch").value.trim();
    const grid=$("#markerGrid"); grid.innerHTML="";
    for(let i=1;i<=total;i++){
      const label=String(i).padStart(2,"0");
      const loc=(locations[activeCollection]||[])[i-1];
      const haystack=loc?loc.join(" ").toLowerCase():"";
      if(query && !label.includes(query) && !String(i).includes(query) && !haystack.includes(query.toLowerCase())) continue;
      const done=!!arr[i-1];
      const btn=document.createElement("button"); btn.type="button"; btn.className="marker-pin"+(done?" collected":"")+(selectedMarker===i?" selected":"");
      btn.setAttribute("aria-label",info.singular+" №"+i+(done?", собрано":", не собрано"));
      btn.innerHTML="<b>"+label+"</b><small>"+(done?"СОБРАНО":"МЕТКА")+"</small>";
      btn.addEventListener("click",()=>{selectedMarker=i;renderCollection();renderDetail();});
      grid.append(btn);
    }
    if(!grid.children.length){grid.innerHTML='<p class="empty-markers">Ничего не найдено.</p>';}
    renderDetail();
    renderOwnMap();
  }
  function renderOwnMap(){
    const layer=$("#ownMapPins"); if(!layer) return;
    layer.innerHTML="";
    const list=locations[activeCollection]||[];
    if(!list.length){layer.innerHTML='<div class="own-map-empty">Для этой коллекции открой внешнюю карту с точками. Локальный трекер сохранит отметки отдельно.</div>';return;}
    const arr=data.items[activeCollection]||[];
    list.forEach((loc,index)=>{
      const parts=loc[3].split(",").map(Number);
      const x=Math.max(4,Math.min(96,((parts[0]+170)/150)*92+4));
      const y=Math.max(5,Math.min(94,((parts[1]-15)/100)*88+5));
      const pin=document.createElement("button");pin.type="button";
      pin.className="own-map-pin"+(arr[index]?" done":"")+(selectedMarker===index+1?" active":"");
      pin.style.left=x+"%";pin.style.top=(100-y)+"%";
      pin.textContent=String(index+1);pin.title=loc[0];
      pin.setAttribute("aria-label",meta[activeCollection].singular+" "+(index+1)+": "+loc[0]);
      pin.addEventListener("click",()=>{selectedMarker=index+1;renderCollection();});
      layer.append(pin);
    });
  }
  function renderDetail(){
    const box=$("#markerDetail");
    if(!selectedMarker){box.innerHTML='<i class="fa-solid fa-location-crosshairs"></i><span>Выбери номер метки, чтобы открыть карточку предмета.</span>';return;}
    const info=meta[activeCollection], done=!!(data.items[activeCollection]||[])[selectedMarker-1];
    const location=(locations[activeCollection]||[])[selectedMarker-1];
    const hint=location
      ? '<div class="marker-location-copy"><b>'+location[0]+'</b><small>'+location[1]+'</small><p>'+location[2]+'</p><small>Координаты карты: '+location[3]+'</small></div>'
      : '<div class="marker-location-copy"><b>'+((mapNames[activeCollection]||info.singular)+' №'+String(selectedMarker).padStart(2,"0"))+'</b><p>Открой интерактивную карту и включи категорию '+(mapNames[activeCollection]||info.title)+'. Сверяй номер предмета с этим трекером; отметка сохранится здесь.</p></div>';
    box.innerHTML='<i class="fa-solid fa-location-dot"></i><div class="marker-detail-content"><strong>'+info.singular+' №'+String(selectedMarker).padStart(2,"0")+'</strong>'+hint+'<span class="marker-status">'+(done?"Уже отмечен как собранный.":"Нашёл предмет? Отметь его, чтобы не возвращаться сюда повторно.")+'</span><a class="marker-map-link" href="'+mapUrls[activeCollection]+'" target="_blank" rel="noopener">ОТКРЫТЬ КАРТУ <i class="fa-solid fa-arrow-up-right-from-square"></i></a></div><button type="button" class="'+(done?"is-done":"")+'" id="toggleMarker">'+(done?'<i class="fa-solid fa-check"></i> СОБРАНО':'<i class="fa-solid fa-check"></i> СОБРАЛ')+'</button>';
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
  const exportButton=$("#exportProgress"), importInput=$("#importProgressFile");
  if(exportButton) exportButton.addEventListener("click",()=>{
    const payload={version:1,exportedAt:new Date().toISOString(),flags:data.flags,items:data.items,strangers:sfDone};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="ttfbb-gta-progress.json";a.click();URL.revokeObjectURL(url);
  });
  if(importInput) importInput.addEventListener("change",async()=>{
    const file=importInput.files&&importInput.files[0];if(!file)return;
    try{
      const parsed=JSON.parse(await file.text());
      if(!parsed||typeof parsed!=="object"||!parsed.flags||!parsed.items)throw new Error("invalid");
      const next={flags:{},items:{}};
      for(const [key,value] of Object.entries(parsed.flags))if(typeof value==="boolean")next.flags[key]=value;
      for(const [key,total] of Object.entries(totals)){
        const arr=parsed.items[key];
        if(Array.isArray(arr))next.items[key]=Array.from({length:total},(_,i)=>arr[i]===true);
      }
      data=next;save();
      sfDone={};if(parsed.strangers&&typeof parsed.strangers==="object")for(const [key,value] of Object.entries(parsed.strangers))if(typeof value==="boolean")sfDone[key]=value;
      localStorage.setItem(sfStoreKey,JSON.stringify(sfDone));sfInputs.forEach(input=>input.checked=!!sfDone[input.dataset.sf]);
      $('input[type="checkbox"][data-key]').forEach(input=>input.checked=checked(input.dataset.key));
      updateStrangerProgress();selectedMarker=null;updateStats();renderCollection();
      alert("Прогресс успешно импортирован.");
    }catch(_){alert("Не удалось импортировать файл. Выбери резервную копию GTA-гайда TTFBB.");}
    importInput.value="";
  });
  $("#markAll").addEventListener("click",()=>{data.items[activeCollection]=Array(totals[activeCollection]).fill(true);save();updateStats();renderCollection();});
  $("#clearCollection").addEventListener("click",()=>{if(!confirm("Сбросить отметки только для этого набора?"))return;data.items[activeCollection]=[];save();updateStats();renderCollection();});
  $("#resetProgress").addEventListener("click",()=>{if(!confirm("Сбросить весь прогресс GTA V и GTA Online на этом устройстве?"))return;data={flags:{},items:{}};save();sfDone={};localStorage.removeItem(sfStoreKey);sfInputs.forEach(i=>i.checked=false);$("#strangerDone").textContent="0 / 24";$("#strangerCounted").textContent="0 / 20";$('input[type="checkbox"][data-key]').forEach(i=>i.checked=false);selectedMarker=null;updateStats();renderCollection();});
  updateStats();renderCollection();
})();