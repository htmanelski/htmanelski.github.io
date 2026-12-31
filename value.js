// USD millions, approximate spacecraft build costs. First matching rule wins.
const Asset = (() => {
 const leo=[
 [/^STARLINK/,'Starlink',.3,.7,1.5],
 [/^ONEWEB/,'OneWeb',.7,1,2],
 [/^(KUIPER|QIANFAN|HULIANWANG)/,'Broadband fleet',.5,1.5,4],
 [/^(FLOCK|LEMUR|DOVE|KINEIS|TIANQI)/,'Nanosatellite',.05,.3,1],
 [/^(IRIDIUM|GLOBALSTAR)/,'Mobile telecom',10,25,50],
 [/^(ICEYE|CAPELLA|SKYSAT|NUSAT|UMBRA)/,'Commercial imaging',2,8,30],
 [/^(SENTINEL|LANDSAT|JPSS|NOAA |METOP|SUOMI)/,'Civil observation',75,180,600],
 [/^HST$|^HUBBLE/,'Large observatory',500,1500,3000],
 [/./,'Unclassified LEO',.1,3,50]];
 const geo=[
 [/^(VIASAT|JUPITER|ECHOSTAR (17|19|24)|SKYTERRA|SKY MUSTER)/,'High capacity',200,350,550],
 [/./,'Standard telecom',125,200,300]];
 function price(name,g=false){return (g?geo:leo).find(r=>r[0].test(name))||leo.at(-1)}
 const num=x=>x.toLocaleString('en-US',{maximumFractionDigits:2});
 function table(rows,heading){
  const max=Math.max(.001,...rows.map(r=>r[2]));
  return '<div style="overflow:auto"><table style="width:100%;font-size:13px;white-space:nowrap;border-spacing:0 5px"><thead><tr>'+[heading,'Low','Base','High','Base relative to peak'].map((s,i)=>'<th style="text-align:'+(i?'right':'left')+';padding:5px">'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([label,l,m,h])=>'<tr><td style="text-align:left;padding:5px">'+label+'</td>'+[l,m,h].map(v=>'<td style="padding:5px;text-align:right">'+num(v)+'</td>').join('')+'<td style="width:30%;padding:5px"><div style="background:#253546;border-radius:3px"><div style="height:9px;background:#65ead2;border-radius:3px;width:'+100*m/max+'%"></div></div></td></tr>').join('')+'</tbody></table></div>'
 }
 function render(g,title,curve,starts){
  const rules=g?geo:leo;
  document.getElementById('asset').innerHTML='<hr><h3>Cumulative spacecraft value · $M</h3><p>'+title+'</p><small>Mean across histories, including zero visits. Each NORAD ID contributes once, at first completed inspection. Low and high vary unit costs on the same trajectories. They are scenarios, not statistical intervals. Bars show the base estimate.</small>'+
  table(curve.map((v,i)=>['Year '+(i+1),...v]),'Elapsed')+
  '<h3>Lifetime value by starting orbit · $M</h3>'+table(starts,g?'Initial longitude':'km / inclination / RAAN')+
  '<details><summary>Unit costs, evidence and exclusions</summary><p>Illustrative build costs in millions of US dollars, assigned by name. Excludes launch, depreciation and operating revenue. Historical benchmarks have different dates and scopes. These estimates do not measure inspection fees, insured losses or willingness to pay.</p>'+
  table(rules.map(r=>r.slice(1)),'Class')+
  (g?'<p>Only modeled telecom targets enter these trials. The <a href="'+bench[2]+'">ITSO benchmark</a> gives $150–250M. The <a href="'+values['VIASAT-2'][2]+'">ViaSat-2 purchase</a> was $358M. Higher tier includes ViaSat, Jupiter, EchoStar 17/19/24, SkyTerra and Sky Muster. Individual financial profiles remain separate.</p>':
  '<p><a href="https://www.nasa.gov/wp-content/uploads/2023/03/otps_-_cost_and_benefit_analysis_of_orbital_debris_remediation_-_final.pdf#page=104">NASA OTPS</a> cites sub-$1M Starlink, ~$1M OneWeb manufacturing and ~$50k per CubeSat unit. <a href="https://www.airbus.com/en/newsroom/press-releases/2016-01-esa-selects-airbus-defence-and-space-for-two-new-sentinel-2">Two Sentinel-2 spacecraft</a> cost about €285M combined. Other classes and bounds are sensitivity assumptions. Unclassified names use a broad placeholder. Stations and crew or cargo vehicles are excluded from valuation trials.</p>')+'</details>'
 }
 return {price,render,num};
})();
