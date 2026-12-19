"use client";
import ModulERapor from "@/components/ModulERapor";
import ModulPsikotes from "@/components/ModulPsikotes";
import React, { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { supabase } from "@/lib/supabase";
import { parseKunciCsv, gabungkanSoalDanKunci } from "@/lib/paketSoal2File";

export default function CatRubathAlHikmahPro() {
  const [view, setView] = useState<"portal" | "psikotes" | "ujian" | "hasil" | "login_staff" | "admin" | "guru">("portal");
  const buatKunciPaketSoal = (tingkat: string, mapel: string, kategori?: string) =>
    [tingkat || "Ulya", kategori || "Ujian Formal Pondok Pesantren", mapel || ""]
      .map((s) => String(s).trim())
      .join(" :: ");

  const terapkanPresetRuang = (ruang: string) => {
    setRuangAktifUpload(ruang);
    const info = pinRuangUjian[ruang];
    if (info && typeof setUploadTingkat === "function") {
      setUploadTingkat("Ulya");
    }
  };

    type RubrikEsai = {
    poinKunci: string[];
    bobot: number;
    catatanGuru?: string;
  };

  const parseKunciAkhirDokumen = (teks: string) => {
    const kunciPG: Record<number, string> = {};
    const rubrikEsai: Record<number, RubrikEsai> = {};

    const pgMatch = teks.match(/KUNCI_PG\s*:\s*([^\n]+)/i);
    if (pgMatch) {
      pgMatch[1].split(",").forEach((item) => {
        const m = item.trim().match(/^(\d+)\s*[=:.-]\s*([A-Ea-e])$/);
        if (m) kunciPG[Number(m[1])] = m[2].toUpperCase();
      });
    }

    const esaiIdx = teks.search(/KUNCI_ESAI\s*:/i);
    if (esaiIdx !== -1) {
      const blokEsai = teks.slice(esaiIdx).split("\n").slice(1);
      for (const baris of blokEsai) {
        const clean = baris.trim();
        if (!clean || /^[A-Z0-9_]+\s*:/i.test(clean)) break;
        const parts = clean.split("|").map((p) => p.trim());
        const nomor = Number((parts[0] || "").replace(/[^0-9]/g, ""));
        if (!nomor) continue;
        const poinPart = parts.find((p) => /^poin_kunci\s*:/i.test(p)) || "";
        const bobotPart = parts.find((p) => /^bobot\s*:/i.test(p)) || "";
        const poinKunci = poinPart
          .replace(/^poin_kunci\s*:\s*/i, "")
          .split(";")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const bobot = Number((bobotPart.match(/\d+/) || ["10"])[0]) || 10;
        rubrikEsai[nomor] = { poinKunci, bobot };
      }
    }

    return { kunciPG, rubrikEsai };
  };

  const hitungSkorDraftEsai = (jawabanSantri: string, rubrik: RubrikEsai) => {
    const jawab = (jawabanSantri || "").toLowerCase();
    if (!rubrik.poinKunci.length) {
      return { skorDraft: 0, rasio: 0, status: "Menunggu Validasi Guru" as const };
    }
    const cocok = rubrik.poinKunci.filter((k) => jawab.includes(k)).length;
    const rasio = cocok / rubrik.poinKunci.length;
    const skorDraft = Math.round(rasio * rubrik.bobot * 10) / 10;
    return { skorDraft, rasio, status: "Menunggu Validasi Guru" as const };
  };

    const buatKunciKelasMapel = (tingkat: string, kategori: string, kelas: string, mapel: string) =>
    [tingkat || "Ulya", kategori || "Ujian Formal Pondok Pesantren", kelas || "Umum", mapel || ""]
      .map((s) => String(s).trim())
      .join("::");

  const ambilKkmTerintegrasi = (tingkat: string, kategori: string, kelas: string, mapel: string) => {
    const exact = buatKunciKelasMapel(tingkat, kategori, kelas, mapel);
    if (typeof kkmPerKelasMapel[exact] === "number") return kkmPerKelasMapel[exact];
    const wildcard = buatKunciKelasMapel(tingkat, kategori, "*", mapel);
    if (typeof kkmPerKelasMapel[wildcard] === "number") return kkmPerKelasMapel[wildcard];
    return 70;
  };

    const [tingkatSesiTerkunci, setTingkatSesiTerkunci] = useState<string>("Ulya");
  const [kategoriSesiTerkunci, setKategoriSesiTerkunci] = useState<string>("Ujian Formal Pondok Pesantren");
  const [mapelSesiTerkunci, setMapelSesiTerkunci] = useState<string>("Bahasa Indonesia");
  const [kkmPerKelasMapel, setKkmPerKelasMapel] = useState<Record<string, number>>({
    "Ulya::Ujian Formal Pondok Pesantren::Kelas 1 Ulya::Bahasa Indonesia": 72,
    "Ulya::Ujian Formal Pondok Pesantren::Kelas 2 Ulya::Bahasa Indonesia": 75,
    "Ulya::Ujian Formal Pondok Pesantren::Kelas 3 Ulya::Bahasa Indonesia": 78,
  });
    const validasiBobotCat = (bobotPg: number, bobotEsai: number) => {
    const pg = Number(bobotPg) || 0;
    const esai = Number(bobotEsai) || 0;
    const total = pg + esai;
    return {
      valid: total === 100,
      total,
      pesan: total === 100 ? "Bobot valid (100%)" : `Total bobot ${total}% (harus 100%)`,
    };
  };

  const hitungNilaiAkhirCat = (params: {
    skorPg: number;
    skorEsai: number;
    bobotPg: number;
    bobotEsai: number;
    kkm: number;
    esaiSudahDivalidasi: boolean;
  }) => {
    const pg = Number(params.skorPg) || 0;
    const esai = Number(params.skorEsai) || 0;
    const bPg = Number(params.bobotPg) || 70;
    const bEsai = Number(params.bobotEsai) || 30;
    const totalBobot = bPg + bEsai || 100;
    const nilaiAkhir = Math.round(((pg * bPg + esai * bEsai) / totalBobot) * 100) / 100;

    if (!params.esaiSudahDivalidasi) {
      return {
        nilaiAkhir,
        status: "Draft / Menunggu Validasi Guru" as const,
        tuntas: null as boolean | null,
      };
    }
    return {
      nilaiAkhir,
      status: nilaiAkhir >= params.kkm ? ("Tuntas" as const) : ("Remedial" as const),
      tuntas: nilaiAkhir >= params.kkm,
    };
  };

    const parseDocxSoalTerkunci = (rawText: string) => {
    const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = normalized.split("\n").map((l) => l.trim()).filter(Boolean);

    const kunciPgMap = new Map<number, string>();
    const kunciEsaiMap = new Map<number, { kataKunci: string[]; bobot: number }>();

    // 1. Baca kunci PG (mendukung kontrak baru PG_KUNCI: dan format lama KUNCI_PG:)
    for (const line of lines) {
      const mPg = line.match(/^(?:PG_KUNCI|KUNCI_PG)\s*:\s*(.+)$/i);
      if (mPg) {
        const pairs = mPg[1].split(/[|,]/);
        for (const p of pairs) {
          const mPair = p.trim().match(/^(\d+)\s*[:=]\s*([A-Da-d])$/);
          if (mPair) {
            kunciPgMap.set(Number(mPair[1]), mPair[2].toUpperCase());
          }
        }
      }

      // Kontrak baru: ESAI_1: kata_kunci=a; b | bobot=20
      const mEsaiBaru = line.match(/^ESAI_(\d+)\s*:\s*(.+)$/i);
      if (mEsaiBaru) {
        const no = Number(mEsaiBaru[1]);
        const rawSpec = mEsaiBaru[2];
        const bobotMatch = rawSpec.match(/bobot\s*=\s*(\d+(?:\.\d+)?)/i);
        const bobot = bobotMatch ? Number(bobotMatch[1]) : 20;
        const kwMatch = rawSpec.match(/(?:kata_kunci|poin_kunci)\s*=\s*([^|]+)/i);
        const kataKunci = kwMatch
          ? kwMatch[1].split(/[;|]/).map((s) => s.trim()).filter(Boolean)
          : [];
        kunciEsaiMap.set(no, { kataKunci, bobot });
      }

      // Format lama: 1 | poin_kunci: a; b | bobot: 20
      const mEsaiLama = line.match(/^(\d+)\s*\|\s*poin_kunci\s*:\s*([^|]+)(?:\|\s*bobot\s*:\s*(\d+(?:\.\d+)?))?/i);
      if (mEsaiLama) {
        const no = Number(mEsaiLama[1]);
        const kataKunci = mEsaiLama[2].split(/[;|]/).map((s) => s.trim()).filter(Boolean);
        const bobot = mEsaiLama[3] ? Number(mEsaiLama[3]) : 20;
        kunciEsaiMap.set(no, { kataKunci, bobot });
      }
    }

    // 2. Ekstrak blok PG & Esai
    let mode: "NONE" | "PG" | "ESAI" | "KUNCI" = "NONE";
    const pgItems: Array<{ nomor: number; pertanyaan: string; opsi: Record<string, string>; kunci: string }> = [];
    const esaiItems: Array<{ nomor: number; pertanyaan: string; kataKunci: string[]; bobot: number }> = [];
    let currentPg: { nomor: number; pertanyaan: string; opsi: Record<string, string>; kunci: string } | null = null;
    let currentEsai: { nomor: number; pertanyaan: string; kataKunci: string[]; bobot: number } | null = null;

    const flush = () => {
      if (currentPg) {
        pgItems.push(currentPg);
        currentPg = null;
      }
      if (currentEsai) {
        esaiItems.push(currentEsai);
        currentEsai = null;
      }
    };

    for (const line of lines) {
      if (/^\[BAGIAN_PG\]$/i.test(line) || /^(?:A\.\s*)?SOAL PILIHAN GANDA$/i.test(line)) {
        flush();
        mode = "PG";
        continue;
      }
      if (/^\[BAGIAN_ESAI\]$/i.test(line) || /^(?:B\.\s*)?SOAL ESAI$/i.test(line)) {
        flush();
        mode = "ESAI";
        continue;
      }
      if (/^\[KUNCI_DATA\]$/i.test(line) || /^KUNCI JAWABAN/i.test(line) || /^(?:PG_KUNCI|KUNCI_PG|ESAI_\d+)/i.test(line)) {
        flush();
        mode = "KUNCI";
        continue;
      }

      if (mode === "PG") {
        const mSoal = line.match(/^(\d+)\.\s+(.+)$/);
        const mOpsi = line.match(/^([A-Da-d])[.)]\s+(.+)$/);
        if (mSoal) {
          if (currentPg) pgItems.push(currentPg);
          const nomor = Number(mSoal[1]);
          currentPg = {
            nomor,
            pertanyaan: mSoal[2].trim(),
            opsi: {},
            kunci: kunciPgMap.get(nomor) || "",
          };
        } else if (mOpsi && currentPg) {
          currentPg.opsi[mOpsi[1].toUpperCase()] = mOpsi[2].trim();
        } else if (currentPg) {
          currentPg.pertanyaan += " " + line;
        }
      } else if (mode === "ESAI") {
        const mEsai = line.match(/^(\d+)\.\s+(.+)$/);
        if (mEsai) {
          if (currentEsai) esaiItems.push(currentEsai);
          const nomor = Number(mEsai[1]);
          const meta = kunciEsaiMap.get(nomor);
          currentEsai = {
            nomor,
            pertanyaan: mEsai[2].trim(),
            kataKunci: meta?.kataKunci || [],
            bobot: meta?.bobot || 20,
          };
        } else if (currentEsai) {
          currentEsai.pertanyaan += " " + line;
        }
      }
    }
    flush();

    // Sinkronisasi ulang kunci ke seluruh item sebelum validasi
    for (const item of pgItems) {
      if (!item.kunci && kunciPgMap.has(item.nomor)) {
        item.kunci = kunciPgMap.get(item.nomor) || "";
      }
    }
    for (const item of esaiItems) {
      const meta = kunciEsaiMap.get(item.nomor);
      if (meta) {
        if (item.kataKunci.length === 0 && meta.kataKunci.length > 0) item.kataKunci = meta.kataKunci;
        item.bobot = meta.bobot;
      }
    }

    const pgInvalid = pgItems.filter((x) => !["A", "B", "C", "D"].includes(x.kunci));
    const esaiInvalid = esaiItems.filter((x) => x.kataKunci.length === 0);

    return {
      pgItems,
      esaiItems,
      totalSoal: pgItems.length + esaiItems.length,
      pgInvalid,
      esaiInvalid,
      valid: pgItems.length > 0 && pgInvalid.length === 0 && esaiInvalid.length === 0,
    };
  };

  const [adminTab, setAdminTab] = useState<number>(1);
  const [cfg, setCfg] = useState<any>({
    nama_pondok: "PONDOK PESANTREN RUBATH AL HIKMAH",
    sub_judul: "Sistem Ujian Berbasis Komputer & Mobile (CAT)",
    admin_user: "admin", admin_pass: "rubath2026",
    bobot_pg: 70, bobot_essai: 30, kkm: 75, tampil_nilai_langsung: true
  });
  const [operatorAktif, setOperatorAktif] = useState<any>(null);
  const [sesiList, setSesiList] = useState<any[]>([]);
  const [selectedTingkat, setSelectedTingkat] = useState("MI");
  const [operatorList, setOperatorList] = useState<any[]>([]);
  const [infoList, setInfoList] = useState<any[]>([]);
  const [activeInfoIdx, setActiveInfoIdx] = useState(0);
  const [allQuestions, setAllQuestions] = useState<any[]>([]);
  const [guruList, setGuruList] = useState<any[]>([]);
  const [pesertaList, setPesertaList] = useState<any[]>([]);
  const [rekapNilai, setRekapNilai] = useState<any[]>([]);
  const [noUjian, setNoUjian] = useState("");
  const [pinPeserta, setPinPeserta] = useState("");
  const [pinRuangInput, setPinRuangInput] = useState("");
  const [pesertaAktif, setPesertaAktif] = useState<any>(null);
  const [sesiUjianPeserta, setSesiUjianPeserta] = useState<any>(null);
  const [staffRole, setStaffRole] = useState<"admin" | "guru">("admin");
  const [staffUser, setStaffUser] = useState("");
  const [staffPass, setStaffPass] = useState("");
  const [guruAktif, setGuruAktif] = useState<any>(null);
  const [examQuestions, setExamQuestions] = useState<any[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [raguList, setRaguList] = useState<Record<number, boolean>>({});
  const [sisaDetik, setSisaDetik] = useState(3600);
  const [pelanggaranCheat, setPelanggaranCheat] = useState(0);

  const latestExamRef = useRef({ examQuestions, answers, raguList, currentIdx, sisaDetik, sesiUjianPeserta, pesertaAktif });
  useEffect(() => {
    latestExamRef.current = { examQuestions, answers, raguList, currentIdx, sisaDetik, sesiUjianPeserta, pesertaAktif };
  }, [examQuestions, answers, raguList, currentIdx, sisaDetik, sesiUjianPeserta, pesertaAktif]);

  useEffect(() => {
    if (view !== "ujian") {
      setPelanggaranCheat(0);
      setCamAktif(false);
      if (streamCamRef.current) {
        streamCamRef.current.getTracks().forEach((tr: any) => tr.stop());
        streamCamRef.current = null;
      }
      camInitRef.current = false;
      return;
    }

    let aktif = true;
    setCamError("");
    if (camInitRef.current && streamCamRef.current) {
      if (videoCamRef.current && videoCamRef.current.srcObject !== streamCamRef.current) {
        videoCamRef.current.srcObject = streamCamRef.current;
        videoCamRef.current.play().catch(() => {});
      }
      setCamAktif(true);
    } else if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      camInitRef.current = true;
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: "user", width: 240, height: 180 }, audio: false })
        .then((stream) => {
          if (!aktif) {
            stream.getTracks().forEach((tr: any) => tr.stop());
            return;
          }
          streamCamRef.current = stream;
          setCamAktif(true);
          if (videoCamRef.current) {
            videoCamRef.current.srcObject = stream;
            videoCamRef.current.play().catch(() => {});
          }
        })
        .catch(() => {
          if (aktif) {
            setCamAktif(false);
            setCamError("Kamera belum diizinkan/tersedia di perangkat ini.");
          }
        });
    } else {
      setCamError("Browser tidak mendukung akses kamera.");
    }

    const kirimTelemetri = (statusOverride?: "UJIAN" | "TERKUNCI" | "SELESAI") => {
      const noPeserta = String(pesertaAktif?.nomor_ujian || "").trim();
      if (!noPeserta || !pantauChannelRef.current) return;
      const totalSoal = examQuestions.length;
      const nomorRagu: number[] = [];
      const nomorBelum: number[] = [];
      let terjawab = 0;

      examQuestions.forEach((q: any, idx: number) => {
        const val = String(answers[q.id] ?? "").trim();
        const isRagu = Boolean(raguList[q.id]);
        if (isRagu) nomorRagu.push(idx + 1);
        if (val.length > 0) {
          terjawab += 1;
        } else {
          nomorBelum.push(idx + 1);
        }
      });

      let fotoCam = "";
      try {
        if (videoCamRef.current && canvasCamRef.current && videoCamRef.current.readyState >= 2) {
          const ctx = canvasCamRef.current.getContext("2d");
          if (ctx) {
            canvasCamRef.current.width = 128;
            canvasCamRef.current.height = 96;
            ctx.drawImage(videoCamRef.current, 0, 0, 160, 120);
            fotoCam = canvasCamRef.current.toDataURL("image/jpeg", 0.32);
          }
        }
      } catch {}

      const payload = {
        nomor_ujian: noPeserta,
        nama_santri: String(pesertaAktif?.nama_santri || "Peserta").trim(),
        tingkatan: String(pesertaAktif?.tingkatan || "MI").trim(),
        kelas: String(pesertaAktif?.kelas || "-").trim(),
        ruang_ujian: String(pesertaAktif?.ruang_ujian || "-").trim(),
        mapel: String(sesiUjianPeserta?.mapel_aktif || "Ujian").trim(),
        soalKe: Math.min(currentIdx + 1, Math.max(totalSoal, 1)),
        totalSoal,
        terjawab,
        belumDijawab: Math.max(totalSoal - terjawab, 0),
        raguCount: nomorRagu.length,
        nomorRagu,
        nomorBelum,
        sisaDetik,
        status: statusOverride || "UJIAN",
        fotoCam,
        lastUpdate: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      };

      setLivePesertaMap((prev) => ({ ...prev, [noPeserta]: payload }));
      pantauChannelRef.current.send({
        type: "broadcast",
        event: "telemetri",
        payload,
      });
    };

    kirimTelemetri("UJIAN");
    const intervalPantau = setInterval(() => kirimTelemetri("UJIAN"), 12000);

    let sudahTerkunci = false;
    let hitungKeluar = 0;
    const tangkapCurang = () => {
      if (document.hidden && !sudahTerkunci) {
        hitungKeluar += 1;
        setPelanggaranCheat(hitungKeluar);
        if (hitungKeluar < 3) return;
        sudahTerkunci = true;
        setPelanggaranCheat(1);
        const noPeserta = String(pesertaAktif?.nomor_ujian || "").trim();
        const namaPeserta = String(pesertaAktif?.nama_santri || "Peserta").trim();
        const tingkatPeserta = String(pesertaAktif?.tingkatan || "").trim();
        const waktuKejadian = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const alasan = `Keluar tab/layar ujian (${namaPeserta}${tingkatPeserta ? ` - ${tingkatPeserta}` : ""})`;
        if (noPeserta) {
          setTerkunciCurangMap((prev) => ({
            ...prev,
            [noPeserta]: { waktu: waktuKejadian, alasan },
          }));
          pantauChannelRef.current?.send({
            type: "broadcast",
            event: "pelanggaran",
            payload: { nomor_ujian: noPeserta, waktu: waktuKejadian, alasan },
          });
          kirimTelemetri("TERKUNCI");
        }
        alert(
          `UJIAN DIHENTIKAN OTOMATIS! Terdeteksi keluar dari tab/layar ujian pada pukul ${waktuKejadian}. ` +
          `Sesi ujian langsung diselesaikan dan akun dikunci. Silakan temui pengawas/operator untuk mendapat teguran dan pembukaan akses ulang.`
        );
        selesaikanUjian(true);
      }
    };

    document.addEventListener("visibilitychange", tangkapCurang);
    return () => {
      aktif = false;
      clearInterval(intervalPantau);
      document.removeEventListener("visibilitychange", tangkapCurang);
      if (streamCamRef.current) {
        streamCamRef.current.getTracks().forEach((tr: any) => tr.stop());
        streamCamRef.current = null;
      }
    };
  }, [view, pesertaAktif, examQuestions, answers, raguList, currentIdx, sisaDetik, sesiUjianPeserta]);
  const [hasilAkhir, setHasilAkhir] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [newJudulInfo, setNewJudulInfo] = useState("");
  const [newIsiInfo, setNewIsiInfo] = useState("");
  const [newOperator, setNewOperator] = useState({ nama_operator: "", tingkatan_akses: "MI", username: "", password: "" });
  const [newGuru, setNewGuru] = useState({ username: "", password: "", nama_guru: "", mapel_diampu: "" });
  const [newPeserta, setNewPeserta] = useState({ nomor_ujian: "", pin_peserta: "", nama_santri: "", tingkatan: "MI", kelas: "1 MI", ruang_ujian: "Ruang 01", kategori_tes: "Ujian Formal Pondok Pesantren" });
  const [filterSoalKategori, setFilterSoalKategori] = useState("SEMUA");
  const [filterSoalMapel, setFilterSoalMapel] = useState("SEMUA");
  const [filterSoalTingkat, setFilterSoalTingkat] = useState("SEMUA");
  const [uploadKategori, setUploadKategori] = useState("Ujian Formal Pondok Pesantren");
  const [uploadMapel, setUploadMapel] = useState("Bahasa Indonesia");
  const [uploadTingkat, setUploadTingkat] = useState("MI");
  const [koreksiItem, setKoreksiItem] = useState<any>(null);
  const [filterRuang, setFilterRuang] = useState("SEMUA");
  const [filterKelas, setFilterKelas] = useState("SEMUA");
  const [filterRekapTingkat, setFilterRekapTingkat] = useState("SEMUA");
  const [mapelTambahan, setMapelTambahan] = useState<string[]>([]);
  const [inputMapelBaru, setInputMapelBaru] = useState("");
  const [acakSoalAktif, setAcakSoalAktif] = useState<boolean>(true);
  const [pinRuangUjian, setPinRuangUjian] = useState<Record<string, { kelas: string; pin: string; aktif: boolean }>>({
    "Ruang 01": { kelas: "Kelas 1 Ulya", pin: "ULYA01", aktif: true },
    "Ruang 02": { kelas: "Kelas 2 Ulya", pin: "ULYA02", aktif: true },
    "Ruang 03": { kelas: "Kelas 3 Ulya", pin: "ULYA03", aktif: true },
  });
  const [ruangAktifUpload, setRuangAktifUpload] = useState<string>("Ruang 01");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("cat_rubath_acak_soal");
      if (saved === "true" || saved === "false") {
        setAcakSoalAktif(saved === "true");
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("cat_rubath_acak_soal", String(acakSoalAktif));
    } catch {}
  }, [acakSoalAktif]);

  const [cariMapelUpload, setCariMapelUpload] = useState("");
  const [modeMapelLainnya, setModeMapelLainnya] = useState(false);
  const [mapelLokal, setMapelLokal] = useState<string[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("cat_rubath_mapel_upload") || "[]");
      if (Array.isArray(saved)) setMapelLokal(saved.filter((x) => typeof x === "string" && x.trim()));
    } catch {}
  }, []);

  const daftarMapelUploadOpsi: string[] = Array.from(
    new Set(
      [
        "Bahasa Indonesia",
        "Fiqih",
        "Nahwu",
        "Shorof",
        "Aqidah Akhlak",
        "Matematika",
        "Bahasa Arab",
        "SKI",
        ...(Array.isArray(mapelTambahan) ? mapelTambahan : []),
        ...mapelLokal,
        uploadMapel,
      ]
        .map((m) => String(m || "").trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, "id"));

  const daftarMapelUploadTersaring: string[] = daftarMapelUploadOpsi.filter((m) =>
    m.toLowerCase().includes(cariMapelUpload.trim().toLowerCase())
  );

  const simpanMapelUploadBaru = (nama: string) => {
    const bersih = nama.trim();
    if (!bersih) return;
    setMapelLokal((prev) => {
      const next = prev.some((x) => x.toLowerCase() === bersih.toLowerCase()) ? prev : [...prev, bersih];
      try {
        localStorage.setItem("cat_rubath_mapel_upload", JSON.stringify(next));
      } catch {}
      return next;
    });
    if (typeof setMapelTambahan === "function") {
      setMapelTambahan((prev: string[]) =>
        prev.some((x) => x.toLowerCase() === bersih.toLowerCase()) ? prev : [...prev, bersih]
      );
    }
    setUploadMapel(bersih);
    setCariMapelUpload("");
    setModeMapelLainnya(false);
    setInputMapelBaru("");
  };

  const [terkunciCurangMap, setTerkunciCurangMap] = useState<Record<string, { waktu: string; alasan: string }>>({});
  const [livePesertaMap, setLivePesertaMap] = useState<Record<string, {
    nomor_ujian: string;
    nama_santri: string;
    tingkatan: string;
    kelas: string;
    ruang_ujian: string;
    mapel: string;
    soalKe: number;
    totalSoal: number;
    terjawab: number;
    belumDijawab: number;
    raguCount: number;
    nomorRagu: number[];
    nomorBelum: number[];
    sisaDetik: number;
    status: "UJIAN" | "TERKUNCI" | "SELESAI";
    fotoCam?: string;
    lastUpdate: string;
  }>>({});
  const [camAktif, setCamAktif] = useState(false);
  const [camError, setCamError] = useState("");
  const videoCamRef = useRef<HTMLVideoElement | null>(null);
  const canvasCamRef = useRef<HTMLCanvasElement | null>(null);
  const streamCamRef = useRef<MediaStream | null>(null);
  const camInitRef = useRef<boolean>(false);
  const pantauChannelRef = useRef<any>(null);

  const loadAll = async () => {
    const { data: c } = await supabase.from("pengaturan_pusat").select("*").eq("id", 1).single();
    if (c) setCfg(c);
    const { data: s } = await supabase.from("sesi_tingkatan").select("*").order("id", { ascending: true });
    if (s) setSesiList(s);
    const { data: op } = await supabase.from("akun_operator").select("*").order("id", { ascending: true });
    if (op) setOperatorList(op);
    const { data: inf } = await supabase.from("info_portal").select("*").order("urutan", { ascending: true });
    if (inf) setInfoList(inf);
    const { data: q } = await supabase.from("soal_ujian").select("*").order("id", { ascending: true });
    if (q) setAllQuestions(q);
    const { data: g } = await supabase.from("akun_guru").select("*").order("id", { ascending: true });
    if (g) setGuruList(g);
    const { data: p } = await supabase.from("peserta_ujian").select("*").order("id", { ascending: true });
    if (p) setPesertaList(p);
    const { data: r } = await supabase.from("rekap_nilai").select("*").order("nilai", { ascending: false });
    if (r) setRekapNilai(r);
  };

  useEffect(() => { loadAll(); }, []);
  useEffect(() => {
    const ch = supabase.channel("pantau-cat-rubath-al-hikmah", {
      config: { broadcast: { self: false } },
    });
    ch.on("broadcast", { event: "telemetri" }, ({ payload }) => {
      if (!payload || !payload.nomor_ujian) return;
      setLivePesertaMap((prev) => {
        const lama = prev[payload.nomor_ujian];
        return {
          ...prev,
          [payload.nomor_ujian]: {
            ...payload,
            fotoCam: payload.fotoCam || lama?.fotoCam || "",
          },
        };
      });
    });
    ch.on("broadcast", { event: "pelanggaran" }, ({ payload }) => {
      if (!payload || !payload.nomor_ujian) return;
      setTerkunciCurangMap((prev) => ({
        ...prev,
        [payload.nomor_ujian]: {
          waktu: payload.waktu || new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          alasan: payload.alasan || "Keluar tab/layar ujian",
        },
      }));
      setLivePesertaMap((prev) => {
        const ada = prev[payload.nomor_ujian];
        if (!ada) return prev;
        return {
          ...prev,
          [payload.nomor_ujian]: { ...ada, status: "TERKUNCI", lastUpdate: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) },
        };
      });
    });
    ch.on("broadcast", { event: "buka_blokir" }, ({ payload }) => {
      if (!payload || !payload.nomor_ujian) return;
      setTerkunciCurangMap((prev) => {
        const next = { ...prev };
        delete next[payload.nomor_ujian];
        return next;
      });
    });
    ch.subscribe();
    pantauChannelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
      pantauChannelRef.current = null;
    };
  }, []);
  useEffect(() => {
    try {
      const m = localStorage.getItem("cat_mapel_tambahan");
      if (m) setMapelTambahan(JSON.parse(m));
      const k = localStorage.getItem("cat_terkunci_curang");
      if (k) setTerkunciCurangMap(JSON.parse(k));
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem("cat_mapel_tambahan", JSON.stringify(mapelTambahan)); } catch {}
  }, [mapelTambahan]);
  useEffect(() => {
    try { localStorage.setItem("cat_terkunci_curang", JSON.stringify(terkunciCurangMap)); } catch {}
  }, [terkunciCurangMap]);

  useEffect(() => {
    if (view !== "ujian") return;
    const t = setInterval(() => {
      setSisaDetik((prev) => { if (prev <= 1) { clearInterval(t); selesaikanUjian(true); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(t);
  }, [view]);

  const acakSoalPeserta = (list: any[], seedStr: string) => {
    const arr = [...list];
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const rand = () => {
      h += 0x6d2b79f5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const formatSoalRapi = (teks: string) => teks.replace(/^KUNCI(\s+JAWABAN)?\s*[:=-].*$/gim, "").replace(/([^\n])\s*([a-e]\.\s+[A-Z0-9])/g, "$1\n   $2").trim();
  const handleLoginPeserta = async () => {
    if (!noUjian || !pinPeserta || !pinRuangInput) return alert("Lengkapi Nomor Ujian, PIN Peserta, dan PIN Ruang!");
    const { data: peserta } = await supabase.from("peserta_ujian").select("*").ilike("nomor_ujian", noUjian.trim()).eq("pin_peserta", pinPeserta.trim()).maybeSingle();
    if (!peserta) return alert("Nomor Ujian atau PIN Peserta tidak terdaftar!");
    const infoBlokir = terkunciCurangMap[peserta.nomor_ujian];
    if (infoBlokir) {
      return alert(`Akses login ${peserta.nomor_ujian} (${peserta.nama_santri}) dikunci karena terdeteksi keluar layar ujian pada ${infoBlokir.waktu}. Minta operator membuka izin login ulang setelah peringatan lisan pengawas.`);
    }
    const tingkatSantri = String(peserta.tingkatan || "MI").trim();
    const sesiTingkat = sesiList.find((x) => String(x.tingkatan || "").trim().toLowerCase() === tingkatSantri.toLowerCase());
    if (!sesiTingkat || sesiTingkat.status_ujian !== "DIBUKA") return alert(`Sesi ujian untuk tingkatan ${tingkatSantri} saat ini sedang DITUTUP.`);
    if (pinRuangInput.trim() !== String(sesiTingkat.pin_ruang || "").trim()) return alert(`PIN Ruang salah untuk tingkatan ${tingkatSantri}!`);

    let soalAktif = allQuestions.filter((q) =>
      String(q.tingkatan || "MI").trim().toLowerCase() === tingkatSantri.toLowerCase() &&
      String(q.kategori || "").trim().toLowerCase() === String(sesiTingkat.kategori_aktif || "").trim().toLowerCase() &&
      String(q.mapel || "").trim().toLowerCase() === String(sesiTingkat.mapel_aktif || "").trim().toLowerCase() &&
      q.is_selected !== false
    );
    if (soalAktif.length === 0) return alert(`Belum ada soal aktif untuk ${tingkatSantri} - ${sesiTingkat.mapel_aktif}.`);
    if (sesiTingkat.acak_soal) soalAktif = [...soalAktif].sort(() => Math.random() - 0.5);

    setPesertaAktif(peserta); setSesiUjianPeserta(sesiTingkat); setExamQuestions(acakSoalPeserta(soalAktif, `${pesertaAktif?.nomor_ujian || peserta?.nomor_ujian || ''}-${sesiTingkat?.mapel_aktif || sesiUjianPeserta?.mapel_aktif || ''}`));
    setAnswers({}); setRaguList({}); setCurrentIdx(0); setSisaDetik(sesiTingkat.durasi_menit * 60); setView("ujian");
  };

  const selesaikanUjian = async (otomatis = false) => {
    if (!otomatis && !confirm("Yakin ingin mengakhiri ujian dan mengirim jawaban?")) return;
    const soalPG = examQuestions.filter((q) => String(q.tipe || "").toUpperCase() === "PG");
    const soalEssai = examQuestions.filter((q) => ["ESAI", "ESSAY"].includes(String(q.tipe || "").toUpperCase()));
    let benarPG = 0;
    soalPG.forEach((q) => {
      const jwbPg = String(answers[q.id] || "").trim().charAt(0).toUpperCase();
      const kncPg = String(q.kunci || "").trim().charAt(0).toUpperCase();
      if (jwbPg && kncPg && jwbPg === kncPg) benarPG += 1;
    });
    let rasioEssaiTotal = 0; const detailEssai: any[] = [];
    soalEssai.forEach((q) => {
      const jwb = String(answers[q.id] || "").trim().toLowerCase();
      const kwArray = Array.isArray(q.kata_kunci) ? q.kata_kunci.map((k: any) => String(k || "").trim().toLowerCase()).filter(Boolean) : [];
      const kunciStr = String(q.kunci || "");
      let skorItem = 0;
      if (kwArray.length > 0) {
        skorItem = kwArray.filter((k: string) => jwb.includes(k)).length / kwArray.length;
      } else {
        const subKunci = kunciStr.split("|").map((s: string) => s.trim()).filter(Boolean);
        if (subKunci.length > 1) {
          let cocokSub = 0;
          subKunci.forEach((sk: string) => { if (sk.toLowerCase().split(/[;,]/).some((k) => k.trim() && jwb.includes(k.trim()))) cocokSub += 1; });
          skorItem = cocokSub / subKunci.length;
        } else {
          const kata = kunciStr.toLowerCase().split(/[;,]/).map((k: string) => k.trim()).filter(Boolean);
          skorItem = kata.length > 0 ? kata.filter((k: string) => jwb.includes(k)).length / kata.length : 0;
        }
      }
      rasioEssaiTotal += skorItem;
      detailEssai.push({ id: q.id, pertanyaan: q.pertanyaan, jawaban_santri: answers[q.id] || "(Kosong)", kunci: kwArray.length > 0 ? kwArray.join("; ") : kunciStr, rasio: skorItem });
    });
    let nilaiPG = 0, nilaiEssai = 0;
    if (soalPG.length > 0 && soalEssai.length === 0) nilaiPG = (benarPG / soalPG.length) * 100;
    else if (soalEssai.length > 0 && soalPG.length === 0) nilaiEssai = (rasioEssaiTotal / soalEssai.length) * 100;
    else { nilaiPG = soalPG.length > 0 ? (benarPG / soalPG.length) * cfg.bobot_pg : 0; nilaiEssai = soalEssai.length > 0 ? (rasioEssaiTotal / soalEssai.length) * cfg.bobot_essai : 0; }
    const nilaiTotal = Math.round(nilaiPG + nilaiEssai);
    await supabase.from("rekap_nilai").insert([{ nis: pesertaAktif.nomor_ujian, nama_santri: pesertaAktif.nama_santri, tingkatan: pesertaAktif.tingkatan || "MI", kelas: pesertaAktif.kelas || "Umum", ruang_ujian: pesertaAktif.ruang_ujian, kategori: sesiUjianPeserta.kategori_aktif, mapel: sesiUjianPeserta.mapel_aktif, nilai_pg: Number(nilaiPG.toFixed(2)), nilai_essai: Number(nilaiEssai.toFixed(2)), nilai: nilaiTotal, detail_essai: detailEssai }]);
    setHasilAkhir({ benarPG, totalPG: soalPG.length, nilaiPG: nilaiPG.toFixed(1), nilaiEssai: nilaiEssai.toFixed(1), nilaiTotal });
    loadAll(); setView("hasil");
  };
  const handleLoginStaff = () => {
    if (staffRole === "admin") {
      if (staffUser === cfg.admin_user && staffPass === cfg.admin_pass) {
        setOperatorAktif({ nama_operator: "Super Admin Pusat", tingkatan_akses: "SEMUA" }); setView("admin"); return;
      }
      const op = operatorList.find((x) => x.username === staffUser && x.password === staffPass);
      if (op) {
        setOperatorAktif(op);
        if (op.tingkatan_akses !== "SEMUA") { setSelectedTingkat(op.tingkatan_akses); setUploadTingkat(op.tingkatan_akses); setFilterSoalTingkat(op.tingkatan_akses); setFilterRekapTingkat(op.tingkatan_akses); }
        setView("admin");
      } else alert("ID atau Kata Sandi Operator salah!");
    } else {
      const g = guruList.find((x) => x.username === staffUser && x.password === staffPass);
      if (g) { setGuruAktif(g); setUploadMapel(g.mapel_diampu); setView("guru"); } else alert("Username/Password Guru salah!");
    }
  };

  const downloadTemplateExcel = (jenis: "admin" | "guru" | "peserta") => {
    let rows: Record<string, string>[] = [];
    let fileName = "template_cat.xlsx";
    if (jenis === "admin") {
      rows = [{ nama_operator: "Operator MI", tingkatan_akses: "MI", username: "op_mi_01", password: "Password123" }];
      fileName = "template_akun_admin_operator.xlsx";
    } else if (jenis === "guru") {
      rows = [{ nama_guru: "Ustadz Ahmad", mapel: "Fiqih", username: "guru_fiqih_01", password: "Password123" }];
      fileName = "template_akun_guru.xlsx";
    } else {
      rows = [{ nomor_ujian: "2026-MI-001", pin_peserta: "1234", nama_santri: "Rendi Pratama", tingkatan: "MI", kelas: "6A", ruang_ujian: "Ruang 01" }];
      fileName = "template_akun_santri.xlsx";
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, fileName);
  };

  const handleImportExcelGuru = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const wb = XLSX.read(evt.target?.result, { type: "binary" });
      const rows: any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      const payload = rows.map((r) => ({ nama_guru: String(r.nama_guru || r.Nama || ""), mapel_diampu: String(r.mapel || r.Mapel || ""), username: String(r.username || r.Username || ""), password: String(r.password || r.Password || "") })).filter((x) => x.username && x.password);
      if (payload.length === 0) return alert("Kolom Excel Guru: nama_guru, mapel, username, password");
      await supabase.from("akun_guru").upsert(payload, { onConflict: "username" });
      alert(`Berhasil mengimpor ${payload.length} akun guru!`); loadAll();
    };
    reader.readAsBinaryString(file); e.target.value = "";
  };

  const handleImportExcelPeserta = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const wb = XLSX.read(evt.target?.result, { type: "binary" });
      const rows: any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      const pick = (row: any, keys: string[]) => {
        for (const k of keys) {
          if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== "") return String(row[k]).trim();
        }
        const lowerMap: Record<string, any> = {};
        Object.keys(row).forEach((key) => { lowerMap[key.toLowerCase().replace(/[^a-z0-9]/g, "")] = row[key]; });
        for (const k of keys) {
          const norm = k.toLowerCase().replace(/[^a-z0-9]/g, "");
          if (lowerMap[norm] !== undefined && lowerMap[norm] !== null && String(lowerMap[norm]).trim() !== "") {
            return String(lowerMap[norm]).trim();
          }
        }
        return "";
      };
      const payload = rows.map((r) => ({
        nomor_ujian: pick(r, ["nomor_ujian", "No_Ujian", "No. Ujian", "Nomor Ujian", "no_ujian"]),
        pin_peserta: pick(r, ["pin_peserta", "PIN", "Pin", "PIN Peserta", "pin"]),
        nama_santri: pick(r, ["nama_santri", "Nama", "Nama Santri", "nama"]),
        tingkatan: pick(r, ["tingkatan", "Tingkatan", "Jenjang"]) || "MI",
        kelas: pick(r, ["kelas", "Kelas"]) || "Umum",
        ruang_ujian: pick(r, ["ruang_ujian", "Ruang", "Ruang Ujian", "Ruang Tes"]) || "Ruang 01",
        kategori_tes: "Ujian Formal Pondok Pesantren"
      })).filter((x) => x.nomor_ujian && x.pin_peserta);
      if (payload.length === 0) return alert("Kolom Excel Peserta: nomor_ujian, pin_peserta, nama_santri, tingkatan, kelas, ruang_ujian");
      const { error } = await supabase.from("peserta_ujian").upsert(payload, { onConflict: "nomor_ujian" });
      if (error) return alert("Gagal menyimpan peserta ke database: " + error.message);
      alert(`Berhasil mengimpor ${payload.length} peserta ujian!`); await loadAll();
    };
    reader.readAsBinaryString(file); e.target.value = "";
  };

  const handleUploadWord = async (e: React.ChangeEvent<HTMLInputElement>, targetTingkat: string, targetKategori: string, targetMapel: string, uploader: string) => {
    const file = e.target.files?.[0]; if (!file) return; setLoading(true);
    try {
      const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      const doc = new DOMParser().parseFromString(result.value, "text/html");
      const parsed: any[] = []; let current: any = null, activeTipe: "PG" | "ESSAY" = "PG", activeArab = false;
      const prosesBlok = (text: string, imgSrc: string | null) => {
        if (/^\[?(PG|PG-ARAB|ESSAI|ESSAY)\]?$/i.test(text)) { if (current) { parsed.push(current); current = null; } const clean = text.replace(/[\[\]]/g, "").toUpperCase(); activeTipe = clean.startsWith("ESS") ? "ESSAY" : "PG"; activeArab = clean === "PG-ARAB"; return; }
        if (/^(\d+[\.\)]\s*|\[(PG|PG-ARAB|ESSAI|ESSAY)\]\s*)/i.test(text) && !/^[A-D]\s*[\.\)]/i.test(text)) {
          if (current) parsed.push(current);
          if (/^\[PG-ARAB\]/i.test(text)) { activeTipe = "PG"; activeArab = true; } else if (/^\[(ESSAI|ESSAY)\]/i.test(text)) { activeTipe = "ESSAY"; activeArab = false; } else if (/^\[PG\]/i.test(text)) { activeTipe = "PG"; activeArab = false; }
          current = { tingkatan: targetTingkat, kategori: targetKategori, mapel: targetMapel, tipe: activeTipe, arab: activeArab, pertanyaan: text.replace(/^\[(PG|PG-ARAB|ESSAI|ESSAY)\]\s*/i, "").replace(/^\d+[\.\)]\s*/, ""), gambar_url: imgSrc, opsi_a: "", opsi_b: "", opsi_c: "", opsi_d: "", kunci: "", guru_uploader: uploader, is_selected: true };
        } else if (current) {
          if (imgSrc) current.gambar_url = imgSrc;
          else if (current.tipe === "PG" && /^A\s*[\.\)]/i.test(text)) current.opsi_a = text;
          else if (current.tipe === "PG" && /^B\s*[\.\)]/i.test(text)) current.opsi_b = text;
          else if (current.tipe === "PG" && /^C\s*[\.\)]/i.test(text)) current.opsi_c = text;
          else if (current.tipe === "PG" && /^D\s*[\.\)]/i.test(text)) current.opsi_d = text;
          else if (/^KUNCI(\s+JAWABAN)?\s*[:=-]/i.test(text)) current.kunci = text.replace(/^KUNCI(\s+JAWABAN)?\s*[:=-]\s*/i, "").trim();
          else if (text) current.pertanyaan += "\n" + text;
        }
      };
      Array.from(doc.body.children).forEach((el) => {
        if (el.tagName === "OL" || el.tagName === "UL") Array.from(el.querySelectorAll("li")).forEach((li, idx) => { const txt = li.textContent?.trim() || ""; const isOpsi = /^[A-D]\s*[\.\)]/i.test(txt) || /^KUNCI/i.test(txt); prosesBlok(isOpsi ? txt : `${idx + 1}. ${txt}`, li.querySelector("img")?.getAttribute("src") || null); });
        else prosesBlok(el.textContent?.trim() || "", el.querySelector("img")?.getAttribute("src") || null);
      });
      if (current) parsed.push(current);
      if (parsed.length === 0) alert("Format tidak terbaca.");
      const rawGabungan = doc.body.textContent || "";

      const kunciPgMap = new Map<number, string>();
      for (const m of rawGabungan.matchAll(/(?:PG_KUNCI|KUNCI_PG)\s*:\s*([^\n]+)/gi)) {
        for (const pair of m[1].split(/[|,]/)) {
          const hit = pair.trim().match(/^(\d+)\s*[:=]\s*([A-Da-d])$/);
          if (hit) kunciPgMap.set(Number(hit[1]), hit[2].toUpperCase());
        }
      }

      const kunciEsaiMap = new Map<number, string[]>();
      for (const m of rawGabungan.matchAll(/ESAI_(\d+)\s*:\s*[^\n]*(?:kata_kunci|poin_kunci)\s*=\s*([^|\n]+)/gi)) {
        const no = Number(m[1]);
        const kw = m[2].split(/[;|]/).map((s) => s.trim()).filter(Boolean);
        if (kw.length > 0) kunciEsaiMap.set(no, kw);
      }

      parsed.forEach((x: any, i: number) => {
        const no = Number(x?.nomor) || i + 1;
        if (x?.tipe === "PG") {
          const kandidat = String(x?.kunci || kunciPgMap.get(no) || "").trim().charAt(0).toUpperCase();
          if (/^[A-D]$/.test(kandidat)) x.kunci = kandidat;
        } else {
          const kwExisting = Array.isArray(x?.kata_kunci) ? x.kata_kunci.filter(Boolean) : [];
          const kwMap = kunciEsaiMap.get(no) || [];
          const kwKunci = typeof x?.kunci === "string" && x.kunci.trim() ? [x.kunci.trim()] : [];
          const finalKw = kwExisting.length > 0 ? kwExisting : kwMap.length > 0 ? kwMap : kwKunci;
          if (finalKw.length > 0) {
            x.kata_kunci = finalKw;
            if (!x.kunci) x.kunci = finalKw.join("; ");
          }
        }
      });

      const tanpaKunci = parsed.filter((x: any, i: number) => {
        const no = Number(x?.nomor) || i + 1;
        if (x?.tipe === "PG") {
          return !/^[A-D]$/i.test(String(x?.kunci || "").trim().charAt(0));
        }
        const kw = Array.isArray(x?.kata_kunci) ? x.kata_kunci.filter(Boolean) : [];
        return kw.length === 0 && !String(x?.kunci || "").trim();
      });
      if (tanpaKunci.length > 0) {
        const rincian = tanpaKunci.map((x: any, i: number) => `${x?.tipe || "SOAL"} #${x?.nomor || i + 1}`).join(", ");
        alert(
          `UPLOAD DITOLAK: ${tanpaKunci.length} soal belum memiliki Kunci Jawaban valid (${rincian}). Periksa kembali file Word Anda.`
        );
        return;
      }
        parsed.forEach((x) => { if (x.tipe === "PG") x.kunci = x.kunci.trim().charAt(0).toUpperCase(); });
        const { error } = await supabase.from("soal_ujian").insert(parsed); if (error) alert(error.message); else { alert(`Berhasil mengunggah ${parsed.length} soal (${targetTingkat} - ${targetMapel})!`); loadAll(); }
    } finally { setLoading(false); e.target.value = ""; }
  };

  const [fileDocxSoal, setFileDocxSoal] = useState<File | null>(null);
  const [fileCsvKunci, setFileCsvKunci] = useState<File | null>(null);
  const [sedangImpor2File, setSedangImpor2File] = useState(false);

  const handleImportPaket2File = async () => {
    if (!uploadMapel?.trim()) {
      alert("Isi nama Mapel tujuan terlebih dahulu agar soal tidak salah masuk!");
      return;
    }
    if (!fileDocxSoal || !fileCsvKunci) {
      alert("Pilih kedua file dulu: file soal (.docx) dan file kunci (.csv).");
      return;
    }
    const ok = window.confirm(
      `Konfirmasi Impor Paket 2 File:\n• Tingkatan: ${uploadTingkat || "-"}\n• Paket/Kategori: ${uploadKategori || "-"}\n• Mapel: ${uploadMapel || "-"}\n• File Soal: ${fileDocxSoal.name}\n• File Kunci: ${fileCsvKunci.name}`
    );
    if (!ok) return;

    setSedangImpor2File(true);
    try {
      const teksCsv = await fileCsvKunci.text();
      const kunciMap = parseKunciCsv(teksCsv);
      const buf = await fileDocxSoal.arrayBuffer();
      const { value: rawDocxText } = await mammoth.extractRawText({ arrayBuffer: buf });

      const { items, bermasalah } = gabungkanSoalDanKunci(rawDocxText, kunciMap, {
        tingkatan: uploadTingkat || "Ulya",
        kelas: uploadKategori || "",
        mapel: uploadMapel.trim(),
        ruang_ujian: "",
      });

      if (bermasalah.length > 0) {
        alert(
          `UPLOAD DITOLAK: Ditemukan ${bermasalah.length} masalah:\n- ` +
            bermasalah.slice(0, 10).join("\n- ")
        );
        return;
      }
      if (items.length === 0) {
        alert("Tidak ada soal yang terbaca dari file .docx.");
        return;
      }

      const payload = items.map((s) => ({
        tingkatan: s.tingkatan || uploadTingkat || "Ulya",
        kategori: uploadKategori || "Ujian Formal Pondok Pesantren",
        mapel: s.mapel,
        tipe: s.tipe,
        pertanyaan: s.pertanyaan,
        opsi_a: s.opsi_a,
        opsi_b: s.opsi_b,
        opsi_c: s.opsi_c,
        opsi_d: s.opsi_d,
        kunci: s.kunci,
        kata_kunci: s.kata_kunci,
        bobot: s.bobot,
        is_selected: true,
      }));

      const { error } = await supabase.from("soal_ujian").insert(payload);
      if (error) {
        alert("Gagal simpan ke Supabase: " + error.message);
        return;
      }

      alert(`Berhasil mengimpor ${payload.length} soal (${uploadTingkat} - ${uploadMapel})!`);
      setFileDocxSoal(null);
      setFileCsvKunci(null);
      loadAll();
    } catch (err) {
      alert("Gagal memproses 2 file: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSedangImpor2File(false);
    }
  };

  const simpanPengaturanPusat = async () => { await supabase.from("pengaturan_pusat").update(cfg).eq("id", 1); alert("Pengaturan disimpan!"); loadAll(); };
  const hapusRekapBaris = async (row: any) => {
    const label = `${row.nis || "-"} - ${row.nama_santri || "Peserta"} (${row.mapel || "-"}, nilai ${row.nilai ?? 0})`;
    if (!confirm(`Hapus data rekap/ranking ini?
${label}`)) return;
    const { error } = await supabase.from("rekap_nilai").delete().eq("id", row.id);
    if (error) return alert("Gagal menghapus data: " + error.message);
    await loadAll();
  };

  const resetSemuaRekap = async () => {
    if (!confirm("PERINGATAN: Hapus SEMUA data rekap/ranking (termasuk data uji coba)?")) return;
    if (!confirm("Konfirmasi kedua: lanjutkan mengosongkan seluruh tabel rekap_nilai?")) return;
    const { error } = await supabase.from("rekap_nilai").delete().not("id", "is", null);
    if (error) return alert("Gagal mengosongkan ranking: " + error.message);
    alert("Seluruh data rekap/ranking berhasil dikosongkan!");
    await loadAll();
  };
  const daftarMapelTersedia = Array.from(new Set([...allQuestions.map((q) => q.mapel).filter(Boolean), ...mapelTambahan]));
  const soalTersaring = allQuestions.filter((q) => (filterSoalTingkat === "SEMUA" || (q.tingkatan || "MI") === filterSoalTingkat) && (filterSoalKategori === "SEMUA" || q.kategori === filterSoalKategori) && (filterSoalMapel === "SEMUA" || q.mapel === filterSoalMapel));
  const rekapTersaring = [...rekapNilai].filter((r) => (filterRekapTingkat === "SEMUA" || (r.tingkatan || "MI") === filterRekapTingkat) && (filterRuang === "SEMUA" || r.ruang_ujian === filterRuang) && (filterKelas === "SEMUA" || (r.kelas || "Umum") === filterKelas)).sort((a, b) => Number(b.nilai) - Number(a.nilai));
  const handleDownloadExcel = () => {
    const rows = rekapTersaring.map((r, i) => ({ Rank: i + 1, No_Ujian: r.nis, Nama: r.nama_santri, Tingkatan: r.tingkatan || "MI", Kelas: r.kelas || "Umum", Ruang: r.ruang_ujian, Mapel: r.mapel, Total: r.nilai, Ket: r.nilai >= cfg.kkm ? "LULUS" : "REMEDIAL" }));
    const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ranking"); XLSX.writeFile(wb, `Ranking_${filterRekapTingkat}_${filterKelas}.xlsx`);
  };
  const formatWaktu = (d: number) => `${String(Math.floor(d / 60)).padStart(2, "0")}:${String(d % 60).padStart(2, "0")}`;
  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 font-sans">
      <header className="bg-emerald-950 text-white border-b-4 border-orange-600 shadow">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="Logo" className="w-12 h-12 rounded-full object-cover bg-white p-0.5 border-2 border-orange-500" />
            <div><h1 className="font-bold text-base md:text-xl">{cfg.nama_pondok}</h1><p className="text-xs text-emerald-200">{cfg.sub_judul}</p></div>
          </div>
          {view !== "ujian" && (
            <div className="flex gap-2">
              <button onClick={() => setView("login_staff")} className="px-3 py-1.5 text-xs bg-orange-600 rounded font-bold">Login Guru / Operator</button>
              <button onClick={() => setView("psikotes")} className="px-3 py-1.5 text-xs bg-teal-700 hover:bg-teal-600 rounded font-bold">Tes Psikologi & Bakat</button>
            </div>
          )}
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4 md:p-6">
        {view === "psikotes" && <ModulPsikotes onClose={() => setView("portal")} />}
        {view === "portal" && (
          <div className="grid md:grid-cols-5 gap-6 mt-2">
            <div className="md:col-span-3 bg-white p-6 rounded-xl shadow border space-y-4">
              <div className="flex gap-2 border-b pb-3 overflow-x-auto">{infoList.map((inf, idx) => (<button key={inf.id} onClick={() => setActiveInfoIdx(idx)} className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${activeInfoIdx === idx ? "bg-emerald-800 text-white" : "bg-stone-100"}`}>{inf.judul_fitur}</button>))}</div>
              {infoList[activeInfoIdx] && (<div><h3 className="text-base font-bold text-emerald-950 mb-1">{infoList[activeInfoIdx].judul_fitur}</h3><div className="text-sm whitespace-pre-line bg-stone-50 p-3.5 rounded-lg border">{infoList[activeInfoIdx].isi_fitur}</div></div>)}
              <div>
                <h4 className="text-xs font-bold uppercase text-stone-500 mb-2">Jadwal Ujian Aktif Serentak Hari Ini:</h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {sesiList.map((s) => (
                    <div key={s.id} className="p-2.5 rounded border bg-emerald-50/60 flex justify-between items-center">
                      <div><b>{s.tingkatan}</b>: {s.mapel_aktif}</div>
                      <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${s.status_ujian === "DIBUKA" ? "bg-emerald-700 text-white" : "bg-red-600 text-white"}`}>{s.status_ujian}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="md:col-span-2 bg-white p-6 rounded-xl shadow border h-fit">
              <h2 className="text-lg font-bold text-emerald-950 border-b pb-2 mb-4">Verifikasi Peserta CAT</h2>
              <input value={noUjian} onChange={(e) => setNoUjian(e.target.value)} placeholder="Nomor Ujian / Pendaftaran" className="w-full border p-2.5 rounded mb-3 text-sm" />
              <input type="password" value={pinPeserta} onChange={(e) => setPinPeserta(e.target.value)} placeholder="PIN Peserta" className="w-full border p-2.5 rounded mb-3 text-sm" />
              <input value={pinRuangInput} onChange={(e) => setPinRuangInput(e.target.value)} placeholder="PIN Ruang Ujian (Dari Pengawas)" className="w-full border p-2.5 rounded mb-4 text-sm font-mono" />
              <button onClick={handleLoginPeserta} className="w-full bg-emerald-800 text-white font-bold py-2.5 rounded-lg">Masuk & Mulai Ujian CAT</button>
            </div>
          </div>
        )}
        {view === "ujian" && examQuestions[currentIdx] && (
          <div className="space-y-4">
            <div className="bg-white p-3.5 rounded-xl shadow border flex flex-wrap justify-between items-center gap-2 text-xs">
              <div>Peserta: <b>{pesertaAktif?.nama_santri}</b> ({pesertaAktif?.tingkatan} • {pesertaAktif?.kelas}) • <b>{pesertaAktif?.ruang_ujian}</b></div>
              <div className="flex items-center gap-2"><span className="bg-red-100 text-red-800 border border-red-300 px-2.5 py-1 rounded font-bold">Mode Anti-Curang Aktif</span><span className={`px-2.5 py-1 rounded font-bold border ${camAktif ? "bg-emerald-100 text-emerald-900 border-emerald-300" : "bg-amber-100 text-amber-900 border-amber-300"}`}>{camAktif ? "On-Cam Aktif" : "On-Cam Menunggu"}</span><video ref={videoCamRef} muted playsInline className="hidden" /><canvas ref={canvasCamRef} className="hidden" /><div className="font-mono text-base font-extrabold text-white bg-orange-600 px-4 py-1 rounded-lg">WAKTU: {formatWaktu(sisaDetik)}</div></div>
            </div>
            <div className="grid md:grid-cols-4 gap-4">
              <div className="md:col-span-3 bg-white p-6 rounded-xl shadow border">
                <div className="flex justify-between border-b pb-3 mb-4 text-xs font-bold"><span className="bg-emerald-900 text-white px-3 py-1 rounded">SOAL {currentIdx + 1}/{examQuestions.length}</span><span>{sesiUjianPeserta?.mapel_aktif}</span></div>
                {examQuestions[currentIdx].gambar_url && <img src={examQuestions[currentIdx].gambar_url} alt="Soal" className="max-h-64 rounded border mb-4 mx-auto" />}
                <div className={`text-base font-medium mb-6 whitespace-pre-line ${examQuestions[currentIdx].arab ? "text-right text-2xl font-serif" : ""}`}>{formatSoalRapi(examQuestions[currentIdx].pertanyaan)}</div>
                {examQuestions[currentIdx].tipe === "PG" ? (
                  <div className="space-y-2">{[examQuestions[currentIdx].opsi_a, examQuestions[currentIdx].opsi_b, examQuestions[currentIdx].opsi_c, examQuestions[currentIdx].opsi_d].filter(Boolean).map((op, i) => {
                    const h = op.charAt(0).toUpperCase();
                    return <button key={i} onClick={() => setAnswers({ ...answers, [examQuestions[currentIdx].id]: h })} className={`w-full text-left p-3 rounded-lg border ${answers[examQuestions[currentIdx].id] === h ? "bg-emerald-800 text-white font-semibold" : "hover:bg-stone-50"}`}>{op}</button>;
                  })}</div>
                ) : (<textarea rows={5} value={answers[examQuestions[currentIdx].id] || ""} onChange={(e) => setAnswers({ ...answers, [examQuestions[currentIdx].id]: e.target.value })} placeholder="Ketik jawaban essai Anda..." className="w-full border p-3 rounded-lg text-sm" />)}
                <div className="flex flex-wrap justify-between gap-2 mt-6 pt-4 border-t text-xs font-bold">
                  <button disabled={currentIdx === 0} onClick={() => setCurrentIdx(currentIdx - 1)} className="px-4 py-2 bg-stone-200 rounded disabled:opacity-40">← Sebelumnya</button>
                  <button onClick={() => setRaguList({ ...raguList, [examQuestions[currentIdx].id]: !raguList[examQuestions[currentIdx].id] })} className="px-4 py-2 bg-amber-400 rounded">⚑ Ragu-Ragu</button>
                  {currentIdx < examQuestions.length - 1 ? <button onClick={() => setCurrentIdx(currentIdx + 1)} className="px-4 py-2 bg-emerald-800 text-white rounded">Selanjutnya →</button> : <button onClick={() => selesaikanUjian(false)} className="px-5 py-2 bg-orange-600 text-white rounded">Selesai Ujian</button>}
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl shadow border h-fit">
                <h3 className="text-xs font-bold uppercase text-stone-500 mb-3">Navigasi Nomor</h3>
                <div className="grid grid-cols-5 gap-1.5">{examQuestions.map((q, idx) => (<button key={q.id} onClick={() => setCurrentIdx(idx)} className={`py-2 rounded text-xs font-bold border ${currentIdx === idx ? "ring-2 ring-orange-600" : ""} ${raguList[q.id] ? "bg-amber-400" : answers[q.id] ? "bg-emerald-700 text-white" : "bg-stone-100"}`}>{idx + 1}</button>))}</div>
              </div>
            </div>
          </div>
        )}
        {view === "hasil" && hasilAkhir && (
          <div className="max-w-md mx-auto bg-white p-6 rounded-xl shadow border text-center mt-6">
            <h2 className="text-xl font-bold">{pesertaAktif?.nama_santri}</h2>
            <p className="text-xs text-stone-500 mb-4">{pesertaAktif?.nomor_ujian} • {pesertaAktif?.tingkatan} ({pesertaAktif?.kelas})</p>
            {cfg.tampil_nilai_langsung ? (<div className="p-4 bg-emerald-50 border rounded-xl mb-4"><p className="text-xs font-bold">NILAI AKHIR</p><p className="text-5xl font-extrabold text-emerald-950">{hasilAkhir.nilaiTotal}</p><p className="text-xs mt-1">PG: {hasilAkhir.nilaiPG} | Essai: {hasilAkhir.nilaiEssai}</p></div>) : (<p className="p-4 bg-stone-100 rounded text-xs mb-4">Jawaban tersimpan.</p>)}
            <button onClick={() => setView("portal")} className="w-full py-2.5 bg-emerald-900 text-white rounded-lg text-xs font-bold">Selesai & Keluar</button>
          </div>
        )}
        {view === "login_staff" && (
          <div className="max-w-sm mx-auto bg-white p-6 rounded-xl shadow border mt-6">
            <h2 className="text-lg font-bold mb-3">Login Pengelola</h2>
            <div className="grid grid-cols-2 gap-2 mb-4">
              <button onClick={() => setStaffRole("admin")} className={`py-2 text-xs font-bold rounded ${staffRole === "admin" ? "bg-emerald-900 text-white" : "bg-stone-100"}`}>Operator Admin</button>
              <button onClick={() => setStaffRole("guru")} className={`py-2 text-xs font-bold rounded ${staffRole === "guru" ? "bg-orange-600 text-white" : "bg-stone-100"}`}>Guru Mapel</button>
            </div>
            <input value={staffUser} onChange={(e) => setStaffUser(e.target.value)} placeholder="Username" className="w-full border p-2.5 rounded mb-3 text-sm" />
            <input type="password" value={staffPass} onChange={(e) => setStaffPass(e.target.value)} placeholder="Password" className="w-full border p-2.5 rounded mb-4 text-sm" />
            <button onClick={handleLoginStaff} className="w-full bg-emerald-900 text-white font-bold py-2.5 rounded-lg text-sm">Masuk</button>
          </div>
        )}
        {view === "guru" && guruAktif && (
          <div className="bg-white p-6 rounded-xl shadow border space-y-4">
            <div className="flex justify-between items-center border-b pb-3"><h2 className="font-bold">Guru: {guruAktif.nama_guru} ({guruAktif.mapel_diampu})</h2><button onClick={() => setView("portal")} className="px-3 py-1 bg-stone-200 rounded text-xs font-bold">Logout</button></div>
            <div className="text-[11px] text-stone-700 bg-white/90 border border-amber-200 rounded p-2 mb-1.5">
                      <b>Format .docx (Kunci di Akhir):</b> Soal 1..N lalu blok <code>KUNCI_PG: 1=A, 2=C</code> &amp; <code>KUNCI_ESAI: 6 | poin_kunci: inti 1; inti 2 | bobot: 20</code>.
                    </div>
                    <div className="flex flex-wrap gap-2">
              <select value={uploadTingkat} onChange={(e) => setUploadTingkat(e.target.value)} className="border p-2 rounded text-sm font-bold"><option>MI</option><option>Wustho</option><option>Ulya</option><option>Umum / PSB</option></select>
              <select value={uploadKategori} onChange={(e) => setUploadKategori(e.target.value)} className="border p-2 rounded text-sm"><option>Ujian Formal Pondok Pesantren</option><option>Ujian Diniyyah</option><option>Tes Minat dan Bakat (PSB)</option><option>Asesmen Psikologi & Kepribadian Santri</option></select>
              <input type="file" accept=".docx" disabled={loading} onChange={(e) => handleUploadWord(e, uploadTingkat, uploadKategori, guruAktif.mapel_diampu, guruAktif.nama_guru)} className="text-xs" />
            </div>
            <div className="max-h-64 overflow-y-auto border rounded divide-y text-xs">{allQuestions.filter((q) => q.mapel.toLowerCase() === guruAktif.mapel_diampu.toLowerCase()).map((q) => (<div key={q.id} className="p-2.5 flex justify-between"><span><b>[{q.tingkatan || "MI"} • {q.tipe}]</b> {formatSoalRapi(q.pertanyaan).slice(0, 100)}</span><button onClick={async () => { await supabase.from("soal_ujian").delete().eq("id", q.id); loadAll(); }} className="text-red-600 font-bold">Hapus</button></div>))}</div>
          </div>
        )}
        {view === "admin" && (
          <div className="space-y-4">
            {Object.keys(terkunciCurangMap).length > 0 && (
              <div className="bg-red-50 border-2 border-red-400 p-4 rounded-xl shadow space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-red-900">
                    Peringatan Anti-Curang: {Object.keys(terkunciCurangMap).length} Peserta Terkunci Karena Keluar Layar/Tab
                  </h3>
                  <span className="text-xs text-red-700 font-medium">
                    Berikan teguran/peringatan terlebih dahulu sebelum membuka blokir.
                  </span>
                </div>
                <div className="divide-y divide-red-200 bg-white rounded-lg border border-red-200 text-xs">
                  {Object.entries(terkunciCurangMap).map(([noUjianKunci, detail]) => (
                    <div key={noUjianKunci} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <b className="text-red-950 font-mono">{noUjianKunci}</b> — {detail.alasan}{" "}
                        <span className="text-stone-500">(Pukul {detail.waktu})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTerkunciCurangMap((prev) => {
                            const next = { ...prev };
                            delete next[noUjianKunci];
                            return next;
                          });
                          pantauChannelRef.current?.send({
                            type: "broadcast",
                            event: "buka_blokir",
                            payload: { nomor_ujian: noUjianKunci },
                          });
                        }}
                        className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded"
                      >
                        Buka Blokir / Aktifkan Kembali
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="bg-white p-3 rounded-xl shadow border flex flex-wrap justify-between items-center gap-2">
              <div className="flex flex-wrap gap-1.5">{[{ id: 1, l: "1. Tampilan" }, { id: 2, l: "2. Penilaian" }, { id: 3, l: "3. Bank Soal" }, { id: 4, l: "4. Sesi Serentak" }, { id: 5, l: "5. Operator, Guru & Peserta" }, { id: 6, l: "6. Ranking" }, { id: 7, l: "7. E-Rapor" }, { id: 8, l: "8. Pemantau Live" }].map((t) => (<button key={t.id} onClick={() => setAdminTab(t.id)} className={`px-3 py-1.5 rounded text-xs font-bold ${adminTab === t.id ? "bg-emerald-900 text-white" : "bg-stone-100"}`}>{t.l}</button>))}</div>
              <div className="flex items-center gap-2 text-xs"><span className="font-bold text-emerald-900">[{operatorAktif?.nama_operator}]</span><button onClick={() => setView("portal")} className="px-3 py-1.5 bg-red-600 text-white rounded font-bold">Logout</button></div>
            </div>
            {adminTab === 1 && (
              <div className="bg-white p-5 rounded-xl shadow border space-y-4 text-xs">
                <div className="grid md:grid-cols-2 gap-3"><input value={cfg.nama_pondok} onChange={(e) => setCfg({ ...cfg, nama_pondok: e.target.value })} placeholder="Nama Pondok" className="border p-2 rounded" /><input value={cfg.sub_judul} onChange={(e) => setCfg({ ...cfg, sub_judul: e.target.value })} placeholder="Sub Judul" className="border p-2 rounded" /></div>
                <button onClick={simpanPengaturanPusat} className="px-4 py-2 bg-emerald-800 text-white font-bold rounded">Simpan Kop</button>
                <div className="grid md:grid-cols-3 gap-2 pt-3 border-t"><input value={newJudulInfo} onChange={(e) => setNewJudulInfo(e.target.value)} placeholder="Judul Menu Portal" className="border p-2 rounded" /><input value={newIsiInfo} onChange={(e) => setNewIsiInfo(e.target.value)} placeholder="Isi Tata Tertib" className="border p-2 rounded" /><button onClick={async () => { if (!newJudulInfo) return; await supabase.from("info_portal").insert([{ judul_fitur: newJudulInfo, isi_fitur: newIsiInfo, urutan: infoList.length + 1 }]); setNewJudulInfo(""); setNewIsiInfo(""); loadAll(); }} className="bg-orange-600 text-white font-bold rounded px-3">+ Tambah</button></div>
                {infoList.map((inf) => (<div key={inf.id} className="p-2 border rounded flex justify-between"><span><b>{inf.judul_fitur}:</b> {inf.isi_fitur}</span><button onClick={async () => { await supabase.from("info_portal").delete().eq("id", inf.id); loadAll(); }} className="text-red-600 font-bold">Hapus</button></div>))}
              </div>
            )}
            {adminTab === 2 && (
              <div>
              <div className="mb-4 p-3.5 rounded-xl border border-emerald-300 bg-emerald-50/70 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-emerald-950">
                    Ringkasan KKM Terpisah per Kelas (Prioritas E-Rapor)
                  </div>
                  <div className="text-stone-600">
                    Mapel aktif: <b>{mapelSesiTerkunci}</b> • Tingkatan: <b>{tingkatSesiTerkunci}</b>
                  </div>
                </div>
                <div className="grid md:grid-cols-3 gap-2">
                  {Object.entries(pinRuangUjian).map(([ruang, ruangCfg]) => {
                    const kunci = buatKunciKelasMapel(
                      tingkatSesiTerkunci,
                      kategoriSesiTerkunci,
                      ruangCfg.kelas,
                      mapelSesiTerkunci
                    );
                    const kkmKelas = ambilKkmTerintegrasi(
                      tingkatSesiTerkunci,
                      kategoriSesiTerkunci,
                      ruangCfg.kelas,
                      mapelSesiTerkunci
                    );
                    return (
                      <div key={ruang} className="bg-white border rounded-lg px-3 py-2 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-stone-800">{ruangCfg.kelas}</div>
                          <div className="text-[10px] text-stone-500">{ruang} • PIN {ruangCfg.pin}</div>
                        </div>
                        <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-900 font-bold">
                          KKM {kkmKelas}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
        <div className="bg-white p-5 rounded-xl shadow border space-y-4 text-xs">
                <div className="grid md:grid-cols-4 gap-3"><div><label className="font-bold">Bobot PG (%)</label><input type="number" value={cfg.bobot_pg} onChange={(e) => setCfg({ ...cfg, bobot_pg: Number(e.target.value), bobot_essai: 100 - Number(e.target.value) })} className="w-full border p-2 rounded" /></div><div><label className="font-bold">Bobot Essai (%)</label><input type="number" value={cfg.bobot_essai} onChange={(e) => setCfg({ ...cfg, bobot_essai: Number(e.target.value), bobot_pg: 100 - Number(e.target.value) })} className="w-full border p-2 rounded" /></div><div><label className="font-bold">KKM</label><input type="number" value={cfg.kkm} onChange={(e) => setCfg({ ...cfg, kkm: Number(e.target.value) })} className="w-full border p-2 rounded" /></div><div><label className="font-bold">Tampil Nilai?</label><select value={cfg.tampil_nilai_langsung ? "1" : "0"} onChange={(e) => setCfg({ ...cfg, tampil_nilai_langsung: e.target.value === "1" })} className="w-full border p-2 rounded"><option value="1">Ya</option><option value="0">Tidak</option></select></div></div>
                <button onClick={simpanPengaturanPusat} className="px-4 py-2 bg-emerald-800 text-white font-bold rounded">Simpan Penilaian</button>
              </div>
              </div>
            )}
            {adminTab === 3 && (
              <>
              <div className="mb-3 p-3 rounded-lg border border-emerald-200 bg-emerald-50/70 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-950">PIN Ruang Ujian (3 Ruang Paralel) & 1 Mapel Terkunci</span>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(pinRuangUjian).map(([ruang, cfg]) => (
                      <button
                        key={ruang}
                        type="button"
                        onClick={() => terapkanPresetRuang(ruang)}
                        className={`px-2.5 py-1 rounded font-bold border ${
                          ruangAktifUpload === ruang
                            ? "bg-emerald-800 text-white border-emerald-900"
                            : "bg-white text-stone-800 border-stone-300"
                        }`}
                      >
                        {ruang} ({cfg.kelas}) • PIN: {cfg.pin}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid md:grid-cols-3 gap-2">
                  {Object.entries(pinRuangUjian).map(([ruang, cfg]) => (
                    <div key={ruang} className="bg-white border rounded p-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold">{ruang} — {cfg.kelas}</div>
                        <div className="text-[11px] text-stone-500">Kunci: {buatKunciPaketSoal("Ulya", mapelSesiTerkunci)}</div>
                      </div>
                      <input
                        type="text"
                        value={cfg.pin}
                        onChange={(e) =>
                          setPinRuangUjian((prev) => ({
                            ...prev,
                            [ruang]: { ...prev[ruang], pin: e.target.value.toUpperCase() },
                          }))
                        }
                        className="w-24 border rounded px-2 py-1 font-mono font-bold text-center"
                        aria-label={`PIN ${ruang}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-white p-5 rounded-xl shadow border space-y-4 text-xs">
                <div className="p-3 bg-stone-50 border rounded-lg grid md:grid-cols-3 gap-2">
                  <div><label className="font-bold">Filter Tingkatan</label><select value={filterSoalTingkat} onChange={(e) => setFilterSoalTingkat(e.target.value)} className="w-full border p-2 rounded bg-white"><option value="SEMUA">Semua Tingkatan</option><option>MI</option><option>Wustho</option><option>Ulya</option><option>Umum / PSB</option></select></div>
                  <div><label className="font-bold">Filter Kategori Ujian</label><select value={filterSoalKategori} onChange={(e) => setFilterSoalKategori(e.target.value)} className="w-full border p-2 rounded bg-white"><option value="SEMUA">Semua Kategori</option><option>Ujian Formal Pondok Pesantren</option><option>Ujian Diniyyah</option><option>Tes Minat dan Bakat (PSB)</option><option>Asesmen Psikologi & Kepribadian Santri</option></select></div>
                  <div><label className="font-bold">Filter Mapel (Sudah Diupload)</label><select value={filterSoalMapel} onChange={(e) => setFilterSoalMapel(e.target.value)} className="w-full border p-2 rounded bg-white"><option value="SEMUA">Semua Mapel ({daftarMapelTersedia.length})</option>{daftarMapelTersedia.map((m) => (<option key={m} value={m}>{m}</option>))}</select></div>
                </div>
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg grid md:grid-cols-4 gap-2 items-end">
                  <div><label className="font-bold">Tingkat Upload</label><select value={uploadTingkat} onChange={(e) => setUploadTingkat(e.target.value)} className="w-full border p-2 rounded bg-white"><option>MI</option><option>Wustho</option><option>Ulya</option><option>Umum / PSB</option></select></div>
                  <div><label className="font-bold">Kategori Upload</label><select value={uploadKategori} onChange={(e) => setUploadKategori(e.target.value)} className="w-full border p-2 rounded bg-white"><option>Ujian Formal Pondok Pesantren</option><option>Ujian Diniyyah</option><option>Tes Minat dan Bakat (PSB)</option><option>Asesmen Psikologi & Kepribadian Santri</option></select></div>
                  <div className="space-y-1.5">
                    <label className="font-bold block">Nama Mapel</label>
                    <input
                      type="text"
                      value={cariMapelUpload}
                      onChange={(e) => setCariMapelUpload(e.target.value)}
                      placeholder="Cari mapel..."
                      className="w-full border p-1.5 rounded bg-white text-xs"
                    />
                    <select
                      value={modeMapelLainnya ? "__LAINNYA__" : (uploadMapel || "")}
                      onChange={(e) => {
                        if (e.target.value === "__LAINNYA__") {
                          setModeMapelLainnya(true);
                          setInputMapelBaru("");
                        } else {
                          setModeMapelLainnya(false);
                          setUploadMapel(e.target.value);
                        }
                      }}
                      className="w-full border p-2 rounded bg-white text-xs font-semibold"
                    >
                      <option value="">-- Pilih Mapel --</option>
                      {daftarMapelUploadTersaring.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                      <option value="__LAINNYA__">+ Lainnya (Input Manual)</option>
                    </select>
                    {modeMapelLainnya && (
                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={inputMapelBaru}
                          onChange={(e) => setInputMapelBaru(e.target.value)}
                          placeholder="Ketik mapel baru..."
                          className="flex-1 border p-1.5 rounded bg-amber-50 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => simpanMapelUploadBaru(inputMapelBaru)}
                          className="px-2.5 py-1.5 rounded bg-emerald-800 text-white text-xs font-bold"
                        >
                          Simpan
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <div className="p-2.5 rounded border border-amber-300 bg-amber-50 text-xs text-amber-950">
                      <p className="font-bold">Target Unggah Soal Aktif (Anti-Tercampur):</p>
                      <p>Tingkatan: <b>{uploadTingkat || "-"}</b> • Paket/Kategori: <b>{uploadKategori || "-"}</b> • Mapel: <b>{uploadMapel || "(Belum diisi)"}</b></p>
                      {!uploadMapel?.trim() && <p className="text-red-700 font-bold mt-1">Peringatan: Isi nama Mapel tujuan terlebih dahulu sebelum memilih file .docx!</p>}
                    </div>
                    <input type="file" accept=".docx" onClick={(e) => { if (!uploadMapel?.trim()) { e.preventDefault(); alert("Isi nama Mapel tujuan terlebih dahulu agar soal tidak salah masuk!"); } }} onChange={(e) => { const ok = window.confirm(`Konfirmasi Unggah Soal:\n• Tingkatan: ${uploadTingkat || "-"}\n• Paket/Kategori: ${uploadKategori || "-"}\n• Mapel: ${uploadMapel || "-"}\nPastikan file .docx sesuai dengan target di atas agar soal tidak tercampur.`); if (!ok) { e.target.value = ""; return; } handleUploadWord(e, uploadTingkat, uploadKategori, uploadMapel, operatorAktif?.nama_operator || "Admin"); }} />
                    <div className="mt-3 p-3 rounded-lg border border-dashed border-emerald-500 bg-emerald-50/60 space-y-2 text-xs">
                      <p className="font-bold text-emerald-950">Atau Impor Paket 2 File (.docx Soal + .csv Kunci)</p>
                      <div className="grid gap-2 md:grid-cols-2">
                        <label className="block">
                          <span className="font-semibold block mb-1">1. File Soal (.docx)</span>
                          <input
                            type="file"
                            accept=".docx"
                            onChange={(e) => setFileDocxSoal(e.target.files?.[0] ?? null)}
                            className="w-full rounded border bg-white p-1.5"
                          />
                        </label>
                        <label className="block">
                          <span className="font-semibold block mb-1">2. File Kunci (.csv)</span>
                          <input
                            type="file"
                            accept=".csv"
                            onChange={(e) => setFileCsvKunci(e.target.files?.[0] ?? null)}
                            className="w-full rounded border bg-white p-1.5"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={handleImportPaket2File}
                        disabled={sedangImpor2File || !fileDocxSoal || !fileCsvKunci}
                        className="px-3 py-1.5 rounded bg-emerald-800 text-white font-bold disabled:opacity-50"
                      >
                        {sedangImpor2File ? "Memproses..." : "Gabungkan & Simpan 2 File"}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 border rounded-lg px-3 py-2 mb-2 text-xs">
                  <span>Menampilkan <b>{soalTersaring.length}</b> soal sesuai filter aktif</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={async () => {
                      for (const q of soalTersaring) {
                        await supabase.from("soal_ujian").update({ is_selected: true }).eq("id", q.id);
                      }
                      loadAll();
                    }} className="px-2.5 py-1 bg-emerald-800 text-white rounded font-bold">Pilih Semua Hasil Filter</button>
                    <button type="button" onClick={async () => {
                      for (const q of soalTersaring) {
                        await supabase.from("soal_ujian").update({ is_selected: false }).eq("id", q.id);
                      }
                      loadAll();
                    }} className="px-2.5 py-1 bg-stone-300 text-stone-900 rounded font-bold">Lepas Semua</button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto border rounded divide-y">{soalTersaring.map((q) => (<div key={q.id} className="p-2 flex justify-between"><label className="flex gap-2"><input type="checkbox" checked={q.is_selected !== false} onChange={async (e) => { await supabase.from("soal_ujian").update({ is_selected: e.target.checked }).eq("id", q.id); loadAll(); }} /><span><b>[{q.tingkatan || "MI"} • {q.mapel}]</b> {formatSoalRapi(q.pertanyaan).slice(0, 85)}</span></label><button onClick={async () => { await supabase.from("soal_ujian").delete().eq("id", q.id); loadAll(); }} className="text-red-600 font-bold">Hapus</button></div>))}</div>
              </div>
              </>
            )}
            {adminTab === 4 && (
              <div>
              <div className="mb-4 p-4 rounded-xl border-2 border-emerald-700 bg-emerald-50/60 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm text-emerald-950">Panel Terpadu 3 Ruang &amp; KKM</div>
                  <div className="flex gap-2">
                    <select
                      value={tingkatSesiTerkunci}
                      onChange={(e) => setTingkatSesiTerkunci(e.target.value)}
                      className="border rounded px-2 py-1 bg-white font-semibold"
                    >
                      <option value="Ulya">Ulya</option>
                      <option value="Wustho">Wustho</option>
                      <option value="MI">MI</option>
                    </select>
                    <input
                      type="text"
                      value={mapelSesiTerkunci}
                      onChange={(e) => setMapelSesiTerkunci(e.target.value)}
                      className="border rounded px-2 py-1 bg-white font-semibold"
                      placeholder="Mapel aktif"
                    />
                  </div>
                </div>
                <div className="grid md:grid-cols-3 gap-3">
                  {Object.entries(pinRuangUjian).map(([ruang, ruangCfg]) => {
                    const kunci = buatKunciKelasMapel(tingkatSesiTerkunci, kategoriSesiTerkunci, ruangCfg.kelas, mapelSesiTerkunci);
                    const kkmAktif = ambilKkmTerintegrasi(tingkatSesiTerkunci, kategoriSesiTerkunci, ruangCfg.kelas, mapelSesiTerkunci);
                    return (
                      <div key={ruang} className="bg-white border rounded-lg p-3 space-y-2">
                        <div className="font-bold text-emerald-950">{ruang} • {ruangCfg.kelas}</div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={ruangCfg.pin}
                            onChange={(e) =>
                              setPinRuangUjian((prev) => ({
                                ...prev,
                                [ruang]: { ...prev[ruang], pin: e.target.value.toUpperCase() },
                              }))
                            }
                            className="border rounded px-2 py-1 font-mono font-bold text-center"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={kkmAktif}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              setKkmPerKelasMapel((prev: Record<string, number>) => ({ ...prev, [kunci]: val }));
                            }}
                            className="border rounded px-2 py-1 font-bold text-center"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
        <div className="bg-white p-5 rounded-xl shadow border space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
                  <label className="flex items-center gap-2 text-xs font-bold text-emerald-950 cursor-pointer">
                    <input type="checkbox" checked={acakSoalAktif} onChange={(e) => setAcakSoalAktif(e.target.checked)} />
                    Acak Nomor Soal Antar Santri (Seed per No. Ujian & Mapel)
                  </label>
                  <span className="text-[11px] text-emerald-800">
                    Status saat ini: <b>{acakSoalAktif ? "AKTIF (Urutan beda tiap santri)" : "NONAKTIF (Urutan bank soal)"}</b>
                  </span>
                </div>
                <h3 className="font-bold text-sm text-emerald-950 border-b pb-2">Pengaturan Sesi Ujian Serentak per Tingkatan</h3>
                <div className="my-3 p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-emerald-950">Tambah Mata Pelajaran Dinamis:</span>
                  <input
                    value={inputMapelBaru}
                    onChange={(e) => setInputMapelBaru(e.target.value)}
                    placeholder="Contoh: Nahwu, Sharaf, SKI, Akidah Akhlak..."
                    className="border rounded px-2.5 py-1.5 bg-white min-w-[220px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const bersih = inputMapelBaru.trim();
                      if (!bersih) return;
                      setMapelTambahan((prev) => prev.some((m) => m.toLowerCase() === bersih.toLowerCase()) ? prev : [...prev, bersih]);
                      setInputMapelBaru("");
                    }}
                    className="px-3 py-1.5 bg-emerald-800 text-white font-bold rounded"
                  >
                    + Tambah Mapel
                  </button>
                  {mapelTambahan.length > 0 && (
                    <span className="text-emerald-900">
                      Mapel baru ditambahkan: <b>{mapelTambahan.join(", ")}</b>
                    </span>
                  )}
                </div>
                <div className="grid md:grid-cols-4 gap-3">
                  {sesiList.map((s) => (
                    <div key={s.id} className="p-3.5 border rounded-xl bg-stone-50 space-y-2.5">
                      <div className="font-extrabold text-sm text-emerald-900 border-b pb-1">Tingkat: {s.tingkatan}</div>
                      <div><label className="block font-bold mb-0.5">Kategori Ujian</label><select value={s.kategori_aktif} onChange={(e) => setSesiList(sesiList.map((x) => x.id === s.id ? { ...x, kategori_aktif: e.target.value } : x))} className="w-full border p-1.5 rounded bg-white"><option>Ujian Formal Pondok Pesantren</option><option>Ujian Diniyyah</option><option>Tes Minat dan Bakat (PSB)</option><option>Asesmen Psikologi & Kepribadian Santri</option></select></div>
                      <div><label className="block font-bold mb-0.5">Mata Pelajaran Aktif</label><select value={s.mapel_aktif} onChange={(e) => setSesiList(sesiList.map((x) => x.id === s.id ? { ...x, mapel_aktif: e.target.value } : x))} className="w-full border p-1.5 rounded bg-white"><option value={s.mapel_aktif}>{s.mapel_aktif}</option>{daftarMapelTersedia.map((m) => (<option key={m} value={m}>{m}</option>))}</select></div>
                      <div><label className="block font-bold mb-0.5">PIN Ruang Ujian</label><input value={s.pin_ruang} onChange={(e) => setSesiList(sesiList.map((x) => x.id === s.id ? { ...x, pin_ruang: e.target.value } : x))} className="w-full border p-1.5 rounded bg-white font-mono font-bold text-orange-700" /></div>
                      <div><label className="block font-bold mb-0.5">Durasi Waktu (Menit)</label><input type="number" value={s.durasi_menit} onChange={(e) => setSesiList(sesiList.map((x) => x.id === s.id ? { ...x, durasi_menit: Number(e.target.value) } : x))} className="w-full border p-1.5 rounded bg-white" /></div>
                      <div><label className="block font-bold mb-0.5">Pengacakan Nomor Soal</label><select value={s.acak_soal ? "1" : "0"} onChange={(e) => setSesiList(sesiList.map((x) => x.id === s.id ? { ...x, acak_soal: e.target.value === "1" } : x))} className="w-full border p-1.5 rounded bg-white"><option value="0">Urut Sesuai Naskah</option><option value="1">Acak Nomor Soal</option></select></div>
                      <div><label className="block font-bold mb-0.5">Status Pintu Ujian</label><select value={s.status_ujian} onChange={(e) => setSesiList(sesiList.map((x) => x.id === s.id ? { ...x, status_ujian: e.target.value } : x))} className="w-full border p-1.5 rounded bg-white font-bold"><option value="DIBUKA">DIBUKA (Aktif)</option><option value="DITUTUP">DITUTUP (Terkunci)</option></select></div>
                      <button onClick={async () => { await supabase.from("sesi_tingkatan").update(s).eq("id", s.id); alert(`Sesi tingkat ${s.tingkatan} berhasil diterapkan!`); loadAll(); }} className="w-full py-2 bg-orange-600 text-white font-bold rounded">Terapkan Sesi {s.tingkatan}</button>
                    </div>
                  ))}
                </div>
                <div className="mt-4 p-3.5 rounded-xl border border-red-200 bg-red-50/70 space-y-2 text-xs">
                  <div className="font-bold text-red-900">Kontrol Anti-Cheating: Buka Akses Login Ulang Santri (Setelah Peringatan Lisan Pengawas)</div>
                  {Object.keys(terkunciCurangMap).length === 0 ? (
                    <p className="text-stone-600">Belum ada santri yang otomatis dihentikan akibat keluar layar ujian pada sesi ini.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {Object.entries(terkunciCurangMap).map(([noPeserta, info]) => (
                        <div key={noPeserta} className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded border">
                          <div>
                            <b>No. Ujian: {noPeserta}</b> • Jam: {info.waktu} — <span className="text-red-700">{info.alasan}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setTerkunciCurangMap((prev) => {
                                const salinan = { ...prev };
                                delete salinan[noPeserta];
                                return salinan;
                              });
                              alert(`Akses login ulang untuk peserta ${noPeserta} telah dibuka.`);
                            }}
                            className="px-3 py-1 bg-emerald-700 text-white font-bold rounded"
                          >
                            Izinkan Login Ulang
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              </div>
            )}
            {adminTab === 5 && (
              <div className="grid md:grid-cols-3 gap-4 text-xs">
                <div className="bg-white p-4 rounded-xl shadow border space-y-2">
                  <h3 className="font-bold text-emerald-950 border-b pb-1">1. Buat Akun Operator per Tingkatan</h3>
                  <input value={newOperator.nama_operator} onChange={(e) => setNewOperator({ ...newOperator, nama_operator: e.target.value })} placeholder="Nama Operator" className="w-full border p-2 rounded" />
                  <select value={newOperator.tingkatan_akses} onChange={(e) => setNewOperator({ ...newOperator, tingkatan_akses: e.target.value })} className="w-full border p-2 rounded font-bold"><option value="SEMUA">Semua Tingkatan (Super Admin)</option><option value="MI">Khusus Tingkatan MI</option><option value="Wustho">Khusus Tingkatan Wustho</option><option value="Ulya">Khusus Tingkatan Ulya</option><option value="Umum / PSB">Khusus PSB</option></select>
                  <input value={newOperator.username} onChange={(e) => setNewOperator({ ...newOperator, username: e.target.value })} placeholder="ID / Username Operator" className="w-full border p-2 rounded" />
                  <input value={newOperator.password} onChange={(e) => setNewOperator({ ...newOperator, password: e.target.value })} placeholder="Kata Sandi" className="w-full border p-2 rounded" />
                  <button onClick={async () => { if (!newOperator.username) return; await supabase.from("akun_operator").insert([newOperator]); setNewOperator({ nama_operator: "", tingkatan_akses: "MI", username: "", password: "" }); loadAll(); }} className="w-full py-2 bg-emerald-950 text-white font-bold rounded">+ Simpan Akun Operator</button>
                  <button type="button" onClick={() => downloadTemplateExcel("admin")} className="w-full py-1.5 mt-1.5 bg-emerald-700 text-white text-xs font-bold rounded">Unduh Format Excel Akun Operator (.xlsx)</button>
                  <div className="max-h-36 overflow-y-auto divide-y border rounded">{operatorList.map((o) => (<div key={o.id} className="p-1.5 flex justify-between"><span><b>{o.nama_operator}</b> [{o.tingkatan_akses}]</span><button onClick={async () => { await supabase.from("akun_operator").delete().eq("id", o.id); loadAll(); }} className="text-red-600 font-bold">Hapus</button></div>))}</div>
                </div>
                <div className="bg-white p-4 rounded-xl shadow border space-y-2">
                  <h3 className="font-bold text-emerald-950 border-b pb-1">2. Akun Guru (Excel / Manual)</h3>
                  <div className="p-2 bg-emerald-50 border rounded"><p className="font-bold mb-1">Excel: <code>nama_guru, mapel, username, password</code></p><div className="mb-1.5"><button type="button" onClick={() => downloadTemplateExcel("guru")} className="px-2 py-1 text-xs bg-emerald-700 text-white rounded font-bold">Unduh Format Excel Guru (.xlsx)</button></div>
                    <input type="file" accept=".xlsx,.xls" onChange={handleImportExcelGuru} /></div>
                  <input value={newGuru.nama_guru} onChange={(e) => setNewGuru({ ...newGuru, nama_guru: e.target.value })} placeholder="Nama Guru" className="w-full border p-2 rounded" />
                  <input value={newGuru.mapel_diampu} onChange={(e) => setNewGuru({ ...newGuru, mapel_diampu: e.target.value })} placeholder="Mapel" className="w-full border p-2 rounded" />
                  <div className="grid grid-cols-2 gap-1"><input value={newGuru.username} onChange={(e) => setNewGuru({ ...newGuru, username: e.target.value })} placeholder="User" className="border p-2 rounded" /><input value={newGuru.password} onChange={(e) => setNewGuru({ ...newGuru, password: e.target.value })} placeholder="Pass" className="border p-2 rounded" /></div>
                  <button onClick={async () => { if (!newGuru.nama_guru.trim() || !newGuru.mapel_diampu.trim() || !newGuru.username.trim() || !newGuru.password.trim()) { alert("Lengkapi Nama Guru, Mapel, Username, dan Password!"); return; }
const { error } = await supabase.from("akun_guru").insert([{ nama_guru: newGuru.nama_guru.trim(), mapel_diampu: newGuru.mapel_diampu.trim(), username: newGuru.username.trim(), password: newGuru.password.trim() }]);
if (error) { alert("Gagal menambah guru: " + error.message); return; }
setNewGuru({ username: "", password: "", nama_guru: "", mapel_diampu: "" });
alert("Akun guru berhasil ditambahkan!");
await loadAll(); }} className="w-full py-2 bg-emerald-800 text-white font-bold rounded">+ Simpan Guru</button>
                  <div className="max-h-32 overflow-y-auto divide-y border rounded">{guruList.map((g) => (<div key={g.id} className="p-1.5 flex items-center justify-between gap-2"><span>{g.nama_guru} ({g.mapel_diampu}) — <code className="text-xs">{g.username}</code></span><div className="flex gap-2"><button onClick={async () => { const pw = window.prompt(`Password baru untuk ${g.nama_guru} (${g.username}):`); if (!pw || !pw.trim()) return; const { error } = await supabase.from("akun_guru").update({ password: pw.trim() }).eq("id", g.id); if (error) { alert("Gagal reset password: " + error.message); return; } alert(`Password ${g.nama_guru} berhasil direset!`); await loadAll(); }} className="text-blue-700 font-bold text-xs">Reset Pass</button><button onClick={async () => { await supabase.from("akun_guru").delete().eq("id", g.id); loadAll(); }} className="text-red-600 font-bold text-xs">Hapus</button></div></div>))}</div>
                </div>
                <div className="bg-white p-4 rounded-xl shadow border space-y-2">
                  <h3 className="font-bold text-orange-950 border-b pb-1">3. Peserta & Tingkatan (Excel / Manual)</h3>
                  <div className="p-2 bg-orange-50 border rounded space-y-1.5"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">Excel Peserta: <code>nomor_ujian, pin_peserta, nama_santri, tingkatan, kelas, ruang_ujian</code></p><button type="button" onClick={() => downloadTemplateExcel("peserta")} className="px-2 py-1 text-xs bg-emerald-700 text-white rounded font-bold">Unduh Format .xlsx</button></div><input type="file" accept=".xlsx,.xls" onChange={handleImportExcelPeserta} /></div>
                  <div className="grid grid-cols-2 gap-1"><input value={newPeserta.nomor_ujian} onChange={(e) => setNewPeserta({ ...newPeserta, nomor_ujian: e.target.value })} placeholder="No. Ujian" className="border p-2 rounded" /><input value={newPeserta.pin_peserta} onChange={(e) => setNewPeserta({ ...newPeserta, pin_peserta: e.target.value })} placeholder="PIN" className="border p-2 rounded" /></div>
                  <input value={newPeserta.nama_santri} onChange={(e) => setNewPeserta({ ...newPeserta, nama_santri: e.target.value })} placeholder="Nama Santri" className="w-full border p-2 rounded" />
                  <div className="grid grid-cols-3 gap-1"><select value={newPeserta.tingkatan} onChange={(e) => setNewPeserta({ ...newPeserta, tingkatan: e.target.value })} className="border p-2 rounded"><option>MI</option><option>Wustho</option><option>Ulya</option><option>Umum / PSB</option></select><input value={newPeserta.kelas} onChange={(e) => setNewPeserta({ ...newPeserta, kelas: e.target.value })} placeholder="Kelas" className="border p-2 rounded" /><input value={newPeserta.ruang_ujian} onChange={(e) => setNewPeserta({ ...newPeserta, ruang_ujian: e.target.value })} placeholder="Ruang" className="border p-2 rounded" /></div>
                  <button onClick={async () => { await supabase.from("peserta_ujian").insert([newPeserta]); setNewPeserta({ nomor_ujian: "", pin_peserta: "", nama_santri: "", tingkatan: "MI", kelas: "1 MI", ruang_ujian: "Ruang 01", kategori_tes: "Ujian Formal Pondok Pesantren" }); loadAll(); }} className="w-full py-2 bg-orange-600 text-white font-bold rounded">+ Simpan Peserta</button>
                  <div className="max-h-32 overflow-y-auto divide-y border rounded">{pesertaList.map((p) => (<div key={p.id} className="p-1.5 flex justify-between"><span>{p.nomor_ujian} • {p.nama_santri} [{p.tingkatan}/{p.kelas}]</span><button onClick={async () => { await supabase.from("peserta_ujian").delete().eq("id", p.id); loadAll(); }} className="text-red-600 font-bold">Hapus</button></div>))}</div>
                </div>
              </div>
            )}
            {adminTab === 7 && <ModulERapor rekapNilai={rekapNilai} cfg={cfg} />}
            {adminTab === 6 && (
              <div className="bg-white p-5 rounded-xl shadow border text-xs space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-3">
                  <div className="flex flex-wrap gap-2 items-center">
                    <span className="font-bold">Filter Ranking:</span>
                    <select value={filterRekapTingkat} onChange={(e) => setFilterRekapTingkat(e.target.value)} className="border p-1.5 rounded font-semibold"><option value="SEMUA">Semua Tingkatan</option><option>MI</option><option>Wustho</option><option>Ulya</option><option>Umum / PSB</option></select>
                    <select value={filterKelas} onChange={(e) => setFilterKelas(e.target.value)} className="border p-1.5 rounded font-semibold"><option value="SEMUA">Semua Kelas</option>{Array.from(new Set(rekapNilai.map((x) => x.kelas || "Umum"))).map((k) => (<option key={k} value={k}>Kelas {k}</option>))}</select>
                    <select value={filterRuang} onChange={(e) => setFilterRuang(e.target.value)} className="border p-1.5 rounded font-semibold"><option value="SEMUA">Semua Ruang</option>{Array.from(new Set(rekapNilai.map((x) => x.ruang_ujian))).map((r) => (<option key={r} value={r}>{r}</option>))}</select>
                  </div>
                  <button onClick={handleDownloadExcel} className="px-4 py-2 bg-emerald-800 text-white font-bold rounded">Download Ranking Excel (.xlsx)</button>
                </div>
                <table className="w-full text-left border-collapse"><thead><tr className="bg-stone-100 border-b"><th className="p-2">Rank</th><th className="p-2">No. Ujian</th><th className="p-2">Nama Santri</th><th className="p-2">Tingkat</th><th className="p-2">Kelas</th><th className="p-2">Ruang</th><th className="p-2">Mapel</th><th className="p-2">Total</th><th className="p-2">Status</th><th className="p-2 text-center">Aksi</th></tr></thead><tbody>{rekapTersaring.map((r, idx) => (<tr key={r.id} className="border-b"><td className="p-2 font-bold text-orange-700">#{idx + 1}</td><td className="p-2">{r.nis}</td><td className="p-2 font-bold">{r.nama_santri}</td><td className="p-2 font-bold">{r.tingkatan || "MI"}</td><td className="p-2">{r.kelas || "Umum"}</td><td className="p-2">{r.ruang_ujian}</td><td className="p-2">{r.mapel}</td><td className="p-2 font-extrabold text-emerald-900">{r.nilai}</td><td className="p-2 font-bold">{r.nilai >= cfg.kkm ? "LULUS" : "REMEDIAL"}</td><td className="p-2 text-center"><button type="button" onClick={() => hapusRekapBaris(r)} className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded font-bold text-[11px]">Hapus</button></td></tr>))}</tbody></table>
              </div>
            )}
            {adminTab === 8 && (
              <div className="bg-white p-5 rounded-xl shadow border space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">Dashboard Pemantau Ujian Real-Time (Progres Soal & On-Cam)</h3>
                    <p className="text-stone-500">Memantau status pengerjaan soal (terjawab, belum dijawab, ragu/dilewati), pelanggaran keluar tab, dan kamera peserta secara langsung.</p>
                  </div>
                  <div className="flex flex-wrap gap-2 font-bold">
                    <span className="px-3 py-1 rounded bg-emerald-100 text-emerald-900">
                      Sedang Ujian: {Object.values(livePesertaMap).filter((x) => x.status === "UJIAN").length}
                    </span>
                    <span className="px-3 py-1 rounded bg-red-100 text-red-900">
                      Terkunci Curang: {Object.keys(terkunciCurangMap).length}
                    </span>
                  </div>
                </div>

                {Object.keys(livePesertaMap).length === 0 ? (
                  <div className="p-6 text-center text-stone-500 bg-stone-50 rounded-lg border">
                    Belum ada peserta yang mengirimkan telemetri ujian aktif saat ini. Ketika peserta masuk ke ruang ujian, progres soal dan kamera On-Cam akan muncul otomatis di sini.
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Object.values(livePesertaMap).map((pLive) => {
                      const sedangTerkunci = Boolean(terkunciCurangMap[pLive.nomor_ujian]) || pLive.status === "TERKUNCI";
                      return (
                        <div
                          key={pLive.nomor_ujian}
                          className={`p-4 rounded-xl border-2 space-y-3 ${
                            sedangTerkunci ? "border-red-400 bg-red-50/40" : "border-emerald-200 bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-sm text-emerald-950">{pLive.nama_santri}</div>
                              <div className="font-mono text-[11px] text-stone-600">{pLive.nomor_ujian} • {pLive.tingkatan} / {pLive.kelas}</div>
                              <div className="text-[11px] text-stone-500">{pLive.ruang_ujian} • {pLive.mapel}</div>
                            </div>
                            <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              sedangTerkunci ? "bg-red-600 text-white" : "bg-emerald-700 text-white"
                            }`}>
                              {sedangTerkunci ? "TERKUNCI CURANG" : "LIVE UJIAN"}
                            </span>
                          </div>

                          <div className="bg-stone-900 rounded-lg overflow-hidden border border-stone-700 h-32 flex items-center justify-center relative">
                            {pLive.fotoCam ? (
                              <img src={pLive.fotoCam} alt={`Kamera ${pLive.nama_santri}`} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-stone-400 text-[11px] px-3 text-center">Menunggu frame kamera On-Cam peserta...</span>
                            )}
                            <span className="absolute bottom-1.5 right-1.5 bg-black/75 text-white text-[10px] px-2 py-0.5 rounded font-mono">
                              Update {pLive.lastUpdate}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center font-bold">
                            <div className="p-2 rounded bg-emerald-50 border border-emerald-200">
                              <div className="text-emerald-800 text-sm">{pLive.terjawab}</div>
                              <div className="text-[10px] text-stone-600">Dijawab</div>
                            </div>
                            <div className="p-2 rounded bg-stone-100 border border-stone-200">
                              <div className="text-stone-800 text-sm">{pLive.belumDijawab}</div>
                              <div className="text-[10px] text-stone-600">Belum Dijawab</div>
                            </div>
                            <div className="p-2 rounded bg-amber-50 border border-amber-200">
                              <div className="text-amber-800 text-sm">{pLive.raguCount}</div>
                              <div className="text-[10px] text-stone-600">Ragu / Dilewati</div>
                            </div>
                          </div>

                          <div className="space-y-1 text-[11px]">
                            <div>
                              <span className="font-bold text-stone-700">Posisi Soal:</span> Soal #{pLive.soalKe} dari {pLive.totalSoal} •{" "}
                              <span className="font-bold text-orange-700">Sisa: {formatWaktu(pLive.sisaDetik)}</span>
                            </div>
                            <div>
                              <span className="font-bold text-amber-800">Ragu / Dilewati:</span>{" "}
                              {pLive.nomorRagu.length > 0 ? `No. ${pLive.nomorRagu.join(", ")}` : "Tidak ada"}
                            </div>
                            <div>
                              <span className="font-bold text-stone-700">Belum Dijawab:</span>{" "}
                              {pLive.nomorBelum.length > 0 ? `No. ${pLive.nomorBelum.slice(0, 15).join(", ")}${pLive.nomorBelum.length > 15 ? "..." : ""}` : "Semua terjawab"}
                            </div>
                          </div>

                          {sedangTerkunci && (
                            <button
                              type="button"
                              onClick={() => {
                                setTerkunciCurangMap((prev) => {
                                  const next = { ...prev };
                                  delete next[pLive.nomor_ujian];
                                  return next;
                                });
                                pantauChannelRef.current?.send({
                                  type: "broadcast",
                                  event: "buka_blokir",
                                  payload: { nomor_ujian: pLive.nomor_ujian },
                                });
                              }}
                              className="w-full py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded"
                            >
                              Buka Blokir Peserta Setelah Teguran
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
