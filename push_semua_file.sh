echo "=== 1. CEK FILE YANG BELUM DI-COMMIT ==="
git status -s

echo "=== 2. TAMBAHKAN SEMUA PERUBAHAN & FILE BARU ==="
git add .
git commit -m "Sertakan seluruh komponen dan pembaruan fitur CAT"
git push origin HEAD
