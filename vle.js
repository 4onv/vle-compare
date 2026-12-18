'use strict';

const VLE = (()=>{
  // Keep differences exact at the accepted precision, including band boundaries.
  const scale = 1e9;
  const ticks = x => Math.round(x * scale);
  const diff = (a,b) => (ticks(a)-ticks(b))/scale;
  function number(s,label,max,positive=false){
    if(!/^(?:\d{1,7}(?:\.\d{1,9})?|\.\d{1,9})$/.test(s) ||
       Number(s)>max || (positive && Number(s)===0))
      throw Error(label+' must be '+(positive?'positive':'nonnegative')+' and at most '+max+' (up to 9 decimal places).');
    return Number(s);
  }
  function parse(text){
    if(typeof text!=='string'||text.length>250000)throw Error('Use a table up to 250 kB.');
    const lines=text.trim().split(/\r?\n/);
    const sep=lines[0].includes('\t')?'\t':',';
    const fields=line=>line.split(sep).map(s=>s.trim());
    const h=fields(lines[0]);
    if(h.length!==8 || h.slice(0,4).join(',')!=='P_kPa,x,y,T_K')
      throw Error('Start with the eight-column header from the example.');
    const models=[4,6].map(i=>{
      const name=/^y_([A-Za-z][A-Za-z0-9_-]{0,19})$/.exec(h[i])?.[1];
      if(!name || h[i+1]!=='T_'+name+'_K')throw Error('Pair y_Name and T_Name_K for each model.');
      return name;
    });
    if(models[0].toLowerCase()===models[1].toLowerCase())throw Error('Give each model a distinct name.');
    if(lines.length<2||lines.length>1001)throw Error('Include 1 to 1,000 data rows.');
    let pressure;
    const points=lines.slice(1).map((line,i)=>{
      const row=i+2,f=fields(line);
      if(f.length!==8)throw Error('Row '+row+' needs all eight values.');
      const p=number(f[0],'Row '+row+' pressure',1e6,true);
      if(pressure!==undefined && p!==pressure)throw Error('Row '+row+' has a different pressure. Use one isobar per file.');
      pressure=p;
      const get=j=>number(f[j],'Row '+row+' '+h[j],j>=3&&j%2===1?10000:1,j>=3&&j%2===1);
      return {row,x:get(1),y:get(2),T:get(3),predictions:[{y:get(4),T:get(5)},{y:get(6),T:get(7)}]};
    });
    return {pressure,models,points};
  }

  function compare(text,lower='0',upper='1',band='0.005'){
    const min=number(lower,'Minimum x',1),max=number(upper,'Maximum x',1),gap=number(band,'Band',1);
    if(min>max)throw Error('Minimum x must not exceed maximum x.');
    const {pressure,models,points}=parse(text);
    const direction=z=>Math.abs(z)<=gap?0:Math.sign(z);
    const rows=points.filter(p=>p.x>=min&&p.x<=max).sort((a,b)=>a.x-b.x).map(p=>{
      const lift=diff(p.y,p.x),ref=direction(lift);
      const predictions=p.predictions.map((v,i)=>{
        const enrichment=diff(v.y,p.x),sign=direction(enrichment);
        const status=!ref?'reference in band':!sign?'model in band':ref===sign?'agrees':'opposite';
        return {...v,name:models[i],enrichment,dy:diff(v.y,p.y),dT:diff(v.T,p.T),status};
      });
      return {...p,enrichment:lift,predictions};
    });
    if(!rows.length)throw Error('No observations in this range. Widen the x limits.');
    const scores=models.map((name,i)=>{
      const pred=rows.map(r=>r.predictions[i]);
      const count=s=>pred.filter(v=>v.status===s).length;
      const metric=key=>{
        const errors=pred.map(v=>v[key]);
        const avg=f=>errors.reduce((sum,e)=>sum+f(e),0)/errors.length;
        return {rmse:Math.sqrt(avg(e=>e*e)),bias:avg(e=>e),mae:avg(Math.abs)};
      };
      return {name,y:metric('dy'),T_K:metric('dT'),opposite:count('opposite'),agrees:count('agrees'),
        modelInBand:count('model in band'),referenceInBand:count('reference in band')};
    });
    return {schemaVersion:1,pressureKPa:pressure,min,max,band:gap,total:points.length,scores,rows};
  }
  function csv(result,synthetic=false){
    const lines=['source,row,P_kPa,x_min,x_max,band,x,y,T_K,model,y_pred,T_pred_K,y_error,T_error_K,y_minus_x,pred_y_minus_x,direction'];
    for(const r of result.rows)for(const p of r.predictions)
      lines.push([synthetic?'synthetic':'input',r.row,result.pressureKPa,result.min,result.max,result.band,
        r.x,r.y,r.T,p.name,p.y,p.T,p.dy,p.dT,r.enrichment,p.enrichment,p.status].join(','));
    return lines.join('\r\n')+'\r\n';
  }
  return {parse,compare,csv};
})();

if(typeof module!=='undefined'&&module.exports){
  module.exports=VLE;
  if(require.main===module){
    try{
      const fs=require('node:fs'),[file,...opts]=process.argv.slice(2);
      if(!file||![0,2,3].includes(opts.length))throw Error('Usage: node vle.js FILE [MIN_X MAX_X [BAND]]');
      const stat=fs.statSync(file);
      if(!stat.isFile()||stat.size>250000)throw Error('Expected a regular file up to 250 kB.');
      const report=VLE.compare(fs.readFileSync(file,'utf8'),...opts);
      console.log(JSON.stringify(report,null,2));
      if(report.scores.some(s=>s.opposite))process.exitCode=1;
    }catch(e){console.error(e.message);process.exitCode=2}
  }
}
