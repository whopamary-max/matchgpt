-- À coller dans Supabase > SQL Editor > New query > Run

-- Table des profils (si elle n'existe pas déjà via Supabase Auth)
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  whop_user_id text unique,
  is_premium boolean default false,
  created_at timestamptz default now()
);

-- Si la table profiles existe déjà, ajoute juste les colonnes manquantes :
alter table profiles add column if not exists whop_user_id text unique;
alter table profiles add column if not exists is_premium boolean default false;

-- Table des abonnements Whop
create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  whop_user_id text not null,
  whop_membership_id text not null unique,
  status text not null default 'active',
  plan text not null,
  current_period_end timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_subscriptions_whop_user_id on subscriptions(whop_user_id);

-- Sécurité (RLS) : un utilisateur ne voit que ses propres données
alter table profiles enable row level security;
alter table subscriptions enable row level security;

create policy "Users can view own profile" on profiles
  for select using (auth.uid() = id);

create policy "Users can view own subscriptions" on subscriptions
  for select using (whop_user_id = (select whop_user_id from profiles where id = auth.uid()));

-- Note : la fonction webhook utilise la clé "service_role" qui contourne RLS,
-- c'est normal et voulu (le webhook doit pouvoir écrire pour n'importe quel utilisateur).
