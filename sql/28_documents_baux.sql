-- ═══════════════════════════════════════════════════════════════════
-- 28 — DOCUMENTS D'UN BAIL : état des lieux, contrat, pièces jointes
--
-- À jouer dans le SQL Editor de dukwtseqticijlvrmkgz. Rejouable.
-- Dépend de sql/09 (table `leases`).
--
-- POURQUOI (demandé le 28/11/2026) : l'état des lieux se signe sur papier,
-- en deux exemplaires. Le locataire garde le sien ; l'agence photographie ou
-- scanne le sien et le range sur le bail. Jusqu'ici le CRM n'avait aucun
-- endroit pour un fichier.
--
-- CHOIX : Supabase Storage, compartiment PRIVÉ. Un état des lieux porte le
-- nom, le téléphone et le n° de CNI du locataire : rien ne doit être
-- accessible par une simple URL. Le CRM n'ouvre un fichier qu'avec un lien
-- signé de quelques minutes, demandé avec la session de l'agent.
--
-- CHOIX : une table `lease_documents` plutôt qu'une liste lue dans le
-- stockage. Le stockage ne sait dire ni « état des lieux d'entrée » ni la
-- date du document ; et c'est la table qui permet de les lister par bail
-- sans parcourir les fichiers.
-- ═══════════════════════════════════════════════════════════════════


-- ─────────────────────────────────────────────────────────────────
-- 1 · LE COMPARTIMENT
--
-- 15 Mo par fichier : une photo de téléphone pèse 2 à 5 Mo, un PDF scanné
-- de deux pages bien moins. Les types sont bornés à ce qu'on range ici.
-- ─────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('baux-documents', 'baux-documents', false, 15728640,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Accès réservé aux sessions authentifiées, et à ce seul compartiment.
-- Même raisonnement que sql/02_rls.sql : un seul agent aujourd'hui.
drop policy if exists baux_documents_select on storage.objects;
drop policy if exists baux_documents_insert on storage.objects;
drop policy if exists baux_documents_delete on storage.objects;

create policy baux_documents_select on storage.objects
  for select to authenticated using (bucket_id = 'baux-documents');
create policy baux_documents_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'baux-documents');
create policy baux_documents_delete on storage.objects
  for delete to authenticated using (bucket_id = 'baux-documents');


-- ─────────────────────────────────────────────────────────────────
-- 2 · LA TABLE
-- ─────────────────────────────────────────────────────────────────
create table if not exists public.lease_documents (
  id           serial primary key,
  lease_id     integer not null references public.leases(id),

  -- Ce qu'est le document. Entrée et sortie sont distinguées : c'est leur
  -- comparaison qui décide de la restitution de la caution.
  kind         text not null default 'etat_lieux_entree',

  -- La date du document (jour de l'état des lieux, de la signature),
  -- distincte de created_at, qui est le jour du rangement dans le CRM.
  doc_date     date default current_date,

  -- Chemin dans le compartiment : bail-<id>/<horodatage>-<nom>. Unique : un
  -- fichier n'est rangé qu'une fois.
  file_path    text not null unique,
  file_name    text,
  mime_type    text,
  size_bytes   integer,
  notes        text,

  -- Les réponses d'un état des lieux saisi dans le CRM (formulaire de la
  -- fiche du bail), en plus du PDF signé. NULL pour un fichier simplement
  -- déposé. C'est ce qui permettra de comparer entrée et sortie ligne à
  -- ligne, sans relire deux PDF.
  content      jsonb,

  created_at   timestamp with time zone default now(),
  owner_id     uuid default auth.uid()
);

-- Si la table existait déjà sans elle (première version de ce fichier).
alter table public.lease_documents add column if not exists content jsonb;

alter table public.lease_documents drop constraint if exists lease_documents_kind_check;
alter table public.lease_documents add constraint lease_documents_kind_check
  check (kind = any (array['etat_lieux_entree'::text, 'etat_lieux_sortie'::text,
                           'contrat'::text, 'autre'::text]));

create index if not exists idx_lease_documents_lease on public.lease_documents (lease_id);

alter table public.lease_documents enable row level security;

do $$
declare a text;
begin
  foreach a in array array['select', 'insert', 'update', 'delete'] loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'lease_documents'
        and policyname = 'lease_documents_auth_' || a
    ) then
      execute format(
        'create policy %I on public.lease_documents as permissive for %s to authenticated %s',
        'lease_documents_auth_' || a, a,
        case a
          when 'insert' then 'with check (true)'
          when 'update' then 'using (true) with check (true)'
          else 'using (true)'
        end
      );
    end if;
  end loop;
end $$;


-- ═══════════════════════════════════════════════════════════════════
-- VÉRIFICATION — « manquant » doit être vide, et le compartiment privé.
-- ═══════════════════════════════════════════════════════════════════
with attendu(objet, present) as (
  select 'compartiment baux-documents', count(*) from storage.buckets
    where id = 'baux-documents'
  union all
  select 'compartiment privé', count(*) from storage.buckets
    where id = 'baux-documents' and public = false
  union all
  select 'politiques du stockage', count(*) from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname like 'baux_documents_%'
  union all
  select 'table lease_documents', count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'lease_documents'
  union all
  select 'politiques de la table', count(*) from pg_policies
    where schemaname = 'public' and tablename = 'lease_documents'
)
select
  coalesce(string_agg(objet, ', ') filter (where present = 0), '') as manquant,
  count(*) filter (where present > 0) as objets_en_place
from attendu;
