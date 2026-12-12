grep -n -i "xlsx" src/app/page.tsx
echo "=== TAB 3 (BARIS 371-386) ==="
sed -n '371,386p' src/app/page.tsx
echo "=== CARI TABEL / FORM ADMIN ==="
grep -n -i "admin" src/app/page.tsx | head -n 20
