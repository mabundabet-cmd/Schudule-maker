import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createClient as createAdminClient} from "@supabase/supabase-js";
import {encryptWhatsAppToken} from "@/lib/whatsapp";
export const runtime="nodejs";
export async function POST(request:Request){
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:"Sign in required"},{status:401});
 let body:any;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid JSON"},{status:400})}
 const {storeId,phoneNumberId,businessAccountId,displayPhoneNumber,accessToken}=body||{};
 if(typeof storeId!=="string"||typeof phoneNumberId!=="string"||typeof businessAccountId!=="string"||typeof accessToken!=="string"||!storeId||!phoneNumberId||!businessAccountId||!accessToken)return NextResponse.json({error:"Store, phone number ID and access token are required."},{status:400});
 const {data:member}=await db.from("store_members").select("store_id,role").eq("store_id",storeId).eq("user_id",user.id).maybeSingle();if(!member)return NextResponse.json({error:"You do not manage this store."},{status:403});
 const response=await fetch("https://graph.facebook.com/v27.0/"+encodeURIComponent(phoneNumberId)+"?fields=id,display_phone_number,verified_name",{headers:{Authorization:"Bearer "+accessToken}});
 const check=await response.json();if(!response.ok||!check?.id)return NextResponse.json({error:"Meta could not verify this phone number ID and access token. Check credentials and WhatsApp permissions."},{status:400});
 const subscription=await fetch("https://graph.facebook.com/v27.0/"+encodeURIComponent(businessAccountId)+"/subscribed_apps",{method:"POST",headers:{Authorization:"Bearer "+accessToken}});const subscriptionResult=await subscription.json();if(!subscription.ok)return NextResponse.json({error:"Phone number verified, but Meta could not subscribe this WhatsApp Business Account to the app. Check whatsapp_business_management permission and business access. "+(subscriptionResult?.error?.message||"")},{status:400});\n let encrypted:string;try{encrypted=encryptWhatsAppToken(accessToken)}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Encryption is not configured"},{status:500})}
 const admin=createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});\n const {error}=await admin.from("whatsapp_channels").upsert({store_id:storeId,phone_number_id:phoneNumberId,business_account_id:businessAccountId||null,display_phone_number:displayPhoneNumber||check.display_phone_number||null,encrypted_access_token:encrypted,is_active:true,updated_at:new Date().toISOString()},{onConflict:"store_id"});
 if(error)return NextResponse.json({error:error.message},{status:400});
 return NextResponse.json({connected:true,displayPhoneNumber:displayPhoneNumber||check.display_phone_number||null});
}