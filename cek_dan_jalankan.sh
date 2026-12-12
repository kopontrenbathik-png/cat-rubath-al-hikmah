echo "=== CEK KODE DI src/app/page.tsx ==="
grep -n "downloadTemplateExcel\|Target Unggah Soal Aktif" src/app/page.tsx || echo "BELUM DITEMUKAN DI src/app/page.tsx"

echo "=== CEK SCRIPT PACKAGE.JSON ==="
cat package.json | grep -E '"dev"|"build"|"start"' || true

echo "=== JALANKAN SERVER DEV ==="
npm run dev
