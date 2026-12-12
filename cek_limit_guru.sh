grep -n -C 4 "akun_guru" src/app/page.tsx
echo "--- CEK LIMIT / SLICE ---"
grep -n -E "guruList|akun_guru" src/app/page.tsx | head -n 30
