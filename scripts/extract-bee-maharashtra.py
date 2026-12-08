"""Extract source-labelled Maharashtra rows from the pinned official BEE PDF.

Read-only PDF processing. Requires pdfplumber and pypdfium2 (local tools only).
Never infers missing cells or converts row counts into physical equipment counts.
"""
import hashlib
import json
import pathlib
import sys
from datetime import datetime, timezone

sys.path.insert(0, str(pathlib.Path('.local/pdf-tools').resolve()))
import pdfplumber
import pypdfium2 as pdfium

source = json.loads(pathlib.Path('scripts/data/bee-launch.json').read_text(encoding='utf8'))['source']
pdf_path = pathlib.Path('.local/imports/bee-stations.pdf')
if hashlib.sha256(pdf_path.read_bytes()).hexdigest() != source['sha256']:
    raise SystemExit('PDF differs from the pinned reviewed source; review before extracting.')
pages = []
document = pdfium.PdfDocument(str(pdf_path))
for index in range(len(document)):
    page = document[index]
    text = page.get_textpage()
    if 'maharashtra' in text.get_text_range().lower():
        pages.append(index)
    text.close()
    page.close()
document.close()
rows, malformed = [], []
with pdfplumber.open(pdf_path) as pdf:
    for index in pages:
        for table in pdf.pages[index].extract_tables():
            for ordinal, cells in enumerate(table, 1):
                values = [' '.join((cell or '').split()) for cell in cells]
                if not any(v.lower() == 'maharashtra' for v in values):
                    continue
                if len(values) != 12 or values[2].lower() != 'maharashtra':
                    malformed.append({'page': index + 1, 'row': ordinal, 'values': values})
                    continue
                rows.append({'page': index + 1, 'row': ordinal, 'values': values})
        if index % 10 == 0:
            print('Read page', index + 1, flush=True)
source = {**source, 'extractedAt': datetime.now(timezone.utc).isoformat(),
          'notes': 'Whitespace-normalized exact twelve-cell table extraction from all source-labelled Maharashtra rows. Source-reported coordinates; not field verified. Ownership is not public access. Quantities remain source aggregates. No missing cells inferred.'}
output = {'schemaVersion': 1, 'source': source, 'rows': rows}
pathlib.Path('scripts/data/bee-maharashtra.json').write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
pathlib.Path('.local/imports/bee-malformed.json').write_text(json.dumps(malformed, ensure_ascii=False, indent=2), encoding='utf8')
print(json.dumps({'pagesScanned': len(pages), 'extractedRows': len(rows), 'malformedRows': len(malformed)}))
