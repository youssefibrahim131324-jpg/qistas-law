# فحص مستقل بـ openpyxl (ليس قارئنا): الملف يفتح، والنصوص التي تشبه الصيغ تبقى نصًا فقط
import sys, re, openpyxl, zipfile
f = sys.argv[1]; wb = openpyxl.load_workbook(f); ws = wb.active; bad = 0; seen = 0
for row in ws.iter_rows():
    for c in row:
        if isinstance(c.value, str) and c.value[:1] in '=+-@':
            seen += 1
            if c.data_type == 'f' and not re.fullmatch(r'=SUM\([A-Z]\d+:[A-Z]\d+\)', c.value): bad += 1; print('FORMULA CELL', c.coordinate, c.value[:30])
x = zipfile.ZipFile(f).read('xl/worksheets/sheet1.xml').decode()
fs = re.findall(r'<f>(.*?)</f>', x)
print('openpyxl opened; sheets', wb.sheetnames, 'rows', ws.max_row, 'formula-like text cells', seen, 'real formulas in xml', fs)
assert bad == 0 and all(re.fullmatch(r'SUM\([A-Z]\d+:[A-Z]\d+\)', y) for y in fs) and seen >= 2
print('INDEPENDENT XLSX CHECK OK')
