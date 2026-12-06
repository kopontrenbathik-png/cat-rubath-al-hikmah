"use client";
import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { supabase } from "@/lib/supabase";

const KAMUS_ASPEK: Record<string, { label: string; tinggi: string; sedang: string; rendah: string }> = {
  "conscientiousness": { label: "Kedisiplinan & Tanggung Jawab", tinggi: "Sangat tekun, rapi, patuh aturan, dan dapat diandalkan.", sedang: "Cukup disiplin dan bertanggung jawab dalam tugas rutin.", rendah: "Kurang teratur dan butuh pengawasan ketat dalam kedisiplinan." },
  "openness": { label: "Keterbukaan Belajar & Wawasan", tinggi: "Kreatif, mudah beradaptasi, dan cepat menyerap ilmu baru.", sedang: "Cukup terbuka terhadap metode baru dengan pendampingan.", rendah: "Cenderung kaku dan sulit beradaptasi dengan perubahan." },
  "emotional stability": { label: "Kestabilan Emosi & Kesabaran", tinggi: "Sangat tenang, sabar menghadapi tekanan, dan dewasa secara emosi.", sedang: "Cukup stabil dalam kondisi normal, perlu penguatan saat tekanan tinggi.", rendah: "Mudah cemas, sensitif, atau terpancing emosi saat tertekan." },
  "extraversion": { label: "Komunikasi & Pergaulan Sosial", tinggi: "Aktif, percaya diri tampil di depan umum, dan mudah bergaul.", sedang: "Komunikasi sosial seimbang (tidak terlalu pendiam maupun dominan).", rendah: "Cenderung pendiam/tertutup, lebih nyaman bekerja di balik layar." },
  "agreeableness": { label: "Kerja Sama, Adab & Empati", tinggi: "Sangat ramah, mudah bekerja sama dalam tim, dan berempati tinggi.", sedang: "Cukup kooperatif namun tetap memiliki ketegasan prinsip.", rendah: "Cenderung individualis dan berpotensi sulit berkompromi." },
  "realistic": { label: "Bakat Praktik & Keterampilan", tinggi: "Unggul dalam kerja teknis, praktik lapangan, dan keterampilan fisik.", sedang: "Cukup mampu menjalankan tugas praktis.", rendah: "Kurang menyukai pekerjaan teknis/fisik." },
  "investigative": { label: "Bakat Analisis, Sains & Kitab", tinggi: "Kuat dalam logika, analisis mendalam, riset, dan kajian kitab.", sedang: "Kemampuan analisis cukup baik.", rendah: "Kurang tertarik pada kajian analitis mendalam." },
  "artistic": { label: "Bakat Bahasa, Seni & Sastra", tinggi: "Berbakat dalam bahasa, retorika, kaligrafi, dan kreativitas.", sedang: "Apresiasi seni dan bahasa cukup baik.", rendah: "Cenderung berpikir praktis/kaku." },
  "social": { label: "Bakat Mengajar, Dakwah & Mengasuh", tinggi: "Sangat cocok menjadi pendidik, pembina asrama, dan dai.", sedang: "Cukup mampu membimbing dengan arahan.", rendah: "Kurang nyaman menangani pembinaan banyak orang." },
  "enterprising": { label: "Bakat Kepemimpinan & Organisasi", tinggi: "Berjiwa pemimpin, berani mengambil keputusan, dan penggerak.", sedang: "Mampu memimpin dalam lingkup terbatas.", rendah: "Lebih nyaman menjadi pelaksana daripada pemimpin." },
  "conventional": { label: "Bakat Administrasi & Ketelitian", tinggi: "Sangat teliti, rapi dalam pembukuan, arsip, dan tata tertib.", sedang: "Cukup rapi dalam administrasi dasar.", rendah: "Kurang menyukai pekerjaan administratif yang detail." }
};

const buatInterpretasiOtomatis = (skorDimensi: Record<string, number>, metode: string) => {
  const entries = Object.entries(skorDimensi).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return { narasi: "-", rekomendasi: "Perlu Evaluasi Manual" };
  const rataRata = Math.round(entries.reduce((acc, [, v]) => acc + v, 0) / entries.length);
  const uraian = entries.map(([k, v]) => {
    const key = Object.keys(KAMUS_ASPEK).find((x) => k.toLowerCase().includes(x));
    const info = key ? KAMUS_ASPEK[key] : { label: k, tinggi: "Aspek ini menonjol sangat kuat.", sedang: "Aspek ini berada pada tingkat cukup baik.", rendah: "Aspek ini masih perlu pembinaan." };
    const status = v >= 70 ? `Tinggi (${info.tinggi})` : v >= 55 ? `Cukup (${info.sedang})` : `Rendah (${info.rendah})`;
    return `• ${info.label} [${v}%]: ${status}`;
  });
  let rekomendasi = "";
  const terendah = entries[entries.length - 1];
  if (metode === "HOLLAND-RIASEC") {
    rekomendasi = `POTENSI UTAMA: ${entries.slice(0, 2).map(([k, v]) => `${k} (${v}%)`).join(" & ")}. Cocok diarahkan ke bidang tersebut.`;
  } else if (rataRata >= 70 && terendah[1] >= 55) {
    rekomendasi = `SANGAT DIREKOMENDASIKAN (Rata-rata ${rataRata}%). Profil kepribadian kuat, stabil, dan siap menjalankan amanah di pesantren.`;
  } else if (rataRata >= 55 && terendah[1] >= 45) {
    rekomendasi = `LAYAK DIPERTIMBANGKAN (Rata-rata ${rataRata}%). Profil cukup baik; gali lebih dalam pada aspek "${terendah[0]}" (${terendah[1]}%) saat wawancara.`;
  } else {
    rekomendasi = `PERLU PENDAMPINGAN / WAWANCARA KHUSUS (Rata-rata ${rataRata}%). Ditemukan skor rendah pada "${terendah[0]}" (${terendah[1]}%).`;
  }
  return { narasi: uraian.join("\n"), rekomendasi };
};
const MASTER_PROMPT_SOP = `Bertindaklah sebagai Psikolog Pendidikan & Psikometri Senior Profesional yang berpengalaman menangani asesmen seleksi SDM dan pendidikan pada instansi besar.

TUGAS UTAMA:
Buatkan instrumen asesmen psikologi lengkap dan langsung hasilkan dalam bentuk file dokumen Microsoft Word (.docx) yang siap diunduh.

INPUT KEBUTUHAN ADMIN:
- Tujuan & Sasaran Seleksi: [ISI DI SINI, contoh: Rekrutmen Ustadz/Ustadzah & Wali Asrama / Seleksi Santri Baru]
- Jumlah Total Butir Pernyataan: [ISI DI SINI, contoh: 25 butir]

LANGKAH KERJA OTOMATIS:
1. Analisis Sasaran Seleksi di atas, lalu tentukan sendiri kombinasi teori psikometri paling akurat dan teruji secara akademik (pilih dan gabungkan sesuai kebutuhan dari: Big Five / HEXACO Personality untuk kepribadian & kejujuran moral, Holland RIASEC untuk bakat mengajar/belajar, DASS-21 untuk kestabilan emosi, Grit Scale untuk daya juang, serta skala Integritas & Etika Profesional).
2. Jelaskan singkat di awal dokumen mengenai metode yang Anda pilih.
3. Susun pernyataan dalam Bahasa Indonesia santun, kontekstual dengan pesantren, menggunakan item Favorable dan Unfavorable.

ATURAN FORMAT TEKS DI FILE WORD (.docx) — WAJIB PERSIS AGAR TERBACA SISTEM CAT:
- Sebelum setiap kelompok aspek, tulis header persis:
  [SKALA-4] [ASPEK: Nama Aspek]
  (Contoh nama aspek: Conscientiousness, Emotional Stability, Agreeableness, Openness, Extraversion, Social, Investigative, Artistic, Realistic, Enterprising, Conventional).
- Beri nomor urut 1., 2., 3., dst. pada setiap pernyataan (gunakan teks biasa, BUKAN tabel).
- Tepat di bawah setiap pernyataan, wajib tulis:
  Kunci : +   (jika pernyataan positif / Favorable)
  Kunci : -   (jika pernyataan membalik / Unfavorable)
- Pisahkan setiap butir dengan satu baris kosong.`;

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
  const [detailHasilModal, setDetailHasilModal] = useState<any>(null);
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
    if (!s || s.length === 0) return alert("Butir pernyataan belum diunggah.");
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
        skorAspek[asp].total += s.kunci_arah.trim() === "-" ? (5 - val) : val;
        skorAspek[asp].maks += 4;
      }
    });
    const persenDimensi: Record<string, number> = {};
    Object.keys(skorAspek).forEach((k) => {
      persenDimensi[k] = skorAspek[k].maks > 0 ? Math.round((skorAspek[k].total / skorAspek[k].maks) * 100) : 0;
    });
    const { rekomendasi } = buatInterpretasiOtomatis(persenDimensi, pkt.metode_teori);
    const ringkasan = Object.entries(persenDimensi).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}%`).join(" | ") + ` => [${rekomendasi}]`;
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
          <select value={selectedPaketId || ""} onChange={(e) => setSelectedPaketId(Number(e.target.value))} className="w-full border p-2.5 rounded bg-white">
            {paketList.map((p) => (<option key={p.id} value={p.id}>{p.judul_tes} — [{p.sasaran_peserta}]</option>))}
          </select>
          <select value={kategoriPeserta} onChange={(e) => setKategoriPeserta(e.target.value)} className="w-full border p-2.5 rounded bg-white">
            <option>Calon Santri Baru (PSB)</option><option>Santri Aktif Pondok</option><option>Calon Guru / Ustadz</option><option>Calon Pegawai / Staf</option>
          </select>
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
          <p className="text-xs text-stone-600">Hasil analisis psikometri Anda telah direkam dan diserahkan kepada tim pengasuh/seleksi pondok.</p>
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
              <h3 className="font-bold text-sm text-emerald-950">1. Buat Paket Asesmen Baru</h3>
              <input value={newPaket.judul_tes} onChange={(e) => setNewPaket({ ...newPaket, judul_tes: e.target.value })} placeholder="Judul Tes (misal: Seleksi Kepribadian Calon Ustadz)" className="w-full border p-2 rounded bg-white" />
              <select value={newPaket.metode_teori} onChange={(e) => setNewPaket({ ...newPaket, metode_teori: e.target.value })} className="w-full border p-2 rounded bg-white font-bold">
                <option value="BIG-FIVE">Big Five / HEXACO (Kepribadian & Integritas)</option>
                <option value="HOLLAND-RIASEC">Holland RIASEC (Pemetaan Minat & Bakat)</option>
                <option value="DASS-21">DASS-21 (Ketahanan Mental & Stres)</option>
                <option value="GRIT-RESILIENCE">Grit & Resilience (Daya Juang Santri)</option>
                <option value="TPA-LOGIKA">TPA & Penalaran Logis (Kognitif)</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={newPaket.sasaran_peserta} onChange={(e) => setNewPaket({ ...newPaket, sasaran_peserta: e.target.value })} className="border p-2 rounded bg-white"><option>Calon Santri Baru (PSB)</option><option>Santri Aktif</option><option>Calon Guru / Pegawai</option><option>Semua Kalangan</option></select>
                <input value={newPaket.pin_akses} onChange={(e) => setNewPaket({ ...newPaket, pin_akses: e.target.value })} placeholder="PIN Akses Tes" className="border p-2 rounded bg-white font-mono" />
              </div>
              <button onClick={async () => { if (!newPaket.judul_tes) return; await supabase.from("paket_psikotes").insert([newPaket]); setNewPaket({ ...newPaket, judul_tes: "" }); loadPsiko(); alert("Paket tes berhasil dibuat!"); }} className="w-full py-2 bg-emerald-800 text-white font-bold rounded">+ Simpan Paket Tes Baru</button>
            </div>

            <div className="p-4 border rounded-xl bg-orange-50/70 space-y-2">
              <h3 className="font-bold text-sm text-orange-950">2. Master Prompt SOP AI (Otomatis Buat File Word) & Upload</h3>
              <textarea readOnly rows={4} value={MASTER_PROMPT_SOP} className="w-full border p-2 rounded bg-white text-[11px] font-mono" />
              <button onClick={() => { navigator.clipboard.writeText(MASTER_PROMPT_SOP); alert("Master Prompt SOP berhasil disalin! Tinggal tempel ke AI dan isi bagian [ISI DI SINI]."); }} className="px-3 py-1.5 bg-stone-900 text-white rounded font-bold">Copy Master Prompt SOP Lengkap</button>
              <div className="pt-2 border-t space-y-1.5">
                <select value={uploadPaketId} onChange={(e) => setUploadPaketId(Number(e.target.value))} className="w-full border p-2 rounded bg-white">{paketList.map((p) => (<option key={p.id} value={p.id}>{p.judul_tes}</option>))}</select>
                <input type="file" accept=".docx" onChange={handleUploadWordPsiko} />
              </div>
            </div>
          </div>

          <div className="border rounded-xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm text-emerald-950">3. Hasil Analisis & Rekomendasi Kelayakan ({hasilList.length} Peserta)</h3>
              <button onClick={() => {
                const ws = XLSX.utils.json_to_sheet(hasilList.map((h, i) => {
                  const { narasi, rekomendasi } = buatInterpretasiOtomatis(h.skor_dimensi || {}, h.metode_teori);
                  return { No: i + 1, ID: h.identitas_id, Nama: h.nama_peserta, Status: h.kategori_peserta, Tes: h.judul_tes, Rekomendasi_Kelayakan: rekomendasi, Penjabaran_Karakter: narasi };
                }));
                const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Hasil_Psikotes"); XLSX.writeFile(wb, "Analisis_Psikotes_Rubath_Al_Hikmah.xlsx");
              }} className="px-3 py-1.5 bg-emerald-800 text-white font-bold rounded">Download Analisis Excel</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead><tr className="bg-stone-100 border-b"><th className="p-2">Nama</th><th className="p-2">Status</th><th className="p-2">Kesimpulan & Rekomendasi Otomatis</th><th className="p-2">Detail</th></tr></thead>
                <tbody>{hasilList.map((h) => {
                  const { rekomendasi } = buatInterpretasiOtomatis(h.skor_dimensi || {}, h.metode_teori);
                  return (
                    <tr key={h.id} className="border-b">
                      <td className="p-2 font-bold">{h.nama_peserta}<br/><span className="font-normal text-stone-500">{h.identitas_id}</span></td>
                      <td className="p-2">{h.kategori_peserta}</td>
                      <td className="p-2 font-semibold text-emerald-950">{rekomendasi}</td>
                      <td className="p-2"><button onClick={() => setDetailHasilModal(h)} className="px-2.5 py-1 bg-orange-600 text-white rounded font-bold">Baca Penjabaran</button></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            {detailHasilModal && (
              <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl space-y-2">
                <div className="flex justify-between items-center border-b border-emerald-200 pb-2">
                  <h4 className="font-bold text-sm text-emerald-950">Penjabaran Karakter Mendetail: {detailHasilModal.nama_peserta}</h4>
                  <button onClick={() => setDetailHasilModal(null)} className="text-red-600 font-bold">Tutup [X]</button>
                </div>
                <p className="font-bold text-orange-800">{buatInterpretasiOtomatis(detailHasilModal.skor_dimensi || {}, detailHasilModal.metode_teori).rekomendasi}</p>
                <div className="whitespace-pre-line bg-white p-3 rounded border leading-relaxed">
                  {buatInterpretasiOtomatis(detailHasilModal.skor_dimensi || {}, detailHasilModal.metode_teori).narasi}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
