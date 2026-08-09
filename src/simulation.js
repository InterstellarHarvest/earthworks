import { PROJECTS } from "./data.js";

const clamp=(n,min=0,max=100)=>Math.max(min,Math.min(max,n));
const approach=(a,b,r)=>a+(b-a)*r;
const complete=(s,k)=>s.completedProjects.includes(k);
const active=(s,k)=>s.activeProjects.some(p=>p.kind===k);

function message(s,id,advisor,text){
  if(s.flags.seen.includes(id)) return;
  s.flags.seen.push(id); s.flags.unread=true;
  s.messages.unshift({id,advisor,day:s.day,text});
}
function activity(s,text){s.activity.unshift(text);s.activity=s.activity.slice(0,10);}
function nextDate(date){const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);}

export function canStart(s,kind){
  const p=PROJECTS[kind];
  if(!p) return {ok:false,reason:`Unknown Riverbend project: ${kind}.`};
  if(complete(s,kind)) return {ok:false,reason:"Already completed"};
  if(active(s,kind)) return {ok:false,reason:"Work is already underway"};
  if(s.funds<p.cost) return {ok:false,reason:"Insufficient project funds"};
  if(p.requires&&!s.flags[p.requires]) return {ok:false,reason:p.requires==="testedAir"?"Run an emissions test first":p.requires==="testedWater"?"Test the cooling-water discharge first":"Complete a farm runoff assessment first"};
  if(p.requiresAny&&!p.requiresAny.some(key=>s.flags[key])) return {ok:false,reason:"Collect river or runoff evidence first"};
  return {ok:true};
}

export function startProject(s,kind){
  const check=canStart(s,kind); if(!check.ok) return check;
  const p=PROJECTS[kind]; s.funds-=p.cost;s.activeProjects.push({kind,remaining:p.days,started:s.date});
  activity(s,`${p.short} authorized — ${p.days} days scheduled.`);
  message(s,`started-${kind}`,p.advisor,`${p.short} is underway. Daily reports will show construction progress and temporary operating effects.`);
  return {ok:true};
}

export function runTest(s,kind){
  const key=kind==="air"?"testedAir":kind==="water"?"testedWater":"testedFarm";
  if(s.flags[key]) return {ok:false,reason:"Results already filed"};
  if(s.funds<25000) return {ok:false,reason:"Insufficient funds"};
  s.funds-=25000;s.flags[key]=true;
  if(kind==="air") {activity(s,"Stack test confirmed failed catalytic controls.");message(s,"air-result","environment","The stack is emitting roughly four times its controlled pollutant rate. A retrofit will sharply improve local air quality; reducing output helps only temporarily.");}
  if(kind==="water") {activity(s,"Thermal survey traced hot-water discharge to the power plant.");message(s,"water-result","environment","Water below the plant is 7.4°C warmer than upstream. The failed cooling loop is lowering dissolved oxygen and stressing fish.");}
  if(kind==="farm") {activity(s,"Farm runoff assessment found excess nitrogen and phosphorus.");message(s,"farm-result","planning","The cooperative is applying more fertilizer than crops can absorb. A precision plan and buffer strips can reduce runoff without reducing yields.");}
  return {ok:true};
}

export function setPlantMode(s,mode){
  s.plantMode=mode;activity(s,`Generating station set to ${mode} output.`);
  message(s,`mode-${mode}-${s.day}`,"utilities",mode==="offline"?"The plant is offline. Riverbend will import what the intertie can supply; watch reliability and import costs.":mode==="reduced"?"Reduced output lowers pollution, but leaves less capacity for construction outages or exports.":"Full output protects revenue and reliability, but faulty controls continue causing environmental damage.");
}

function finish(s,kind){
  if(!complete(s,kind)) s.completedProjects.push(kind);
  const p=PROJECTS[kind];activity(s,`${p.short} completed.`);
  message(s,`complete-${kind}`,p.advisor,kind==="solarFarm"?"South Ridge is generating. Surplus electricity will be sold automatically through the regional intertie.":kind==="wetlandRestoration"?"Water is moving through the restored floodplain again. Filtration and habitat recovery will continue gradually.":`${p.short} is operational. Watch the daily trend rather than expecting instant recovery.`);
}

export function advanceDay(s){
  if(s.flags.completed||s.flags.failed){s.speed=0;return;}
  s.day++;s.date=nextDate(s.date);
  const remaining=[];for(const p of s.activeProjects){p.remaining--;if(p.remaining<=0)finish(s,p.kind);else remaining.push(p);}s.activeProjects=remaining;
  const mode=s.plantMode==="full"?32:s.plantMode==="reduced"?24:0;
  const penalty=(active(s,"scrubber")?4:0)+(active(s,"cooling")?4:0);
  const plant=Math.max(0,mode-penalty),season=Math.sin(((s.day+40)/365)*Math.PI*2),solar=complete(s,"solarFarm")?8.6+season*1.2:0;
  const demand=24+Math.max(0,-season)*2.2,local=plant+solar,imports=Math.min(12,Math.max(0,demand-local)),exports=Math.min(12,Math.max(0,local-demand));
  const reliability=clamp((local+imports)/demand*100);
  const modePollution=s.plantMode==="full"?74:s.plantMode==="reduced"?51:2,modeThermal=s.plantMode==="full"?64:s.plantMode==="reduced"?45:3;
  const emissions=modePollution*(complete(s,"scrubber")?.24:1),thermal=modeThermal*(complete(s,"cooling")?.16:1);
  const nutrientTarget=(complete(s,"precisionFarm")?20:57)-(complete(s,"wetlandRestoration")?4:0);
  const nutrients=approach(s.metrics.nutrients,nutrientTarget,.055),air=approach(s.metrics.air,clamp(100-emissions*.94,14,94),.032);
  const riverTarget=clamp(100-thermal*.72-nutrients*.34+(complete(s,"wetlandRestoration")?8:0),12,94),river=approach(s.metrics.river,riverTarget,.028);
  const habitat=approach(s.metrics.habitat,clamp(river*.76+(complete(s,"wetlandRestoration")?22:4),15,96),.018);
  const health=approach(s.metrics.health,clamp(42+air*.38+river*.19,35,96),.012);
  const taxes=Math.round(55000*(.86+health/700)),agriculture=Math.round(18000*(complete(s,"precisionFarm")?1.24:1)*clamp(1-nutrients/300,.72,1));
  const tourism=Math.round(2500+river*125+habitat*58+(complete(s,"wetlandRestoration")?2000:0));
  const electricity=Math.round(Math.min(demand,local+imports)*24*80+exports*24*55),civic=72000+s.activeProjects.length*1400;
  const plantCost=Math.round(plant*24*38+(plant>0?4500:1200)+solar*24*3),importCost=Math.round(imports*24*110);
  const net=Math.round(taxes+agriculture+tourism+electricity-civic-plantCost-importCost);s.funds+=net;
  Object.assign(s.metrics,{air,river,nutrients,habitat,health,support:clamp(approach(s.metrics.support,40+river*.25+air*.25-(net<0?8:0),.012)),demand,local,imports,exports,reliability,plant,solar,emissions,thermal});
  s.ledger={taxes,agriculture,tourism,electricity,civic,plant:plantCost,imports:importCost,net};
  const met=air>=70&&river>=65&&nutrients<=28&&reliability>=90&&s.funds>=0;s.stableDays=met?s.stableDays+1:0;s.lowReliabilityDays=reliability<70?s.lowReliabilityDays+1:0;
  if(s.day>=7&&!s.flags.testedAir&&!s.flags.testedWater&&!s.flags.testedFarm)message(s,"testing-reminder","environment","A week has passed without field evidence. Select the plant or farm and run tests before committing millions.");
  if(air<40)message(s,"air-warning","health","Air quality is unhealthy for sensitive groups. The school and Willow Street neighborhood are most exposed.");
  if(s.funds<3000000)message(s,"low-funds","budget","The project reserve is below $3 million. Preserve a positive daily balance or delay optional construction.");
  if(river>=55&&(complete(s,"cooling")||complete(s,"wetlandRestoration")))message(s,"river-recovery","community","Residents have noticed clearer water and returning shorebirds. Waterfront visits are beginning to recover.");
  if(s.stableDays===1)message(s,"stability","planning","All targets are met. Hold them for 21 days to demonstrate a durable recovery.");
  if(s.stableDays>=21){s.flags.completed=true;s.speed=0;activity(s,"Recovery targets held for 21 consecutive days.");}
  else if(s.funds<-1000000||health<30||s.lowReliabilityDays>=14||s.day>=365){s.flags.failed=true;s.speed=0;activity(s,"The council ended the consultancy after a critical failure or an expired contract term.");}
}

export const projectComplete=complete;
export const projectActive=active;
