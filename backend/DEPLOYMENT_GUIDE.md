# Deployment untuk instalasi terpisah

1. Siapkan spreadsheet privat. Tujuh kolom Sheet1 berurutan adalah Name, Handphone, Tanggal Lahir, Domisili, Respons WIB, Status Data dan Chat pertama WIB. Gunakan nomor unik. Simpan tanggal lahir sebagai DD/MM/YYYY atau YYYY-MM-DD.
2. Buat proyek Apps Script privat, pasang Code.gs, lalu isi Script Properties WA_SHEET_ID dengan ID spreadsheet. Pilih zona Asia/Jakarta.
3. Jalankan setup sekali sebagai pemilik. Periksa izin Sheets. Setup membuat tab loyalti dan ADMIN_PASSWORD acak jika belum ada. Pengguna admin adalah `admin`. Batasi akses editor. Untuk rotasi ubah properti, sesi yang sudah terbit tetap berlaku sampai habis atau logout.
4. Deploy sebagai Web app, Execute as Me dan Who has access Anyone. Simpan URL /exec sebagai VITE_LOYALINK_API_URL. Ketika memperbarui gunakan Manage deployments dan pilih versi baru. Untuk rollback pilih versi sebelumnya.
5. Uji GET tanpa cookie. Harus muncul nama layanan dan versi saja. Uji login member dan admin di perangkat terpisah. Pastikan akses daftar kontak dibatasi. Uji tambah stamp dan penukaran hanya di lingkungan uji.
6. Untuk menonaktifkan akses, arsipkan deployment. Jangan hapus tab data saat melakukan rollback.

Sheet1 dan Sinkron dikelola integrasi WhatsApp secara terpisah. Jangan mengarahkan webhook KirimDev ke endpoint login ini.
