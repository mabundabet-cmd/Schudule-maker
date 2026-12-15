import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {addDays,generateSchedule,type GenEmployee,type GenRequirement,type GenShift} from "@/lib/generate";

export async function POST(request:Request){
 const db=await createClient();
 const {data:{user}}=await db.auth.getUser();
 if(!user)return NextResponse.json({error:"Authentication required"},{status:401});
 let body:{storeId?:string;weekStart?:string};
 try{body=await request.json()}catch{return NextResponse.json({error:"Send a valid JSON body."},{status:400})}
 const storeId=body.storeId,week=body.weekStart;
 if(!storeId||!week||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(week)||new Date(week+"T00:00:00Z").getUTCDay()!==1)
  return NextResponse.json({error:"A store ID and Monday week-start date are required."},{status:400});
 const {data:membership,error:memberError}=await db.from("store_members").select("store_id").eq("store_id",storeId).eq("user_id",user.id).maybeSingle();
 if(memberError||!membership)return NextResponse.json({error:"You do not have access to this store."},{status:403});
 const [e,t,r,o]=await Promise.all([
  db.from("employees").select("id,full_name,position,max_weekly_hours,availability").eq("store_id",storeId).eq("is_active",true),
  db.from("shift_templates").select("id,name,start_time,end_time,required_staff").eq("store_id",storeId),
  db.from("shift_requirements").select("shift_id,days,position,count").eq("store_id",storeId),
  db.from("time_off_requests").select("employee_id,requested_date").eq("store_id",storeId).eq("status","approved").gte("requested_date",week).lt("requested_date",addDays(week,7))
 ]);
 if(e.error||t.error||r.error||o.error)return NextResponse.json({error:e.error?.message||t.error?.message||r.error?.message||o.error?.message},{status:500});
 if(!e.data?.length||!t.data?.length)return NextResponse.json({error:"Add active employees and shift templates before generating a schedule."},{status:400});
 const employees=(e.data as GenEmployee[]).map(employee=>({...employee,requested_off_dates:(o.data||[]).filter(x=>x.employee_id===employee.id).map(x=>x.requested_date)}));
 const shifts=(t.data as GenShift[]).map(s=>({...s,start_time:String(s.start_time).slice(0,5),end_time:String(s.end_time).slice(0,5)}));
 const requirements=(r.data||[]) as GenRequirement[];
 const result=generateSchedule(employees,shifts,week,requirements);
 const rows=result.entries.map(x=>({employee_id:x.employee_id,shift_id:x.shift_id,work_date:addDays(week,x.day)}));
 const {data:scheduleId,error}=await db.rpc("replace_schedule_draft",{p_store_id:storeId,p_week_start:week,p_entries:rows});
 if(error)return NextResponse.json({error:error.message},{status:409});
 return NextResponse.json({scheduleId,entries:result.entries,gaps:result.gaps,approved:false});
}
