-- ═══════════════════════════════════════════════════════════════════
-- 22 — RÉFÉRENTIEL DES QUARTIERS (26/11/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Dépend de 16 (annonces_captees).
-- ═══════════════════════════════════════════════════════════════════
--
-- POURQUOI :
-- `annonces_captees.district` est du texte libre, rempli par le modèle :
-- environ 190 valeurs pour les ventes, dont « Missolé », « Missolle »,
-- « Missolè1 », « Missoler 2 »… et 40 % de lignes sans quartier alors que
-- l'adresse le cite. La page publique « Trouver mon quartier » a besoin
-- d'un quartier canonique par annonce.
--
-- CHOIX : la liste de départ est celle du SITE (assets/js/config.js du
-- dépôt selogercm), orthographe comprise, coordonnées comprises. Y sont
-- ajoutés les quartiers de périphérie vus dans les annonces, et des alias
-- pour les variantes. Les quartiers de Yaoundé sont dans la table : une
-- annonce de Yaoundé doit être RECONNUE comme telle pour être écartée, pas
-- tomber dans la liste des « non rattachées ».
--
-- CHOIX : rattachement par règles EXPLICITES, sans rapprochement flou.
-- Une variante inconnue reste non rattachée et apparaît dans la vue
-- `annonces_sans_quartier` ; on la corrige en ajoutant un alias (corrige
-- toutes les annonces qui l'emploient) ou à la main sur l'annonce.
--
-- RÈGLES, dans l'ordre (public.quartier_trouver) :
--   1. `district` égal à un nom ou un alias, sans accents, casse, espaces
--      ni ponctuation (« Bépanda » = « bepanda », « Pk 12 » = « PK12 ») ;
--   2. un nom ou un alias contenu, en mots entiers, dans `district`
--      (« Bonamoussadi Denver ») ;
--   3. idem dans `address`.
--   À l'étape 2 ou 3, le premier nom cité gagne ; à position égale, le
--   plus long (« Ndogpassi 3 » avant « Ndogpassi »). Les noms marqués
--   `recherche_libre = false` (Village, Congo, Dakar…) ne sont reconnus
--   qu'à l'étape 1 : « village » dans une adresse n'est pas le quartier.
--
-- RIEN N'EST MODIFIÉ NI SUPPRIMÉ dans annonces_captees : deux colonnes
-- AJOUTÉES (quartier_id, quartier_source). Une correction manuelle
-- (quartier_source = 'manuel') n'est jamais écrasée par un nouveau
-- rattachement.
--
-- ZONES : seules celles dont l'arrondissement est certain sont remplies.
-- Les autres valent null, à compléter (requête en fin de fichier).
-- ═══════════════════════════════════════════════════════════════════

do $$
begin
  if to_regclass('public.annonces_captees') is null then
    raise exception 'Jouer sql/16_annonces_captees.sql avant ce fichier.';
  end if;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 1 · LA TABLE
-- ─────────────────────────────────────────────────────────────────
create table if not exists public.quartiers (
  id               serial primary key,
  nom              text not null unique,      -- orthographe du site
  slug             text not null unique,
  ville            text not null,
  zone             text,                      -- Douala I…VI, Périphérie ; null = à préciser
  alias            text[] not null default '{}',
  recherche_libre  boolean not null default true,
  lat              double precision,
  lng              double precision,
  geojson          jsonb,                     -- polygone, plus tard
  actif            boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'quartiers_ville_check') then
    alter table public.quartiers add constraint quartiers_ville_check
      check (ville in ('Douala', 'Yaoundé'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quartiers_zone_check') then
    alter table public.quartiers add constraint quartiers_zone_check
      check (zone is null or zone in ('Douala I', 'Douala II', 'Douala III', 'Douala IV',
                                      'Douala V', 'Douala VI', 'Périphérie'));
  end if;
end $$;

alter table public.quartiers enable row level security;

do $$
declare a text;
begin
  foreach a in array array['select', 'insert', 'update', 'delete'] loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'quartiers' and policyname = 'quartiers_auth_' || a
    ) then
      execute format(
        'create policy %I on public.quartiers as permissive for %s to authenticated %s',
        'quartiers_auth_' || a, a,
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
-- 2 · NORMALISATION — mêmes règles que trouverQuartier() du site
-- ─────────────────────────────────────────────────────────────────

-- « Bépanda An-2000 » → « bepandaan2000 » : la clé d'égalité.
create or replace function public.quartier_cle(t text)
returns text
language sql
immutable
parallel safe
as $$
  select nullif(regexp_replace(
           translate(lower(coalesce(t, '')),
                     'àáâãäåèéêëìíîïòóôõöùúûüýÿçñ',
                     'aaaaaaeeeeiiiiooooouuuuyycn'),
           '[^a-z0-9]+', '', 'g'), '');
$$;

-- « Terrain à Pk 14, Logbessou » → « terrain a pk14 logbessou » encadré
-- d'espaces : la forme où l'on cherche des mots entiers.
create or replace function public.quartier_mots(t text)
returns text
language sql
immutable
parallel safe
as $$
  select case when m = '' then null else ' ' || m || ' ' end
    from (
      select trim(regexp_replace(
               regexp_replace(
                 translate(lower(coalesce(t, '')),
                           'àáâãäåèéêëìíîïòóôõöùúûüýÿçñ',
                           'aaaaaaeeeeiiiiooooouuuuyycn'),
                 '[^a-z0-9]+', ' ', 'g'),
               '(^| )(pk|borne) ([0-9]+)', '\1\2\3', 'g')) as m
    ) x;
$$;


-- ─────────────────────────────────────────────────────────────────
-- 3 · LA LISTE
-- Rejouer n'efface rien : les alias s'ajoutent, une zone ou des
-- coordonnées déjà saisies sont gardées.
-- ─────────────────────────────────────────────────────────────────
insert into public.quartiers (nom, slug, ville, zone, alias, recherche_libre, lat, lng) values
  ('Akwa', 'akwa', 'Douala', 'Douala I', array[]::text[], true, 4.0511, 9.7085),
  ('Akwa-Nord', 'akwa-nord', 'Douala', 'Douala I', array['Akwa Nord']::text[], true, null, null),
  ('Ange Raphaël', 'ange-raphael', 'Douala', null, array['Ange Rafael']::text[], true, 4.065, 9.725),
  ('Ari', 'ari', 'Douala', null, array[]::text[], false, null, null),
  ('Bali', 'bali', 'Douala', 'Douala I', array[]::text[], true, 4.048, 9.698),
  ('Béedi', 'beedi', 'Douala', null, array['Bedi', 'Beedi plateau']::text[], true, 4.028, 9.705),
  ('Bekoko', 'bekoko', 'Douala', 'Périphérie', array[]::text[], true, 4.125, 9.61),
  ('Bepanda', 'bepanda', 'Douala', 'Douala V', array['Bepanda Safari', 'Bepanda An-2000', 'Bepanda An 2000']::text[], true, null, null),
  ('Bessengue', 'bessengue', 'Douala', null, array[]::text[], true, 4.062, 9.697),
  ('Bilongue', 'bilongue', 'Douala', null, array[]::text[], true, 4.023, 9.745),
  ('Bonabéri', 'bonaberi', 'Douala', 'Douala IV', array[]::text[], true, null, null),
  ('Bonadibong', 'bonadibong', 'Douala', null, array[]::text[], true, 4.0455, 9.693),
  ('Bonadiwoto (Grand Mall)', 'bonadiwoto-grand-mall', 'Douala', null, array['Bonadiwoto', 'Grand Mall']::text[], true, null, null),
  ('Bonaloka', 'bonaloka', 'Douala', null, array[]::text[], true, 4.07, 9.67),
  ('Bonamoussadi', 'bonamoussadi', 'Douala', 'Douala V', array['Denver', 'Santa Barbara']::text[], true, 4.072, 9.743),
  ('Bonanjo', 'bonanjo', 'Douala', 'Douala I', array['Bonajo']::text[], true, 4.034, 9.696),
  ('Bonapriso', 'bonapriso', 'Douala', 'Douala I', array[]::text[], true, 4.0157, 9.6834),
  ('Bonassama', 'bonassama', 'Douala', 'Douala IV', array[]::text[], true, 4.076, 9.676),
  ('Bonatéki', 'bonateki', 'Douala', null, array[]::text[], true, 4.068, 9.705),
  ('Bonendale', 'bonendale', 'Douala', 'Douala IV', array[]::text[], true, 4.09, 9.656),
  ('Brazaville', 'brazaville', 'Douala', null, array['Brazzaville']::text[], false, 4.0216, 9.7289),
  ('Cité Cicam', 'cite-cicam', 'Douala', null, array['Cicam']::text[], true, 4.04, 9.733),
  ('Cité des Palmiers', 'cite-des-palmiers', 'Douala', 'Douala III', array['Palmiers']::text[], true, null, null),
  ('Dakar', 'dakar', 'Douala', 'Douala III', array[]::text[], false, 4.068, 9.683),
  ('Deïdo', 'deido', 'Douala', 'Douala I', array['New Deido', 'Nouveau Deido', 'Nwe Deiodo']::text[], true, 4.062, 9.71),
  ('Japoma', 'japoma', 'Douala', 'Douala III', array[]::text[], true, null, null),
  ('Kotto', 'kotto', 'Douala', 'Douala V', array[]::text[], true, 4.064, 9.768),
  ('Lendi', 'lendi', 'Douala', null, array['Leindi']::text[], true, null, null),
  ('Logbaba', 'logbaba', 'Douala', 'Douala III', array[]::text[], true, 4.017, 9.765),
  ('Logbessou', 'logbessou', 'Douala', 'Douala V', array[]::text[], true, 4.087, 9.778),
  ('Logpom', 'logpom', 'Douala', 'Douala V', array[]::text[], true, 4.039, 9.739),
  ('Madagascar', 'madagascar', 'Douala', 'Douala II', array[]::text[], false, 4.03, 9.718),
  ('Makepe', 'makepe', 'Douala', 'Douala V', array[]::text[], true, 4.085, 9.752),
  ('Makepe Missoké', 'makepe-missoke', 'Douala', 'Douala V', array['Missoke']::text[], true, 4.091, 9.76),
  ('Malangue', 'malangue', 'Douala', null, array[]::text[], true, null, null),
  ('Mboppi', 'mboppi', 'Douala', 'Douala II', array[]::text[], true, 4.046, 9.702),
  ('Ndogbati', 'ndogbati', 'Douala', 'Douala III', array[]::text[], true, null, null),
  ('Ndogbong', 'ndogbong', 'Douala', null, array[]::text[], true, 4.02, 9.756),
  ('Ndogpassi', 'ndogpassi', 'Douala', 'Douala III', array['Ndogpassi 1', 'Ndogpassi I']::text[], true, 4.02, 9.769),
  ('Ndogpassi II', 'ndogpassi-ii', 'Douala', 'Douala III', array['Ndogpassi 2']::text[], true, 4.02, 9.7615),
  ('Ndogpassi III', 'ndogpassi-iii', 'Douala', 'Douala III', array['Ndogpassi 3']::text[], true, 4.011, 9.7565),
  ('Ndogsimbi', 'ndogsimbi', 'Douala', 'Douala III', array[]::text[], true, 4.033, 9.728),
  ('Ndokoti', 'ndokoti', 'Douala', 'Douala III', array['Ndokotti']::text[], true, 4.045, 9.725),
  ('New-Bell', 'new-bell', 'Douala', 'Douala II', array[]::text[], true, 4.038, 9.715),
  ('Ngangué', 'ngangue', 'Douala', 'Douala II', array[]::text[], true, 4.043, 9.708),
  ('Nkololoun', 'nkololoun', 'Douala', 'Douala II', array[]::text[], true, 4.035, 9.722),
  ('Nyalla', 'nyalla', 'Douala', 'Douala III', array[]::text[], true, 4.008, 9.762),
  ('PK8', 'pk8', 'Douala', null, array[]::text[], true, 4.01, 9.785),
  ('PK9', 'pk9', 'Douala', null, array[]::text[], true, 4.007, 9.792),
  ('PK10', 'pk10', 'Douala', null, array[]::text[], true, 4.002, 9.799),
  ('PK11', 'pk11', 'Douala', null, array[]::text[], true, 3.997, 9.806),
  ('PK12', 'pk12', 'Douala', null, array[]::text[], true, 3.992, 9.813),
  ('PK13', 'pk13', 'Douala', null, array[]::text[], true, 3.987, 9.82),
  ('PK14', 'pk14', 'Douala', null, array[]::text[], true, 3.982, 9.827),
  ('PK15', 'pk15', 'Douala', null, array[]::text[], true, 3.977, 9.834),
  ('PK16', 'pk16', 'Douala', null, array[]::text[], true, 3.972, 9.841),
  ('PK17', 'pk17', 'Douala', null, array[]::text[], true, 3.967, 9.848),
  ('Village', 'village', 'Douala', null, array[]::text[], false, null, null),
  ('Yassa', 'yassa', 'Douala', 'Douala III', array['Cité Chirac']::text[], true, null, null),
  ('Youpwe', 'youpwe', 'Douala', null, array[]::text[], true, null, null),
  ('Zone portuaire-Bonabéri', 'zone-portuaire-bonaberi', 'Douala', 'Douala IV', array[]::text[], true, null, null),
  ('Zone portuaire-Bonanjo', 'zone-portuaire-bonanjo', 'Douala', 'Douala I', array[]::text[], true, null, null),
  ('Zone portuaire-Sandaga', 'zone-portuaire-sandaga', 'Douala', null, array[]::text[], true, null, null),
  ('Congo', 'congo', 'Douala', 'Douala II', array[]::text[], false, null, null),
  ('Mbanga Bakoko', 'mbanga-bakoko', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('Missolé', 'missole', 'Douala', 'Périphérie', array['Missolle', 'Misolè', 'Missolé 1', 'Missolè1', 'Missolé I', 'Missolé 2', 'Missole 2', 'Missoler 2', 'Missolé II']::text[], true, null, null),
  ('Ngodi', 'ngodi', 'Douala', null, array[]::text[], false, null, null),
  ('PK21', 'pk21', 'Douala', null, array[]::text[], true, null, null),
  ('Bojongo', 'bojongo', 'Douala', 'Douala IV', array[]::text[], true, null, null),
  ('Ndobo', 'ndobo', 'Douala', 'Douala IV', array[]::text[], true, null, null),
  ('Bonamatoumbe', 'bonamatoumbe', 'Douala', 'Douala IV', array[]::text[], true, null, null),
  ('Bomono', 'bomono', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('Dibombari', 'dibombari', 'Douala', 'Périphérie', array['Dibonbari']::text[], true, null, null),
  ('Bonepoupa', 'bonepoupa', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('Newtown Aéroport', 'newtown-aeroport', 'Douala', null, array['Newtown', 'New Town', 'New Town Aéroport']::text[], true, null, null),
  ('PK18', 'pk18', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('PK19', 'pk19', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('PK20', 'pk20', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('PK22', 'pk22', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('PK24', 'pk24', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('PK25', 'pk25', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('PK26', 'pk26', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('PK27', 'pk27', 'Douala', 'Périphérie', array[]::text[], true, null, null),
  ('Bastos', 'bastos', 'Yaoundé', null, array[]::text[], true, 3.88, 11.516),
  ('Centre Ville', 'centre-ville', 'Yaoundé', null, array[]::text[], false, 3.8667, 11.5167),
  ('Elig-Edzoa', 'elig-edzoa', 'Yaoundé', null, array[]::text[], true, 3.866, 11.505),
  ('Etoudi', 'etoudi', 'Yaoundé', null, array[]::text[], true, 3.901, 11.524),
  ('Melen', 'melen', 'Yaoundé', null, array[]::text[], true, 3.858, 11.531),
  ('Mfandena', 'mfandena', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nkoabang', 'nkoabang', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nlongkak', 'nlongkak', 'Yaoundé', null, array[]::text[], true, 3.872, 11.508),
  ('Omnisports', 'omnisports', 'Yaoundé', null, array[]::text[], false, null, null),
  ('Cité Verte', 'cite-verte', 'Yaoundé', null, array[]::text[], false, null, null),
  ('Damas', 'damas', 'Yaoundé', null, array[]::text[], false, null, null),
  ('Efoulan', 'efoulan', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Emana', 'emana', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Essos', 'essos', 'Yaoundé', null, array['Esos']::text[], true, null, null),
  ('Etoug Ebe', 'etoug-ebe', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Mbankolo', 'mbankolo', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Mendong', 'mendong', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Mimboman', 'mimboman', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Mvan', 'mvan', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Mvog Atangana Mballa', 'mvog-atangana-mballa', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Ngoulmakong', 'ngoulmakong', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nkolbisson', 'nkolbisson', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nkoldongo', 'nkoldongo', 'Yaoundé', null, array['Nkolndongo']::text[], true, null, null),
  ('Nkolfoulou', 'nkolfoulou', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nkolmesseng', 'nkolmesseng', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nkolnda', 'nkolnda', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nkometou', 'nkometou', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nkozoa', 'nkozoa', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nsiméyong', 'nsimeyong', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Nyom', 'nyom', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Obobogo', 'obobogo', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Odza', 'odza', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Olembe', 'olembe', 'Yaoundé', null, array['Olembé']::text[], true, null, null),
  ('Simbock', 'simbock', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Tongolo', 'tongolo', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Biyem-Assi', 'biyem-assi', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Ngousso', 'ngousso', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Tsinga', 'tsinga', 'Yaoundé', null, array['Tsinga Village']::text[], true, null, null),
  ('Awae', 'awae', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Mbankomo', 'mbankomo', 'Yaoundé', null, array['Mbankomo Centre']::text[], true, null, null),
  ('Nomayos', 'nomayos', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Jouvence', 'jouvence', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Ngoa-Ekellé', 'ngoa-ekelle', 'Yaoundé', null, array[]::text[], true, null, null),
  ('Ekounou', 'ekounou', 'Yaoundé', null, array[]::text[], true, null, null)
on conflict (nom) do update set
  alias      = array(select distinct x from unnest(public.quartiers.alias || excluded.alias) x order by x),
  zone       = coalesce(public.quartiers.zone, excluded.zone),
  lat        = coalesce(public.quartiers.lat, excluded.lat),
  lng        = coalesce(public.quartiers.lng, excluded.lng),
  updated_at = now();


-- ─────────────────────────────────────────────────────────────────
-- 4 · LE RATTACHEMENT
-- ─────────────────────────────────────────────────────────────────
alter table public.annonces_captees
  add column if not exists quartier_id integer references public.quartiers(id) on delete set null;
alter table public.annonces_captees
  add column if not exists quartier_source text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'annonces_captees_quartier_source_check') then
    alter table public.annonces_captees add constraint annonces_captees_quartier_source_check
      check (quartier_source is null or quartier_source in ('district', 'adresse', 'manuel'));
  end if;
end $$;

create index if not exists idx_annonces_captees_quartier
  on public.annonces_captees (quartier_id);

-- Le quartier d'un couple (district, adresse). Aucune ligne si rien ne
-- correspond.
create or replace function public.quartier_trouver(p_district text, p_address text)
returns table (quartier_id integer, source text)
language sql
stable
as $$
  with noms as (
    select q.id, q.recherche_libre,
           public.quartier_cle(n)  as cle,
           public.quartier_mots(n) as mots
      from public.quartiers q
     cross join lateral unnest(array[q.nom] || q.alias) as n
     where q.actif
  ),
  entree as (
    select public.quartier_cle(p_district)  as d_cle,
           public.quartier_mots(p_district) as d_mots,
           public.quartier_mots(p_address)  as a_mots
  ),
  candidats as (
    select 1 as rang, n.id, 'district' as src, 0 as pos, 0 as len
      from noms n, entree e where n.cle = e.d_cle
    union all
    select 2, n.id, 'district', strpos(e.d_mots, n.mots), length(n.mots)
      from noms n, entree e where n.recherche_libre and strpos(e.d_mots, n.mots) > 0
    union all
    select 3, n.id, 'adresse', strpos(e.a_mots, n.mots), length(n.mots)
      from noms n, entree e where n.recherche_libre and strpos(e.a_mots, n.mots) > 0
  )
  select id, src from candidats order by rang, pos, len desc, id limit 1;
$$;

-- Rattache toutes les annonces, sauf celles corrigées à la main. Rejouable
-- à volonté ; à relancer après tout ajout d'alias. Rend les comptes.
create or replace function public.quartiers_rattacher()
returns jsonb
language plpgsql
as $$
declare
  n_maj integer;
begin
  with calcul as (
    select a.id, f.quartier_id, f.source
      from public.annonces_captees a
      left join lateral public.quartier_trouver(a.district, a.address) f on true
     where a.quartier_source is distinct from 'manuel'
  )
  update public.annonces_captees a
     set quartier_id = c.quartier_id,
         quartier_source = c.source
    from calcul c
   where a.id = c.id
     and (a.quartier_id is distinct from c.quartier_id
          or a.quartier_source is distinct from c.source);
  get diagnostics n_maj = row_count;

  return jsonb_build_object(
    'mises_a_jour', n_maj,
    'par_source', (select jsonb_object_agg(coalesce(quartier_source, 'aucun'), n)
                     from (select quartier_source, count(*) n
                             from public.annonces_captees group by 1) s)
  );
end;
$$;

-- Ni la clé anon ni le public : seulement une session du CRM.
revoke execute on function public.quartiers_rattacher() from public, anon;
grant  execute on function public.quartiers_rattacher() to authenticated;


-- ─────────────────────────────────────────────────────────────────
-- 5 · LES VENTES NON RATTACHÉES, À CORRIGER À LA MAIN
--
-- security_invoker : la vue applique le RLS de celui qui la lit. Sans
-- cela, une vue Supabase lit avec les droits de son créateur et la clé
-- anon y aurait accès.
--
-- Corriger, au choix :
--   · une variante qui revient → ajouter un alias, puis relancer :
--       update public.quartiers set alias = alias || array['Bonangang']
--        where nom = 'Bonendale';
--       select public.quartiers_rattacher();
--   · une annonce isolée → la fixer, elle ne sera plus recalculée :
--       update public.annonces_captees
--          set quartier_id = (select id from public.quartiers where nom = 'Japoma'),
--              quartier_source = 'manuel'
--        where id = 1234;
-- ─────────────────────────────────────────────────────────────────
create or replace view public.annonces_sans_quartier
with (security_invoker = true) as
select a.id, a.posted_at, a.type, a.district, a.address, a.title,
       a.price, a.surface_m2
  from public.annonces_captees a
 where a.rent_sale = 'sale'
   and a.statut in ('analysee', 'promue', 'ecartee')
   and a.quartier_id is null
 order by (a.type = 'plots-of-land') desc, a.district nulls last, a.posted_at desc;

revoke all on public.annonces_sans_quartier from anon;


-- ─────────────────────────────────────────────────────────────────
-- 6 · PREMIER RATTACHEMENT
-- ─────────────────────────────────────────────────────────────────
select public.quartiers_rattacher();


-- ─────────────────────────────────────────────────────────────────
-- CONTRÔLE — une seule cellule JSON, à recopier.
-- Attendu : quartiers ≈ 127 (83 à Douala), alias_en_double = [],
-- puis les comptes de rattachement des ventes.
-- ─────────────────────────────────────────────────────────────────
with v as (
  select a.*, q.ville, q.nom as q_nom
    from public.annonces_captees a
    left join public.quartiers q on q.id = a.quartier_id
   where a.rent_sale = 'sale' and a.statut in ('analysee', 'promue', 'ecartee')
)
select jsonb_build_object(
  'quartiers', (select count(*) from public.quartiers),
  'quartiers_douala', (select count(*) from public.quartiers where ville = 'Douala'),
  'alias_en_double', (select coalesce(jsonb_agg(c), '[]') from (
        select public.quartier_cle(n) c
          from public.quartiers q cross join lateral unnest(array[q.nom] || q.alias) n
         group by 1 having count(distinct q.id) > 1) d),
  'ventes', (select count(*) from v),
  'ventes_par_source', (select jsonb_object_agg(coalesce(quartier_source, 'aucun'), n)
                          from (select quartier_source, count(*) n from v group by 1) s),
  'ventes_par_ville', (select jsonb_object_agg(coalesce(ville, 'non rattachée'), n)
                          from (select ville, count(*) n from v group by 1) s),
  'terrains_douala_exploitables_par_quartier', (select jsonb_agg(jsonb_build_array(q_nom, n) order by n desc) from (
        select q_nom, count(*) n from v
         where ville = 'Douala' and type = 'plots-of-land' and price > 0 and surface_m2 > 0
         group by 1) s),
  'non_rattachees_valeurs', (select jsonb_agg(jsonb_build_array(d, n) order by n desc) from (
        select coalesce(district, '∅') d, count(*) n from public.annonces_sans_quartier
         group by 1) s),
  'non_rattachees_terrains', (select count(*) from public.annonces_sans_quartier
                               where type = 'plots-of-land'),
  'douala_sans_zone', (select jsonb_agg(nom order by nom) from public.quartiers
                        where ville = 'Douala' and zone is null),
  'douala_sans_coordonnees', (select jsonb_agg(nom order by nom) from public.quartiers
                               where ville = 'Douala' and lat is null)
) as controle;
