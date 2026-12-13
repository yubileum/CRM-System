import React, { useState } from 'react';
import { ArrowRight, CalendarDays, Loader2, MessageCircle, Phone } from 'lucide-react';
import { loginUser } from '../services/storage';
import { getBrandConfig } from '../services/branding';
import type { User } from '../types';
import { Footer } from './Footer';

export const AuthView = ({onLogin}: {onLogin: (user: User, admin: boolean) => void}) => {
  const brand = getBrandConfig();
  const [phone,setPhone] = useState('');
  const [date,setDate] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const wa = import.meta.env.VITE_WHATSAPP_NUMBER || '6285111225189';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    const digits = phone.replace(/\D/g,'').replace(/^0/,'62').replace(/^8/,'628');
    if (!/^[1-9]\d{6,14}$/.test(digits)) return setError('Periksa nomor WhatsApp kamu.');
    const [d,m,y] = date.split('/');
    const iso = [y,m,d].join('-');
    const dt = new Date(iso+'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(+dt) ||
        dt.toISOString().slice(0,10)!==iso || +dt>Date.now() || Number(y)<1900)
      return setError('Masukkan tanggal lahir yang valid dalam format DD/MM/YYYY.');
    setBusy(true);
    try { onLogin(await loginUser(digits,iso),false); }
    catch (err) { setError(err instanceof Error ? err.message : 'Coba lagi nanti.'); }
    finally { setBusy(false); }
  }

  return <main className="relative w-full max-w-md">
    <section className="rounded-[28px] bg-white overflow-hidden shadow-2xl ring-1 ring-white/30">
      <header className="flex items-center justify-center gap-3 bg-brand-50 py-7 border-b border-brand-100">
        <img src={brand.logoUrl} alt="" className="w-12 h-12 object-contain" />
        <h1 className="text-3xl font-black text-brand-900 tracking-tight">{brand.name}</h1>
      </header>
      <div className="px-6 py-7 sm:px-9">
        <h2 className="text-2xl font-extrabold tracking-tight">Buka kartu member</h2>
        <p className="mt-1 text-sm text-slate-600">Gunakan data yang kamu kirim lewat WhatsApp.</p>
        <form onSubmit={submit} className="space-y-5 mt-6">
          <label className="block text-sm font-semibold">Nomor WhatsApp
            <span className="field"><Phone size={18}/><input type="tel" autoComplete="tel" required placeholder="08xx xxxx xxxx"
              maxLength={22} value={phone} onChange={e=>setPhone(e.target.value.replace(/[^+0-9 ()-]/g,''))}/></span>
          </label>
          <label className="block text-sm font-semibold">Tanggal lahir
            <span className="field"><CalendarDays size={18}/><input inputMode="numeric" required autoComplete="bday" placeholder="DD/MM/YYYY"
              value={date} onChange={e=>setDate(e.target.value.replace(/\D/g,'').slice(0,8).replace(/^(\d{2})(\d)/,'$1/$2').replace(/^(\d{2}\/\d{2})(\d)/,'$1/$2'))}/></span>
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button disabled={busy} className="flex w-full justify-center items-center gap-2 rounded-xl bg-brand-600 text-white font-bold py-3.5 hover:bg-brand-700 disabled:opacity-60">
            {busy ? <><Loader2 className="animate-spin" size={18}/>Mengecek data…</> : <>Masuk <ArrowRight size={18}/></>}
          </button>
        </form>
        <aside className="mt-6 border-t pt-5 text-sm text-slate-600 leading-relaxed">
          <p>Belum mengisi profil? Kirim <strong className="text-slate-900">/daftar-member</strong> lalu balas dengan tanggal lahir dan domisili.</p>
          <a href={'https://wa.me/'+wa+'?text=%2Fdaftar-member'} target="_blank" rel="noopener noreferrer"
             className="mt-3 flex justify-center items-center gap-2 py-3 rounded-xl text-emerald-800 bg-emerald-50 hover:bg-emerald-100 font-bold">
            <MessageCircle size={18}/> Lengkapi profil di WhatsApp
          </a>
        </aside>
      </div>
    </section>
    <a href="#admin" className="block text-center mt-5 text-sm text-white hover:underline">Masuk sebagai admin</a>
    <Footer light/>
  </main>;
};
