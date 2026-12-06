"use client";
import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { supabase } from "@/lib/supabase";

type Question = {
  id: number; kategori: string; mapel: string; tipe: "PG" | "ESSAY";
  arab: boolean; pertanyaan: string; gambar_url?: string | null;
  opsi_a?: string; opsi_b?: string; opsi_c?: string; opsi_d?: string; kunci: string;
};

export default function CatRubathAlHikmah() {
  const [role, setRole] = useState<"home" | "ujian" | "admin" | "hasil">("home");
  const [namaPondok, setNamaPondok] = useState("PONDOK PESANTREN RUBATH AL HIKMAH");
  const [kategori, setKategori] = useState("Ujian Diniyyah");
  const [mapel, setMapel] = useState("Umum");
  const [namaSantri, setNamaSantri] = useState("");
  const [nis, setNis] = useState("");
  const [durasiMenit, setDurasiMenit] = useState(30);
  const [sisaDetik, setSisaDetik] = useState(1800);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [skorAkhir, setSkorAkhir] = useState<number | null>(null);
  const [rekapNilai, setRekapNilai] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    const { data: qData } = await supabase.from("soal_ujian").select("*").order("id", { ascending: true });
    if (qData && qData.length > 0) setQuestions(qData);
    const { data: nData } = await supabase.from("rekap_nilai").select("*").order("created_at", { ascending: false });
    if (nData) setRekapNilai(nData);
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (role !== "ujian") return;
    const timer = setInterval(() => {
      setSisaDetik((prev) => { if (prev <= 1) { clearInterval(timer); hitungNilai(); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(timer);
  }, [role]);
  const mulaiUjian = () => {
    if (!namaSantri || !nis) return alert("Isi Nama Santri dan NIS terlebih dahulu!");
    const soalKategori = questions.filter((q) => q.kategori === kategori);
    if (soalKategori.length === 0) return alert(`Belum ada soal di database untuk kategori "${kategori}". Silakan unggah lewat Dashboard Admin.`);
    setQuestions(soalKategori);
    setSisaDetik(durasiMenit * 60); setAnswers({}); setCurrentIdx(0); setRole("ujian");
  };

  const hitungNilai = async () => {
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
    await supabase.from("rekap_nilai").insert([{ nis, nama_santri: namaSantri, kategori, mapel, nilai: finalScore }]);
    loadData();
    setRole("hasil");
  };

  const handleUploadWord = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer });
      const parser = new DOMParser();
      const doc = parser.parseFromString(result.value, "text/html");
      const elements = Array.from(doc.body.children);
      const parsed: any[] = [];
      let current: any = null;

      elements.forEach((el) => {
        const text = el.textContent?.trim() || "";
        const img = el.querySelector("img");
        if (text.startsWith("[PG]") || text.startsWith("[PG-ARAB]") || text.startsWith("[ESSAY]")) {
          if (current) parsed.push(current);
          const isArab = text.startsWith("[PG-ARAB]");
          const isEssay = text.startsWith("[ESSAY]");
          current = {
            kategori, mapel, tipe: isEssay ? "ESSAY" : "PG", arab: isArab,
            pertanyaan: text.replace(/^\[(PG|PG-ARAB|ESSAY)\]\s*/i, ""),
            gambar_url: null, opsi_a: "", opsi_b: "", opsi_c: "", opsi_d: "", kunci: ""
          };
        } else if (current) {
          if (img) current.gambar_url = img.getAttribute("src");
          else if (/^A\./i.test(text)) current.opsi_a = text;
          else if (/^B\./i.test(text)) current.opsi_b = text;
          else if (/^C\./i.test(text)) current.opsi_c = text;
          else if (/^D\./i.test(text)) current.opsi_d = text;
          else if (/^KUNCI:/i.test(text)) current.kunci = text.replace(/^KUNCI:\s*/i, "").trim();
          else if (text) current.pertanyaan += "\n" + text;
        }
      });
      if (current) parsed.push(current);

      if (parsed.length === 0) {
        alert("Format soal tidak terbaca. Pastikan tiap soal diawali [PG], [PG-ARAB], atau [ESSAY] dan diakhiri KUNCI:");
      } else {
        const { error } = await supabase.from("soal_ujian").insert(parsed);
        if (error) alert("Gagal simpan ke database: " + error.message);
        else { alert(`Alhamdulillah! Berhasil mengunggah ${parsed.length} soal ke database pusat.`); loadData(); }
      }
    } finally { setLoading(false); }
  };

  const handleDownloadExcel = () => {
    const rows = rekapNilai.map((r, i) => ({
      No: i + 1, NIS: r.nis, Nama_Santri: r.nama_santri, Jenis_Ujian: r.kategori, Mapel: r.mapel, Nilai: r.nilai, Waktu: new Date(r.created_at).toLocaleString("id-ID")
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap_Nilai");
    XLSX.writeFile(wb, `Rekap_Nilai_Rubath_Al_Hikmah.xlsx`);
  };

  const formatWaktu = (d: number) => `${String(Math.floor(d / 60)).padStart(2, "0")}:${String(d % 60).padStart(2, "0")}`;
  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 font-sans">
      <header className="bg-emerald-900 text-white border-b-4 border-orange-600 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="Logo Pondok" className="w-12 h-12 rounded-full object-cover bg-white p-0.5 border-2 border-orange-500" />
            <div>
              <h1 className="font-bold text-lg md:text-xl tracking-wide">{namaPondok}</h1>
              <p className="text-xs text-emerald-200">Sistem Ujian Berbasis Komputer & Mobile (CAT)</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => { loadData(); setRole("home"); }} className="px-3 py-1.5 text-xs bg-emerald-800 hover:bg-emerald-700 rounded">Portal Santri</button>
            <button onClick={() => { loadData(); setRole("admin"); }} className="px-3 py-1.5 text-xs bg-orange-600 hover:bg-orange-500 rounded font-semibold">Dashboard Admin</button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto p-4 md:p-6">
        {role === "home" && (
          <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow border mt-6">
            <h2 className="text-lg font-bold text-emerald-900 mb-3">Login Peserta Ujian</h2>
            <select value={kategori} onChange={(e) => setKategori(e.target.value)} className="w-full border p-2.5 rounded mb-3 text-sm">
              <option>Ujian Formal Pondok Pesantren</option><option>Ujian Diniyyah</option>
              <option>Tes Minat dan Bakat (PSB)</option><option>Asesmen Psikologi & Kepribadian Santri</option>
            </select>
            <input value={nis} onChange={(e) => setNis(e.target.value)} placeholder="NIS / Nomor Pendaftaran PSB" className="w-full border p-2.5 rounded mb-3 text-sm" />
            <input value={namaSantri} onChange={(e) => setNamaSantri(e.target.value)} placeholder="Nama Lengkap Santri" className="w-full border p-2.5 rounded mb-5 text-sm" />
            <button onClick={mulaiUjian} className="w-full bg-emerald-800 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-lg">Mulai Ujian Sekarang</button>
          </div>
        )}
        {role === "ujian" && questions[currentIdx] && (
          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-2 bg-white p-5 rounded-xl shadow border">
              <div className="flex justify-between items-center border-b pb-3 mb-4">
                <span className="text-xs font-bold bg-emerald-100 text-emerald-900 px-3 py-1 rounded-full">{kategori} • No. {currentIdx + 1}/{questions.length}</span>
                <span className="font-mono font-bold text-orange-600 bg-orange-50 px-3 py-1 rounded border">Waktu: {formatWaktu(sisaDetik)}</span>
              </div>
              {questions[currentIdx].gambar_url && (
                <img src={questions[currentIdx].gambar_url!} alt="Gambar Soal" className="max-h-64 rounded-lg border mb-4 mx-auto object-contain" />
              )}
              <p className={`text-base md:text-lg font-medium mb-5 whitespace-pre-line ${questions[currentIdx].arab ? "text-right text-2xl font-serif" : ""}`}>{questions[currentIdx].pertanyaan}</p>
              {questions[currentIdx].tipe === "PG" ? (
                <div className="space-y-2">{[questions[currentIdx].opsi_a, questions[currentIdx].opsi_b, questions[currentIdx].opsi_c, questions[currentIdx].opsi_d].filter(Boolean).map((op, i) => {
                  const h = op!.charAt(0).toUpperCase();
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
            <span className="text-xs font-bold text-emerald-700">UJIAN SELESAI • TERSIMPAN KE DATABASE PUSAT</span>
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
              <h2 className="text-lg font-bold text-emerald-900 border-b pb-2">1. Upload Bank Soal dari Word (.docx) Bergambar</h2>
              <div className="grid md:grid-cols-3 gap-4">
                <div><label className="block text-xs font-bold mb-1">Kategori Ujian</label>
                  <select value={kategori} onChange={(e) => setKategori(e.target.value)} className="w-full border p-2 rounded text-sm">
                    <option>Ujian Formal Pondok Pesantren</option><option>Ujian Diniyyah</option>
                    <option>Tes Minat dan Bakat (PSB)</option><option>Asesmen Psikologi & Kepribadian Santri</option>
                  </select>
                </div>
                <div><label className="block text-xs font-bold mb-1">Mata Pelajaran</label><input value={mapel} onChange={(e) => setMapel(e.target.value)} className="w-full border p-2 rounded text-sm" /></div>
                <div><label className="block text-xs font-bold mb-1">Durasi Waktu (Menit)</label><input type="number" value={durasiMenit} onChange={(e) => setDurasiMenit(Number(e.target.value))} className="w-full border p-2 rounded text-sm" /></div>
              </div>
              <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <p className="text-xs text-stone-700 mb-2">Unggah dokumen <b>Microsoft Word (.docx)</b>. Gambar yang disisipkan di bawah soal otomatis ikut terunggah ke database.</p>
                <input type="file" accept=".docx" disabled={loading} onChange={handleUploadWord} className="text-xs" />
                {loading && <p className="text-xs text-orange-700 font-bold mt-2">Sedang membaca dokumen Word & mengunggah ke Supabase...</p>}
              </div>
            </div>
            <div className="bg-white p-6 rounded-xl shadow border">
              <div className="flex justify-between items-center border-b pb-3 mb-4">
                <h2 className="text-lg font-bold text-emerald-900">2. Rekap Nilai Pusat ({rekapNilai.length} Santri)</h2>
                <button onClick={handleDownloadExcel} className="px-4 py-2 bg-emerald-800 text-white text-xs font-bold rounded-lg">Download Excel (.xlsx)</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead><tr className="bg-stone-100 border-b"><th className="p-2">NIS</th><th className="p-2">Nama Santri</th><th className="p-2">Kategori</th><th className="p-2">Nilai</th></tr></thead>
                  <tbody>{rekapNilai.map((r, i) => (
                    <tr key={i} className="border-b"><td className="p-2 font-mono">{r.nis}</td><td className="p-2 font-semibold">{r.nama_santri}</td><td className="p-2">{r.kategori}</td><td className="p-2 font-bold text-emerald-800">{r.nilai}</td></tr>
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
