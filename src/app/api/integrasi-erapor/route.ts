import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

const API_SECRET_KEY = process.env.ERAPOR_API_KEY || "RUBATH-ERAPOR-2026-AMAN";

export async function GET(req: NextRequest) {
  const apiKey = req.headers.get("x-api-key") || req.nextUrl.searchParams.get("api_key");
  if (apiKey !== API_SECRET_KEY) {
    return NextResponse.json({ status: "error", message: "Akses ditolak: API Key tidak valid." }, { status: 401 });
  }

  const jenis = req.nextUrl.searchParams.get("jenis") || "semua";
  const nis = req.nextUrl.searchParams.get("nis");
  const tingkatan = req.nextUrl.searchParams.get("tingkatan");
  const mapel = req.nextUrl.searchParams.get("mapel");

  try {
    let dataUjian: any[] = [];
    let dataPsikotes: any[] = [];

    if (jenis === "semua" || jenis === "ujian") {
      let qUjian = supabase.from("rekap_nilai").select("id, nis, nama_santri, tingkatan, kelas, ruang_ujian, kategori, mapel, nilai_pg, nilai_essai, nilai, created_at").order("created_at", { ascending: false });
      if (nis) qUjian = qUjian.eq("nis", nis);
      if (tingkatan) qUjian = qUjian.eq("tingkatan", tingkatan);
      if (mapel) qUjian = qUjian.ilike("mapel", `%${mapel}%`);
      const { data, error } = await qUjian;
      if (error) throw error;
      dataUjian = data || [];
    }

    if (jenis === "semua" || jenis === "psikotes") {
      let qPsiko = supabase.from("hasil_psikotes").select("id, identitas_id, nama_peserta, jenis_kelamin, kategori_peserta, judul_tes, metode_teori, durasi_detik, skor_dimensi, ringkasan_profil, created_at").order("created_at", { ascending: false });
      if (nis) qPsiko = qPsiko.eq("identitas_id", nis);
      const { data, error } = await qPsiko;
      if (error) throw error;
      dataPsikotes = data || [];
    }

    return NextResponse.json({
      status: "success",
      lembaga: "Pondok Pesantren Rubath Al Hikmah",
      timestamp: new Date().toISOString(),
      total_data_ujian: dataUjian.length,
      total_data_psikotes: dataPsikotes.length,
      data: {
        rekap_nilai_ujian: dataUjian,
        hasil_asesmen_psikotes: dataPsikotes
      }
    });
  } catch (err: any) {
    return NextResponse.json({ status: "error", message: err.message }, { status: 500 });
  }
}
