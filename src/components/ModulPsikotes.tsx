"use client";
import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { supabase } from "@/lib/supabase";

const TEORI_STANDAR: Record<string, { nama: string; ket: string; prompt: string }> = {
  "BIG-FIVE": {
    nama: "Big Five Personality (OCEAN)",
    ket: "Mengukur 5 dimensi kepribadian: Openness, Conscientiousness (Disiplin), Extraversion, Agreeableness (Adab), & Emotional Stability.",
    prompt: `Bertindaklah sebagai Psikolog Pendidikan. Buat 20 pernyataan Big Five Personality untuk Pondok Pesantren.\nGunakan header: [SKALA-4] [ASPEK: Conscientiousness] (ganti aspek sesuai 5 dimensi OCEAN).\nBeri nomor 1., 2., dst. Di bawah tiap nomor tulis "Kunci : +" (positif) atau "Kunci : -" (pembalik). Tanpa tabel.`
  },
  "HOLLAND-RIASEC": {
    nama: "Teori Minat & Bakat Holland (RIASEC)",
    ket: "Memetakan 6 tipe bakat: Realistic, Investigative, Artistic, Social, Enterprising, & Conventional.",
    prompt: `Bertindaklah sebagai Psikolog Pendidikan. Buat 24 pernyataan Minat Bakat Holland RIASEC untuk santri.\nGunakan header: [SKALA-4] [ASPEK: Investigative] (ganti aspek sesuai 6 tipe RIASEC).\nBeri nomor 1., 2., dst. Di bawah tiap nomor tulis "Kunci : +" atau "Kunci : -". Tanpa tabel.`
  },
  "DASS-21": {
    nama: "Skala Ketahanan Mental & Stres (DASS)",
    ket: "Screening tingkat kestabilan emosi, kecemasan, dan daya adaptasi santri/pegawai.",
    prompt: `Bertindaklah sebagai Psikolog Klinis & Pendidikan. Buat 21 pernyataan screening kesejahteraan mental adaptasi DASS.\nGunakan header: [SKALA-4] [ASPEK: Kestabilan Emosi].\nBeri nomor 1., 2., dst. Di bawah tiap nomor tulis "Kunci : +" atau "Kunci : -". Tanpa tabel.`
  },
  "GRIT-RESILIENCE": {
    nama: "Skala Daya Juang & Ketekunan (Grit)",
    ket: "Mengukur ketekunan jangka panjang dalam menghafal (Tahfidz) dan kemandirian hidup di asrama.",
    prompt: `Bertindaklah sebagai Psikolog Pendidikan. Buat 16 pernyataan Grit & Daya Juang Santri.\nGunakan header: [SKALA-4] [ASPEK: Ketekunan & Daya Juang].\nBeri nomor 1., 2., dst. Di bawah tiap nomor tulis "Kunci : +" atau "Kunci : -". Tanpa tabel.`
  },
  "TPA-LOGIKA": {
    nama: "Tes Potensi Akademik & Penalaran Logis",
    ket: "Mengukur kemampuan kognitif verbal, numerik, dan logika (sistem skor benar/salah).",
    prompt: `Bertindaklah sebagai Psikometri. Buat 20 soal Pilihan Ganda Tes Potensi Akademik & Logika.\nGunakan header: [PG] [ASPEK: Penalaran Logis].\nFormat: nomor 1., opsi A. B. C. D., dan baris "Kunci : B". Tanpa tabel.`
  }
};

export default function ModulPsikotes({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"peserta" | "tes" | "selesai" | "admin">("peserta");
  const [paketList, setPaketList] = useState<any[]>([]);
  const [hasilList, setHasilList] = useState<any[]>([]);
  const [selectedPaketId, setSelectedPaketId] = useState<number | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [identitasId, setIdentitasId] = useState("");
  const [namaPeserta, setNamaPeserta] = useState("");
  const [kategoriPeserta, setKategoriPeserta] = useState("Calon Santri Baru (PSB)");
  const [soalTes, setSoalTes] = useState<any[]>([]);
  const [idxSoal, setIdxSoal] = useState(0);
  const [jawaban, setJawaban] = useState<Record<number, string | number>>({});
  const [hasilBaru, setHasilBaru] = useState<any>(null);
  const [adminPass, setAdminPass] = useState("");
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [newPaket, setNewPaket] = useState({ judul_tes: "", metode_teori: "BIG-FIVE", sasaran_peserta: "Calon Santri & Santri Aktif", pin_akses: "1234", durasi_menit: 30, tampil_hasil_peserta: false });
  const [uploadPaketId, setUploadPaketId] = useState<number>(0);
  const loadPsiko = async () => {
    const { data: p } = await supabase.from("paket_psikotes").select("*").order("id", { ascending: false });
    if (p) { setPaketList(p); if (p[0] && !selectedPaketId) { setSelectedPaketId(p[0].id); setUploadPaketId(p[0].id); } }
    const { data: h } = await supabase.from("hasil_psikotes").select("*").order("created_at", { ascending: false });
    if (h) setHasilList(h);
  };

  useEffect(() => { loadPsiko(); }, []);

  const mulaiPsikotes = async () => {
    const pkt = paketList.find((x) => x.id === Number(selectedPaketId));
    if (!pkt) return alert("Pilih paket asesmen terlebih dahulu!");
    if (pkt.status_aktif !== "DIBUKA") return alert("Sesi asesmen ini sedang ditutup.");
    if (!identitasId || !namaPeserta) return alert("Isi Nomor Pendaftaran/NIK dan Nama Lengkap!");
    if (pinInput.trim() !== pkt.pin_akses.trim()) return alert("PIN Akses Tes salah!");
    const { data: s } = await supabase.from("soal_psikotes").select("*").eq("paket_id", pkt.id).order("id", { ascending: true });
    if (!s || s.length === 0) return alert("Butir pernyataan belum diunggah oleh tim psikologi/admin.");
    setSoalTes(s); setJawaban({}); setIdxSoal(0); setMode("tes");
  };

  const hitungHasilPsikotes = async () => {
    const pkt = paketList.find((x) => x.id === Number(selectedPaketId));
    const skorAspek: Record<string, { total: number; maks: number }> = {};
    soalTes.forEach((s) => {
      const asp = s.aspek || "Umum";
      if (!skorAspek[asp]) skorAspek[asp] = { total: 0, maks: 0 };
      if (s.tipe_item === "PG") {
        skorAspek[asp].maks += 1;
        if (String(jawaban[s.id] || "").toUpperCase() === s.kunci_arah.trim().toUpperCase()) skorAspek[asp].total += 1;
      } else {
        const val = Number(jawaban[s.id] || 2);
        const poin = s.kunci_arah.trim() === "-" ? (5 - val) : val;
        skorAspek[asp].total += poin;
        skorAspek[asp].maks += 4;
      }
    });
    const persenDimensi: Record<string, number> = {};
    Object.keys(skorAspek).forEach((k) => {
      persenDimensi[k] = skorAspek[k].maks > 0 ? Math.round((skorAspek[k].total / skorAspek[k].maks) * 100) : 0;
    });
    const urut = Object.entries(persenDimensi).sort((a, b) => b[1] - a[1]);
    const ringkasan = urut.map(([k, v]) => `${k}: ${v}%`).join(" | ");
    const payload = { paket_id: pkt.id, judul_tes: pkt.judul_tes, metode_teori: pkt.metode_teori, identitas_id: identitasId, nama_peserta: namaPeserta, kategori_peserta: kategoriPeserta, skor_dimensi: persenDimensi, ringkasan_profil: ringkasan };
    await supabase.from("hasil_psikotes").insert([payload]);
    setHasilBaru({ ...payload, tampil: pkt.tampil_hasil_peserta });
    loadPsiko(); setMode("selesai");
  };

  const handleUploadWordPsiko = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file || !uploadPaketId) return;
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    const doc = new DOMParser().parseFromString(result.value, "text/html");
    const parsed: any[] = [];
    let current: any = null, activeTipe = "SKALA-4", activeAspek = "Umum";
    Array.from(doc.body.children).forEach((el) => {
      const text = el.textContent?.trim() || "";
      if (!text) return;
      if (/^\[(SKALA-4|PG)\]/i.test(text)) {
        if (current) { parsed.push(current); current = null; }
        activeTipe = /^\[PG\]/i.test(text) ? "PG" : "SKALA-4";
        const m = text.match(/\[ASPEK:\s*([^\]]+)\]/i);
        if (m) activeAspek = m[1].trim();
      } else if (/^\d+[\.\)]\s*/.test(text) && !/^[A-D]\s*[\.\)]/i.test(text)) {
        if (current) parsed.push(current);
        current = { paket_id: Number(uploadPaketId), tipe_item: activeTipe, aspek: activeAspek, pernyataan: text.replace(/^\d+[\.\)]\s*/, ""), opsi_a: "", opsi_b: "", opsi_c: "", opsi_d: "", kunci_arah: "+" };
      } else if (current) {
        if (/^A\s*[\.\)]/i.test(text)) current.opsi_a = text;
        else if (/^B\s*[\.\)]/i.test(text)) current.opsi_b = text;
        else if (/^C\s*[\.\)]/i.test(text)) current.opsi_c = text;
        else if (/^D\s*[\.\)]/i.test(text)) current.opsi_d = text;
        else if (/^KUNCI\s*[:=-]/i.test(text)) current.kunci_arah = text.replace(/^KUNCI\s*[:=-]\s*/i, "").trim();
      }
    });
    if (current) parsed.push(current);
    if (parsed.length === 0) return alert("Format tidak terbaca. Gunakan SOP [SKALA-4] [ASPEK: ...] dan Kunci : + atau -");
    await supabase.from("soal_psikotes").insert(parsed);
    alert(`Berhasil mengunggah ${parsed.length} butir instrumen psikotes!`);
    e.target.value = "";
  };
  return (
    <div className="bg-white rounded-xl shadow-lg border-2 border-emerald-800 p-5 md:p-6 space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-3">
        <div>
          <h2 className="text-lg font-extrabold text-emerald-950">Pusat Asesmen Psikologi, Minat Bakat & Rekrutmen</h2>
          <p className="text-xs text-stone-500">Instrumen Standar Psikometri Pondok Pesantren Rubath Al Hikmah</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setMode("peserta")} className="px-3 py-1.5 text-xs bg-emerald-800 text-white rounded font-bold">Portal Peserta</button>
          <button onClick={() => setMode("admin")} className="px-3 py-1.5 text-xs bg-orange-600 text-white rounded font-bold">Kelola Psikotes (Admin)</button>
          <button onClick={onClose} className="px-3 py-1.5 text-xs bg-stone-200 rounded font-bold">← Kembali ke Ujian CAT</button>
        </div>
      </div>

      {mode === "peserta" && (
        <div className="max-w-lg mx-auto bg-stone-50 p-5 rounded-xl border space-y-3 text-xs">
          <h3 className="text-sm font-bold text-emerald-950">Identitas Peserta Asesmen Psikologi</h3>
          <div><label className="font-bold">Pilih Paket Tes / Asesmen</label>
            <select value={selectedPaketId || ""} onChange={(e) => setSelectedPaketId(Number(e.target.value))} className="w-full border p-2.5 rounded bg-white mt-1">
              {paketList.map((p) => (<option key={p.id} value={p.id}>{p.judul_tes} — [{p.sasaran_peserta}]</option>))}
            </select>
          </div>
          <div><label className="font-bold">Status Peserta</label>
            <select value={kategoriPeserta} onChange={(e) => setKategoriPeserta(e.target.value)} className="w-full border p-2.5 rounded bg-white mt-1">
              <option>Calon Santri Baru (PSB)</option><option>Santri Aktif Pondok</option><option>Calon Guru / Ustadz</option><option>Calon Pegawai / Staf</option>
            </select>
          </div>
          <input value={identitasId} onChange={(e) => setIdentitasId(e.target.value)} placeholder="Nomor Pendaftaran / NIS / NIK" className="w-full border p-2.5 rounded bg-white" />
          <input value={namaPeserta} onChange={(e) => setNamaPeserta(e.target.value)} placeholder="Nama Lengkap Peserta" className="w-full border p-2.5 rounded bg-white" />
          <input value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="PIN Akses Asesmen (Dari Panitia)" className="w-full border p-2.5 rounded bg-white font-mono" />
          <button onClick={mulaiPsikotes} className="w-full py-2.5 bg-emerald-900 text-white font-bold rounded-lg">Mulai Asesmen Sekarang</button>
        </div>
      )}

      {mode === "tes" && soalTes[idxSoal] && (
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex justify-between text-xs font-bold bg-emerald-50 p-3 rounded border border-emerald-200">
            <span>Pernyataan No. {idxSoal + 1} dari {soalTes.length}</span>
            <span className="text-orange-700">Jawablah secara jujur sesuai kondisi diri Anda</span>
          </div>
          <p className="text-base font-medium p-4 bg-stone-50 rounded-lg border leading-relaxed">{soalTes[idxSoal].pernyataan}</p>
          {soalTes[idxSoal].tipe_item === "PG" ? (
            <div className="space-y-2">{[soalTes[idxSoal].opsi_a, soalTes[idxSoal].opsi_b, soalTes[idxSoal].opsi_c, soalTes[idxSoal].opsi_d].filter(Boolean).map((op, i) => {
              const h = op.charAt(0).toUpperCase();
              return <button key={i} onClick={() => setJawaban({ ...jawaban, [soalTes[idxSoal].id]: h })} className={`w-full text-left p-3 rounded border text-sm ${jawaban[soalTes[idxSoal].id] === h ? "bg-emerald-800 text-white font-bold" : "hover:bg-stone-50"}`}>{op}</button>;
            })}</div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-bold">
              {[{ v: 4, l: "Sangat Sesuai" }, { v: 3, l: "Sesuai" }, { v: 2, l: "Kurang Sesuai" }, { v: 1, l: "Tidak Sesuai" }].map((opt) => (
                <button key={opt.v} onClick={() => setJawaban({ ...jawaban, [soalTes[idxSoal].id]: opt.v })} className={`p-3 rounded-lg border text-center ${jawaban[soalTes[idxSoal].id] === opt.v ? "bg-emerald-800 text-white border-emerald-950" : "bg-white hover:bg-stone-50"}`}>{opt.l}</button>
              ))}
            </div>
          )}
          <div className="flex justify-between pt-4 border-t text-xs font-bold">
            <button disabled={idxSoal === 0} onClick={() => setIdxSoal(idxSoal - 1)} className="px-4 py-2 bg-stone-200 rounded disabled:opacity-40">← Sebelumnya</button>
            {idxSoal < soalTes.length - 1 ? <button onClick={() => setIdxSoal(idxSoal + 1)} className="px-4 py-2 bg-emerald-800 text-white rounded">Selanjutnya →</button> : <button onClick={hitungHasilPsikotes} className="px-5 py-2 bg-orange-600 text-white rounded">Selesai & Kirim Profil</button>}
          </div>
        </div>
      )}

      {mode === "selesai" && hasilBaru && (
        <div className="max-w-md mx-auto text-center p-6 bg-stone-50 rounded-xl border space-y-3">
          <h3 className="text-lg font-bold text-emerald-950">Asesmen Selesai • Terima Kasih, {hasilBaru.nama_peserta}</h3>
          {hasilBaru.tampil ? (
            <div className="p-4 bg-white rounded border text-xs space-y-1 text-left">
              <p className="font-bold text-emerald-900 mb-2">Ringkasan Profil Anda:</p>
              {Object.entries(hasilBaru.skor_dimensi).map(([k, v]: any) => (<p key={k}>• <b>{k}:</b> {v}%</p>))}
            </div>
          ) : (<p className="text-xs text-stone-600">Hasil analisis psikometri Anda telah direkam dan bersifat rahasia untuk tim pengasuh/seleksi pondok.</p>)}
          <button onClick={() => setMode("peserta")} className="px-5 py-2 bg-emerald-900 text-white text-xs font-bold rounded">Selesai</button>
        </div>
      )}
      {mode === "admin" && !adminUnlocked && (
        <div className="max-w-xs mx-auto p-4 border rounded-xl bg-stone-50 space-y-3 text-xs">
          <p className="font-bold">Masukkan Sandi Operator Admin:</p>
          <input type="password" value={adminPass} onChange={(e) => setAdminPass(e.target.value)} placeholder="Sandi Admin" className="w-full border p-2 rounded bg-white" />
          <button onClick={async () => {
            const { data } = await supabase.from("pengaturan_pusat").select("admin_pass").eq("id", 1).single();
            if (adminPass === (data?.admin_pass || "rubath2026")) setAdminUnlocked(true); else alert("Sandi salah!");
          }} className="w-full py-2 bg-emerald-900 text-white font-bold rounded">Buka Pengelola Psikotes</button>
        </div>
      )}

      {mode === "admin" && adminUnlocked && (
        <div className="space-y-5 text-xs">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 border rounded-xl bg-stone-50 space-y-2.5">
              <h3 className="font-bold text-sm text-emerald-950">1. Buat Jenis Tes Psikologi Baru (Tanpa Koding)</h3>
              <input value={newPaket.judul_tes} onChange={(e) => setNewPaket({ ...newPaket, judul_tes: e.target.value })} placeholder="Judul Tes (misal: Tes Kepribadian Calon Guru 2026)" className="w-full border p-2 rounded bg-white" />
              <select value={newPaket.metode_teori} onChange={(e) => setNewPaket({ ...newPaket, metode_teori: e.target.value })} className="w-full border p-2 rounded bg-white font-bold">
                {Object.entries(TEORI_STANDAR).map(([k, v]) => (<option key={k} value={k}>{v.nama}</option>))}
              </select>
              <p className="text-[11px] text-emerald-900 bg-emerald-50 p-2 rounded border">{TEORI_STANDAR[newPaket.metode_teori]?.ket}</p>
              <div className="grid grid-cols-2 gap-2">
                <select value={newPaket.sasaran_peserta} onChange={(e) => setNewPaket({ ...newPaket, sasaran_peserta: e.target.value })} className="border p-2 rounded bg-white"><option>Calon Santri Baru (PSB)</option><option>Santri Aktif</option><option>Calon Guru / Pegawai</option><option>Semua Kalangan</option></select>
                <input value={newPaket.pin_akses} onChange={(e) => setNewPaket({ ...newPaket, pin_akses: e.target.value })} placeholder="PIN Akses Tes" className="border p-2 rounded bg-white font-mono" />
              </div>
              <label className="flex items-center gap-2"><input type="checkbox" checked={newPaket.tampil_hasil_peserta} onChange={(e) => setNewPaket({ ...newPaket, tampil_hasil_peserta: e.target.checked })} /> Tampilkan hasil profil langsung ke peserta (centang jika minat bakat)</label>
              <button onClick={async () => { if (!newPaket.judul_tes) return; await supabase.from("paket_psikotes").insert([newPaket]); setNewPaket({ ...newPaket, judul_tes: "" }); loadPsiko(); alert("Paket tes berhasil dibuat!"); }} className="w-full py-2 bg-emerald-800 text-white font-bold rounded">+ Simpan Paket Tes Baru</button>
            </div>

            <div className="p-4 border rounded-xl bg-orange-50/60 space-y-2.5">
              <h3 className="font-bold text-sm text-orange-950">2. SOP Prompt AI & Upload Soal Word (.docx)</h3>
              <p className="font-semibold">Salin Prompt SOP otomatis untuk Tim Psikologi AI sesuai metode terpilih:</p>
              <textarea readOnly rows={4} value={TEORI_STANDAR[newPaket.metode_teori]?.prompt} className="w-full border p-2 rounded bg-white text-[11px] font-mono" />
              <button onClick={() => { navigator.clipboard.writeText(TEORI_STANDAR[newPaket.metode_teori]?.prompt || ""); alert("Prompt SOP berhasil disalin!"); }} className="px-3 py-1 bg-stone-800 text-white rounded font-bold">Copy Prompt SOP untuk AI</button>
              <div className="pt-2 border-t space-y-1.5">
                <label className="block font-bold">Pilih Paket Tujuan Upload:</label>
                <select value={uploadPaketId} onChange={(e) => setUploadPaketId(Number(e.target.value))} className="w-full border p-2 rounded bg-white">{paketList.map((p) => (<option key={p.id} value={p.id}>{p.judul_tes}</option>))}</select>
                <input type="file" accept=".docx" onChange={handleUploadWordPsiko} />
              </div>
            </div>
          </div>

          <div className="border rounded-xl p-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-sm text-emerald-950">3. Laporan Profil Psikotes Peserta ({hasilList.length} Data)</h3>
              <button onClick={() => {
                const ws = XLSX.utils.json_to_sheet(hasilList.map((h, i) => ({ No: i + 1, ID: h.identitas_id, Nama: h.nama_peserta, Kategori: h.kategori_peserta, Tes: h.judul_tes, Teori: h.metode_teori, Profil_Skor: h.ringkasan_profil })));
                const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Hasil_Psikotes"); XLSX.writeFile(wb, "Laporan_Psikotes_Rubath_Al_Hikmah.xlsx");
              }} className="px-3 py-1.5 bg-emerald-800 text-white font-bold rounded">Download Laporan Excel</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead><tr className="bg-stone-100 border-b"><th className="p-2">ID/No</th><th className="p-2">Nama</th><th className="p-2">Status</th><th className="p-2">Nama Tes</th><th className="p-2">Hasil Pemetaan Dimensi</th></tr></thead>
                <tbody>{hasilList.map((h) => (<tr key={h.id} className="border-b"><td className="p-2 font-mono">{h.identitas_id}</td><td className="p-2 font-bold">{h.nama_peserta}</td><td className="p-2">{h.kategori_peserta}</td><td className="p-2">{h.judul_tes}</td><td className="p-2 font-semibold text-emerald-900">{h.ringkasan_profil}</td></tr>))}</tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
