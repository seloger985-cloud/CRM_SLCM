-- ═══════════════════════════════════════════════════════════════════
-- 31 — ANNONCES DES SITES : CoinAfrique, Koutchoumi (22/12/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Suppose 18 (cron, secret du coffre) et 22-23 (quartiers) déjà jouées.
-- AVANT ce fichier : déployer la fonction Edge `veille-sites`
-- (supabase/functions/README.md). Sinon la tâche tourne dans le vide.
-- ═══════════════════════════════════════════════════════════════════
--
-- POURQUOI :
-- Être informé des biens publiés chaque jour sur les sites d'annonces de
-- Douala, comme on l'est déjà pour les groupes WhatsApp (sql/16).
--
-- CHOIX : une table à part de `annonces_captees`. Là-bas, un message brut,
-- un auteur, une analyse par IA. Ici, une ligne de liste déjà structurée et
-- un LIEN : ni IA, ni confrère à relier.
--
-- CHOIX : on garde de quoi reconnaître le bien, et le lien. Ni photo, ni
-- description, ni nom, ni téléphone de l'annonceur : ils se lisent sur
-- l'annonce d'origine, en un clic.
-- ═══════════════════════════════════════════════════════════════════

do $$
begin
  if to_regprocedure('public.quartier_trouver(text,text)') is null then
    raise exception 'Jouer sql/22_quartiers.sql et sql/23_quartiers_alias.sql avant ce fichier.';
  end if;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 1 · LES SITES SUIVIS
--
-- `actif` allume ou éteint un site sans redéployer quoi que ce soit :
--   update public.veille_sources set actif = false where code = 'koutchoumi';
-- Koutchoumi : allumé le 22/12/2026 sur décision de l'agence, qui y est
-- elle-même annonceur. Rejouer ce fichier ne change pas un réglage existant.
-- ─────────────────────────────────────────────────────────────────
create table if not exists public.veille_sources (
  code         text primary key,
  nom          text not null,
  actif        boolean not null default false,
  dernier_le   timestamptz,
  dernier_lu   integer,
  dernier_neuf integer,
  erreur       text
);

insert into public.veille_sources (code, nom, actif) values
  ('coinafrique', 'CoinAfrique', true),
  ('koutchoumi',  'Koutchoumi',  true)
on conflict (code) do nothing;


-- ─────────────────────────────────────────────────────────────────
-- 2 · LES ANNONCES
-- ─────────────────────────────────────────────────────────────────
create table if not exists public.annonces_sites (
  id           bigserial primary key,
  source       text not null references public.veille_sources(code),
  source_ref   text not null,
  url          text not null,
  title        text not null,
  type         text,
  rent_sale    text,
  price        bigint,
  price_m2     bigint,
  surface_m2   integer,
  bedrooms     integer,
  district     text,
  ville        text,
  published_at timestamptz,
  statut       text not null default 'nouvelle',
  property_id  integer references public.properties(id) on delete set null,
  created_at   timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'annonces_sites_statut_check') then
    alter table public.annonces_sites add constraint annonces_sites_statut_check
      check (statut in ('nouvelle', 'gardee', 'ecartee', 'promue'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'annonces_sites_rent_sale_check') then
    alter table public.annonces_sites add constraint annonces_sites_rent_sale_check
      check (rent_sale is null or rent_sale in ('rent', 'sale'));
  end if;
end $$;

-- Relire la même page chaque jour ne crée aucun doublon.
create unique index if not exists uniq_annonces_sites_ref
  on public.annonces_sites (source, source_ref);
create index if not exists idx_annonces_sites_date
  on public.annonces_sites (published_at desc);


-- ─────────────────────────────────────────────────────────────────
-- 3 · LE QUARTIER
--
-- CoinAfrique ne donne que la ville : le quartier est cherché dans le
-- titre, avec les noms et alias déjà tenus dans `quartiers` (sql/22-23).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.annonces_sites_quartier()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nom text;
  v_ville text;
begin
  select q.nom, q.ville into v_nom, v_ville
    from public.quartiers q
   where q.id = (select (public.quartier_trouver(new.district, new.title)).quartier_id);
  -- Rien trouvé : on garde le quartier donné par le site, s'il y en a un.
  if v_nom is not null then
    new.district := v_nom;
    new.ville := v_ville;
  end if;
  return new;
end $$;

revoke execute on function public.annonces_sites_quartier() from public, anon, authenticated;

drop trigger if exists annonces_sites_quartier on public.annonces_sites;
create trigger annonces_sites_quartier
  before insert on public.annonces_sites
  for each row execute function public.annonces_sites_quartier();


-- ─────────────────────────────────────────────────────────────────
-- 4 · ACCÈS
--
-- L'agent lit et trie. Seule la fonction (clé service) ajoute.
-- ─────────────────────────────────────────────────────────────────
alter table public.veille_sources enable row level security;
alter table public.annonces_sites enable row level security;

revoke all on public.veille_sources, public.annonces_sites from anon, authenticated;
grant select on public.veille_sources to authenticated;
grant select, update on public.annonces_sites to authenticated;
grant all on public.veille_sources, public.annonces_sites to service_role;
grant usage, select on sequence public.annonces_sites_id_seq to service_role;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'veille_sources' and policyname = 'veille_sources_auth_select') then
    create policy veille_sources_auth_select on public.veille_sources
      as permissive for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'annonces_sites' and policyname = 'annonces_sites_auth_select') then
    create policy annonces_sites_auth_select on public.annonces_sites
      as permissive for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
                 and tablename = 'annonces_sites' and policyname = 'annonces_sites_auth_update') then
    create policy annonces_sites_auth_update on public.annonces_sites
      as permissive for update to authenticated using (true) with check (true);
  end if;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 5 · UN PASSAGE PAR JOUR : 06h30 à Douala (05h30 UTC)
--
-- Même secret que les rappels Telegram (sql/18, étape 0) : rien à créer.
-- Arrêter la veille : select cron.unschedule('veille-sites');
-- ─────────────────────────────────────────────────────────────────
select cron.schedule('veille-sites', '30 5 * * *', $cron$
  select net.http_post(
    url     := 'https://dukwtseqticijlvrmkgz.supabase.co/functions/v1/veille-sites',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets
                        where name = 'daily_digest_cron_secret')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$cron$);


-- Contrôle — attendu : « 2, 3, 1, 1, 1 » : les 2 tables, les 3 politiques,
-- l'unicité, la tâche planifiée, le secret du coffre.
select
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name in ('veille_sources', 'annonces_sites')) as tables,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename in ('veille_sources', 'annonces_sites')) as politiques,
  (select count(*) from pg_indexes
    where schemaname = 'public' and indexname = 'uniq_annonces_sites_ref') as unicite,
  (select count(*) from cron.job where jobname = 'veille-sites') as tache,
  (select count(*) from vault.secrets where name = 'daily_digest_cron_secret') as secret;
