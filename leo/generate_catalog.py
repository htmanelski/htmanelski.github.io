"""Generate the LEO lab's compact public CelesTrak GP snapshot.
pip install sgp4; python generate_catalog.py active.csv 2026-12-31T17:00:00Z
Run from leo/. Obtain the CSV at the URL below.
Then: gzip -n -9 -c catalog.json > active.json.gz
"""
import csv, json, math, sys
from datetime import datetime, timezone
from sgp4.api import Satrec, WGS72, jday

SOURCE='https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=CSV'
MU=398600.4418; R=6378.137; J2=1.08262668e-3
def jd(dt):
    return jday(dt.year,dt.month,dt.day,dt.hour,dt.minute,dt.second+dt.microsecond/1e6)
def iso(s):
    return datetime.fromisoformat(s.replace('Z','+00:00')).replace(tzinfo=timezone.utc)
def main():
    t=iso(sys.argv[2]); jt, ft=jd(t)
    rows=[]; errors=0
    for d in csv.DictReader(open(sys.argv[1])):
        try:
            epoch=iso(d['EPOCH']); j,f=jd(epoch); age=(t-epoch).total_seconds()/86400
            n=float(d['MEAN_MOTION']); ecc=float(d['ECCENTRICITY']); inc=math.radians(float(d['INCLINATION']))
            node=math.radians(float(d['RA_OF_ASC_NODE'])); arg=math.radians(float(d['ARG_OF_PERICENTER']))
            mean=math.radians(float(d['MEAN_ANOMALY'])); a=(MU/(n*2*math.pi/86400)**2)**(1/3)
            if not 0 < a-R <= 2000: continue
            sat=Satrec(); sat.sgp4init(WGS72,'i',int(d['NORAD_CAT_ID']),j+f-2433281.5,float(d['BSTAR']),
                float(d['MEAN_MOTION_DOT'])*2*math.pi/1440**2,float(d['MEAN_MOTION_DDOT'])*2*math.pi/1440**3,
                ecc,arg,inc,mean,n*2*math.pi/1440,node)
            err,xyz,vel=sat.sgp4(jt,ft)
            if err or not all(math.isfinite(x) for x in xyz): errors+=1; continue
            node=(node-1.5*J2*math.sqrt(MU/a**3)*(R/(a*(1-ecc**2)))**2*math.cos(inc)*age*86400)%(2*math.pi)
            x,y,z=xyz
            # Project SGP4 position onto the secular mean plane for the planning model.
            u=math.atan2(-math.sin(node)*math.cos(inc)*x+math.cos(node)*math.cos(inc)*y+math.sin(inc)*z,math.cos(node)*x+math.sin(node)*y)%(2*math.pi)
            rows.append([int(d['NORAD_CAT_ID']),d['OBJECT_NAME'],round(a-R,2),
                round(math.degrees(inc),4),round(math.degrees(node),4),round(math.degrees(u),4),
                round(ecc,6),round(age,3),round(x,1),round(y,1),round(z,1),round(n,7)])
        except (ValueError, KeyError, OverflowError): errors+=1
    result={'epoch':t.isoformat().replace('+00:00','Z'),'source':SOURCE,'method':'SGP4 / TEME positions, secular mean-plane elements for planning','failed':errors,'fields':['norad','name','mean altitude km','inclination deg','RAAN deg at epoch','argument of latitude deg at epoch','eccentricity','element age days','TEME x km','TEME y km','TEME z km','mean motion rev/day'],'rows':rows}
    with open('catalog.json','w') as f: json.dump(result,f,separators=(',',':'),allow_nan=False)
    print(len(rows),'successful;',errors,'failed')
if __name__=='__main__': main()
