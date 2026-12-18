import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import vle from './vle.js';
const {compare,csv}=vle;
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').trim().replaceAll('\r','');
const sample=read('synthetic.csv');
const header=sample.split('\n')[0];
const row=(x,y,a,b)=>[100,x,y,350,a,351,b,348].join(',');
const fixture=(...rs)=>[header,...rs].join('\n');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,a+' vs '+b);

test('the visible demo is the CLI fixture and isolates one reversal',()=>{
  assert.ok(read('index.html').includes(sample));
  const r=compare(sample);
  assert.equal(r.total,14);
  assert.deepEqual(r.scores.map(s=>s.opposite),[1,0]);
  assert.deepEqual(r.rows.filter(p=>p.predictions[0].status==='opposite').map(p=>p.row),[11]);
});
test('model preference on y changes with the sampled interval',()=>{
  const [a,b]=compare(sample).scores;
  assert.ok(a.y.rmse<b.y.rmse && a.T_K.rmse>b.T_K.rmse);
  const slice=compare(sample,'.6','1');
  assert.equal(slice.rows.length,7);
  assert.ok(slice.scores[0].y.rmse>slice.scores[1].y.rmse);
});
test('RMS, MAE and signed mean are in their own units',()=>{
  const [a,b]=compare(fixture(row(.1,.2,.5,.2),row(.5,.6,.2,.6))).scores;
  close(a.y.rmse,Math.sqrt(.125));close(a.y.mae,.35);close(a.y.bias,-.05);
  assert.equal(a.T_K.rmse,1);assert.equal(b.T_K.bias,-2);
  assert.equal(b.y.rmse,0);
});
test('both band edges are inclusive at nine places',()=>{
  const r=compare(fixture(row(.72,.725,.6,.7),row(.72,.715,.9,.6),row(.72,.725000001,.715,.714999999)));
  assert.equal(r.scores[0].referenceInBand,2);
  assert.equal(r.scores[0].modelInBand,1);
  assert.equal(r.scores[1].opposite,1);
  assert.equal(r.rows[2].predictions[1].dy,-.010000002);
});
test('all sign pairs on a grid agree with a separate integer comparison',()=>{
  const data=[];
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++)
    data.push(row(.5,(500+i)/1000,(500+j)/1000,.5));
  const r=compare(fixture(...data));
  let n=0;
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
    const status=Math.abs(i)<=5?'reference in band':Math.abs(j)<=5?'model in band':
      i*j<0?'opposite':'agrees';
    assert.equal(r.rows[n++].predictions[0].status,status);
  }
  assert.equal(r.scores[0].opposite,32);
});
test('replicates retain source row numbers after sorting and filtering',()=>{
  const f=fixture(row(.6,.6,.6,.6),row(.1,.2,.1,.3),row(.6,.5,.7,.2));
  assert.deepEqual(compare(f).rows.map(r=>r.row),[3,2,4]);
  assert.deepEqual(compare(f,'.6','.6').rows.map(r=>r.row),[2,4]);
});
test('band changes do not change the errors',()=>{
  const a=compare(sample,'0','1','1');
  assert.deepEqual(a.scores[0].y,compare(sample).scores[0].y);
  assert.equal(a.scores[0].opposite,0);
});
test('BOM, tabs and Windows line endings',()=>{
  assert.deepEqual(compare('\uFEFF'+sample.replaceAll(',','\t').replaceAll('\n','\r\n')),compare(sample));
});
test('reject mixed pressures, impossible values and missing data',()=>{
  const line=row(.3,.1,.2,.3);
  assert.throws(()=>compare(fixture(line,line.replace('100','101'))),/Row 3.*pressure/);
  for(const bad of ['-1','1.1','NaN','0.0000000001','','1e-3'])
    assert.throws(()=>compare(fixture(row(bad,.5,.5,.5))),/Row 2 x/);
  assert.throws(()=>compare(fixture(line.replace('350','0'))),/positive/);
  assert.throws(()=>compare(fixture(line+',0')),/eight/);
  assert.throws(()=>compare(fixture(...Array(1001).fill(line))),/1,000/);
});
test('paired model headers prevent mismatches and formula injection',()=>{
  for(const s of [sample.replace('T_Atlas','T_Birch'),sample.replaceAll('Atlas','birch'),
    sample.replaceAll('Atlas','=X'),sample.replace('P_kPa','P_bar')])assert.throws(()=>compare(s));
});
test('invalid or empty windows fail explicitly',()=>{
  assert.throws(()=>compare(sample,'0','.01'),/No observations/);
  assert.throws(()=>compare(sample,'.6','.3'),/exceed/);
  assert.throws(()=>compare(sample,'0','1','-0.1'),/Band/);
});
test('export retains source, window, direction, original row and sign',()=>{
  const data=csv(compare(sample,'.72','.72'),true).trim().split('\r\n');
  assert.equal(data.length,3);
  assert.equal(data[1],'synthetic,11,101.325,0.72,0.72,0.005,0.72,0.707,347.3,Atlas,0.729,347.1,0.022,-0.2,-0.013,0.009,opposite');
});
test('CLI differentiates reversal, no reversal and invalid data',()=>{
  const run=(...args)=>spawnSync(process.execPath,['vle.js','synthetic.csv',...args],{cwd:new URL('.',import.meta.url),encoding:'utf8'});
  const fail=run();
  assert.equal(fail.status,1);
  assert.deepEqual(JSON.parse(fail.stdout),compare(sample));
  assert.equal(run('0','0.4').status,0);
  const bad=run('0','1','-1');assert.equal(bad.status,2);assert.equal(bad.stdout,'');
  assert.match(bad.stderr,/Band/);
  assert.equal(run('.5').status,2);
});
