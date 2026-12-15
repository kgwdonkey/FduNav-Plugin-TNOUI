"""Generate the offline timetable from the university's column-based PDF.
Input: python scripts/shuttle.py [official.pdf]. Coordinates determine direction,
independently of the PDF.js parser used for optional in-app refresh.
"""
from pathlib import Path
import fitz
import hashlib
import json
import re
import sys
from urllib.parse import urljoin
from urllib.request import urlopen

BASE = 'https://www.xyfw.fudan.edu.cn/14/bf/c39309a464063/page.htm'
SHA = '68ad96d12cbd8fdd04d3e620f6f9f110fac05c3f6c40fd0c90e49f4ebb70a52f'
CAMPUS = {'邯郸':'handan', '江湾':'jiangwan', '枫林':'fenglin', '张江':'zhangjiang'}

def extract(raw):
    assert hashlib.sha256(raw).hexdigest() == SHA, 'New notice. Check the term, all tables and holiday notices before updating.'
    tables={'weekday':{},'weekend':{}}
    times=0
    with fitz.open(stream=raw,filetype='pdf') as doc:
        for page in doc:
            lines={}
            for x0,y0,x1,y1,t,*_ in page.get_text('words'):
                y=round((y0+y1)/2)
                if m:=re.fullmatch(r'(\d{1,2}):(\d{2})',t):
                    assert x0<200 or x0>380
                    src,dst=(a,b) if x0<200 else (b,a)
                    key=src+'-'+dst
                    hh,mm=map(int,m.groups())
                    tables[mode].setdefault(key,[]).append(f'{hh:02}:{mm:02}')
                    times+=1
                else:
                    row=lines[y]=lines.get(y,'')+t
                    if m:=re.search(r'([邯郸江湾枫林张]{2})—([邯郸江湾枫林张]{2})（(工作日|双休日)）',row):
                        a,b=CAMPUS[m[1]],CAMPUS[m[2]]
                        mode='weekday' if m[3]=='工作日' else 'weekend'
    assert times==226 and len(tables['weekday'])==12 and len(tables['weekend'])==8
    assert tables['weekend']['fenglin-zhangjiang']==['18:00','19:00','21:20']
    assert tables['weekend']['zhangjiang-fenglin']==['09:00','11:00']
    for data in tables.values():
        for k, values in data.items():assert values==sorted(set(values)),k
    return {day:{k:' '.join(times) for k,times in routes.items()} for day,routes in tables.items()}

if __name__=='__main__':
    if len(sys.argv)>1:raw=Path(sys.argv[1]).read_bytes()
    else:
        page=urlopen(BASE,timeout=18).read().decode()
        link=re.search(r'pdfsrc=["\'](/_upload/article/files/[-/a-zA-Z0-9]+\.pdf)["\']',page)
        assert link
        raw=urlopen(urljoin(BASE,link[1]),timeout=18).read()
    data=extract(raw)
    target=Path(__file__).resolve().parents[1]/'src'/'shuttle-autumn.json'
    target.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    for day,routes in data.items():print(day,len(routes),sum(len(t.split()) for t in routes.values()))
