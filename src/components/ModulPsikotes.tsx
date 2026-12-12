"use client";
import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { supabase } from "@/lib/supabase";

const TUJUAN_OPTIONS: Record<string, { label: string; metodeRekomendasi: string; kegunaan: string; alasan: string }> = {
  "REKRUTMEN_GURU": {
    label: "1. Seleksi Rekrutmen Calon Guru / Ustadz",
    metodeRekomendasi: "BIG-FIVE",
    kegunaan: "Menilai integritas moral, kedisiplinan mengajar, kesabaran menghadapi santri, dan adab kerja sama tim.",
    alasan: "Metode Big Five / HEXACO teruji mengukur kepribadian utuh dan tanggung jawab pendidik."
  },
  "REKRUTMEN_STAF": {
    label: "2. Seleksi Rekrutmen Pegawai / Staf Administrasi",
    metodeRekomendasi: "TPA-LOGIKA",
    kegunaan: "Mengukur ketelitian pembukuan, logika hitungan/data, dan kecepatan kerja teknis di bawah batas waktu.",
    alasan: "Metode TPA & Penalaran Logis mengukur kecermatan dan efisiensi kerja administratif."
  },
  "PENEMPATAN_PSB": {
    label: "3. Penempatan Kelas & Minat Bakat Santri Baru (PSB)",
    metodeRekomendasi: "HOLLAND-RIASEC",
    kegunaan: "Memetakan potensi santri baru untuk direkomendasikan masuk ke Kelas Akselerasi, Kelas Tahfidz, atau Kelas Kitab.",
    alasan: "Metode Holland RIASEC memetakan kecenderungan belajar alami agar penempatan kelas tepat sasaran."
  },
  "MENTAL_ASRAMA": {
    label: "4. Screening Kesiapan Mental & Adaptasi Asrama",
    metodeRekomendasi: "DASS-21",
    kegunaan: "Deteksi dini tingkat stres, kecemasan, atau homesick santri baru agar wali kamar dapat memberi pendampingan.",
    alasan: "Skala DASS-21 valid untuk mengukur kestabilan emosi dan kesiapan adaptasi lingkungan asrama."
  },
  "PROGRAM_KHUSUS": {
    label: "5. Seleksi Program Khusus (Tahfidz / Kitab / Pengurus)",
    metodeRekomendasi: "GRIT-RESILIENCE",
    kegunaan: "Mengukur ketekunan jangka panjang dan daya tahan menghadapi kesulitan (adversity) calon santri tahfidz/pengurus.",
    alasan: "Grit & Resilience Scale mengukur konsistensi minat dan daya juang jangka panjang."
  }
};
const KAMUS_ASPEK: Record<string, { label: string; tinggi: string; sedang: string; rendah: string }> = {
  "conscientiousness": { label: "Kedisiplinan & Tanggung Jawab", tinggi: "Sangat tekun, rapi, patuh tata tertib, dan dapat diandalkan.", sedang: "Cukup disiplin dan bertanggung jawab dalam tugas rutin.", rendah: "Kurang teratur dan memerlukan pengawasan ketat." },
  "openness": { label: "Keterbukaan Belajar & Wawasan", tinggi: "Cepat menyerap ilmu baru, kreatif, dan adaptif.", sedang: "Cukup terbuka terhadap pembaruan dengan pendampingan.", rendah: "Cenderung kaku dan membutuhkan waktu lama beradaptasi." },
  "emotional stability": { label: "Kestabilan Emosi & Kesabaran", tinggi: "Sangat tenang, sabar menghadapi tekanan, dan dewasa.", sedang: "Cukup stabil dalam situasi normal, perlu penguatan saat tekanan tinggi.", rendah: "Mudah cemas, sensitif, atau terpancing emosi saat tertekan." },
  "extraversion": { label: "Komunikasi & Interaksi Sosial", tinggi: "Aktif, percaya diri tampil di depan umum, dan mudah bergaul.", sedang: "Komunikasi sosial seimbang (tidak terlalu pendiam/dominan).", rendah: "Cenderung pendiam/tertutup, nyaman bekerja mandiri." },
  "agreeableness": { label: "Kerja Sama, Adab & Empati", tinggi: "Sangat santun, kooperatif dalam tim, dan berempati tinggi.", sedang: "Cukup kooperatif namun tetap memiliki ketegasan prinsip.", rendah: "Cenderung individualis dan sulit berkompromi." },
  "realistic": { label: "Bakat Praktik & Keterampilan", tinggi: "Unggul dalam kerja teknis dan keterampilan lapangan.", sedang: "Cukup mampu menjalankan tugas praktis.", rendah: "Kurang menyukai pekerjaan teknis/lapangan." },
  "investigative": { label: "Bakat Analisis, Logika & Kajian Kitab", tinggi: "Kuat dalam daya nalar, analisis gramatika/sains, dan kajian.", sedang: "Kemampuan analisis cukup baik.", rendah: "Kurang tertarik pada kajian analitis mendalam." },
  "artistic": { label: "Bakat Bahasa, Sastra & Retorika", tinggi: "Berbakat dalam penguasaan bahasa, sastra, dan pidato.", sedang: "Apresiasi bahasa dan seni cukup baik.", rendah: "Cenderung berpikir praktis." },
  "social": { label: "Bakat Mengajar, Dakwah & Mengasuh", tinggi: "Sangat berbakat membimbing dan mendampingi santri.", sedang: "Cukup mampu membimbing dengan arahan.", rendah: "Kurang nyaman menangani pembinaan banyak orang." },
  "enterprising": { label: "Bakat Kepemimpinan & Organisasi", tinggi: "Berjiwa pemimpin dan berani mengambil keputusan.", sedang: "Mampu memimpin dalam lingkup terbatas.", rendah: "Lebih nyaman menjadi pelaksana." },
  "conventional": { label: "Bakat Administrasi & Ketelitian", tinggi: "Sangat teliti, rapi dalam pencatatan dan tata tertib.", sedang: "Cukup rapi dalam administrasi dasar.", rendah: "Kurang menyukai tugas administratif detail." }
};

const analisisHasilLengkap = (skorDimensi: Record<string, number>, metode: string, tujuan: string) => {
  const entries = Object.entries(skorDimensi).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return { detailList: [], narasiGabungan: "-", rekomendasi: "Perlu Evaluasi Manual" };
  const rataRata = Math.round(entries.reduce((acc, [, v]) => acc + v, 0) / entries.length);
  const detailList = entries.map(([k, v]) => {
    const key = Object.keys(KAMUS_ASPEK).find((x) => k.toLowerCase().includes(x));
    const info = key ? KAMUS_ASPEK[key] : { label: k, tinggi: "Aspek menonjol sangat kuat.", sedang: "Aspek berada pada tingkat cukup baik.", rendah: "Aspek masih memerlukan pembinaan." };
    const tingkat = v >= 70 ? "Tinggi" : v >= 55 ? "Cukup" : "Rendah";
    const arti = v >= 70 ? info.tinggi : v >= 55 ? info.sedang : info.rendah;
    return { akademik: k, artiIndonesia: info.label, skor: v, tingkat, penjelasan: arti };
  });
  const narasiGabungan = detailList.map((d) => `• ${d.akademik} (${d.artiIndonesia}) [${d.skor}% - ${d.tingkat}]: ${d.penjelasan}`).join("\n");
  let rekomendasi = "";
  const skorInv = skorDimensi["Investigative"] || skorDimensi["Penalaran Logis"] || rataRata;
  const skorCons = skorDimensi["Conscientiousness"] || skorDimensi["Ketekunan & Daya Juang"] || rataRata;
  const terendah = entries[entries.length - 1];
  if (tujuan === "PENEMPATAN_PSB" || metode === "HOLLAND-RIASEC") {
    if (rataRata >= 75 && skorInv >= 75) rekomendasi = `REKOMENDASI UTAMA: KELAS AKSELERASI (Rata-rata ${rataRata}%, Daya Nalar ${skorInv}%). Alternatif: Kelas Kitab / Kelas Tahfidz.`;
    else if (skorCons >= 70 && (skorDimensi["Artistic"] || 0) >= 65) rekomendasi = `REKOMENDASI UTAMA: KELAS TAHFIDZ (Ketekunan ${skorCons}%). Alternatif: Kelas Kitab.`;
    else rekomendasi = `REKOMENDASI UTAMA: KELAS KITAB (Rata-rata ${rataRata}%). Alternatif: Kelas Tahfidz.`;
  } else if (rataRata >= 70 && terendah[1] >= 55) rekomendasi = `SANGAT DIREKOMENDASIKAN / LAYAK DITERIMA (Rata-rata ${rataRata}%). Profil kepribadian kuat dan sesuai standar pesantren.`;
  else if (rataRata >= 55 && terendah[1] >= 45) rekomendasi = `LAYAK DIPERTIMBANGKAN DENGAN WAWANCARA PENDALAMAN (Rata-rata ${rataRata}%). Gali aspek "${terendah[0]}" (${terendah[1]}%).`;
  else rekomendasi = `TIDAK DIREKOMENDASIKAN / PERLU PEMBINAAN KHUSUS (Rata-rata ${rataRata}%). Skor rendah pada "${terendah[0]}" (${terendah[1]}%).`;
  return { detailList, narasiGabungan, rekomendasi };
};

const buatMasterPrompt = (tujuanLabel: string, metode: string, kodePaket: string) => `Bertindaklah sebagai Psikolog Pendidikan & Psikometri Senior Profesional.
Buatkan instrumen asesmen psikologi lengkap untuk "${tujuanLabel}" menggunakan metode "${metode}" (${kodePaket}), lalu hasilkan langsung dalam bentuk file dokumen Microsoft Word (.docx) siap unduh.
Jumlah Total Butir: [ISI JUMLAH SOAL, contoh: 25 butir]
ATURAN FORMAT TEKS DI FILE WORD (.docx) — WAJIB PERSIS AGAR TERBACA SISTEM CAT:
- Header tiap kelompok: ${metode === "TPA-LOGIKA" ? "[PG] [ASPEK: Penalaran Logis]" : "[SKALA-4] [ASPEK: Nama Aspek]"}
- Beri nomor urut 1., 2., 3., dst. (teks biasa, BUKAN tabel).
- ${metode === "TPA-LOGIKA" ? 'Sertakan opsi A., B., C., D. dan baris "Kunci : B".' : 'Di bawah tiap pernyataan tulis "Kunci : +" (positif) atau "Kunci : -" (pembalik).'}
- Pisahkan setiap butir dengan satu baris kosong.`;
export default function ModulPsikotes({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"peserta" | "tes" | "selesai" | "admin">("peserta");
  const [paketList, setPaketList] = useState<any[]>([]);
  const [bankList, setBankList] = useState<any[]>([]);
  const [hasilList, setHasilList] = useState<any[]>([]);
  const [selectedPaketId, setSelectedPaketId] = useState<number | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [identitasId, setIdentitasId] = useState("");
  const [namaPeserta, setNamaPeserta] = useState("");
  const [jenisKelamin, setJenisKelamin] = useState("Laki-laki (Putra)");
  const [kategoriPeserta, setKategoriPeserta] = useState("Calon Santri Baru (PSB)");
  const [soalTes, setSoalTes] = useState<any[]>([]);
  const [idxSoal, setIdxSoal] = useState(0);
  const [jawaban, setJawaban] = useState<Record<number, string | number>>({});
  const [detikBerjalan, setDetikBerjalan] = useState(0);
  const [batasDetikTPA, setBatasDetikTPA] = useState<number | null>(null);
  const [hasilBaru, setHasilBaru] = useState<any>(null);
  const [adminPass, setAdminPass] = useState("");
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [laporanModal, setLaporanModal] = useState<any>(null);
  const [newPaket, setNewPaket] = useState({
    judul_tes: "", tujuan_asesmen: "REKRUTMEN_GURU", metode_teori: "BIG-FIVE",
    bank_id: 0, sasaran_peserta: "Calon Guru / Ustadz", pin_akses: "1234", durasi_menit: 25, tampil_hasil_peserta: false
  });
  const [newBank, setNewBank] = useState({ nama_bank: "", metode_teori: "BIG-FIVE", kode_paket: "Paket A" });
  const [uploadBankId, setUploadBankId] = useState<number>(0);

  const loadPsiko = async () => {
    const { data: b } = await supabase.from("bank_psikotes").select("*").order("id", { ascending: false });
    if (b) { setBankList(b); if (b[0] && !uploadBankId) setUploadBankId(b[0].id); }
    const { data: p } = await supabase.from("paket_psikotes").select("*").order("id", { ascending: false });
    if (p) { setPaketList(p); const aktif = p.find((x) => x.status_aktif === "DIBUKA"); setSelectedPaketId(aktif ? aktif.id : null); }
    const { data: h } = await supabase.from("hasil_psikotes").select("*").order("created_at", { ascending: false });
    if (h) setHasilList(h);
  };

  useEffect(() => { loadPsiko(); }, []);

  useEffect(() => {
    if (mode !== "tes") return;
    const timer = setInterval(() => {
      setDetikBerjalan((prev) => prev + 1);
      if (batasDetikTPA !== null) {
        setBatasDetikTPA((prev) => {
          if (prev !== null && prev <= 1) { clearInterval(timer); hitungHasilPsikotes(true); return 0; }
          return prev !== null ? prev - 1 : null;
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, batasDetikTPA]);

  const formatDurasi = (d: number) => `${Math.floor(d / 60)} menit ${d % 60} detik`;

  const buatPaketStandarOtomatis = async () => {
    if (!confirm("Sistem akan membuatkan 5 Paket Asesmen Standar + 5 Bank Soal Paralel secara otomatis. Lanjutkan?")) return;
    const standar = [
      { tujuan: "REKRUTMEN_GURU", judul: "Asesmen Kepribadian & Integritas Calon Ustadz", metode: "BIG-FIVE", sasaran: "Calon Guru / Ustadz", pin: "20261" },
      { tujuan: "REKRUTMEN_STAF", judul: "Tes Potensi Akademik & Logika Calon Pegawai/Staf", metode: "TPA-LOGIKA", sasaran: "Calon Pegawai / Staf", pin: "20262" },
      { tujuan: "PENEMPATAN_PSB", judul: "Tes Pemetaan Minat Bakat & Kelas Santri Baru (PSB)", metode: "HOLLAND-RIASEC", sasaran: "Calon Santri Baru (PSB)", pin: "20263" },
      { tujuan: "MENTAL_ASRAMA", judul: "Screening Kesiapan Mental & Adaptasi Asrama", metode: "DASS-21", sasaran: "Santri Aktif Pondok", pin: "20264" },
      { tujuan: "PROGRAM_KHUSUS", judul: "Seleksi Daya Juang Kelas Tahfidz & Pengurus", metode: "GRIT-RESILIENCE", sasaran: "Santri Aktif Pondok", pin: "20265" }
    ];
    for (const item of standar) {
      const { data: bData } = await supabase.from("bank_psikotes").insert([{ nama_bank: `Bank ${item.judul}`, metode_teori: item.metode, kode_paket: "Paket A" }]).select().single();
      if (bData) {
        await supabase.from("paket_psikotes").insert([{
          judul_tes: item.judul, tujuan_asesmen: item.tujuan, metode_teori: item.metode,
          bank_id: bData.id, sasaran_peserta: item.sasaran, pin_akses: item.pin, durasi_menit: 25, status_aktif: "DITUTUP"
        }]);
      }
    }
    loadPsiko();
    alert("5 Paket Asesmen Standar beserta Bank Soalnya berhasil dibuat. Silakan upload soal Word lalu klik 'Jadikan Aktif'.");
  };
  const mulaiPsikotes = async () => {
    const pkt = paketList.find((x) => x.id === Number(selectedPaketId));
    if (!pkt) return alert("Belum ada sesi asesmen yang diaktifkan Admin.");
    if (!identitasId || !namaPeserta) return alert("Isi Nomor Identitas dan Nama Lengkap!");
    if (pinInput.trim() !== pkt.pin_akses.trim()) return alert("PIN Akses salah!");
    let query = supabase.from("soal_psikotes").select("*").order("id", { ascending: true });
    query = pkt.bank_id ? query.eq("bank_id", pkt.bank_id) : query.eq("paket_id", pkt.id);
    const { data: s } = await query;
    if (!s || s.length === 0) return alert("Bank soal untuk paket ini belum diunggah admin.");
    setSoalTes(s); setJawaban({}); setIdxSoal(0); setDetikBerjalan(0);
    setBatasDetikTPA(pkt.metode_teori === "TPA-LOGIKA" ? (pkt.durasi_menit || 25) * 60 : null);
    setMode("tes");
  };

  const hitungHasilPsikotes = async (otomatis = false) => {
    if (!otomatis && Object.keys(jawaban).length < soalTes.length) {
      return alert(`Masih ada ${soalTes.length - Object.keys(jawaban).length} pernyataan yang belum dijawab. Mohon lengkapi seluruh butir agar hasil akurat!`);
    }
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
    Object.keys(skorAspek).forEach((k) => { persenDimensi[k] = skorAspek[k].maks > 0 ? Math.round((skorAspek[k].total / skorAspek[k].maks) * 100) : 0; });
    const { rekomendasi } = analisisHasilLengkap(persenDimensi, pkt.metode_teori, pkt.tujuan_asesmen || "");
    const payload = {
      paket_id: pkt.id, judul_tes: pkt.judul_tes, metode_teori: pkt.metode_teori,
      identitas_id: identitasId, nama_peserta: namaPeserta, jenis_kelamin: jenisKelamin,
      kategori_peserta: kategoriPeserta, durasi_detik: detikBerjalan,
      skor_dimensi: persenDimensi, ringkasan_profil: rekomendasi
    };
    await supabase.from("hasil_psikotes").insert([payload]);
    setHasilBaru({ ...payload, tujuan_asesmen: pkt.tujuan_asesmen, created_at: new Date().toISOString() });
    loadPsiko(); setMode("selesai");
  };

  const handleUploadWordBank = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file || !uploadBankId) return alert("Pilih Bank Soal tujuan!");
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
        current = { bank_id: Number(uploadBankId), tipe_item: activeTipe, aspek: activeAspek, pernyataan: text.replace(/^\d+[\.\)]\s*/, ""), opsi_a: "", opsi_b: "", opsi_c: "", opsi_d: "", kunci_arah: "+" };
      } else if (current) {
        if (/^A\s*[\.\)]/i.test(text)) current.opsi_a = text;
        else if (/^B\s*[\.\)]/i.test(text)) current.opsi_b = text;
        else if (/^C\s*[\.\)]/i.test(text)) current.opsi_c = text;
        else if (/^D\s*[\.\)]/i.test(text)) current.opsi_d = text;
        else if (/^KUNCI\s*[:=-]/i.test(text)) current.kunci_arah = text.replace(/^KUNCI\s*[:=-]\s*/i, "").trim();
      }
    });
    if (current) parsed.push(current);
    if (parsed.length === 0) return alert("Format tidak terbaca.");
    const invalid = parsed.filter((x) => x.tipe_item === "PG" ? !/^[A-D]$/i.test(x.kunci_arah.charAt(0)) : !["+", "-"].includes(x.kunci_arah.trim()));
    if (invalid.length > 0) return alert(`DITOLAK: Ada ${invalid.length} soal dengan kunci tidak valid! Pastikan PG memakai A/B/C/D dan Skala memakai + atau -.`);
    parsed.forEach((x) => { if (x.tipe_item === "PG") x.kunci_arah = x.kunci_arah.trim().charAt(0).toUpperCase(); });
    await supabase.from("soal_psikotes").insert(parsed);
    alert(`Berhasil mengunggah ${parsed.length} butir soal!`);
    e.target.value = "";
  };

  const unduhKartuPNG = (item: any) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1000; canvas.height = 680;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 1000, 680);
    ctx.fillStyle = "#064e3b"; ctx.fillRect(0, 0, 1000, 95);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 24px sans-serif";
    ctx.fillText("LEMBAGA ASESMEN PSIKOLOGI - PONPES RUBATH AL HIKMAH", 35, 45);
    ctx.font = "15px sans-serif"; ctx.fillText(`Arsip Bank Data Psikometri • Metode: ${item.metode_teori}`, 35, 75);
    ctx.fillStyle = "#1c1917"; ctx.font = "bold 18px sans-serif";
    ctx.fillText(`Nama: ${item.nama_peserta} (${item.jenis_kelamin || "-"}) | ID: ${item.identitas_id}`, 35, 135);
    ctx.font = "14px sans-serif";
    ctx.fillText(`Status: ${item.kategori_peserta} | Tanggal: ${new Date(item.created_at).toLocaleString("id-ID")} | Durasi: ${formatDurasi(item.durasi_detik || 0)}`, 35, 162);
    const { detailList, rekomendasi } = analisisHasilLengkap(item.skor_dimensi || {}, item.metode_teori, item.tujuan_asesmen || "");
    let y = 210;
    detailList.forEach((d) => {
      ctx.fillStyle = "#065f46"; ctx.font = "bold 15px sans-serif";
      ctx.fillText(`${d.akademik} (${d.artiIndonesia}): ${d.skor}% [${d.tingkat}]`, 35, y);
      ctx.fillStyle = "#44403c"; ctx.font = "13px sans-serif";
      ctx.fillText(d.penjelasan.slice(0, 95), 35, y + 20);
      y += 52;
    });
    ctx.fillStyle = "#fff7ed"; ctx.fillRect(35, 530, 930, 110);
    ctx.fillStyle = "#9a3412"; ctx.font = "bold 15px sans-serif";
    ctx.fillText("KESIMPULAN & REKOMENDASI:", 50, 560);
    ctx.font = "14px sans-serif"; ctx.fillText(rekomendasi.slice(0, 105), 50, 588);
    ctx.fillText(rekomendasi.slice(105, 210), 50, 612);
    const link = document.createElement("a");
    link.download = `Hasil_Psikotes_${item.nama_peserta.replace(/\s+/g, "_")}.png`;
    link.href = canvas.toDataURL("image/png"); link.click();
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
          <h3 className="text-sm font-bold text-emerald-950 border-b pb-2">Registrasi Peserta Asesmen Psikologi</h3>
          <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg">
            <span className="text-[11px] font-bold text-emerald-800 block">ASESMEN YANG SEDANG BERLANGSUNG:</span>
            {paketList.filter((p) => p.status_aktif === "DIBUKA").length > 0 ? (
              <div className="font-extrabold text-sm text-emerald-950 mt-0.5">{paketList.filter((p) => p.status_aktif === "DIBUKA")[0].judul_tes}</div>
            ) : (
              <div className="font-bold text-xs text-red-600 mt-0.5">Belum ada sesi asesmen yang diaktifkan Admin.</div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="font-bold">Status Peserta</label>
              <select value={kategoriPeserta} onChange={(e) => setKategoriPeserta(e.target.value)} className="w-full border p-2.5 rounded bg-white mt-1">
                <option>Calon Santri Baru (PSB)</option><option>Santri Aktif Pondok</option><option>Calon Guru / Ustadz</option><option>Calon Pegawai / Staf</option>
              </select>
            </div>
            <div><label className="font-bold">Jenis Kelamin</label>
              <select value={jenisKelamin} onChange={(e) => setJenisKelamin(e.target.value)} className="w-full border p-2.5 rounded bg-white mt-1">
                <option>Laki-laki (Putra)</option><option>Perempuan (Putri)</option>
              </select>
            </div>
          </div>
          <input value={identitasId} onChange={(e) => setIdentitasId(e.target.value)} placeholder="Nomor Pendaftaran / NIS / NIK" className="w-full border p-2.5 rounded bg-white" />
          <input value={namaPeserta} onChange={(e) => setNamaPeserta(e.target.value)} placeholder="Nama Lengkap Peserta" className="w-full border p-2.5 rounded bg-white" />
          <input value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="PIN Akses Asesmen (Dari Panitia)" className="w-full border p-2.5 rounded bg-white font-mono" />
          <button onClick={mulaiPsikotes} className="w-full py-2.5 bg-emerald-900 text-white font-bold rounded-lg">Mulai Asesmen Sekarang</button>
        </div>
      )}

      {mode === "tes" && soalTes[idxSoal] && (
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-bold bg-emerald-50 p-3 rounded border border-emerald-200">
            <span>Butir No. {idxSoal + 1} dari {soalTes.length}</span>
            {batasDetikTPA !== null ? (<span className="bg-orange-600 text-white px-3 py-1 rounded font-mono">SISA WAKTU: {Math.floor(batasDetikTPA / 60)}:{String(batasDetikTPA % 60).padStart(2, "0")}</span>) : (<span className="text-emerald-900">Durasi: {formatDurasi(detikBerjalan)} (Tanpa Batas Waktu Ketat)</span>)}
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
            {idxSoal < soalTes.length - 1 ? <button onClick={() => setIdxSoal(idxSoal + 1)} className="px-4 py-2 bg-emerald-800 text-white rounded">Selanjutnya →</button> : <button onClick={() => hitungHasilPsikotes(false)} className="px-5 py-2 bg-orange-600 text-white rounded">Selesai & Kirim Profil</button>}
          </div>
        </div>
      )}

      {mode === "selesai" && hasilBaru && (
        <div className="max-w-md mx-auto text-center p-6 bg-stone-50 rounded-xl border space-y-3">
          <h3 className="text-lg font-bold text-emerald-950">Asesmen Selesai • {hasilBaru.nama_peserta}</h3>
          <p className="text-xs text-stone-600">Durasi Pengerjaan: <b>{formatDurasi(hasilBaru.durasi_detik)}</b>. Hasil profil telah tersimpan.</p>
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
          <div className="p-4 bg-emerald-950 text-white rounded-xl flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="font-bold text-sm">Asisten Penyusun Paket Otomatis (Anti-Bingung)</h3>
              <p className="text-emerald-200">Klik tombol di samping untuk membuatkan 5 Paket Standar Siap Pakai beserta Bank Soalnya sekaligus.</p>
            </div>
            <button onClick={buatPaketStandarOtomatis} className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-lg shadow">
              + Pasang 5 Paket Standar Siap Pakai
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 border rounded-xl bg-stone-50 space-y-2.5">
              <h3 className="font-bold text-sm text-emerald-950">1. Buat Paket Asesmen Custom</h3>
              <input value={newPaket.judul_tes} onChange={(e) => setNewPaket({ ...newPaket, judul_tes: e.target.value })} placeholder="Nama Paket Tes (Contoh: Seleksi Calon Guru 2026)" className="w-full border p-2 rounded bg-white" />
              <div><label className="font-bold">Pilih Tujuan Dilakukannya Asesmen:</label>
                <select value={newPaket.tujuan_asesmen} onChange={(e) => {
                  const tj = e.target.value;
                  const rekMetode = TUJUAN_OPTIONS[tj]?.metodeRekomendasi || "BIG-FIVE";
                  const bankCocok = bankList.find((b) => b.metode_teori === rekMetode);
                  setNewPaket({ ...newPaket, tujuan_asesmen: tj, metode_teori: rekMetode, bank_id: bankCocok ? bankCocok.id : 0 });
                }} className="w-full border p-2 rounded bg-white mt-1 font-semibold">
                  {Object.entries(TUJUAN_OPTIONS).map(([k, v]) => (<option key={k} value={k}>{v.label}</option>))}
                </select>
              </div>
              <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded space-y-1 text-[11px]">
                <p className="text-emerald-950"><b>Kegunaan Praktis:</b> {TUJUAN_OPTIONS[newPaket.tujuan_asesmen]?.kegunaan}</p>
                <p className="text-orange-900"><b>Alasan Metode:</b> {TUJUAN_OPTIONS[newPaket.tujuan_asesmen]?.alasan}</p>
              </div>
              <div><label className="font-bold">Metode Psikometri (Otomatis Direkomendasikan):</label>
                <select value={newPaket.metode_teori} onChange={(e) => {
                  const mt = e.target.value;
                  const bankCocok = bankList.find((b) => b.metode_teori === mt);
                  setNewPaket({ ...newPaket, metode_teori: mt, bank_id: bankCocok ? bankCocok.id : 0 });
                }} className="w-full border p-2 rounded bg-white mt-1 font-bold text-orange-800">
                  <option value="BIG-FIVE">Big Five / HEXACO (Kepribadian & Integritas)</option>
                  <option value="HOLLAND-RIASEC">Holland RIASEC (Minat Bakat & Penempatan Kelas)</option>
                  <option value="DASS-21">DASS-21 (Ketahanan Mental & Stres)</option>
                  <option value="GRIT-RESILIENCE">Grit & Resilience (Daya Juang Santri)</option>
                  <option value="TPA-LOGIKA">TPA & Penalaran Logis (Kognitif Berbatas Waktu)</option>
                </select>
              </div>
              <div><label className="font-bold">Pilih Bank Soal Paralel:</label>
                <select value={newPaket.bank_id} onChange={(e) => setNewPaket({ ...newPaket, bank_id: Number(e.target.value) })} className="w-full border p-2 rounded bg-white mt-1">
                  <option value={0}>-- Pilih Bank Soal Tersimpan --</option>
                  {bankList.filter((b) => b.metode_teori === newPaket.metode_teori).map((b) => (<option key={b.id} value={b.id}>{b.nama_bank} [{b.kode_paket}]</option>))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input value={newPaket.pin_akses} onChange={(e) => setNewPaket({ ...newPaket, pin_akses: e.target.value })} placeholder="PIN Akses" className="border p-2 rounded bg-white font-mono" />
                <input type="number" value={newPaket.durasi_menit} onChange={(e) => setNewPaket({ ...newPaket, durasi_menit: Number(e.target.value) })} placeholder="Menit (Khusus TPA)" className="border p-2 rounded bg-white" />
              </div>
              <button onClick={async () => { if (!newPaket.judul_tes || !newPaket.bank_id) return alert("Isi nama paket dan pilih Bank Soal!"); await supabase.from("paket_psikotes").insert([newPaket]); setNewPaket({ ...newPaket, judul_tes: "" }); loadPsiko(); alert("Paket berhasil diterbitkan!"); }} className="w-full py-2 bg-emerald-800 text-white font-bold rounded">+ Terbitkan Paket Asesmen</button>
            </div>

            <div className="p-4 border rounded-xl bg-orange-50/70 space-y-2.5">
              <h3 className="font-bold text-sm text-orange-950">2. Bank Soal Paralel (Paket A/B/C) & Prompt SOP AI</h3>
              <div className="grid grid-cols-3 gap-1.5">
                <input value={newBank.nama_bank} onChange={(e) => setNewBank({ ...newBank, nama_bank: e.target.value })} placeholder="Nama Bank Soal" className="border p-2 rounded bg-white" />
                <select value={newBank.metode_teori} onChange={(e) => setNewBank({ ...newBank, metode_teori: e.target.value })} className="border p-2 rounded bg-white"><option value="BIG-FIVE">BIG-FIVE</option><option value="HOLLAND-RIASEC">HOLLAND-RIASEC</option><option value="DASS-21">DASS-21</option><option value="GRIT-RESILIENCE">GRIT-RESILIENCE</option><option value="TPA-LOGIKA">TPA-LOGIKA</option></select>
                <select value={newBank.kode_paket} onChange={(e) => setNewBank({ ...newBank, kode_paket: e.target.value })} className="border p-2 rounded bg-white font-bold"><option>Paket A</option><option>Paket B</option><option>Paket C</option></select>
              </div>
              <button onClick={async () => { if (!newBank.nama_bank) return; await supabase.from("bank_psikotes").insert([newBank]); setNewBank({ ...newBank, nama_bank: "" }); loadPsiko(); }} className="w-full py-1.5 bg-orange-600 text-white font-bold rounded">+ Buat Wadah Bank Soal Baru</button>
              <textarea readOnly rows={4} value={buatMasterPrompt(TUJUAN_OPTIONS[newPaket.tujuan_asesmen]?.label || "", newPaket.metode_teori, newBank.kode_paket)} className="w-full border p-2 rounded bg-white text-[11px] font-mono" />
              <button onClick={() => { navigator.clipboard.writeText(buatMasterPrompt(TUJUAN_OPTIONS[newPaket.tujuan_asesmen]?.label || "", newPaket.metode_teori, newBank.kode_paket)); alert("Master Prompt SOP otomatis disalin!"); }} className="px-3 py-1.5 bg-stone-900 text-white rounded font-bold">Copy Master Prompt SOP (Otomatis Sesuai Pilihan)</button>
              <div className="pt-2 border-t flex flex-wrap gap-2 items-center">
                <select value={uploadBankId} onChange={(e) => setUploadBankId(Number(e.target.value))} className="border p-2 rounded bg-white flex-1">{bankList.map((b) => (<option key={b.id} value={b.id}>{b.nama_bank} [{b.metode_teori} - {b.kode_paket}]</option>))}</select>
                <input type="file" accept=".docx" onChange={handleUploadWordBank} />
              </div>
            </div>
          </div>
          <div className="border rounded-xl p-4 space-y-2 bg-stone-50">
            <h3 className="font-bold text-sm text-emerald-950">3. Daftar Paket Asesmen (Pilih Paket yang Aktif di Portal Peserta)</h3>
            <div className="divide-y border rounded bg-white">
              {paketList.map((p) => (
                <div key={p.id} className="p-2.5 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <b>{p.judul_tes}</b> <span className="text-stone-500">[{p.metode_teori}]</span> • PIN: <code>{p.pin_akses}</code> •{" "}
                    <span className={p.status_aktif === "DIBUKA" ? "text-emerald-700 font-bold" : "text-stone-400 font-bold"}>
                      {p.status_aktif === "DIBUKA" ? "AKTIF (Tampil di Peserta)" : "NONAKTIF"}
                    </span>
                  </div>
                  <div className="space-x-1.5">
                    <button onClick={async () => {
                      await supabase.from("paket_psikotes").update({ status_aktif: "DITUTUP" }).neq("id", 0);
                      if (p.status_aktif !== "DIBUKA") await supabase.from("paket_psikotes").update({ status_aktif: "DIBUKA" }).eq("id", p.id);
                      loadPsiko();
                    }} className="px-2.5 py-1 bg-emerald-800 text-white rounded font-bold">
                      {p.status_aktif === "DIBUKA" ? "Nonaktifkan" : "Jadikan Aktif"}
                    </button>
                    <button onClick={async () => { if(!confirm("Hapus paket ini?")) return; await supabase.from("paket_psikotes").delete().eq("id", p.id); loadPsiko(); }} className="px-2.5 py-1 bg-red-600 text-white rounded font-bold">Hapus</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="font-bold text-sm text-emerald-950">4. Bank Data Hasil Psikotes & Rekomendasi ({hasilList.length} Peserta)</h3>
              <button onClick={() => {
                const allKeys = Array.from(new Set(hasilList.flatMap((h) => Object.keys(h.skor_dimensi || {}))));
                const rows = hasilList.map((h, i) => {
                  const { narasiGabungan, rekomendasi } = analisisHasilLengkap(h.skor_dimensi || {}, h.metode_teori, h.tujuan_asesmen || "");
                  const rowObj: any = { No: i + 1, Tanggal_Waktu_Tes: new Date(h.created_at).toLocaleString("id-ID"), Durasi_Pengerjaan: formatDurasi(h.durasi_detik || 0), ID_Peserta: h.identitas_id, Nama_Lengkap: h.nama_peserta, Jenis_Kelamin: h.jenis_kelamin || "-", Status_Peserta: h.kategori_peserta, Judul_Tes: h.judul_tes, Metode: h.metode_teori };
                  allKeys.forEach((k) => { const km = Object.keys(KAMUS_ASPEK).find((x) => k.toLowerCase().includes(x)); rowObj[`${k} (${km ? KAMUS_ASPEK[km].label : k}) [%]`] = h.skor_dimensi?.[k] ?? "-"; });
                  rowObj["Penjabaran_Penjelasan_Lengkap"] = narasiGabungan;
                  rowObj["Kesimpulan_&_Rekomendasi"] = rekomendasi;
                  return rowObj;
                });
                const ws = XLSX.utils.json_to_sheet(rows);
                const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Laporan_Psikologi");
                XLSX.writeFile(wb, "Bank_Data_Psikotes_Rubath_Al_Hikmah.xlsx");
              }} className="px-3 py-1.5 bg-emerald-800 text-white font-bold rounded">Download Excel Lengkap (.xlsx)</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead><tr className="bg-stone-100 border-b"><th className="p-2">Peserta & JK</th><th className="p-2">Waktu & Durasi</th><th className="p-2">Rekomendasi Akhir</th><th className="p-2">Aksi Laporan</th></tr></thead>
                <tbody>{hasilList.map((h) => {
                  const { rekomendasi } = analisisHasilLengkap(h.skor_dimensi || {}, h.metode_teori, h.tujuan_asesmen || "");
                  return (
                    <tr key={h.id} className="border-b">
                      <td className="p-2 font-bold">{h.nama_peserta} <span className="font-normal text-stone-500">({h.jenis_kelamin || "-"})</span><br/><span className="font-normal text-stone-500">{h.identitas_id} • {h.kategori_peserta}</span></td>
                      <td className="p-2">{new Date(h.created_at).toLocaleDateString("id-ID")}<br/><span className="text-stone-500">{formatDurasi(h.durasi_detik || 0)}</span></td>
                      <td className="p-2 font-semibold text-emerald-950">{rekomendasi}</td>
                      <td className="p-2 space-x-1 whitespace-nowrap">
                        <button onClick={() => setLaporanModal(h)} className="px-2.5 py-1 bg-orange-600 text-white rounded font-bold">Cetak PDF Resmi</button>
                        <button onClick={() => unduhKartuPNG(h)} className="px-2.5 py-1 bg-emerald-800 text-white rounded font-bold">Unduh PNG</button>
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            {laporanModal && (
              <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 overflow-y-auto">
                <div className="bg-white max-w-3xl w-full rounded-xl p-6 shadow-2xl space-y-4 text-xs">
                  <div className="flex justify-between items-center border-b-2 border-emerald-900 pb-3">
                    <div className="flex items-center gap-3">
                      <img src="/logo.png" alt="Logo" className="w-12 h-12 rounded-full border" />
                      <div>
                        <h3 className="font-extrabold text-base text-emerald-950">LAPORAN HASIL ASESMEN PSIKOLOGI & PEMETAAN POTENSI</h3>
                        <p className="text-stone-600">Lembaga Asesmen & Pengembangan SDM — Pondok Pesantren Rubath Al Hikmah</p>
                      </div>
                    </div>
                    <div className="space-x-2 print:hidden">
                      <button onClick={() => window.print()} className="px-3 py-1.5 bg-emerald-900 text-white font-bold rounded">Print / Simpan PDF</button>
                      <button onClick={() => setLaporanModal(null)} className="px-3 py-1.5 bg-red-600 text-white font-bold rounded">Tutup</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-stone-50 p-3 rounded border">
                    <div><b>Nama Lengkap:</b> {laporanModal.nama_peserta}</div>
                    <div><b>Nomor Identitas:</b> {laporanModal.identitas_id}</div>
                    <div><b>Jenis Kelamin:</b> {laporanModal.jenis_kelamin || "-"}</div>
                    <div><b>Kategori Peserta:</b> {laporanModal.kategori_peserta}</div>
                    <div><b>Tanggal & Waktu Tes:</b> {new Date(laporanModal.created_at).toLocaleString("id-ID")}</div>
                    <div><b>Durasi Pengerjaan:</b> {formatDurasi(laporanModal.durasi_detik || 0)} ({laporanModal.metode_teori})</div>
                  </div>
                  <table className="w-full text-left border-collapse border">
                    <thead><tr className="bg-emerald-900 text-white"><th className="p-2 border">Dimensi Akademik & Arti</th><th className="p-2 border w-20 text-center">Skor</th><th className="p-2 border">Penjabaran & Interpretasi Psikologis</th></tr></thead>
                    <tbody>{analisisHasilLengkap(laporanModal.skor_dimensi || {}, laporanModal.metode_teori, laporanModal.tujuan_asesmen || "").detailList.map((d, i) => (
                      <tr key={i} className="border-b"><td className="p-2 border font-bold">{d.akademik}<br/><span className="font-normal text-emerald-800">({d.artiIndonesia})</span></td><td className="p-2 border text-center font-extrabold">{d.skor}%<br/><span className="text-[10px] font-normal">[{d.tingkat}]</span></td><td className="p-2 border">{d.penjelasan}</td></tr>
                    ))}</tbody>
                  </table>
                  <div className="p-3 bg-orange-50 border border-orange-300 rounded">
                    <p className="font-bold text-orange-950 mb-1">KESIMPULAN & REKOMENDASI LEMBAGA:</p>
                    <p className="font-semibold">{analisisHasilLengkap(laporanModal.skor_dimensi || {}, laporanModal.metode_teori, laporanModal.tujuan_asesmen || "").rekomendasi}</p>
                  </div>
                  <div className="flex justify-end pt-4 text-center">
                    <div className="w-56"><p>Mengetahui,</p><p className="font-bold mb-12">Ketua Tim Asesmen & Pengasuh Pondok</p><p className="border-t border-stone-800 pt-1 font-bold">Pondok Pesantren Rubath Al Hikmah</p></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
