# Import Gambar Master Aset dari Spreadsheet

Gambar yang dimasukkan lewat **Insert > Image in Cell** tidak ikut pada export
CSV. Akibatnya sinkronisasi CSV hanya melihat kolom Gambar kosong dan memakai
placeholder lokal yang bisa tidak sesuai. Gambar tersebut harus diambil dari
export XLSX.

## Prasyarat

- `.env.local` berisi `NEXT_PUBLIC_SUPABASE_URL` dan
  `SUPABASE_SERVICE_ROLE_KEY`.
- Dependensi `fflate`, `sharp`, dan `@supabase/supabase-js` terpasang.
- Unduh kedua sheet dalam format XLSX ke:

  - `%TEMP%\opencode\master.xlsx` (Kalbar)
  - `%TEMP%\opencode\master-jabo.xlsx` (Jabo)

  Contoh:

  ```powershell
  curl.exe -L -o "$env:TEMP\opencode\master.xlsx" "https://docs.google.com/spreadsheets/d/1xma83YRtP0WbjDnUFjmhgie3mWDgejV95HhlZX0sEvk/export?format=xlsx&gid=109322565"
  curl.exe -L -o "$env:TEMP\opencode\master-jabo.xlsx" "https://docs.google.com/spreadsheets/d/1m1n3NjsS0Eke2IyGRkDX6BR_aletsy_29Js2aPq7WIs/export?format=xlsx&gid=109322565"
  ```

## Menjalankan

```powershell
# Uji sebagian
node scripts/import-master-images.mjs --limit 5

# Item tertentu
node scripts/import-master-images.mjs --match "kuas bakaran"

# Semua item yang belum punya gambar di manifest
node scripts/import-master-images.mjs

# Paksa unggah ulang
node scripts/import-master-images.mjs --force
```

Script akan:

1. Membaca baris nama item dan anchor gambar dari XLSX.
2. Mengompres gambar ke JPEG maksimal 100 KB (maksimal 760 px).
3. Mengunggah ke bucket `item-images` pada path
   `master-sheet/<region>/<hash>.jpg`.
4. Memperbarui `item-images/manifest.json` (kunci: nama item huruf kecil).

Setelah script selesai, jalankan sinkronisasi katalog dari halaman
**Kelola Item & Spek** atau `POST /api/items/sync-sheet`. Sinkronisasi akan
memakai manifest sehingga item menampilkan gambar hasil mirror, bukan hotlink
sheet atau placeholder lokal.

## Catatan

- Gambar lama di Storage tidak dihapus otomatis.
- Nama item dipakai sebagai kunci; perubahan nama di sheet memerlukan impor
  ulang agar manifest ikut berubah.
- Item yang tidak punya gambar in-cell tetap memakai gambar DB/manifest lain,
  URL pada kolom Gambar, atau placeholder unik.
- Gambar yang posisinya hanya ada di kolom sebelah kolom Gambar dipakai sebagai
  fallback per baris.
- Jika `manifest.json` gagal dibaca (selain 404), impor dibatalkan agar manifest
  lama tidak tertimpa. Impor juga tidak menulis manifest bila tidak ada
  kandidat baru.
- Konten gambar berubah tetapi nama tetap: jalankan dengan `--force`; path
  di-hash dari isi file sehingga unggahan baru tidak memakai URL lama.
- Kolom `Spesifikasi` di kedua sheet ikut dibaca saat sinkronisasi katalog,
  termasuk teks multi-baris.
- URL teks pada kolom Gambar ikut diunduh dan di-mirror bila respons berupa
  gambar. Halaman produk/hotlink yang bukan gambar dilewati dan item memakai
  placeholder lokal. URL yang gagal bisa diperbaiki dengan upload manual.