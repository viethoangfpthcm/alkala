"""Build the device script from local, reviewable sources. No network needed."""
from pathlib import Path
import json
root = Path(__file__).resolve().parent
source = (root / 'src/runtime.template.js').read_text(encoding='utf-8')
source = source.replace('/*CAPTIONS_JSON*/[]', json.dumps(json.loads((root/'src/captions.json').read_text(encoding='utf-8')), ensure_ascii=False))
source = source.replace('/*SETTINGS_HTML*/""', json.dumps((root/'src/settings.html').read_text(encoding='utf-8'), ensure_ascii=False))
source = source.replace('/*CORE_FUNCTIONS*/', (root/'src/core.js').read_text(encoding='utf-8'))
(root/'locket-local.js').write_text(source, encoding='utf-8', newline='\n')
print('Built Locket Local v11.3.')
