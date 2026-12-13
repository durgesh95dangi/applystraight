-- Accept the official US locale route as a second Capgemini country board.
do $migration$
declare prior text;
begin
  select pg_get_expr(conbin,conrelid) into strict prior
    from pg_constraint
    where conrelid='public.company_boards'::regclass
      and conname='company_boards_board_url_check';
  alter table public.company_boards drop constraint company_boards_board_url_check;
  execute format(
    'alter table public.company_boards add constraint company_boards_board_url_check check ((%s) or (provider=''capgemini'' and board_identifier=''us-en'' and board_url=''https://www.capgemini.com/us-en/join-us/?page=1&size=11&country_code=us-en''))',
    prior
  );
end $migration$;
insert into directapply_auth.schema_migrations values ('capgemini_us_country_source_v1') on conflict do nothing;
