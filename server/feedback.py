#!/usr/bin/env python3
"""Temporary, shared feedback service. Bound to loopback behind WPS nginx."""
import json, os, sqlite3
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
DB=os.environ.get('WPS_FEEDBACK_DB','feedback.sqlite3')
def connect():
 c=sqlite3.connect(DB);c.row_factory=sqlite3.Row;return c
with connect() as c:
 c.execute('CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, issue TEXT NOT NULL, status TEXT NOT NULL, reporter TEXT NOT NULL, note TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL)')
class Handler(BaseHTTPRequestHandler):
 def reply(self,status,value):
  body=json.dumps(value).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
 def do_GET(self):
  if self.path!='/api/feedback':return self.reply(404,{'error':'Not found'})
  with connect() as c:rows=[dict(r) for r in c.execute('SELECT * FROM feedback ORDER BY id DESC')]
  self.reply(200,rows)
 def mutate(self):
  try:
   if self.headers.get('Content-Type','').split(';')[0].strip()!='application/json':return self.reply(415,{'error':'Use application/json'})
   path=self.path.split('/');item_id=int(path[3]) if len(path)==4 else None
   if self.path!='/api/feedback' and (len(path)!=4 or path[1:3]!=['api','feedback']):return self.reply(404,{'error':'Not found'})
   size=int(self.headers.get('Content-Length',0))
   if size<=0 or size>32768:return self.reply(400,{'error':'Invalid request size'})
   data=json.loads(self.rfile.read(size));now=datetime.now(timezone.utc).isoformat()
   if not isinstance(data,dict):raise ValueError()
   if self.command!='DELETE':
    for key,limit in [('issue',2000),('reporter',200),('note',10000)]:
     if not isinstance(data.get(key),str) or len(data[key])>limit:raise ValueError()
     data[key]=data[key].strip()
    if not data['issue'] or not data['reporter'] or data.get('status') not in ['New','Done']:raise ValueError()
   with connect() as c:
    c.execute('BEGIN IMMEDIATE')
    if self.command=='POST' and item_id is None:
     c.execute('INSERT INTO feedback(issue,status,reporter,note,updated_at) VALUES(?,?,?,?,?)',(data['issue'],data['status'],data['reporter'],data['note'],now))
    elif self.command in ['PUT','DELETE'] and item_id is not None:
     row=c.execute('SELECT version FROM feedback WHERE id=?',(item_id,)).fetchone()
     if not row:return self.reply(404,{'error':'Feedback was already deleted. Refresh the list.'})
     if row['version']!=data.get('version'):return self.reply(409,{'error':'Another user changed this feedback. Refresh and reopen it before saving.'})
     if self.command=='DELETE':c.execute('DELETE FROM feedback WHERE id=? AND version=?',(item_id,data['version']))
     else:c.execute('UPDATE feedback SET issue=?,status=?,reporter=?,note=?,updated_at=?,version=version+1 WHERE id=? AND version=?',(data['issue'],data['status'],data['reporter'],data['note'],now,item_id,data['version']))
    else:return self.reply(405,{'error':'Unsupported operation'})
   self.reply(200,{'ok':True})
  except (ValueError,TypeError,json.JSONDecodeError):self.reply(400,{'error':'Enter an issue, reporter, valid status and fields within the size limits.'})
  except sqlite3.Error:self.reply(503,{'error':'Feedback storage is unavailable. Please retry.'})
 do_POST=mutate
 do_PUT=mutate
 do_DELETE=mutate
if __name__=='__main__':ThreadingHTTPServer(('127.0.0.1',int(os.environ.get('WPS_FEEDBACK_PORT','7701'))),Handler).serve_forever()
