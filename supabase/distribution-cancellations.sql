-- Pembatalan item dari antrean Pemantauan Pendistribusian (sebelum Surat Jalan).
-- Jalankan sekali di Supabase -> SQL Editor. Aman dijalankan berulang.
--
-- Tabel terpisah dipakai supaya pembatalan tidak hilang saat data RO/aset
-- di-sync ulang dari Google Sheet. Alokasi item tetap dipertahankan; tabel ini
-- hanya menyembunyikan item dari antrean sampai dipulihkan.

create table if not exists public.distribution_cancellations (
  id uuid primary key default gen_random_uuid(),
  -- Kunci stabil item antrean: "ro:<nomor RO>:<nama item>" atau "asset:<id aset>".
  queue_key text not null,
  source_type text not null check (source_type in ('RO_ITEM', 'ASSET')),
  ro_number text,
  item_name text not null,
  branch_name text,
  region text,
  quantity numeric,
  reason_code text,
  reason_note text not null,
  cancelled_by text not null,
  cancelled_by_role text,
  cancelled_at timestamptz not null default now(),
  restored_by text,
  restored_by_role text,
  restored_at timestamptz
);

-- Satu item hanya boleh punya satu pembatalan aktif. Setelah dipulihkan,
-- item boleh dibatalkan lagi (baris lama tetap tersimpan sebagai riwayat).
create unique index if not exists distribution_cancellations_active_key_idx
  on public.distribution_cancellations (queue_key)
  where restored_at is null;

create index if not exists distribution_cancellations_cancelled_at_idx
  on public.distribution_cancellations (cancelled_at desc);

alter table public.distribution_cancellations enable row level security;

-- Hanya service role (server) yang membaca/menulis tabel ini.
revoke all on public.distribution_cancellations from anon, authenticated;
grant all on public.distribution_cancellations to service_role;

comment on table public.distribution_cancellations is
  'Item yang dibatalkan dari antrean distribusi; alokasi aset tidak diubah.';