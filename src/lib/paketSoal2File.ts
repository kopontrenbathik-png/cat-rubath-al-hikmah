export interface KunciItem {
  nomor: number;
  tipe: "PG" | "ESAI";
  kunciPg: string; // A | B | C | D
  kataKunciEsai: string[];
  bobot: number;
}

export interface SoalTerpadu {
  nomor: number;
  tipe: "PG" | "ESAI";
  tingkatan: string;
  kelas: string;
  mapel: string;
  ruang_ujian: string;
  pertanyaan: string;
  opsi_a: string | null;
  opsi_b: string | null;
  opsi_c: string | null;
  opsi_d: string | null;
  kunci: string;
  kata_kunci: string[];
  bobot: number;
}

function pecahBarisCsv(line: string): string[] {
  const hasil: string[] = [];
  let current = "";
  let dalamKutipan = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (dalamKutipan && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        dalamKutipan = !dalamKutipan;
      }
    } else if (ch === "," && !dalamKutipan) {
      hasil.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  hasil.push(current.trim());
  return hasil;
}

export function parseKunciCsv(csvText: string): Map<string, KunciItem> {
  const map = new Map<string, KunciItem>();
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (let i = 1; i < lines.length; i++) {
    const cols = pecahBarisCsv(lines[i]);
    const nomor = Number(cols[0]);
    const tipeRaw = (cols[1] || "").toUpperCase();
    const tipe: "PG" | "ESAI" = tipeRaw === "ESAI" ? "ESAI" : "PG";
    if (!Number.isFinite(nomor) || nomor <= 0) continue;

    const kunciPg = (cols[2] || "").toUpperCase().replace(/[^A-D]/g, "").slice(0, 1);
    const kataKunciEsai = (cols[3] || "")
      .split(/[;|]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const bobotDefault = tipe === "ESAI" ? 20 : 1;
    const bobotParsed = Number(cols[4]);
    const bobot = Number.isFinite(bobotParsed) && bobotParsed > 0 ? bobotParsed : bobotDefault;

    map.set(`${tipe}-${nomor}`, { nomor, tipe, kunciPg, kataKunciEsai, bobot });
  }
  return map;
}

export function gabungkanSoalDanKunci(
  rawDocxText: string,
  kunciMap: Map<string, KunciItem>,
  meta: { tingkatan: string; kelas: string; mapel: string; ruang_ujian: string }
): { items: SoalTerpadu[]; bermasalah: string[] } {
  const lines = rawDocxText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let bagian: "NONE" | "PG" | "ESAI" = "NONE";
  const items: SoalTerpadu[] = [];
  let current: {
    tipe: "PG" | "ESAI";
    nomor: number;
    pertanyaan: string;
    opsi: Record<string, string>;
  } | null = null;

  const flush = () => {
    if (!current) return;
    const kunci = kunciMap.get(`${current.tipe}-${current.nomor}`);
    const kataKunci = current.tipe === "ESAI" ? kunci?.kataKunciEsai ?? [] : [];
    const kunciPg = current.tipe === "PG" ? kunci?.kunciPg ?? "" : "";

    items.push({
      nomor: current.nomor,
      tipe: current.tipe,
      tingkatan: meta.tingkatan,
      kelas: meta.kelas,
      mapel: meta.mapel,
      ruang_ujian: meta.ruang_ujian,
      pertanyaan: current.pertanyaan,
      opsi_a: current.opsi.A ?? null,
      opsi_b: current.opsi.B ?? null,
      opsi_c: current.opsi.C ?? null,
      opsi_d: current.opsi.D ?? null,
      kunci: current.tipe === "PG" ? kunciPg : kataKunci.join("; "),
      kata_kunci: kataKunci,
      bobot: kunci?.bobot ?? (current.tipe === "ESAI" ? 20 : 1),
    });
    current = null;
  };

  for (const line of lines) {
    if (/^(PILIHAN GANDA|\[BAGIAN_PG\])/i.test(line)) {
      flush();
      bagian = "PG";
      continue;
    }
    if (/^(ESAI|ESSAI|\[BAGIAN_ESAI\])/i.test(line)) {
      flush();
      bagian = "ESAI";
      continue;
    }
    if (/^\[KUNCI_DATA\]/i.test(line)) {
      flush();
      bagian = "NONE";
      continue;
    }
    if (bagian === "NONE") continue;

    const qMatch = line.match(/^(\d+)[\.)]\s+(.+)$/);
    if (qMatch) {
      flush();
      current = {
        tipe: bagian,
        nomor: Number(qMatch[1]),
        pertanyaan: qMatch[2].trim(),
        opsi: {},
      };
      continue;
    }

    if (current && bagian === "PG") {
      const optMatch = line.match(/^([A-Da-d])[\.)]\s+(.+)$/);
      if (optMatch) {
        current.opsi[optMatch[1].toUpperCase()] = optMatch[2].trim();
      }
    }
  }
  flush();

  const bermasalah = items
    .filter((it) => {
      if (it.tipe === "PG") return !/^[A-D]$/.test(it.kunci);
      return it.kata_kunci.length === 0;
    })
    .map((it) => `${it.tipe} #${it.nomor}`);

  return { items, bermasalah };
}

export function hitungSkorUjian(
  soalList: SoalTerpadu[],
  jawabanSantri: Record<string, string>
) {
  let skorPg = 0;
  let maxPg = 0;
  let skorEsai = 0;
  let maxEsai = 0;

  for (const soal of soalList) {
    const key = `${soal.tipe}-${soal.nomor}`;
    const jawab = (jawabanSantri[key] || "").trim();

    if (soal.tipe === "PG") {
      maxPg += soal.bobot;
      if (jawab.toUpperCase() === soal.kunci.toUpperCase()) {
        skorPg += soal.bobot;
      }
    } else {
      maxEsai += soal.bobot;
      if (soal.kata_kunci.length > 0 && jawab) {
        const lowerJawab = jawab.toLowerCase();
        const cocok = soal.kata_kunci.filter((kw) => lowerJawab.includes(kw)).length;
        skorEsai += (cocok / soal.kata_kunci.length) * soal.bobot;
      }
    }
  }

  const totalMax = maxPg + maxEsai;
  const totalSkor = skorPg + skorEsai;
  const nilaiAkhir = totalMax > 0 ? Number(((totalSkor / totalMax) * 100).toFixed(2)) : 0;

  return {
    skorPg,
    maxPg,
    skorEsai: Number(skorEsai.toFixed(2)),
    maxEsai,
    nilaiAkhir,
  };
}
