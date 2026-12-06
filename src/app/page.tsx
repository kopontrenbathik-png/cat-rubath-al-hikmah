"use client";
import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";

type Question = { id: number; tipe: "PG" | "ESSAY"; arab?: boolean; tanya: string; opsi?: string[]; kunci: string; };
type ResultRecord = { nis: string; nama: string; kategori: string; nilai: number; waktu: string; };

const DEFAULT_QUESTIONS: Question[] = [
  { id: 1, tipe: "PG", tanya: "Rukun Islam yang kedua adalah...", opsi: ["A. Syahadat", "B. Mendirikan Sholat", "C. Zakat", "D. Puasa Ramadhan"], kunci: "B" },
  { id: 2, tipe: "PG", arab: true, tanya: "مَا مَعْنَى كَلِمَةِ 'الْمَدْرَسَةُ' ؟", opsi: ["A. Masjid", "B. Rumah", "C. Sekolah / Madrasah", "D. Pasar"], kunci: "C" },
  { id: 3, tipe: "ESSAY", tanya: "Sebutkan 3 kitab dasar ilmu Nahwu atau Fiqih yang dipelajari di pesantren!", kunci: "jurumiyah,safinah,taqrib,imriti" },
];

export default function CatRubathAlHikmah() {
  const [role, setRole] = useState<"home" | "ujian" | "admin" | "hasil">("home");
  const [namaPondok, setNamaPondok] = useState("PONDOK PESANTREN RUBATH AL HIKMAH");
  const [logoUrl, setLogoUrl] = useState<string | null>("/logo.png");
  const [kategori, setKategori] = useState("Ujian Diniyyah");
  const [namaSantri, setNamaSantri] = useState("");
  const [nis, setNis] = useState("");
  const [durasiMenit, setDurasiMenit] = useState(30);
  const [sisaDetik, setSisaDetik] = useState(1800);
  const [questions, setQuestions] = useState<Question[]>(DEFAULT_QUESTIONS);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [skorAkhir, setSkorAkhir] = useState<number | null>(null);
  const [rekapNilai, setRekapNilai] = useState<ResultRecord[]>([]);

  useEffect(() => {
    const savedLogo = localStorage.getItem("rh_logo");
    const savedNama = localStorage.getItem("rh_nama");
    const savedRekap = localStorage.getItem("rh_rekap");
    if (savedLogo) setLogoUrl(savedLogo);
    if (savedNama) setNamaPondok(savedNama);
    if (savedRekap) setRekapNilai(JSON.parse(savedRekap));
  }, []);

  useEffect(() => {
    if (role !== "ujian") return;
    const timer = setInterval(() => {
      setSisaDetik((prev) => { if (prev <= 1) { clearInterval(timer); hitungNilai(); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(timer);
  }, [role]);
  const mulaiUjian = () => {
    if (!namaSantri || !nis) return alert("Isi Nama Santri dan NIS terlebih dahulu!");
    setSisaDetik(durasiMenit * 60); setAnswers({}); setCurrentIdx(0); setRole("ujian");
  };

  const hitungNilai = () => {
    let benar = 0;
    questions.forEach((q) => {
      const jwb = (answers[q.id] || "").trim().toLowerCase();
      if (q.tipe === "PG" && jwb.toUpperCase() === q.kunci.toUpperCase()) benar += 1;
      else if (q.tipe === "ESSAY") {
        const keywords = q.kunci.toLowerCase().split(",");
        const cocok = keywords.filter((k) => jwb.includes(k.trim())).length;
        if (cocok > 0) benar += cocok / keywords.length;
      }
    });
    const finalScore = Math.round((benar / questions.length) * 100);
    setSkorAkhir(finalScore);
    const newRecord: ResultRecord = { nis, nama: namaSantri, kategori, nilai: finalScore, waktu: new Date().toLocaleString("id-ID") };
    const updated = [newRecord, ...rekapNilai];
    setRekapNilai(updated);
    localStorage.setItem("rh_rekap", JSON.stringify(updated));
    setRole("hasil");
  };

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result as string;
      setLogoUrl(res);
      localStorage.setItem("rh_logo", res);
      alert("Logo resmi pondok berhasil diperbarui!");
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadExcel = () => {
    if (rekapNilai.length === 0) return alert("Belum ada data nilai santri untuk diunduh.");
    const rows = rekapNilai.map((r, i) => ({
      No: i + 1, NIS_No_Daftar: r.nis, Nama_Santri: r.nama, Jenis_Ujian: r.kategori, Nilai_Akhir: r.nilai, Waktu_Selesai: r.waktu,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap_Nilai_ERapor");
    XLSX.writeFile(wb, `Rekap_Nilai_Rubath_Al_Hikmah_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleUploadExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const wb = XLSX.read(evt.target?.result, { type: "binary" });
      const data: any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      const parsed: Question[] = data.map((row, i) => ({
        id: i + 1, tipe: row.tipe === "ESSAY" ? "ESSAY" : "PG", arab: Boolean(row.arab), tanya: row.pertanyaan || "",
        opsi: row.tipe === "ESSAY" ? undefined : [row.opsi_a, row.opsi_b, row.opsi_c, row.opsi_d], kunci: String(row.kunci || ""),
      }));
      if (parsed.length > 0) { setQuestions(parsed); alert(`Berhasil mengimpor ${parsed.length} soal!`); }
    };
    reader.readAsBinaryString(file);
  };

  const formatWaktu = (d: number) => `${String(Math.floor(d / 60)).padStart(2, "0")}:${String(d % 60).padStart(2, "0")}`;
  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 font-sans">
      <header className="bg-emerald-900 text-white border-b-4 border-orange-600 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo Pondok" className="w-12 h-12 rounded-full object-cover bg-white p-0.5 border-2 border-orange-500" />
            ) : (
              <div className="w-12 h-12 rounded-full bg-orange-600 flex items-center justify-center font-bold text-xl border-2 border-white">RH</div>
            )}
            <div>
              <h1 className="font-bold text-lg md:text-xl tracking-wide">{namaPondok}</h1>
              <p className="text-xs text-emerald-200">Sistem Ujian Berbasis Komputer & Mobile (CAT)</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setRole("home")} className="px-3 py-1.5 text-xs bg-emerald-800 hover:bg-emerald-700 rounded">Portal Santri</button>
            <button onClick={() => setRole("admin")} className="px-3 py-1.5 text-xs bg-orange-600 hover:bg-orange-500 rounded font-semibold">Dashboard Admin</button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto p-4 md:p-6">
        {role === "home" && (
          <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow border mt-6">
            <h2 className="text-lg font-bold text-emerald-900 mb-3">Login Peserta Ujian</h2>
            <select value={kategori} onChange={(e) => setKategori(e.target.value)} className="w-full border p-2.5 rounded mb-3 text-sm">
              <option>Ujian Formal Pondok Pesantren</option><option>Ujian Diniyyah (Kitab & Bahasa Arab)</option>
              <option>Tes Minat dan Bakat (PSB)</option><option>Asesmen Psikologi & Kepribadian Santri</option>
            </select>
            <input value={nis} onChange={(e) => setNis(e.target.value)} placeholder="NIS / Nomor Pendaftaran PSB" className="w-full border p-2.5 rounded mb-3 text-sm" />
            <input value={namaSantri} onChange={(e) => setNamaSantri(e.target.value)} placeholder="Nama Lengkap Santri" className="w-full border p-2.5 rounded mb-5 text-sm" />
            <button onClick={mulaiUjian} className="w-full bg-emerald-800 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-lg">Mulai Ujian Sekarang</button>
          </div>
        )}
        {role === "ujian" && (
          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-2 bg-white p-5 rounded-xl shadow border">
              <div className="flex justify-between items-center border-b pb-3 mb-4">
                <span className="text-xs font-bold bg-emerald-100 text-emerald-900 px-3 py-1 rounded-full">{kategori} • No. {currentIdx + 1}/{questions.length}</span>
                <span className="font-mono font-bold text-orange-600 bg-orange-50 px-3 py-1 rounded border">Waktu: {formatWaktu(sisaDetik)}</span>
              </div>
              <p className={`text-base md:text-lg font-medium mb-5 ${questions[currentIdx].arab ? "text-right text-2xl font-serif" : ""}`}>{questions[currentIdx].tanya}</p>
              {questions[currentIdx].tipe === "PG" ? (
                <div className="space-y-2">{questions[currentIdx].opsi?.map((op, i) => {
                  const h = op.charAt(0);
                  return <button key={i} onClick={() => setAnswers({ ...answers, [questions[currentIdx].id]: h })} className={`w-full text-left p-3 rounded-lg border ${answers[questions[currentIdx].id] === h ? "bg-emerald-800 text-white" : "hover:bg-stone-50"}`}>{op}</button>;
                })}</div>
              ) : (
                <textarea rows={4} value={answers[questions[currentIdx].id] || ""} onChange={(e) => setAnswers({ ...answers, [questions[currentIdx].id]: e.target.value })} placeholder="Ketik jawaban essay..." className="w-full border p-3 rounded-lg text-sm" />
              )}
              <div className="flex justify-between mt-6 pt-4 border-t">
                <button disabled={currentIdx === 0} onClick={() => setCurrentIdx(currentIdx - 1)} className="px-4 py-2 text-sm bg-stone-200 rounded disabled:opacity-40">← Sebelumnya</button>
                {currentIdx < questions.length - 1 ? <button onClick={() => setCurrentIdx(currentIdx + 1)} className="px-4 py-2 text-sm bg-emerald-800 text-white rounded">Selanjutnya →</button> : <button onClick={hitungNilai} className="px-5 py-2 text-sm bg-orange-600 text-white font-bold rounded">Selesai & Lihat Nilai</button>}
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl shadow border h-fit">
              <h3 className="text-xs font-bold uppercase text-stone-500 mb-3">Navigasi Nomor</h3>
              <div className="grid grid-cols-5 gap-2">{questions.map((q, idx) => (
                <button key={q.id} onClick={() => setCurrentIdx(idx)} className={`py-2 rounded text-xs font-bold border ${currentIdx === idx ? "ring-2 ring-orange-500 bg-orange-100" : answers[q.id] ? "bg-emerald-700 text-white" : "bg-stone-100"}`}>{idx + 1}</button>
              ))}</div>
            </div>
          </div>
        )}
        {role === "hasil" && (
          <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow border text-center mt-6">
            <span className="text-xs font-bold text-emerald-700">UJIAN SELESAI • TEREKAM KE SISTEM</span>
            <h2 className="text-xl font-bold mt-1">{namaSantri}</h2>
            <p className="text-xs text-stone-500 mb-4">NIS: {nis} • {kategori}</p>
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl mb-5">
              <p className="text-xs text-emerald-800 font-semibold">NILAI AKHIR OTOMATIS</p>
              <p className="text-5xl font-extrabold text-emerald-900 mt-1">{skorAkhir}</p>
            </div>
            <button onClick={() => setRole("home")} className="w-full py-2.5 bg-emerald-800 text-white rounded-lg text-sm font-semibold">Kembali ke Halaman Utama</button>
          </div>
        )}
        {role === "admin" && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl shadow border space-y-4">
              <h2 className="text-lg font-bold text-emerald-900 border-b pb-2">1. Identitas Kop & Pengaturan Ujian</h2>
              <div className="grid md:grid-cols-3 gap-4">
                <div><label className="block text-xs font-bold mb-1">Upload Logo Resmi Pondok</label><input type="file" accept="image/*" onChange={handleUploadLogo} className="text-xs w-full border p-1.5 rounded" /></div>
                <div><label className="block text-xs font-bold mb-1">Nama Kop Pondok</label><input value={namaPondok} onChange={(e) => { setNamaPondok(e.target.value); localStorage.setItem("rh_nama", e.target.value); }} className="w-full border p-2 rounded text-sm" /></div>
                <div><label className="block text-xs font-bold mb-1">Durasi Waktu (Menit)</label><input type="number" value={durasiMenit} onChange={(e) => setDurasiMenit(Number(e.target.value))} className="w-full border p-2 rounded text-sm" /></div>
              </div>
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <h3 className="text-sm font-bold text-orange-900 mb-1">2. Import Bank Soal Otomatis (Excel .xlsx)</h3>
                <p className="text-xs text-stone-600 mb-2">Kolom: <code>tipe</code> (PG/ESSAY), <code>arab</code> (1/0), <code>pertanyaan</code>, <code>opsi_a</code>, <code>opsi_b</code>, <code>opsi_c</code>, <code>opsi_d</code>, <code>kunci</code></p>
                <input type="file" accept=".xlsx,.xls" onChange={handleUploadExcel} className="text-xs" />
              </div>
            </div>
            <div className="bg-white p-6 rounded-xl shadow border">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-3 mb-4">
                <div><h2 className="text-lg font-bold text-emerald-900">3. Rekap Nilai Santri (Siap E-Rapor)</h2><p className="text-xs text-stone-500">Total peserta selesai: {rekapNilai.length} santri</p></div>
                <button onClick={handleDownloadExcel} className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg">Download Rekap Excel (.xlsx)</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead><tr className="bg-stone-100 border-b"><th className="p-2.5">NIS</th><th className="p-2.5">Nama Santri</th><th className="p-2.5">Jenis Ujian</th><th className="p-2.5">Nilai</th><th className="p-2.5">Waktu Selesai</th></tr></thead>
                  <tbody>{rekapNilai.length === 0 ? <tr><td colSpan={5} className="p-4 text-center text-stone-400">Belum ada data nilai ujian.</td></tr> : rekapNilai.map((r, i) => (
                    <tr key={i} className="border-b"><td className="p-2.5 font-mono">{r.nis}</td><td className="p-2.5 font-semibold">{r.nama}</td><td className="p-2.5">{r.kategori}</td><td className="p-2.5 font-bold text-emerald-800">{r.nilai}</td><td className="p-2.5 text-stone-500">{r.waktu}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
