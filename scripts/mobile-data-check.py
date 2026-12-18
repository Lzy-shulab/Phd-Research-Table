"""Read-only production data comparison around a mobile-sync build."""
import json
import os
from pathlib import Path
import sqlite3
import sys

profile = Path(os.environ['APPDATA']) / 'PhD Research Workbench'
locator = profile / 'workspace-location.json'
dbpath = Path(json.loads(locator.read_text(encoding='utf-8'))['databasePath']) if locator.exists() else profile / 'workbench.sqlite'
con = sqlite3.connect(dbpath.as_uri() + '?mode=ro', uri=True)
assert con.execute('PRAGMA quick_check').fetchall() == [('ok',)]
tables = [r[0] for r in con.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by name")]
state = {'path': str(dbpath), 'locator': locator.read_text(encoding='utf-8') if locator.exists() else None, 'tables': {}}
for table in tables:
    rows = con.execute('SELECT * FROM "' + table.replace('"', '""') + '"').fetchall()
    state['tables'][table] = sorted(rows, key=lambda row: json.dumps(row, ensure_ascii=False))
state['files'] = {}
for table in ('papers',):
    if table in tables:
        for source, translated in con.execute('select source_path, translated_path from papers'):
            for path in (source, translated):
                if path:
                    state['files'][path] = os.path.isfile(path)
con.close()
destination = Path(sys.argv[2])
if sys.argv[1] == 'capture':
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(state, ensure_ascii=False), encoding='utf-8')
    print('Database readable; baseline saved. Tables:', len(tables), 'Referenced files:', len(state['files']))
else:
    before = json.loads(destination.read_text(encoding='utf-8'))
    current = json.loads(json.dumps(state))
    changed = [key for key in before['tables'] if before['tables'][key] != current['tables'].get(key)]
    print('Database readable. Changed tables:', changed)
    print('Settings unchanged:', before['tables'].get('app_settings') == current['tables'].get('app_settings'))
    print('Referenced file state unchanged:', before['files'] == current['files'])
    print('Database location unchanged:', before['path'] == current['path'] and before['locator'] == current['locator'])
    if changed or before['files'] != current['files'] or before['locator'] != current['locator']:
        sys.exit(2)
