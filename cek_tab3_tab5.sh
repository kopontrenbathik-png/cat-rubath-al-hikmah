echo "=== TAB 3 (SOAL) ==="
sed -n '371,386p' src/app/page.tsx
echo "=== IMPORT GURU & PESERTA ==="
grep -n -E "handleImportExcel|soal|guru|admin" src/app/page.tsx | head -n 30
