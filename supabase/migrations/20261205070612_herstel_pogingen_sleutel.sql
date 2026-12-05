-- Primaire sleutel voor de pogingentabel (performance-advisor: no_primary_key)
alter table public.mfa_herstel_pogingen add column if not exists id bigint generated always as identity primary key;
