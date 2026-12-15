revoke select,insert,update,delete on public.whatsapp_channels from authenticated;
grant select (id,store_id,phone_number_id,business_account_id,display_phone_number,is_active,connected_at,updated_at)
 on public.whatsapp_channels to authenticated;