grep -n "xlsx" src/app/page.tsx | head -n 5
echo "--- TAB 3 (371-378) ---"
sed -n '371,378p' src/app/page.tsx
echo "--- TAB 5 AWAL (406-414) ---"
sed -n '406,414p' src/app/page.tsx
