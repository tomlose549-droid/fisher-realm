-- Mobile opts into automatic guest binding only for the browser's first newly created account.
begin;
do $$ declare definition text; anchor text:='if legacy is not null and legacy<>''null''::jsonb then'; begin
 definition:=pg_get_functiondef('fr_private.login(jsonb)'::regprocedure);
 if strpos(definition,anchor)=0 then raise exception 'Unexpected account login definition';end if;
 definition:=replace(definition,anchor,'if legacy is not null and legacy<>''null''::jsonb and (not coalesce((p->>''autoLegacy'')::boolean,false) or (is_new and d.created_count=0)) then');
 execute definition;
end $$;
commit;
