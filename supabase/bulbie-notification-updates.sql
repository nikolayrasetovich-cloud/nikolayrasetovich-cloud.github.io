-- Notify post owners when a user adds or changes an emoji reaction.
create or replace function public.bulbie_notify_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user uuid;
begin
  select user_id into target_user
  from public.bulbie_posts
  where id = new.post_id;

  if target_user is not null and target_user <> new.user_id then
    insert into public.bulbie_notifications(recipient_id, actor_id, notification_type, source_id)
    values (target_user, new.user_id, 'like', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists bulbie_notify_reaction on public.bulbie_reactions;
create trigger bulbie_notify_reaction
after insert or update of reaction on public.bulbie_reactions
for each row execute function public.bulbie_notify_reaction();
