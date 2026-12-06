import { supabase } from "./supabase.js";
window.__markScheduleStarted?.();
const routeTables={bus235:{body:"bus235-today",header:"bus235-today-header"},bus253:{body:"bus253-today",header:"bus253-today-header"},minibus114:{body:"minibus114-today",header:"minibus114-today-header"}};
const columns=[["number","№ рейса"],["departure","Отправление"],["arrival","Прибытие"],["bus","Транспорт"]];
const statusNode=document.getElementById("scheduleDataStatus");
function setStatus(message,error=false){if(!statusNode)return;statusNode.textContent=message;statusNode.classList.toggle("is-error",error);}
function updateClock(){const node=document.getElementById("current-time");if(node)node.textContent=new Date().toLocaleTimeString("ru-RU");}
function renderRoute(code,trips){
 const config=routeTables[code],header=document.getElementById(config.header),body=document.getElementById(config.body);if(!header||!body)return;
 header.replaceChildren();columns.forEach(([key,title])=>{const cell=document.createElement("div");cell.className="cell";cell.dataset.column=key;cell.textContent=title;header.appendChild(cell);});
 body.replaceChildren();if(!trips.length){const empty=document.createElement("div");empty.className="schedule-empty";empty.textContent="Рейсы пока не добавлены.";body.appendChild(empty);return;}
 trips.forEach(trip=>{const row=document.createElement("div");row.className="table-row";[trip.trip_number,String(trip.departure_time).slice(0,5),String(trip.arrival_time).slice(0,5),trip.vehicle||"—"].forEach((value,i)=>{const cell=document.createElement("div");cell.className="cell";cell.dataset.column=columns[i][0];cell.textContent=String(value);row.appendChild(cell);});body.appendChild(row);});
}
async function loadSchedule(){
 if(!supabase){
  setStatus("Расписание не подключено: проверь настройки Supabase.",true);
  return;
 }
 setStatus("Загружаем актуальные рейсы из базы данных…");
 let timeoutId;
 try{
  const request=supabase
   .from("transport_departures")
   .select("id,route_code,trip_number,departure_time,arrival_time,vehicle,note")
   .eq("active",true)
   .order("departure_time",{ascending:true});
  const timeout=new Promise((_,reject)=>{
   timeoutId=window.setTimeout(()=>reject(new Error("Превышено время ожидания ответа Supabase (12 секунд).")),12000);
  });
  const {data,error}=await Promise.race([request,timeout]);
  if(error) throw error;
  Object.keys(routeTables).forEach(code=>{
   renderRoute(code,(data||[]).filter(trip=>trip.route_code===code));
  });
  setStatus(data?.length
   ? `Расписание загружено из базы данных · рейсов: ${data.length}`
   : "В базе пока нет рейсов. Добавь их через админ-панель.");
 }catch(error){
  console.error("Ошибка загрузки расписания:",error);
  const message=error?.message||"Неизвестная ошибка";
  setStatus(
   message.includes("12 секунд")
    ? "Сервер расписания не ответил за 12 секунд. Проверь подключение к интернету и настройки Supabase."
    : "Не удалось загрузить рейсы. Проверь настройки Supabase, миграцию schedule.sql и политики доступа.",
   true
  );
 }finally{
  if(timeoutId) window.clearTimeout(timeoutId);
 }
}
function initFilters(){document.querySelectorAll(".filter-btn").forEach(button=>button.addEventListener("click",()=>{document.querySelectorAll(".filter-btn").forEach(item=>item.classList.toggle("active",item===button));const type=button.dataset.type;document.querySelectorAll(".bus-schedule,.minibus-schedule").forEach(section=>{section.style.display=type==="all"||(type==="bus"&&section.classList.contains("bus-schedule"))||(type==="minibus"&&section.classList.contains("minibus-schedule"))?"":"none";});}));}
function initScrollAwareFilter(){
 const filter=document.querySelector(".transport-filter");
 if(!filter)return;
 let lastY=window.scrollY;
 let ticking=false;
 const update=()=>{
  const currentY=window.scrollY;
  const movingDown=currentY>lastY;
  if(currentY<140){filter.classList.remove("filter-hidden");}
  else if(movingDown && currentY-lastY>2){filter.classList.add("filter-hidden");}
  else if(currentY<lastY){filter.classList.remove("filter-hidden");}
  lastY=currentY;
  ticking=false;
 };
 window.addEventListener("scroll",()=>{if(!ticking){window.requestAnimationFrame(update);ticking=true;}},{passive:true});
}
document.addEventListener("DOMContentLoaded",()=>{updateClock();window.setInterval(updateClock,1000);initFilters();initScrollAwareFilter();loadSchedule();});
