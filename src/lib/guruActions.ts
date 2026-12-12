export interface InputGuruBaru {
  nama_guru: string;
  mapel_diampu: string;
  username: string;
  password: string;
}

export function validasiAkunGuru(data: InputGuruBaru) {
  const nama = data.nama_guru.trim();
  const mapel = data.mapel_diampu.trim();
  const user = data.username.trim();
  const pass = data.password.trim();
  if (!nama || !mapel || !user || !pass) {
    return { ok: false, msg: "Lengkapi Nama Guru, Mapel, Username, dan Password!" };
  }
  return { ok: true, payload: { nama_guru: nama, mapel_diampu: mapel, username: user, password: pass } };
}
