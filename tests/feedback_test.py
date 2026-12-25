import sys,concurrent.futures,json,os,subprocess,tempfile,time,urllib.request,urllib.error
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
 p=subprocess.Popen([sys.executable,str(Path(__file__).resolve().parents[1]/'server/feedback.py')],env={**os.environ,'WPS_FEEDBACK_DB':tmp+'/feedback.sqlite3','WPS_FEEDBACK_PORT':'17702'},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 def req(method='GET',path='',data=None,ctype='application/json'):
  r=urllib.request.Request('http://127.0.0.1:17702/api/feedback'+path,data=json.dumps(data).encode() if data is not None else None,method=method,headers={'Content-Type':ctype})
  try:
   with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r,timeout=3) as response:return response.status,json.load(response)
  except urllib.error.HTTPError as e:return e.code,json.load(e)
 try:
  for i in range(50):
   try:req();break
   except urllib.error.URLError:time.sleep(.05)
  item={'issue':'Test','reporter':'QA','status':'New','note':'<script>text only</script>'}
  assert req('POST',data=item)[0]==200
  row=req()[1][0];path='/'+str(row['id'])
  assert req('PUT',path,{**row,'status':'Invalid'})[0]==400
  assert req('POST',data=item,ctype='text/plain')[0]==415
  with concurrent.futures.ThreadPoolExecutor() as pool:results=list(pool.map(lambda note:req('PUT',path,{**row,'note':note}),['one','two']))
  assert sorted(r[0] for r in results)==[200,409],results
  assert req('DELETE',path,{'version':row['version']})[0]==409
  row=req()[1][0];assert row['version']==2
  assert req('DELETE',path,{'version':row['version']})[0]==200
  assert req()[1]==[]
  assert req('DELETE',path,{'version':row['version']})[0]==404
  print('Feedback API: CRUD, invalid status, content type, simultaneous edits, stale delete and missing record checks passed.')
 finally:p.terminate();p.wait()
