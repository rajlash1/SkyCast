// v2
let lastData=null, unit='C', theme='light', lastAQI=null;
const WMO={0:'Clear',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Rime fog',51:'Drizzle',53:'Drizzle',55:'Drizzle',61:'Rain',63:'Rain',65:'Rain',80:'Showers',81:'Showers',82:'Showers',95:'Thunderstorm',96:'Thunder & hail',99:'Thunder & hail'};
const $=(id)=>document.getElementById(id);
// search DOM
const form=$('searchForm'), input=$('cityInput'), msg=$('msg');
// city DOM
const currentTemp=$('currentTemp'), feels=$('feels'), nowText=$('nowText'), humidity=$('humidity'), wind=$('wind');
const iconLeft=$('iconLeft'), iconRight=$('iconRight');
// forecast DOM
const forecastGrid=document.getElementById('forecast');
// toggles
const unitBtn=$('unitBtn'), themeBtn=$('themeBtn');
// AQI DOM
const aqiIndex=$('aqiIndex'), aqiLabel=$('aqiLabel'), pm25=$('pm25'), pm10=$('pm10'), no2=$('no2');
// chat DOM
const chatBox=$('chatBox'), chatForm=$('chatForm'), chatInput=$('chatInput');
// tips
const tipText=$('tipText'); const TIPS=['Wear SPF ☀️','Carry a light jacket 💨','Stay hydrated 💧','Umbrella if rainy ☔','Sunglasses for bright days 🕶️']; let tipIdx=0;
setInterval(()=>{ tipIdx=(tipIdx+1)%TIPS.length; tipText.textContent=TIPS[tipIdx]; }, 8000);

// sample (to match screenshot style)
const SAMPLE={
  current:{temperature_2m:21,apparent_temperature:20,relative_humidity_2m:58,weather_code:2,wind_speed_10m:8},
  daily:{
    time:['2025-11-11','2025-11-12','2025-11-13','2025-11-14','2025-11-15','2025-11-16','2025-11-17'],
    weather_code:[0,0,61,61,61,2,0],
    temperature_2m_max:[21,27,24,21,19,22,23],
    temperature_2m_min:[18,18,17,14,12,12,13],
    precipitation_sum:[0,0,3.7,4.8,4.0,0,0]
  }
};

function codeToIcon(code){
  if([0,1].includes(code)) return 'images/sun-smile.svg';
  if([2,3,45,48].includes(code)) return 'images/cloud.svg';
  if([51,53,55,61,63,65,80,81,82,95,96,99].includes(code)) return 'images/rain.svg';
  return 'images/cloud.svg';
}
function toDisplayTemp(c){ return unit==='F'?Math.round(c*9/5+32)+'°F':Math.round(c)+'°C'; }
function fmtMM(x){ return (x||0).toLocaleString(undefined,{maximumFractionDigits:1}); }

function render(data){
  lastData=data;
  const c=data.current;
  iconLeft.src=codeToIcon(c.weather_code);
  iconRight.src=codeToIcon(c.weather_code===0?3:c.weather_code);
  currentTemp.textContent=toDisplayTemp(c.temperature_2m);
  feels.textContent='Feels like '+toDisplayTemp(c.apparent_temperature);
  nowText.textContent=WMO[c.weather_code]||'—';
  humidity.textContent=(c.relative_humidity_2m??'—')+'%';
  wind.textContent=Math.round(c.wind_speed_10m??0)+' km/h';

  const d=data.daily;
  forecastGrid.innerHTML='';
  for(let i=0;i<Math.min(d.time.length,7);i++){
    const day=new Date(d.time[i]).toLocaleDateString(undefined,{weekday:'short'});
    const icon=codeToIcon(d.weather_code[i]);
    const card=document.createElement('div');
    card.className='fcard';
    card.innerHTML=`
      <div class="day">${day}</div>
      <img class="wx-icon" src="${icon}" alt="">
      <div class="temps">↓ ${toDisplayTemp(d.temperature_2m_min[i])} · ↑ ${toDisplayTemp(d.temperature_2m_max[i])}</div>
      <div class="precip">${fmtMM(d.precipitation_sum[i])} mm</div>`;
    forecastGrid.appendChild(card);
  }
}

async function searchCityByName(name){
  const url='https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(name)+'&count=1&language=en&format=json';
  const res=await fetch(url); if(!res.ok) throw new Error('geocoding failed');
  const data=await res.json(); return (data.results&&data.results[0])||null;
}
async function getForecast(lat,lon,tz){
  const base='https://api.open-meteo.com/v1/forecast';
  const params=new URLSearchParams({latitude:lat,longitude:lon,timezone:tz||'auto',current:'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum',forecast_days:'7'});
  const res=await fetch(base+'?'+params.toString()); if(!res.ok) throw new Error('forecast failed'); return res.json();
}
async function getAQI(lat,lon,tz){
  const base='https://air-quality-api.open-meteo.com/v1/air-quality';
  const params=new URLSearchParams({latitude:lat,longitude:lon,timezone:tz||'auto',hourly:'european_aqi,pm10,pm2_5,nitrogen_dioxide'});
  const res=await fetch(base+'?'+params.toString()); if(!res.ok) throw new Error('aqi failed');
  const data=await res.json();
  const i=data.hourly.time.length-1;
  return { index:Math.round(data.hourly.european_aqi[i]), pm25:Math.round(data.hourly.pm2_5[i]), pm10:Math.round(data.hourly.pm10[i]), no2:Math.round(data.hourly.nitrogen_dioxide[i]) };
}
function aqiCategory(idx){ if(idx==null)return'—'; if(idx<=20)return'Very Low'; if(idx<=40)return'Low'; if(idx<=60)return'Medium'; if(idx<=80)return'High'; return'Very High'; }
function renderAQI(a){ aqiIndex.textContent=a.index??'—'; aqiLabel.textContent=aqiCategory(a.index); pm25.textContent=a.pm25??'—'; pm10.textContent=a.pm10??'—'; no2.textContent=a.no2??'—'; lastAQI=a; }

form.addEventListener('submit', async (e)=>{
  e.preventDefault(); msg.textContent='Searching…';
  try{
    const q=document.getElementById('cityInput').value.trim(); if(q.length<2){ msg.textContent='Type at least 2 characters.'; return; }
    const city=await searchCityByName(q); if(!city){ msg.textContent='No city found.'; return; }
    const data=await getForecast(city.latitude,city.longitude,city.timezone);
    render(data);
    const aqi=await getAQI(city.latitude,city.longitude,city.timezone);
    renderAQI(aqi);
    msg.textContent='';
  }catch(err){
    console.warn('API failed — showing sample', err);
    render(SAMPLE); renderAQI({index:42,pm25:9,pm10:18,no2:12}); msg.textContent='(offline demo)';
  }
});

unitBtn.addEventListener('click',()=>{ unit=unit==='C'?'F':'C'; unitBtn.textContent=unit==='C'?'°C':'°F'; if(lastData) render(lastData); });
themeBtn.addEventListener('click',()=>{ theme=theme==='light'?'dark':'light'; document.body.className=theme; themeBtn.textContent=theme==='light'?'Light':'Dark'; });

// Chatbot
function adviseOutfit(d, aqi){
  if(!d) return 'Search a city first.';
  const c=d.current||{}; const t=c.temperature_2m; const code=c.weather_code; const wind=c.wind_speed_10m||0; let parts=[];
  if(t<=5) parts.push('Heavy coat, scarf, warm shoes.');
  else if(t<=12) parts.push('Jacket or sweater.');
  else if(t<=20) parts.push('Light layers.');
  else parts.push('T-shirt weather.');
  if([61,63,65,80,81,82].includes(code)) parts.push('Bring an umbrella.');
  if(wind>=25) parts.push('Windy — use a windbreaker.');
  if(aqi && aqi.index>=60) parts.push('Air quality poor — limit outdoor exercise.');
  if([0,1].includes(code)) parts.push('Wear SPF and sunglasses.');
  return parts.join(' ');
}
chatForm.addEventListener('submit',(e)=>{
  e.preventDefault();
  const q=chatInput.value.trim(); if(!q) return;
  const ub=document.createElement('div'); ub.className='bubble user'; ub.textContent=q; chatBox.appendChild(ub);
  const lower=q.toLowerCase(); let reply='';
  if(lower.includes('wear')) reply=adviseOutfit(lastData,lastAQI);
  else if(lower.includes('rain')) reply=lastData ? ([61,63,65,80,81,82].includes(lastData.current.weather_code)?'Yes, looks rainy.':'No rain now.') : 'Search a city first.';
  else if(lower.includes('wind')) reply=lastData ? ('Wind ~ '+Math.round(lastData.current.wind_speed_10m||0)+' km/h.') : 'Search a city first.';
  else if(lower.includes('aqi')||lower.includes('air')) reply=lastAQI ? ('AQI '+lastAQI.index+' ('+aqiCategory(lastAQI.index)+').') : 'Search a city to get air quality.';
  else reply='Try: “What should I wear today?”, “Is it rainy?”, “How windy?”, “What’s the AQI?”';
  const bb=document.createElement('div'); bb.className='bubble bot'; bb.textContent=reply; chatBox.appendChild(bb);
  chatInput.value=''; chatBox.scrollTop=chatBox.scrollHeight;
});

// dancing
document.addEventListener('click',(e)=>{ if(e.target.classList && e.target.classList.contains('wx-icon')){ e.target.classList.remove('dance'); void e.target.offsetWidth; e.target.classList.add('dance'); } });

// initial render
render(SAMPLE); renderAQI({index:42,pm25:9,pm10:18,no2:12});
