#!/usr/bin/env node
'use strict';
const fs=require('fs');
const path=require('path');
const os=require('os');
const zlib=require('zlib');
const { chromium }=require('playwright');
const FILE='file:///'+path.resolve(__dirname,'..','public','index.html').replace(/\\/g,'/');
const CHROME_EXE='C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass=0,fail=0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}

function unzip(buffer){
  let eocd=-1;
  for(let i=buffer.length-22;i>=Math.max(0,buffer.length-65558);i--){ if(buffer.readUInt32LE(i)===0x06054b50){ eocd=i; break; } }
  const cdOff=buffer.readUInt32LE(eocd+16);
  const count=buffer.readUInt16LE(eocd+10);
  const out={};
  let cd=cdOff;
  for(let n=0;n<count;n++){
    const nameLen=buffer.readUInt16LE(cd+28), extraLen=buffer.readUInt16LE(cd+30), commentLen=buffer.readUInt16LE(cd+32);
    const cSize=buffer.readUInt32LE(cd+20), method=buffer.readUInt16LE(cd+10), localOff=buffer.readUInt32LE(cd+42);
    const name=buffer.slice(cd+46,cd+46+nameLen).toString('utf8');
    const lhNameLen=buffer.readUInt16LE(localOff+26), lhExtraLen=buffer.readUInt16LE(localOff+28);
    const s=localOff+30+lhNameLen+lhExtraLen;
    const raw=buffer.slice(s,s+cSize);
    out[name]= method===8 ? zlib.inflateRawSync(raw) : Buffer.from(raw);
    cd+=46+nameLen+extraLen+commentLen;
  }
  return out;
}
function sheetText(entries, path){
  const xml=entries[path].toString('utf8');
  const ss=(entries['xl/sharedStrings.xml']||Buffer.from('')).toString('utf8');
  const sst=[...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(x=>[...x[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(y=>y[1]).join(''));
  const parts=[];
  for(const m of xml.matchAll(/<c[^>]*>([\s\S]*?)<\/c>/g)){
    const inner=m[1];
    const v=inner.match(/<v>([^<]*)<\/v>/);
    const t=inner.match(/t="([^"]+)"/);
    const fresh=xml.slice(m.index,m.index+m[0].length);
    const isShared=/t="s"/.test(fresh);
    if(v){
      if(isShared && sst[+v[1]]!==undefined) parts.push(sst[+v[1]]);
      else parts.push(v[1]);
    }
    const is=inner.match(/<is><t[^>]*>([^<]*)<\/t>/);
    if(is) parts.push(is[1]);
  }
  return parts.join(' | ');
}
function workbookSheets(entries){
  const wb=entries['xl/workbook.xml'].toString('utf8');
  return [...wb.matchAll(/<sheet[^>]*name="([^"]+)"/g)].map(m=>m[1]);
}

(async()=>{
  const browser=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
  const p=await browser.newPage({ viewport:{width:1280,height:900} });
  p.on('dialog', async d=>{ await d.accept(); });
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(800);
  await p.evaluate(()=> setLanguage('en'));
  await p.waitForTimeout(400);

  // 1. Collapsed by default; expand/collapse keep records
  const collapsed=await p.evaluate(()=>{ const b=document.getElementById('forBreakBody'); const t=document.getElementById('forBreakToggle'); return {hidden: b.classList.contains('hidden'), aria: t.getAttribute('aria-expanded'), text: t.textContent}; });
  if(collapsed.hidden && collapsed.aria==='false' && /FOR Breakdown/.test(collapsed.text)) ok('collapsed by default'); else no('collapsed by default', JSON.stringify(collapsed));
  await p.click('#forBreakToggle');
  await p.waitForTimeout(300);
  await p.click('#forAddBtn');
  await p.waitForTimeout(300);
  const n1=await p.evaluate(()=> document.querySelectorAll('.for-record').length);
  if(n1===1) ok('add record'); else no('add record', String(n1));
  await p.click('#forBreakToggle');
  await p.waitForTimeout(300);
  const keep1=await p.evaluate(()=> document.querySelectorAll('.for-record').length);
  await p.click('#forBreakToggle');
  await p.waitForTimeout(200);
  const keep2=await p.evaluate(()=> document.querySelectorAll('.for-record').length);
  if(keep1===1 && keep2===1) ok('expand/collapse keep records'); else no('expand/collapse keep records', keep1+','+keep2);

  // 2. Edit + photo increments counter
  await p.fill('.for-record .for-type', 'Fall-off / 脱落');
  await p.fill('.for-record .for-desc', 'Loose screw');
  await p.fill('.for-record .for-qty', '2');
  await p.waitForTimeout(300);
  const counter0=await p.evaluate(()=> document.getElementById('exportPhotoCount').textContent.trim());
  const recId=await p.evaluate(()=> document.querySelector('.for-record').dataset.recId);
  await p.evaluate(async (rid)=>{
    const bin=atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==');
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    const blob=new Blob([bytes], {type:'image/png'});
    await handleForPhotoCapture({ files:[blob] }, rid);
  }, recId);
  await p.waitForTimeout(2500);
  const counter1=await p.evaluate(()=> document.getElementById('exportPhotoCount').textContent.trim());
  const thumb=await p.evaluate(()=> document.querySelectorAll('.for-photos img').length);
  if(counter0==='0 / 50' && counter1==='1 / 50') ok('photo attach increments global counter'); else no('photo increments', counter0+' -> '+counter1);
  if(thumb>=1) ok('photo thumbnail present'); else no('photo thumbnail present', String(thumb));

  // delete+re-add for later steps (keep state clean for total tests)
  await p.evaluate((rid)=>{ window.__rid=rid; }, recId);
  await p.evaluate(()=> confirmDeleteFor(window.__rid));
  await p.waitForTimeout(400);
  const afterDel=await p.evaluate(()=> document.querySelectorAll('.for-record').length);
  if(afterDel===0) ok('delete record'); else no('delete record', String(afterDel));
  await p.click('#forAddBtn');
  await p.waitForTimeout(200);
  await p.fill('.for-record .for-type', 'Cosmetic / 外观');
  await p.fill('.for-record .for-desc', 'Scratch');
  await p.fill('.for-record .for-qty', '2');

  // 3. Calculation 48/2 = 4.2%; build 0/empty none; failed>build warns
  await p.fill('#actualBuildQty', '48');
  await p.fill('#forFailedUnits', '2');
  await p.waitForTimeout(300);
  const hint=await p.evaluate(()=> document.getElementById('forCalcHint').textContent);
  if(/4\.2%/.test(hint)) ok('calc 48/2 = 4.2%'); else no('calc 48/2', hint);
  await p.fill('#actualBuildQty', '0');
  await p.waitForTimeout(200);
  const hint0=await p.evaluate(()=> document.getElementById('forCalcHint').textContent);
  if(hint0==='') ok('build 0 gives no value'); else no('build 0', hint0);
  await p.fill('#actualBuildQty', '48');
  await p.fill('#forFailedUnits', '50');
  await p.waitForTimeout(200);
  const warn=await p.evaluate(()=> document.getElementById('forCalcWarn').textContent);
  if(/exceeds/.test(warn)) ok('failed>build warns'); else no('failed>build warns', warn);
  await p.fill('#forFailedUnits', '2');
  await p.waitForTimeout(200);
  const warn2=await p.evaluate(()=> document.getElementById('forCalcWarn').textContent);
  if(warn2==='') ok('warn clears'); else no('warn clears', warn2);
  const total=await p.evaluate(()=> document.getElementById('forTotalLine').textContent);
  if(/不良总数: 2|Total defects.*2/.test(total)) ok('total defects = sum (2)'); else no('total defects', total);

  // 4. Manual overrides; hint still shows
  await p.fill('#forRate', '9.9%');
  await p.waitForTimeout(200);
  const hint4=await p.evaluate(()=> document.getElementById('forCalcHint').textContent);
  if(/4\.2%/.test(hint4)) ok('hint still shows with manual'); else no('hint with manual', hint4);

  // 6. EN/中文 labels
  await p.evaluate(()=> setLanguage('zh'));
  await p.waitForTimeout(500);
  const zhLabels=await p.evaluate(()=> ({
    toggle: document.getElementById('forBreakToggle').textContent,
    failed: document.querySelector('label[for="forFailedUnits"]').textContent,
    add: document.getElementById('forAddBtn').textContent
  }));
  if(/不良分类明细/.test(zhLabels.toggle) && /不良台数/.test(zhLabels.failed) && /新增/.test(zhLabels.add)) ok('zh labels'); else no('zh labels', JSON.stringify(zhLabels));
  await p.evaluate(()=> setLanguage('en'));
  await p.waitForTimeout(400);

  // 7. Reload restores; old session loads
  await p.waitForTimeout(400); // autosave
  await p.reload({waitUntil:'load'});
  await p.waitForTimeout(1800);
  const after=await p.evaluate(()=> ({
    records: document.querySelectorAll('.for-record').length,
    build: document.getElementById('actualBuildQty').value,
    failed: document.getElementById('forFailedUnits').value
  }));
  if(after.records===1 && after.build==='48') ok('reload restores forBreakdown'); else no('reload restores', JSON.stringify(after));
  await p.evaluate(()=>{
    const k='npisnapwalk-draft-v1-eb';
    const d=JSON.parse(localStorage.getItem(k));
    delete d.forBreakdown;
    localStorage.setItem(k, JSON.stringify(d));
    try { forState.records=[]; forState.expanded=false; } catch(e) {}
  });
  await p.reload({waitUntil:'load'});
  await p.waitForTimeout(1800);
  const oldOk=await p.evaluate(()=> document.querySelectorAll('.for-record').length===0);
  if(oldOk) ok('old session without forBreakdown loads'); else no('old session loads');

  // 8. Excel export
  await p.fill('#projectName', 'FOR Test Project');
  await p.fill('#buildIdentity', 'EB1');
  // required observation fields (export validation)
  await p.locator('#observationContainer tr.obs-row-main .obs-category').selectOption({index:1});
  await p.fill('#observationContainer tr.obs-row-main .obs-process-id', 'OP-10');
  await p.fill('#observationContainer .obs-description', 'Sample observation');
  await p.fill('#planQuantity', '50');
  await p.fill('#actualBuildQty', '48');
  await p.click('#forBreakToggle');
  await p.waitForTimeout(200);
  await p.fill('#forFailedUnits', '2');
  await p.fill('#forRate', '9.9%');
  await p.click('#forAddBtn');
  await p.waitForTimeout(200);
  await p.fill('.for-record .for-type', 'Fall-off / 脱落');
  await p.fill('.for-record .for-desc', 'Loose screw');
  await p.fill('.for-record .for-qty', '2');
  const expRecId=await p.evaluate(()=> document.querySelector('.for-record').dataset.recId);
  await p.evaluate(async (rid)=>{
    const bin=atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==');
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    const blob=new Blob([bytes], {type:'image/png'});
    await handleForPhotoCapture({ files:[blob] }, rid);
  }, expRecId);
  await p.waitForTimeout(2000);
  const [download]=await Promise.all([
    p.waitForEvent('download',{timeout:30000}).catch(()=>null),
    p.click('#barExportBtn')
  ]);
  if(download){
    const f=path.join(os.tmpdir(),'kilo','snapwalk-study','preview','FOR-sample.xlsx');
    fs.mkdirSync(path.dirname(f),{recursive:true});
    await download.saveAs(f);
    const buf=fs.readFileSync(f);
    const en=unzip(buf);
    const sheets=workbookSheets(en);
    console.log(' sheets:', sheets.join(' | '));
    if(sheets.length===1 && sheets[0]==='Build Observation') ok('exactly one worksheet (Build Observation)'); else no('exactly one worksheet', sheets.join(','));
    const sheetPaths=Object.keys(en).filter(k=>k.startsWith('xl/worksheets/sheet'));
    const allTxt=sheetPaths.map(sp=>sheetText(en,sp)).join('\n---\n');
    if(/Unique failed units|不良台数/.test(allTxt)) ok('summary failed-units row'); else no('summary failed-units row');
    if(/Total defects|不良总数/.test(allTxt)) ok('summary total-defects row'); else no('summary total-defects row');
    if(/FOR \(effective\)|采用值/.test(allTxt)) ok('summary effective row'); else no('summary effective row');
    if(/3A\. FOR Breakdown/.test(allTxt)) ok('3A appears below Section 3'); else no('3A below Section 3');
    if(/Fall-off/.test(allTxt) && /Loose/.test(allTxt) && /Total/.test(allTxt)) ok('FOR rows + total'); else no('FOR rows', allTxt.slice(0,300));
    const media=Object.keys(en).filter(k=>k.startsWith('xl/media/')).length;
    console.log(' media:', media, 'sample:', f);
    if(media>=1) ok('FOR photos embedded'); else no('FOR photos embedded', String(media));
  } else {
    no('download produced', 'no download event');
  }
  // 9-11. Mobile widths: no horizontal overflow, delete label.
  for(const w of [320,375]){
    const mp=await browser.newPage({ viewport:{width:w,height:800} });
    mp.on('dialog', async d=>{ await d.accept(); });
    await mp.goto(FILE,{waitUntil:'load'});
    await mp.waitForTimeout(800);
    await mp.evaluate(()=> setLanguage('en'));
    await mp.click('#forBreakToggle');
    await mp.waitForTimeout(200);
    await mp.click('#forAddBtn');
    await mp.waitForTimeout(300);
    const over=await mp.evaluate(()=> document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const delText=await mp.evaluate(()=> { const b=document.querySelector('.for-rec-actions button:last-child'); return b?b.textContent:'(none)'; });
    if(over<=0) ok(w+'px no horizontal overflow'); else no(w+'px overflow', 'overflow='+over);
    if(/Delete FOR/.test(delText)) ok(w+'px delete label EN'); else no(w+'px delete label', delText);
    await mp.evaluate(()=> setLanguage('zh'));
    await mp.waitForTimeout(300);
    const delZh=await mp.evaluate(()=> { const b=document.querySelector('.for-rec-actions button:last-child'); return b?b.textContent:'(none)'; });
    if(/删除不良/.test(delZh)) ok(w+'px delete label ZH'); else no(w+'px delete ZH', delZh);
    await mp.close();
  }
  await p.close();
  await browser.close();

  /* 8b. Baseline comparison: same sample on v2.3.17.01 build vs current build.
     Existing first-sheet strings must all survive; extras must be exactly the
     FOR summary rows + FOR sheet headers. */
  try{
    const { execSync }=require('child_process');
    const tmpBase=path.join(__dirname,'..','tmp-baseline-compare.html');
    execSync('git show v2.3.17.01:NPI_SnapWalk_V2.3.17.01.html > "'+tmpBase+'"', {cwd: path.join(__dirname,'..'), shell: 'cmd.exe'});
    const b2=await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
    async function exportSample(file, name){
      const pp=await b2.newPage({ viewport:{width:1280,height:900} });
      pp.on('dialog', async d=>{ await d.accept(); });
      await pp.goto('file:///'+path.resolve(file).replace(/\\/g,'/'),{waitUntil:'load'});
      await pp.waitForTimeout(900);
      await pp.fill('#projectName', 'BASE Test');
      await pp.fill('#buildIdentity', 'EB1');
      await pp.locator('#observationContainer tr.obs-row-main .obs-category').selectOption({index:1});
      await pp.fill('#observationContainer tr.obs-row-main .obs-process-id', 'OP-10');
      await pp.fill('#observationContainer .obs-description', 'Baseline observation');
      await pp.fill('#planQuantity', '50');
      await pp.fill('#actualBuildQty', '48');
      await pp.fill('#forRate', '5.0%');
      const [dl]=await Promise.all([
        pp.waitForEvent('download',{timeout:30000}).catch(()=>null),
        pp.click('#barExportBtn')
      ]);
      const f=path.join(os.tmpdir(),'kilo','snapwalk-study','preview',name);
      fs.mkdirSync(path.dirname(f),{recursive:true});
      if(!dl) return null;
      await dl.saveAs(f);
      const buf=fs.readFileSync(f);
      await pp.close();
      return unzip(buf);
    }
    const oldE=await exportSample(tmpBase,'BASE-old.xlsx');
    const newE=await exportSample(path.join(__dirname,'..','public','index.html'),'BASE-new.xlsx');
    fs.unlinkSync(tmpBase);
    await b2.close();
    if(oldE && newE){
      const sOf=e=>{ const ss=(e['xl/sharedStrings.xml']||Buffer.from('')).toString('utf8'); return [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(x=>[...x[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(y=>y[1]).join('')); };
      const oldS=sOf(oldE), newS=sOf(newE);
      const missing=oldS.filter(s=>!newS.includes(s));
      if(missing.length===0) ok('baseline strings all present in new export'); else no('baseline strings present', missing.join(' | '));
      const extra=newS.filter(s=>!oldS.includes(s));
      const expectedExtra=['Unique failed units\n不良台数','Total defects\n不良总数','0','FOR (effective)\nFOR（采用值）','FOR source\n来源','Manual\n手动','No\n否','FOR Type\n不良类型','Description\n不良描述','Defect Qty\n不良数量','Photo(s)\n不良照片','No records\n无记录','3A. FOR Breakdown / 不良分类明细','Total / 总数'];
      const unexpected=extra.filter(s=>!expectedExtra.includes(s));
      if(unexpected.length===0) ok('extras are exactly the FOR rows'); else no('extras exactly FOR rows', unexpected.join(' | '));
      const newSh=workbookSheets(newE);
      if(newSh.length===1 && newSh[0]==='Build Observation') ok('baseline sheet kept (single worksheet)'); else no('baseline sheet single', newSh.join(','));
    } else no('baseline compare downloads', 'missing download');
  }catch(e){ no('baseline compare', String(e&&e.message||e)); }

  console.log('\nFOR breakdown: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
