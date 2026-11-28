import argparse
from collections import defaultdict
import json
from pathlib import Path
import random
import re

parser = argparse.ArgumentParser(description="Draft independent design briefs for pending cards")
parser.add_argument("output", type=Path)
parser.add_argument("--first-batch", type=int, default=1)
parser.add_argument("--manual-concepts", type=Path)
parser.add_argument("--design", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
rules=json.loads((root/'art/art-direction.json').read_text())
design=json.loads((args.design or root/'art/card-design.json').read_text())
profiles={p['card_id']:p for p in json.loads((root/'art/card-art-profiles.json').read_text())}
manual={line.split('\t',1)[0] for line in args.manual_concepts.read_text().splitlines()} if args.manual_concepts else set()
cards=[card for card in design['cards'] if card['id'] not in manual and
       profiles.get(card['id'], {}).get('status') not in {'generated','qa_passed','integrated','verified'}]
styles=rules['diversity']['style_families']
anchors=rules['diversity']['axes_anchors_0_50_100']
actions=[
    (r'도발|보호막|방어|피해.*감소','hold back an approaching force, sheltering the most vulnerable understandable subject'),
    (r'은신|잠행|기습','use cover and the exact instant before being discovered'),
    (r'부품|기계.*생명력|내구도','show the meaningful repair, assembly or mechanical transformation on physical materials'),
    (r'회복|생명력.*증가','show injuries or fractures visibly closing, strengthened edges catching the focal light'),
    (r'소환|부활','focus on the exact number and silhouette of newly arriving beings as the main action'),
    (r'공격력|강화|질풍','make the change in power, material or trajectory visible at the point of action'),
    (r'침묵|제거|처치|파괴','show erasure or interruption through a broken shape and negative space, no gore'),
    (r'카드.*뽑|비용|손에|손패','express resource flow with blank, unfurled seals or folios subordinate to the primary effect'),
    (r'공격|피해|돌진|돌파','emphasize the readable instant of impact or evasion, distinct from a static battle pose'),
]
palettes=[
 ('warm ivory, sage and ochre', 'dim iron sky'), ('cerise and ivory with muted charcoal','dark basalt'),
 ('copper, deep teal and seafoam','an oxidized rock face'), ('peach and ink-blue','a worn night wall'),
 ('muted plum with sharp mint','low-contrast heather'), ('cobalt, gold and ash','matte gray stone'),
 ('moss and rust-brown with warm cream','subdued old timber'), ('soft white with indigo and amber','a slate chamber'),
 ('scarlet, black and pale apricot','smoky stone'), ('pale lavender and orange-brown','dusty earth'),
 ('saffron and violet with smoky gray','muted ceramic'), ('light azure and terracotta','chalk shadows'),
]
stages=[
    'a rain-dark ramp with shallow puddles', 'the corner of a cliff hewn by a single diagonal fault',
    'a dockside mechanism against sleeping harbor silhouettes', 'a sandstone undercroft with quiet rectangular openings',
    'an abandoned orchard suggested by a single dark trunk', 'a dark gate with broad empty wall planes',
    'a frozen canal whose banks read as two soft lines', 'a flooded ruin with a low reflective horizon',
    'an ochre foundry gallery with very dim windows', 'a steep basalt step under open cloud',
    'a wasteland marked by one broken monolith', 'a quiet workshop under one off-frame window',
    'a salt cavern with softened boulders', 'a basalt ledge above an almost featureless sea',
    'a quiet tunnel mouth fringed by a muted curtain', 'a low stone bridge with very pale fog',
    'a solitary shaded stair with worn treads', 'a wind-cut canyon in one muted tone',
    'a bog path laid out as a few dark reeds', 'an empty gallery wall with one black recess',
    'a narrow archive storeroom reduced to silhouettes', 'a shelf of ice interrupted by one fissure',
    'a bare hill with silhouette of a collapsed iron wheel', 'a dry red riverbed with only dim tonal separations',
]
card_types=defaultdict(list)
for c in cards: card_types[c['kind']].append(c)
targets={}
for kind, group in card_types.items():
    choices=anchors['camera'] | anchors['style']
    if kind=='minion': choices |= anchors['form'] | anchors['character']
    if kind in {'spell','secret'}: choices |= anchors['effect']
    for axis in choices:
        rng=random.Random(f'RUNEHALL:{kind}:{axis}')
        if len(group)>1:
            values=[round(100*i/(len(group)-1)) for i in range(len(group))]
        else: values=[50]
        rng.shuffle(values)
        for card,v in zip(group,values):
            targets.setdefault(card['id'],{})[axis]=v
out=[]
for i, card in enumerate(cards):
    cid=card['id']
    kind=card['kind']
    style=styles[i%len(styles)]
    a=targets[cid]
    # Applicability is assessed before any production target is stored.
    axes=['distance','elevation','yaw','tilt','perspective','subject_x','occupancy','tension',
          'realism','brushwork','edge','palette_breadth','texture','lighting_drama','temperature']
    if kind=='minion':
        axes+=['body_bulk','angularity','asymmetry','otherworldliness','motion','weight','gear_scale','wear']
        if card.get('tribe') in ('야수','용족','정령','토템','기계'):
            axes=[x for x in axes if x not in ('gear_scale','wear')]
    elif kind in {'spell','secret'}: axes+=['concentration','direction','geometry','physicality','flow']
    values={axis:a[axis] for axis in axes if axis in a}
    palette, tone=palettes[i%len(palettes)]
    locale=stages[(i//len(palettes)+i%len(palettes)*7)%len(stages)]
    effect=card['effect'] or '없음'
    show=next((v for regex,v in actions if re.search(regex,effect)),
        'show a distinctive quiet moment that gives the named subject a readable purpose')
    if kind=='minion':
        subject=f"The named creature is the primary subject, with visibly correct tribe {card.get('tribe') or 'none'}."
        if card.get('tribe')=='언데드': subject+=' Show recognizably dead anatomy or time-worn organic traces, never a natural element given form.'
        if card.get('tribe')=='정령': subject+=' Make it physically composed of the element named or implied by the card, with no dead organic anatomy.'
        if card.get('tribe')=='용족': subject+=' Show unmistakable draconic anatomy in the thumbnail silhouette.'
    elif kind=='spell':
        subject='The exact spell effect is the focal subject. Depict exact target count, range and direction. Do not center a caster.'
    elif kind=='secret':
        subject='Show the concealed trigger and the instant when it activates. Distinguish this effect explicitly from other traps.'
    elif kind=='part':
        subject='Isolate the coherent component as the focal object, with one visual clue to its function and scale.'
    else:
        subject='Isolate the named weapon as the focal subject with a distinct silhouette and one visual indication of its function.'
    selected=[x for x in ('distance','elevation','yaw','body_bulk','motion','realism','brushwork','geometry') if x in values]
    guide='; '.join(next(v for g in anchors.values() for k,v in g.items() if k==axis)[min(2,(values[axis]+25)//50)] for axis in selected)
    concept=(f"Original illustration for {card['name']}, category {kind}, set {card['set']}. "
             f"Design effect in Korean (visual interpretation only, print none): {effect}. {subject} "
             f"In {locale}, {show}. Palette {palette} on {tone}. "
             f"Style {style}; approach: {guide}. Design semantics and mobile clarity take precedence.")
    out.append({'card_id':cid,'concept':concept,'target_axes':values,'style_family':style,
                'palette':palette,'hierarchy':rules['visual_hierarchy']['spell' if kind=='spell' else 'normal']})
# Keep mixed card types and palettes alongside each other so the model does not
# mistakenly repeat a single painting motif throughout one sheet.
random.Random('Runehall first production ordering').shuffle(out)
batches=[]
for offset in range(0,len(out),9):
    cells=out[offset:offset+9]
    batches.append({'number':args.first_batch+len(batches),'cells':cells})
args.output.write_text(json.dumps(batches,ensure_ascii=False,indent=2)+'\n')
print(len(out),'planned cards in',len(batches),'sheets')
