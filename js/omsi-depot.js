(() => {
'use strict';
const BUSSES = [
'FL_Urbino_18_Actia_4D_DAF_Voith_A.bus',
'FL_Urbino_12_Actia_3D_DAF_Voith.bus',
'FL_Urbino_12_Actia_3D_Electric_TSA_TMF_new.bus',
'MAZ-215\\MAZ-215.067 2015_GG_1.bus',
'Maz_203_047\\MAZ-203.047 2024-1 1.bus',
'Maz_203_047\\MAZ-203.045 2021.bus',
'MAZ 105'
];
const KEY='ttfbb_omsi_depot_v1';
const $=id=>document.getElementById(id);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let state;
try{state=JSON.parse(localStorage.getItem(KEY))||{drivers:[],shifts:[]}}catch{state={drivers:[],shifts:[]}}
if(!Array.isArray(state.drivers))state.drivers=[];
if(!Array.isArray(state.shifts))state.shifts=[];
const save=()=>localStorage.setItem(KEY,JSON.stringify(state));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const busLabel=s=>s.split('\\').pop();
const getTimes=shift=>{if(shift.kind==='Утренняя')return ['06:00','14:00'];if(shift.kind==='Дневная')return ['14:00','22:00'];if(shift.kind==='Ночная')return ['22:00','06:00'];return [shift.start,shift.end]};
function render(){
$('busCount').textContent=BUSSES.length;$('driverCount').textContent=state.drivers.length;$('shiftCount').textContent=state.shifts.length;$('todayCount').textContent=state.shifts.filter(s=>s.date===today()).length;$('rosterCounter').textContent=state.drivers.length;
$('driverList').innerHTML=state.drivers.length?state.drivers.map(d=>'<div class="driver-row"><span>'+esc(d.name)+'</span><button type="button" data-driver="'+d.id+'" aria-label="Удалить водителя">×</button></div>').join():'<div class="empty">Пока нет водителей. Добавь первого сотрудника.</div>';
$('shiftDriver').innerHTML='<option value="">Выбери водителя</option>'+state.drivers.map(d=>'<option value="'+d.id+'">'+esc(d.name)+'</option>').join();
$('shiftBus').innerHTML=BUSSES.map((b,i)=>'<option value="'+i+'">'+esc(busLabel(b))+'</option>').join();
$('fleetGrid').innerHTML=BUSSES.map((b,i)=>{const assigned=state.shifts.some(s=>s.date===today()&&Number(s.bus)===i);return '<article class="bus-card"><span class="bus-state">'+(assigned?'НАЗНАЧЕН':'В ПАРКЕ')+'</span><strong>'+esc(busLabel(b))+'</strong><small>'+esc(b)+'</small></article>'}).join();
const date=$('filterDate').value;const shifts=state.shifts.filter(s=>!date||s.date===date).sort((a,b)=>(a.date+a.kind).localeCompare(b.date+b.kind));
$('scheduleBody').innerHTML=shifts.map(s=>{const d=state.drivers.find(x=>x.id===s.driver);const [start,end]=getTimes(s);return '<tr><td>'+esc(s.date)+'</td><td><strong>'+esc(d?d.name:'Водитель удалён')+'</strong></td><td>'+esc(busLabel(BUSSES[Number(s.bus)]||'Неизвестный автобус'))+'</td><td><span class="shift-pill">'+esc(s.kind)+' · '+esc(start)+'–'+esc(end)+'</span></td><td>'+esc(s.note||'—')+'</td><td><button class="remove-btn" data-shift="'+s.id+'" aria-label="Удалить смену">×</button></td></tr>'}).join();
$('scheduleEmpty').style.display=shifts.length?'none':'block';
}
$('driverForm').addEventListener('submit',e=>{e.preventDefault();const name=$('driverName').value.trim();if(!name)return;if(state.drivers.some(d=>d.name.toLocaleLowerCase()===name.toLocaleLowerCase())){alert('Такой водитель уже есть в списке.');return}state.drivers.push({id:crypto.randomUUID(),name});$('driverName').value='';save();render()});
$('driverList').addEventListener('click',e=>{const b=e.target.closest('[data-driver]');if(!b)return;const id=b.dataset.driver;if(state.shifts.some(s=>s.driver===id)){if(!confirm('У водителя есть смены. Удалить его вместе со всеми назначениями?'))return;state.shifts=state.shifts.filter(s=>s.driver!==id)}state.drivers=state.drivers.filter(d=>d.id!==id);save();render()});
$('shiftKind').addEventListener('change',()=>{$('customTime').hidden=$('shiftKind').value!=='Своя'});
function minutes(t){const [h,m]=t.split(':').map(Number);return h*60+m}
function rangesOverlap(a,b){const [as,ae]=getTimes(a),[bs,be]=getTimes(b);const day=1440;const ranges=x=>{let s=minutes(x[0]),e=minutes(x[1]);if(e<=s)e+=day;return [[s,e],[s-day,e-day],[s+day,e+day]]};return ranges([as,ae]).some(x=>ranges([bs,be]).some(y=>x[0]<y[1]&&y[0]<x[1]))}
$('shiftForm').addEventListener('submit',e=>{e.preventDefault();const driver=$('shiftDriver').value,date=$('shiftDate').value,bus=$('shiftBus').value,kind=$('shiftKind').value;const custom=kind==='Своя';const start=$('startTime').value,end=$('endTime').value;if(!driver){message('Сначала добавь и выбери водителя.',true);return}if(!date){message('Укажи дату смены.',true);return}if(custom&&(!start||!end||start===end)){message('Проверь время начала и окончания.',true);return}
const candidate={driver,date,bus,kind,start,end};const conflict=state.shifts.find(s=>s.date===date&&(s.driver===driver||Number(s.bus)===Number(bus))&&rangesOverlap(candidate,s));if(conflict){const reason=conflict.driver===driver?'Этот водитель уже занят в пересекающееся время.':'Этот автобус уже назначен на пересекающееся время.';message(reason,true);return}
state.shifts.push({...candidate,note:$('shiftNote').value.trim(),id:crypto.randomUUID()});save();$('shiftNote').value='';message('Смена добавлена в график.',false);render()});
function message(t,error){$('formMessage').textContent=t;$('formMessage').classList.toggle('error',error)}
$('scheduleBody').addEventListener('click',e=>{const b=e.target.closest('[data-shift]');if(!b)return;state.shifts=state.shifts.filter(s=>s.id!==b.dataset.shift);save();render()});
$('filterDate').addEventListener('change',render);
$('shiftDate').value=today();$('filterDate').value=today();render();
})();