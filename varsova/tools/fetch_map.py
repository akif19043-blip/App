import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq, os, sys, time
from urllib.parse import urlparse
B=(20.975,52.214,21.060,52.258)
kw={}
fsys=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY') or None, tls_ca_file_path='/root/.ccr/ca-bundle.crt')
f=(pc.field('bbox','xmin')<B[2])&(pc.field('bbox','xmax')>B[0])&(pc.field('bbox','ymin')<B[3])&(pc.field('bbox','ymax')>B[1])
for th,ty in [('transportation','segment'),('transportation','connector'),('buildings','building'),('buildings','building_part'),('base','water'),('base','land_use'),('base','land'),('base','infrastructure')]:
    t=time.time()
    d=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={ty}/',filesystem=fsys,format='parquet')
    tb=d.to_table(filter=f); pq.write_table(tb,f'w/{ty}.parquet'); print(ty,tb.num_rows,round(time.time()-t),flush=True)
