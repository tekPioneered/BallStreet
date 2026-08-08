insert into public.draw_entries (draw_id, address, weight)
select 24, e.address, e.weight from public.draw_entries e where e.draw_id = 22
on conflict do nothing;

update public.draws set window_end = now() + interval '75 seconds' where id = 24 and status = 'open';