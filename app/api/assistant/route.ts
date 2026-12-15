import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";

export const runtime="nodejs";

export async function POST(request:Request){
 const db=await createClient();
 const {data:{user}}=await db.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 if(!process.env.XAI_API_KEY)return NextResponse.json({error:"Grok is not configured yet. Add XAI_API_KEY to Vercel Production environment variables."},{status:503});
 let body:{storeId?:string;weekStart?:string;question?:string};
 try{body=await request.json()}catch{return NextResponse.json({error:"Send valid JSON."},{status:400})}
 const {storeId,weekStart,question}=body;
 if(typeof storeId!=="string"||!storeId.trim()||typeof question!=="string"||!question.trim()||question.length>3000)return NextResponse.json({error:"Store, question and a question under 3,000 characters are required."},{status:400});
 if(weekStart&&(!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)||new Date(weekStart+"T00:00:00Z").getUTCDay()!==1))return NextResponse.json({error:"Week must start on a Monday."},{status:400});
 const {data:member}=await db.from("store_members").select("store_id").eq("store_id",storeId).eq("user_id",user.id).maybeSingle();
 if(!member)return NextResponse.json({error:"You do not have access to this store."},{status:403});
 const [employees,shifts,requirements,schedule]=await Promise.all([
  db.from("employees").select("position,max_weekly_hours,availability").eq("store_id",storeId).eq("is_active",true),
  db.from("shift_templates").select("id,name,start_time,end_time,required_staff").eq("store_id",storeId),
  db.from("shift_requirements").select("shift_id,days,position,count").eq("store_id",storeId),
  weekStart?db.from("schedules").select("id,status").eq("store_id",storeId).eq("week_start",weekStart).maybeSingle():Promise.resolve({data:null,error:null})
 ]);
 if(employees.error||shifts.error||requirements.error||schedule.error)return NextResponse.json({error:"Could not load store scheduling data."},{status:500});
 let roster:{day:string;shift:string;assigned:number}[]=[];
 if(schedule.data){
  const {data:entries,error}=await db.from("schedule_entries").select("shift_id,work_date").eq("schedule_id",schedule.data.id);
  if(error)return NextResponse.json({error:"Could not load the selected roster."},{status:500});
  roster=(entries||[]).map(x=>({day:x.work_date,shift:shifts.data?.find(s=>s.id===x.shift_id)?.name||"Unknown",assigned:1}));
 }
 const roleCounts=(employees.data||[]).reduce((acc,e)=>{acc[e.position]=(acc[e.position]||0)+1;return acc;},{} as Record<string,number>);
 const context={
  weekStart:weekStart||null,
  activeEmployees:(employees.data||[]).length,
  employeesByPosition:roleCounts,
  shifts:(shifts.data||[]).map(s=>({name:s.name,start:String(s.start_time).slice(0,5),end:String(s.end_time).slice(0,5),requiredStaff:s.required_staff})),
  roleRequirements:requirements.data||[],
  savedSchedule:schedule.data?{status:schedule.data.status,assignments:roster}:null
 };
 const upstream=await fetch("https://api.x.ai/v1/responses",{
  method:"POST",cache:"no-store",signal:AbortSignal.timeout(30000),
  headers:{"Authorization":"Bearer "+process.env.XAI_API_KEY,"Content-Type":"application/json"},
  body:JSON.stringify({
   model:process.env.XAI_MODEL||"grok-4.7",
   store:false,
   max_output_tokens:900,
   input:[
    {role:"system",content:"You are the scheduling assistant for a staff rostering application. Explain staffing feasibility, role coverage, hours, availability and safe next steps. The deterministic scheduler and database approval rules are authoritative: never claim you changed a roster, never invent employees or requirements, and never recommend bypassing availability, rest, weekly-hour or approval checks. Do not ask for employee names or personal information. State clearly when a manager must make a staffing decision."},
    {role:"user",content:"Store scheduling context (aggregated; no employee names): "+JSON.stringify(context)+"\n\nManager question: "+question.trim()}
   ]
  })
 });
 if(!upstream.ok){
  return NextResponse.json({error:upstream.status===401?"Grok API key was rejected. Check XAI_API_KEY.":upstream.status===429?"Grok rate limit or usage limit reached.": "Grok request failed ("+upstream.status+")."}, {status:502});
 }
 const data=await upstream.json();
 const answer=(data.output||[]).flatMap((item:{content?:{type?:string;text?:string}[]})=>item.content||[]).filter((item:{type?:string})=>item.type==="output_text").map((item:{text?:string})=>item.text||"").join("\n").trim();
 if(!answer)return NextResponse.json({error:"Grok returned an empty answer. Try again."},{status:502});
 return NextResponse.json({answer,model:data.model||process.env.XAI_MODEL||"grok-4.7"});
}
