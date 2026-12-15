import {NextResponse} from "next/server";
import {createClient as createSupabaseClient} from "@supabase/supabase-js";
import {createHmac,timingSafeEqual} from "node:crypto";
import {decryptWhatsAppToken,normalizeWhatsAppPhone,sendWhatsAppText} from "@/lib/whatsapp";
export const runtime="nodejs";
const admin=()=>createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
export async function GET(request:Request){
 const u=new URL(request.url),mode=u.searchParams.get("hub.mode"),token=u.searchParams.get("hub.verify_token"),challenge=u.searchParams.get("hub.challenge");
 if(mode==="subscribe"&&token&&token===process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN&&challenge)return new Response(challenge,{status:200});
 return new Response("Forbidden",{status:403});
}
function validSignature(raw:string,signature:string|null){const secret=process.env.META_APP_SECRET;if(!secret||!signature?.startsWith("sha256="))return false;const expected=Buffer.from("sha256="+createHmac("sha256",secret).update(raw).digest("hex"));const received=Buffer.from(signature);return expected.length===received.length&&timingSafeEqual(expected,received)}
function parseDate(message:string){const m=message.match(/(?:^|\s)(20\d{2}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/20\d{2})(?:\s|$)/);if(!m)return null;let iso=m[1];if(iso.includes("/")){const [d,mo,y]=iso.split("/");iso=y+"-"+mo.padStart(2,"0")+"-"+d.padStart(2,"0")}const date=new Date(iso+"T00:00:00Z");return Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==iso?null:iso}
export async function POST(request:Request){
 const raw=await request.text();if(!validSignature(raw,request.headers.get("x-hub-signature-256")))return new Response("Invalid signature",{status:401});
 let payload:any;try{payload=JSON.parse(raw)}catch{return new Response("Bad JSON",{status:400})}
 const db=admin();
 for(const entry of payload.entry||[])for(const change of entry.changes||[]){const value=change.value||{};for(const message of value.messages||[]){
  if(message.type!=="text"||!message.from)continue;
  const phoneNumberId=value.metadata?.phone_number_id;if(!phoneNumberId)continue;
  const {data:channel}=await db.from("whatsapp_channels").select("store_id,phone_number_id,encrypted_access_token").eq("phone_number_id",phoneNumberId).eq("is_active",true).maybeSingle();if(!channel)continue;
  let token:string;try{token=decryptWhatsAppToken(channel.encrypted_access_token)}catch{continue}
  const sender=normalizeWhatsAppPhone(message.from),body=String(message.text?.body||"").trim();
  const {data:employees}=await db.from("employees").select("id,full_name,whatsapp_phone").eq("store_id",channel.store_id).eq("is_active",true);
  const employee=(employees||[]).find(e=>e.whatsapp_phone&&normalizeWhatsAppPhone(e.whatsapp_phone)===sender);
  let reply:string;
  if(!employee)reply="We could not match this WhatsApp number to an active employee at this store. Please ask your manager to add your number to your Schedule Maker profile.";
  else if(!/\b(off|day off|leave|time off)\b/i.test(body))reply="Hi "+employee.full_name+"! To request a day off, send: OFF YYYY-MM-DD. Example: OFF 2026-12-20.";
  else {const requestedDate=parseDate(body);if(!requestedDate)reply="Please include a valid date in YYYY-MM-DD format. Example: OFF 2026-12-20.";
   else if(requestedDate<new Date().toISOString().slice(0,10))reply="That date is in the past. Please send a future date.";
   else {const {error}=await db.from("time_off_requests").insert({store_id:channel.store_id,employee_id:employee.id,requested_date:requestedDate,source:"whatsapp",status:"pending",whatsapp_message_id:message.id||null});
    if(!error)reply="Thanks "+employee.full_name+". Your day-off request for "+requestedDate+" has been sent to your manager. It is pending until approved.";
    else if(error.code==="23505")reply="You already have a pending or approved request for "+requestedDate+".";
    else reply="We could not save your request right now. Please try again or contact your manager.";
   }}
  try{await sendWhatsAppText(phoneNumberId,token,message.from,reply)}catch(e){console.error("WhatsApp reply failed",e)}
 }}
 return NextResponse.json({received:true});
}
