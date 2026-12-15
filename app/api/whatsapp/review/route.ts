import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createClient as createAdminClient} from "@supabase/supabase-js";
import {decryptWhatsAppToken,normalizeWhatsAppPhone,sendWhatsAppText} from "@/lib/whatsapp";
export const runtime="nodejs";
export async function POST(request:Request){
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});
 let body:any;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid JSON"},{status:400})}
 const {requestId,decision}=body||{};if(typeof requestId!=="string"||!(decision==="approved"||decision==="declined"))return NextResponse.json({error:"Request ID and valid decision are required."},{status:400});
 const {data:row,error}=await db.from("time_off_requests").select("id,store_id,employee_id,requested_date,status,employees(full_name,whatsapp_phone)").eq("id",requestId).maybeSingle();
 if(error||!row)return NextResponse.json({error:"Request not found"},{status:404});
 const {data:membership}=await db.from("store_members").select("store_id").eq("store_id",row.store_id).eq("user_id",user.id).maybeSingle();if(!membership)return NextResponse.json({error:"Store access denied"},{status:403});
 if(row.status!=="pending")return NextResponse.json({error:"This request has already been reviewed."},{status:409});
 if(decision==="approved"){
  const {data:entries,error:entryError}=await db.from("schedule_entries").select("schedule_id").eq("store_id",row.store_id).eq("employee_id",row.employee_id).eq("work_date",row.requested_date);
  if(entryError)return NextResponse.json({error:entryError.message},{status:500});
  if(entries?.length){const {data:approved,error:approvedError}=await db.from("schedules").select("id").in("id",entries.map(x=>x.schedule_id)).eq("status","approved");if(approvedError)return NextResponse.json({error:approvedError.message},{status:500});if(approved?.length)return NextResponse.json({error:"This employee is already assigned on an approved roster for that date. The roster must be corrected before this request can be approved."},{status:409})}
 }
 const {error:updateError}=await db.from("time_off_requests").update({status:decision,reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq("id",requestId).eq("status","pending");
 if(updateError)return NextResponse.json({error:updateError.message},{status:400});
 const employee=Array.isArray(row.employees)?row.employees[0]:row.employees;
 if(!employee?.whatsapp_phone)return NextResponse.json({updated:true,notified:false});
 const admin=createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:channel}=await admin.from("whatsapp_channels").select("phone_number_id,encrypted_access_token").eq("store_id",row.store_id).eq("is_active",true).maybeSingle();if(!channel)return NextResponse.json({updated:true,notified:false});
 try{const token=decryptWhatsAppToken(channel.encrypted_access_token);const message=decision==="approved"?"Your day-off request for "+row.requested_date+" has been APPROVED.":"Your day-off request for "+row.requested_date+" was DECLINED. Please contact your manager if you need more information.";await sendWhatsAppText(channel.phone_number_id,token,normalizeWhatsAppPhone(employee.whatsapp_phone),message);return NextResponse.json({updated:true,notified:true})}catch(e){console.error("WhatsApp decision notification failed",e);return NextResponse.json({updated:true,notified:false})}
}
