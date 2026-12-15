import json,re
from pathlib import Path
import argparse
parser=argparse.ArgumentParser(description='Correct and normalize the growth GUC catalog for the reference hub.')
parser.add_argument('input_catalog', type=Path)
parser.add_argument('pg19_parameters', type=Path)
parser.add_argument('output', type=Path)
args=parser.parse_args()
p=args.output;d=json.loads(args.input_catalog.read_text());by={x['name']:x for x in d['parameters']}
src=args.pg19_parameters.read_text()
rows=[]
for block in re.findall(r'\{ name => .*?\n\},',src,re.S):
 row=dict(re.findall(r"(\w+)\s*=>\s*'((?:\\.|[^'\\])*)'",block))
 if 'name' in row:rows.append(row)
for row in rows:
 n=row['name'];x=by.setdefault(n,{'name':n,'type':row.get('type',''),'context':row.get('context',''),'group':row.get('group',''),'short_desc':row.get('short_desc',''),'flags':row.get('flags',''),'versions':[],'defaults':{},'contexts':{}})
 if '19' not in x['versions']:x['versions'].append('19')
 v=row.get('boot_val','');v=v.removeprefix('"').removesuffix('"');v={'true':'on','false':'off'}.get(v,v)
 # Keep resolved macros from the supplied extraction where available.
 if n not in [z['name'] for z in d['parameters']] or '19' not in x['defaults']:x['defaults']['19']=v
 x['contexts']['19']=row.get('context',x['context'])
# Rebuild presence diffs; semantic defaults are curated separately below.
d['parameters']=sorted(by.values(),key=lambda x:x['name']);d['counts_by_version']={str(v):sum(str(v) in x['versions'] for x in d['parameters']) for v in range(14,20)}
for diff in d['step_diffs'].values():
 a,b=diff['from'],diff['to']
 for k,yes,no in [('added',b,a),('removed',a,b)]:
  diff[k]=[x['name'] for x in d['parameters'] if yes in x['versions'] and no not in x['versions']];diff[k+'_count']=len(diff[k])
d['source_repo']='https://github.com/postgres/postgres';d['total_unique_parameters']=len(by)
d['corrections']=['Restored PG 19 settings missed by the supplied extractor, using REL_19_0 guc_parameters.dat.','Raw default expressions are retained for audit; the interface uses reviewed semantic changes.']
p.write_text(json.dumps(d,indent=2)+'\n')

# Reviewed source boot values. Source expressions remain in raw_defaults.
fix={
'effective_io_concurrency':['1 (with prefetch)','1 (with prefetch)','1 (with prefetch)','1 (with prefetch)','16','16'],
'maintenance_io_concurrency':['10 (with prefetch)','10 (with prefetch)','10 (with prefetch)','10 (with prefetch)','16','16'],
'update_process_title':['platform-dependent']*6,
'debug_assertions':['build-dependent']*6,
'log_min_messages':['warning']*6,
'shared_buffers':['8 MiB (boot default)']+['128 MiB (boot default)']*5,
'vacuum_buffer_usage_limit':[None,None,'256 KiB','2 MiB','2 MiB','2 MiB'],
'log_autovacuum_min_duration':['disabled']+['10 min']*5,
'log_connections':['disabled']*6,
'wal_summary_keep_time':[None,None,None,'10 days','10 days','10 days'],
'ssl_groups':[None,None,None,None,'X25519:prime256v1','X25519:prime256v1'],
}
for x in d['parameters']:
 x['raw_defaults']=dict(x['defaults'])
 if x['name'] in fix:x['defaults']={str(v):value for v,value in zip(range(14,20),fix[x['name']]) if value is not None}
 if x['group']=='DEVELOPER_OPTIONS':x['default_comparison']='excluded: build-dependent developer setting'
 x['default_changed']=len(set(x['defaults'].values()))>1
for diff in d['step_diffs'].values():
 a,b=diff['from'],diff['to'];diff['default_changed']=[{'name':x['name'],'from':x['defaults'][a],'to':x['defaults'][b],'context':x['context'],'short_desc':x['short_desc']} for x in d['parameters'] if a in x['defaults'] and b in x['defaults'] and x['defaults'][a]!=x['defaults'][b] and 'default_comparison' not in x]
 diff['default_changed_count']=len(diff['default_changed'])
d['corrections']+=['Resolved IO concurrency macros at each release, normalized bool/string disabling values, duration expressions and SSL group macros; excluded build-dependent developer defaults.','shared_buffers values are source boot defaults at 8 KiB block size. initdb can select another value.']
p.write_text(json.dumps(d,indent=2)+'\n')
