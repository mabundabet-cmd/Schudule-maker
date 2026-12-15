export type GenEmployee = {id:string; full_name:string; position:string; max_weekly_hours:number; availability:string[]; requested_off_dates?:string[]};
export type GenShift = {id:string; name:string; start_time:string; end_time:string; required_staff:number};
export type GenRequirement = {shift_id:string; days:string[]; position:string|null; count:number};
export type Entry = {employee_id:string; day:number; shift_id:string};
export type Gap = {day:number; shift_id:string; missing:number; position?:string|null};

export const DAY_NAMES=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const MIN_REST_MINUTES=10*60;
const mins=(t:string)=>{const [h,m]=t.split(":");return Number(h)*60+Number(m)};
export function shiftSpanMinutes(s:GenShift){const a=mins(s.start_time),b=mins(s.end_time);return b>a?b-a:b+1440-a}
export function shiftHours(s:GenShift){const span=shiftSpanMinutes(s);return (span>=360?span-30:span)/60}

const OFF_PAIR_STARTS=[0,1,2,3,4,5];
const PATTERNS=[[0,0,1,1,2],[0,1,1,2,2],[0,0,1,2,2]];

export function generateSchedule(employees:GenEmployee[],shifts:GenShift[],weekStart?:string,requirements:GenRequirement[]=[]){
  const ordered=[...shifts].sort((a,b)=>mins(a.start_time)-mins(b.start_time));
  const idxOf=new Map(ordered.map((s,i)=>[s.id,i]));
  const entries:Entry[]=[],gaps:Gap[]=[];
  const hours=new Map<string,number>(),daysWorked=new Map<string,number>();
  const worked=new Map<string,Map<number,GenShift>>();
  const seed=weekStart?Math.floor(Date.parse(weekStart+"T00:00:00Z")/(7*86400000)):0;
  const rotate=employees.length?((seed%employees.length)+employees.length)%employees.length:0;
  const staff=[...employees.slice(rotate),...employees.slice(0,rotate)];
  const offStart=new Map<string,number>();
  staff.forEach((e,i)=>{
    let start=OFF_PAIR_STARTS[i%OFF_PAIR_STARTS.length];
    for(let d=0;d<6;d++){
      if(!e.availability.includes(DAY_NAMES[d])&&!e.availability.includes(DAY_NAMES[d+1])){start=d;break}
    }
    offStart.set(e.id,start);hours.set(e.id,0);daysWorked.set(e.id,0);worked.set(e.id,new Map());
  });
  const isOff=(e:GenEmployee,d:number)=>{const s=offStart.get(e.id)!;return d===s||d===s+1};
  const pos=(e:GenEmployee,d:number)=>(d-(offStart.get(e.id)!+2)+14)%7;
  const target=(e:GenEmployee,p:number)=>PATTERNS[staff.indexOf(e)%PATTERNS.length][Math.min(4,p)];
  const restOk=(e:GenEmployee,d:number,sh:GenShift)=>{
    const w=worked.get(e.id)!;const start=d*1440+mins(sh.start_time),end=start+shiftSpanMinutes(sh);
    const prev=w.get(d-1);if(prev&&start-((d-1)*1440+mins(prev.start_time)+shiftSpanMinutes(prev))<MIN_REST_MINUTES)return false;
    const next=w.get(d+1);if(next&&(d+1)*1440+mins(next.start_time)-end<MIN_REST_MINUTES)return false;
    return true;
  };
  const forwardOk=(e:GenEmployee,d:number,k:number)=>{
    for(const [d2,sh2] of worked.get(e.id)!){const k2=idxOf.get(sh2.id)!;if(pos(e,d2)<pos(e,d)&&k2>k)return false;if(pos(e,d2)>pos(e,d)&&k2<k)return false}
    return true;
  };
  for(let d=0;d<7;d++){
    const today=new Set<string>();
    for(const sh of ordered){
      const reqs=requirements.filter(r=>r.shift_id===sh.id&&r.position&&r.count>0&&r.days.includes(DAY_NAMES[d]));
      const requiredRoleCount=reqs.reduce((n,r)=>n+r.count,0);
      const slots:{position:string|null}[]=[];
      for(const r of reqs)for(let i=0;i<r.count;i++)slots.push({position:r.position});
      const total=Math.max(sh.required_staff,requiredRoleCount);
      for(let i=requiredRoleCount;i<total;i++)slots.push({position:null});
      for(const slot of slots){
        const k=idxOf.get(sh.id)!;const h=shiftHours(sh);
        const candidates=staff.filter(e=>
          !today.has(e.id)&&!isOff(e,d)&&e.availability.includes(DAY_NAMES[d])&&\n          !(weekStart&&e.requested_off_dates?.includes(addDays(weekStart,d)))&&
          (!slot.position||e.position===slot.position)&&
          (hours.get(e.id)||0)+h<=e.max_weekly_hours&&restOk(e,d,sh)&&forwardOk(e,d,k)
        );
        candidates.sort((a,b)=>{
          const score=(e:GenEmployee)=>(daysWorked.get(e.id)||0)*10+(hours.get(e.id)||0)*.1+
            Math.abs(k-target(e,pos(e,d)))*6;
          return score(a)-score(b);
        });
        const e=candidates[0];
        if(!e){gaps.push({day:d,shift_id:sh.id,missing:1,position:slot.position});continue}
        today.add(e.id);entries.push({employee_id:e.id,day:d,shift_id:sh.id});
        hours.set(e.id,(hours.get(e.id)||0)+h);daysWorked.set(e.id,(daysWorked.get(e.id)||0)+1);
        worked.get(e.id)!.set(d,sh);
      }
    }
  }
  // Consolidate identical gaps for a clean manager review.
  const merged:Gap[]=[];
  for(const g of gaps){const old=merged.find(x=>x.day===g.day&&x.shift_id===g.shift_id&&x.position===g.position);if(old)old.missing++;else merged.push({...g})}
  return {entries,gaps:merged,hours};
}

export function addDays(iso:string,n:number){const d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function nextMonday(){
  const now=new Date();const d=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));
  const day=d.getUTCDay();d.setUTCDate(d.getUTCDate()+(day===1?0:(8-day)%7||7));
  return d.toISOString().slice(0,10);
}
