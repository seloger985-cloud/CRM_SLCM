-- ═══════════════════════════════════════════════════════════════════
-- 29 — TOUTES LES APPARITIONS D'UNE ANNONCE DES GROUPES (01/12/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Suppose 16_annonces_captees.sql déjà jouée.
-- ═══════════════════════════════════════════════════════════════════
--
-- POURQUOI :
-- Le même bien circule chez plusieurs confrères : l'un le poste, d'autres
-- le reprennent, parfois mot pour mot. Jusqu'ici, l'import ne gardait que
-- la PREMIÈRE parution d'un texte (une ligne par empreinte dans
-- `annonces_captees`) : les autres auteurs étaient perdus. Impossible,
-- ensuite, de savoir qui d'autre propose le bien, ni qui l'a posté d'abord.
--
-- Cette table garde CHAQUE parution : qui, dans quel groupe, quand. C'est
-- la matière première pour reconnaître l'annonceur principal d'un bien.
--
-- CHOIX : reliée à l'annonce par l'EMPREINTE, pas par son id. L'import n'a
-- pas à relire les id qu'il vient de créer, et une parution enregistrée
-- avant son annonce (import interrompu) se raccroche toute seule.
--
-- CHOIX : `unique nulls not distinct` — réimporter le même export (ou le
-- suivant, qui contient l'ancien) ne crée aucun doublon, même quand la
-- date d'un message n'a pas pu être lue (posted_at nul).
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.annonce_apparitions (
  id          bigserial primary key,
  empreinte   text not null,              -- celle de annonces_captees
  auteur      text,                       -- tel qu'écrit dans l'export
  groupe      text,
  posted_at   timestamptz,
  owner_id    uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'uniq_annonce_apparition'
  ) then
    alter table public.annonce_apparitions
      add constraint uniq_annonce_apparition
      unique nulls not distinct (empreinte, auteur, groupe, posted_at);
  end if;
end $$;

create index if not exists idx_annonce_apparitions_empreinte
  on public.annonce_apparitions (empreinte);


-- ─────────────────────────────────────────────────────────────────
-- ACCÈS — même schéma que les autres tables (voir 02_rls.sql)
-- ─────────────────────────────────────────────────────────────────
alter table public.annonce_apparitions enable row level security;

do $$
declare a text;
begin
  foreach a in array array['select', 'insert', 'update', 'delete'] loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'annonce_apparitions' and policyname = 'annonce_apparitions_auth_' || a
    ) then
      execute format(
        'create policy %I on public.annonce_apparitions as permissive for %s to authenticated %s',
        'annonce_apparitions_auth_' || a, a,
        case a
          when 'insert' then 'with check (true)'
          when 'update' then 'using (true) with check (true)'
          else 'using (true)'
        end
      );
    end if;
  end loop;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- REPRISE — chaque annonce déjà captée devient sa propre première
-- apparition. Les reprises d'avant ce jour sont perdues : seuls les
-- prochains imports les retrouveront (un export contient tout
-- l'historique du groupe, le premier import suffit à les rattraper).
-- ─────────────────────────────────────────────────────────────────
insert into public.annonce_apparitions (empreinte, auteur, groupe, posted_at, owner_id)
select empreinte, auteur, groupe, posted_at, owner_id
from public.annonces_captees
on conflict on constraint uniq_annonce_apparition do nothing;


-- Contrôle : « 7, 1, 4, vrai » — les 7 colonnes, la contrainte d'unicité,
-- les 4 politiques, et autant d'apparitions que d'annonces au moins.
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'annonce_apparitions') as colonnes,
  (select count(*) from pg_constraint where conname = 'uniq_annonce_apparition') as unicite,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'annonce_apparitions') as politiques,
  (select count(*) from public.annonce_apparitions)
    >= (select count(*) from public.annonces_captees) as reprise_faite;
