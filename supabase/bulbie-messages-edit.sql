-- Secure editing and deletion of own direct messages.
alter table public.bulbie_messages add column if not exists edited_at timestamptz;
create or replace function public.bulbie_edit_message(p_message_id uuid, p_body text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_body is null or char_length(trim(p_body)) not between 1 and 2000 then raise exception 'Message must contain 1 to 2000 characters'; end if;
  update public.bulbie_messages set body=trim(p_body), edited_at=now()
   where id=p_message_id and sender_id=auth.uid();
  if not found then raise exception 'Message not found or not yours'; end if;
end; $$;
revoke all on function public.bulbie_edit_message(uuid,text) from public;
grant execute on function public.bulbie_edit_message(uuid,text) to authenticated;
drop policy if exists "Senders delete own Bulbie messages" on public.bulbie_messages;
create policy "Senders delete own Bulbie messages" on public.bulbie_messages for delete to authenticated using (auth.uid()=sender_id);
grant delete on public.bulbie_messages to authenticated;
