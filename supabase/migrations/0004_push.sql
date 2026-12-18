-- Register this phone for notifications. The same phone (endpoint) may have been registered before,
-- possibly under another account; it now belongs to the signed-in member only.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.my_member_id();
begin
  if v_member is null then raise exception 'not_member'; end if;
  delete from push_subscriptions where endpoint = p_endpoint;
  insert into push_subscriptions (family_id, member_id, endpoint, p256dh, auth)
  values (public.my_family_id(), v_member, p_endpoint, p_p256dh, p_auth);
end $$;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
