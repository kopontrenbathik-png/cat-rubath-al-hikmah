grep -n -C 5 "handleImportExcelPeserta" src/app/page.tsx
echo "--- BAGIAN SOAL ---"
grep -n -E "soal|bank_soal|Paket|paket" src/app/page.tsx | head -n 25
