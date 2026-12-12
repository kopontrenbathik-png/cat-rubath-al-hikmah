grep -n "XLSX" src/app/page.tsx | head -n 5
echo "--- UPLOAD WORD ---"
grep -n "uploadTingkat\|uploadKategori\|uploadMapel\|handleUploadWord" src/app/page.tsx | head -n 20
echo "--- IMPORT EXCEL UI ---"
grep -n "handleImportExcel" src/app/page.tsx | head -n 15
