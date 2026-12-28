create table if not exists jarvis_inventario (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  producto text not null,
  cantidad integer not null default 0,
  costo numeric not null default 0,
  precio numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists jarvis_lugares (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  nombre text not null,
  lat double precision not null,
  lon double precision not null,
  created_at timestamptz not null default now()
);

create table if not exists jarvis_camaras (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  nombre text not null,
  url text not null,
  created_at timestamptz not null default now()
);

alter table jarvis_inventario enable row level security;
alter table jarvis_lugares enable row level security;
alter table jarvis_camaras enable row level security;
