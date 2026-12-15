import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createClient as createAdminClient} from "@supabase/supabase-js";
import {decryptWhatsAppToken,normalizeWhatsAppPhone,sendWhatsAppText} from "@/lib/whatsapp";
export const runtime="nodejs";
export async function POST(request:Request){
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});
 let body:any;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid JSON"},{status:400})}
 const {requestId}=body||{};if(typeof requestId!=="string")return NextResponse.json({error:"Request ID required"},{status:400});
 const {data:row,error}=await db.from("time_off_requests").select("id,store_id,employee_id,requested_date,status,employees(full_name,whatsapp_phone)").eq("id",requestId).maybeSingle();
 if(error||!row)return NextResponse.json({error:"Request not found"},{status:404});
 const {data:membership}=await db.from("store_members").select("store_id").eq("store_id",row.store_id).eq("user_id",user.id).maybeSingle();if(!membership)return NextResponse.json({error:"Store access denied"},{status:403});
 const employee=Array.isArray(row.employees)?row.employees[0]:row.employees;
 if(!employee?.whatsapp_phone)return NextResponse.json({notified:false});
 const admin=createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:channel}=await admin.from("whatsapp_channels").select("phone_number_id,encrypted_access_token").eq("store_id",row.store_id).eq("is_active",true).maybeSingle();if(!channel)return NextResponse.json({notified:false});
 try{const token=decryptWhatsAppToken(channel.encrypted_access_token);const message=row.status==="approved"?"Your day-off request for "+row.requested_date+" has been APPROVED.":"Your day-off request for "+row.requested_date+" was DECLINED. Please contact your manager if you need more information.";await sendWhatsAppText(channel.phone_number_id,token,normalizeWhatsAppPhone(employee.whatsapp_phone),message);return NextResponse.json({notified:true})}catch(e){console.error("WhatsApp decision notification failed",e);return NextResponse.json({notified:false})}
}
