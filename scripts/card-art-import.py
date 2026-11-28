import argparse
import json
from pathlib import Path
import subprocess
import sys

parser = argparse.ArgumentParser(description='Import completed image generation sheets')
parser.add_argument('spool', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
spool = args.spool.resolve()
style_names = [('gouache', '거친 회화체'), ('fresco', '우아한 장식화풍'),
               ('woodblock', '우아한 장식화풍'), ('watercolor', '신비로운 회화체'),
               ('etching', '우아한 장식화풍'), ('enamel', '우아한 장식화풍'),
               ('linocut', '만화적 판타지'), ('cut-paper', '만화적 판타지'),
               ('gesture', '거친 회화체'), ('realism', '양식화된 반실사'),
               ('tempera', '우아한 장식화풍'), ('impasto', '거친 회화체')]

for file in sorted(spool.glob('sheet-*.json'), key=lambda p: int(p.stem.split('-')[-1])):
    number = int(file.stem.split('-')[-1])
    batch = f't1100-{number:03}'
    brief_path = root / f'art/reports/{batch}-brief.json'
    if (root / f'art/masters/{batch}.png').exists():
        continue
    source = json.loads(file.read_text())
    if not source.get('path'):
        continue
    grid = 3 if len(source['cells']) == 9 else 2
    candidate = [360,480] if grid == 3 else [384,512]
    cells = []
    planned = {p['card_id']: p for p in source.get('profiles', [])}
    for card_id, concept in source['cells']:
        cell = planned.get(card_id, {'card_id':card_id, 'concept':concept}).copy()
        for mark, style in style_names:
            if 'style_family' not in cell and mark in concept.lower():
                cell['style_family']=style
                break
        cells.append(cell)
    brief = {'batch':batch,'rows':grid,'columns':grid,'tool':'OpenAI ImageGen',
             'prompt':source['prompt'], 'cells':cells, 'candidate_size':candidate}
    brief_path.write_text(json.dumps(brief, ensure_ascii=False, indent=2)+'\n')
    subprocess.run([sys.executable, 'scripts/card-art-sheet.py',
                    source['path'], str(brief_path)], cwd=root, check=True)
