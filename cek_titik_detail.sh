echo "=== 1. BARIS 175-198 ==="
sed -n '175,198p' src/app/page.tsx
echo "=== 2. KATA SOAL / UPLOAD ==="
grep -n -E "uploadSoal|importSoal|bank_soal|soalList" src/app/page.tsx | head -n 20
echo "=== 3. KATA ADMIN ==="
grep -n -E "admin" src/app/page.tsx | head -n 15
