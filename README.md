# Loyalink · WA Membership

Kartu stamp untuk kontak WhatsApp. KirimDev tetap mengelola chat pertama dan balasan `/daftar-member`. Frontend ini membaca hasilnya melalui Google Apps Script. Tidak ada form pendaftaran web.

## Alur pengguna

- Kontak baru di Sheet1 dapat dicari oleh admin dan diberi stamp meski profil belum lengkap.
- Member masuk dengan nomor WA dan tanggal lahir (DD/MM/YYYY). Tombol WhatsApp menyiapkan pesan untuk melengkapi tanggal lahir dan domisili.
- Member dapat membuka kartu QR, riwayat dan voucher. Admin masuk dari `/#admin`, cari kontak atau pindai QR, konfirmasi stamp, buka dashboard, dan ekspor laporan.
- Data loyalti dimulai dari nol. Tidak ada impor saldo dari aplikasi acuan.

## Menjalankan

Gunakan Node 22 dan npm. Jalankan `npm ci`, lalu `npm run dev`. Perintah pemeriksaan adalah `npm run typecheck`, `npm test` dan `npm run build`. Publikasikan isi dist pada root situs HTTPS terpisah. Perintah opsional `npm run portable` menghasilkan dist/Loyalink.html untuk tinjauan lokal dengan internet.

Konfigurasi default terhubung ke API WA Membership aktif. Untuk pengembangan terisolasi, tetapkan VITE_LOYALINK_API_URL dan VITE_WHATSAPP_NUMBER (kode negara tanpa tanda plus) di .env.local sebelum build. Semua variabel VITE bersifat publik. Gunakan data sintetis untuk uji transaksi.

[Instalasi backend](backend/DEPLOYMENT_GUIDE.md) · [Hasil tinjauan](REVIEW.md)
