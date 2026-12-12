"use client";
import React, { useState } from "react";

export default function ModulERapor({ rekapNilai, cfg }: { rekapNilai: any[]; cfg: any }) {
  const [filterTingkat, setFilterTingkat] = useState("SEMUA");
  const [filterKelas, setFilterKelas] = useState("SEMUA");
  const [raporSantri, setRaporSantri] = useState<any>(null);

  const daftarSantriUnik = Array.from(
    new Map(
      rekapNilai
        .filter((r) => (filterTingkat === "SEMUA" || (r.tingkatan || "MI") === filterTingkat) && (filterKelas === "SEMUA" || (r.kelas || "Umum") === filterKelas))
        .map((r) => [r.nis, { nis: r.nis, nama_santri: r.nama_santri, tingkatan: r.tingkatan || "MI", kelas: r.kelas || "Umum", ruang_ujian: r.ruang_ujian }])
    ).values()
  );

  const bukaRapor = (santri: any) => {
    const nilaiMapel = rekapNilai.filter((r) => r.nis === santri.nis);
    const totalSkor = nilaiMapel.reduce((acc, x) => acc + Number(x.nilai || 0), 0);
    const rataRata = nilaiMapel.length > 0 ? (totalSkor / nilaiMapel.length).toFixed(1) : "0";
    setRaporSantri({ ...santri, nilaiMapel, rataRata: Number(rataRata) });
  };

  const predikatNilai = (n: number) => {
    if (n >= 90) return "Mumtaz (Sangat Baik)";
    if (n >= 80) return "Jayyid Jiddan (Baik)";
    if (n >= (cfg.kkm || 75)) return "Jayyid (Cukup / Lulus)";
    return "Maqbul (Perlu Remedial)";
  };
  return (
    <div className="bg-white p-5 rounded-xl shadow border space-y-4 text-xs">
      <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-3">
        <div>
          <h2 className="text-base font-bold text-emerald-950">Cetak E-Rapor Hasil Ujian Santri (PDF Resmi)</h2>
          <p className="text-stone-500">Menggabungkan seluruh nilai mata pelajaran yang telah dikerjakan santri dalam satu lembar rapor.</p>
        </div>
        <div className="flex gap-2">
          <select value={filterTingkat} onChange={(e) => setFilterTingkat(e.target.value)} className="border p-1.5 rounded font-semibold">
            <option value="SEMUA">Semua Tingkatan</option><option>MI</option><option>Wustho</option><option>Ulya</option><option>Umum / PSB</option>
          </select>
          <select value={filterKelas} onChange={(e) => setFilterKelas(e.target.value)} className="border p-1.5 rounded font-semibold">
            <option value="SEMUA">Semua Kelas</option>
            {Array.from(new Set(rekapNilai.map((x) => x.kelas || "Umum"))).map((k) => (<option key={k} value={k}>Kelas {k}</option>))}
          </select>
        </div>
      </div>

      <table className="w-full text-left border-collapse">
        <thead><tr className="bg-stone-100 border-b"><th className="p-2">No. Ujian</th><th className="p-2">Nama Santri</th><th className="p-2">Tingkatan & Kelas</th><th className="p-2">Jumlah Mapel</th><th className="p-2">Aksi</th></tr></thead>
        <tbody>
          {daftarSantriUnik.map((s) => {
            const jml = rekapNilai.filter((r) => r.nis === s.nis).length;
            return (
              <tr key={s.nis} className="border-b">
                <td className="p-2 font-mono">{s.nis}</td>
                <td className="p-2 font-bold">{s.nama_santri}</td>
                <td className="p-2">{s.tingkatan} • Kelas {s.kelas}</td>
                <td className="p-2">{jml} Mata Pelajaran</td>
                <td className="p-2"><button onClick={() => bukaRapor(s)} className="px-3 py-1 bg-emerald-800 text-white rounded font-bold">Lihat & Cetak E-Rapor</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {raporSantri && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white max-w-2xl w-full rounded-xl p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex justify-between items-center border-b-2 border-emerald-950 pb-3">
              <div className="flex items-center gap-3">
                <img src="/logo.png" alt="Logo" className="w-12 h-12 rounded-full border" />
                <div>
                  <h3 className="font-extrabold text-base text-emerald-950">{cfg.nama_pondok || "PONDOK PESANTREN RUBATH AL HIKMAH"}</h3>
                  <p className="font-bold text-orange-700">LAPORAN HASIL EVALUASI BELAJAR SANTRI (E-RAPOR CAT)</p>
                </div>
              </div>
              <div className="space-x-2 print:hidden">
                <button onClick={() => window.print()} className="px-3 py-1.5 bg-emerald-900 text-white font-bold rounded">Print / Simpan PDF</button>
                <button onClick={() => setRaporSantri(null)} className="px-3 py-1.5 bg-red-600 text-white font-bold rounded">Tutup</button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-stone-50 p-3 rounded border">
              <div><b>Nama Santri:</b> {raporSantri.nama_santri}</div>
              <div><b>Nomor Ujian / NIS:</b> {raporSantri.nis}</div>
              <div><b>Jenjang / Tingkatan:</b> {raporSantri.tingkatan}</div>
              <div><b>Kelas / Ruang:</b> {raporSantri.kelas} ({raporSantri.ruang_ujian})</div>
            </div>

            <table className="w-full text-left border-collapse border">
              <thead><tr className="bg-emerald-900 text-white"><th className="p-2 border">No</th><th className="p-2 border">Mata Pelajaran</th><th className="p-2 border text-center">KKM</th><th className="p-2 border text-center">Nilai</th><th className="p-2 border">Predikat</th></tr></thead>
              <tbody>
                {raporSantri.nilaiMapel.map((m: any, idx: number) => (
                  <tr key={m.id} className="border-b">
                    <td className="p-2 border">{idx + 1}</td>
                    <td className="p-2 border font-bold">{m.mapel}</td>
                    <td className="p-2 border text-center">{cfg.kkm || 75}</td>
                    <td className="p-2 border text-center font-extrabold text-emerald-950">{m.nilai}</td>
                    <td className="p-2 border">{predikatNilai(Number(m.nilai))}</td>
                  </tr>
                ))}
                <tr className="bg-emerald-50 font-extrabold">
                  <td colSpan={3} className="p-2 border text-right">RATA-RATA NILAI KESELURUHAN:</td>
                  <td className="p-2 border text-center text-sm text-emerald-950">{raporSantri.rataRata}</td>
                  <td className="p-2 border text-orange-800">{predikatNilai(raporSantri.rataRata)}</td>
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-4 pt-6 text-center">
              <div><p>Mengetahui,</p><p className="font-bold mb-12">Wali Kelas / Musyrif</p><p className="border-t border-stone-800 pt-1 mx-6">( ........................................ )</p></div>
              <div><p>Muara Telang, {new Date().toLocaleDateString("id-ID")}</p><p className="font-bold mb-12">Pengasuh / Kepala Madrasah</p><p className="border-t border-stone-800 pt-1 mx-6 font-bold">Rubath Al Hikmah</p></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
