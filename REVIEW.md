# Tinjauan implementasi Loyalink

| Area | Hasil |
|---|---|
| Identitas | Form registrasi lama dihapus. Nomor WA dinormalisasi dan dipetakan ke ID stabil meski urutan baris berubah. Dashboard menghitung semua kontak, termasuk profil sebagian. |
| Akses | Pemeriksaan peran dan kepemilikan berlangsung di server. QR hanya membawa ID. Sesi memakai sessionStorage dan cache server. Logout menghapus sesi. |
| Transaksi | Admin mengonfirmasi jumlah stamp. Server mengunci penulisan dan menghitung checkpoint yang terlewati. Reset mempertahankan total sepanjang waktu. |
| Reward | Nilai awal mengikuti program acuan pada stamp 3, 5, 7 dan 10. Masa berlaku 30 hari. Member dapat menukar voucher sendiri satu kali. |
| Operasional | Pencarian kontak, filter profil, laporan CSV dan Excel, dashboard, pengaturan checkpoint, serta template WA tersedia. Pengaturan warna dan logo tersimpan per browser. Template tidak mengirim chat otomatis. |
| Performa | Panel admin dan ExcelJS dimuat terpisah. Paket ExcelJS tetap besar. Saat tab terlihat, kartu diperbarui setiap 45 detik atau 6 detik saat QR terbuka. |

## Batas pengujian dan risiko

- Pengujian otomatis memakai spreadsheet simulasi untuk login, nomor ganda dalam format berbeda, pembatasan peran, logout, stamp, voucher dan reset. Jalankan pengujian kamera dan login lewat jaringan di perangkat sasaran sebelum peluncuran.
- Login menggunakan tanggal lahir mengikuti sistem acuan. Sebelum penggunaan luas, tambahkan OTP untuk memverifikasi pemilik nomor, terutama jika voucher bernilai tinggi.
- Sinkronisasi Users berjalan saat login untuk satu nomor dan saat pencarian nomor, daftar atau dashboard untuk semua kontak. Hapus kontak sumber secara terkontrol karena riwayat lama tidak ikut terhapus. Nomor duplikat di Sheet1 menghentikan sinkronisasi sampai diperbaiki.
- WhatsApp belum membuktikan pembayaran. Setiap pemberian stamp memerlukan konfirmasi admin. Jika jaringan putus, periksa riwayat sebelum mengulang. Penguncian tidak mencegah dua konfirmasi terpisah.
- Pembacaan rentang penuh dan lock global membatasi kapasitas. Ukur latensi dan kuota sebelum memperluas penggunaan. Simpan hasil ekspor hanya di perangkat tepercaya.
