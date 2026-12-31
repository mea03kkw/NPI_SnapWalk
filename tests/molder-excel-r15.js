#!/usr/bin/env node
'use strict';
const fs=require('fs');
const path=require('path');
const { loadMolderContext }=require('./molder-harness');
const ctx=loadMolderContext();
const D=ctx.MOLDER_CHECKLIST;
let pass=0,fail=0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
const CODES=['yes','partially','no','na'];
function mixedAnswers(){ const a={}; D.items.forEach((it,i)=>{ a[it.id]={response:CODES[i%4], observations:'X-'+it.id, action:'Y-'+it.id, owner:'J', due:'2026-12-31'}; }); return a; }
function allNA(){ const a={}; D.items.forEach(it=>{ a[it.id]={response:'na'}; }); return a; }
function allYes(){ const a={}; D.items.forEach(it=>{ a[it.id]={response:'yes'}; }); return a; }
const OUTDIR=path.join(require('os').tmpdir(),'kilo','snapwalk-study','evidence','r15');
fs.mkdirSync(OUTDIR,{recursive:true});
function exportOne(label, answers){
  const buf=ctx.buildMolderWorkbook({answers, targets:{}, targetOverall:0.8, header:{molder:'M',site:'S',program:'P',auditType:'periodic',auditors:'A',auditDate:'2026-12-17'}}, D, null, {});
  const file=path.join(OUTDIR, label+'.xlsx');
  fs.writeFileSync(file, buf);
  const scored=ctx.scoreMolderAudit(D, {answers, targets:{}, targetOverall:0.8});
  const json={answers, scored:{cells:scored.cells, sections:Object.fromEntries(Object.entries(scored.sections).map(([k,v])=>[k,{score:v.score,status:v.status}]))}};
  fs.writeFileSync(file+'.expected.json', JSON.stringify(json,null,2),'utf8');
  const { cachedMap, answersFromCells } = require('./molder-harness');
  const got=cachedMap(ctx, buf, D.items.map(it=>it.row));
  const want=answersFromCells(scored);
  let mism=0;
  for(const addr of Object.keys(want)){
    const g=got[addr], w=want[addr];
    if(w.empty){ if(!(g.empty||g.missing)) mism++; }
    else if(w.number!==undefined){ if(g.number===undefined||Math.abs(g.number-w.number)>1e-9) mism++; }
    else if(g.string!==w.string) mism++;
  }
  if(mism===0) ok(label+' cached 124 match'); else no(label+' cached 124', String(mism));
  const entries=ctx.fflate.unzipSync(buf);
  const s2=new TextDecoder('utf-8').decode(entries['xl/worksheets/sheet2.xml']);
  console.log(' ',label,'D bilingual?', s2.includes('Yes 是') ? 'yes' : 'check', 'summary C24 cached', scored.cells.C24, 'C25', scored.cells.C25);
  return { file, scored };
}
function writeOne(label, answers){
  const buf=ctx.buildMolderWorkbook({answers, targets:{}, targetOverall:0.8, header:{molder:'M',site:'S',program:'P',auditType:'periodic',auditors:'A',auditDate:'2026-12-17'}}, D, null, {});
  const file=path.join(OUTDIR, label+'.xlsx');
  fs.writeFileSync(file, buf);
  const scored=ctx.scoreMolderAudit(D, {answers, targets:{}, targetOverall:0.8});
  fs.writeFileSync(file+'.expected.json', JSON.stringify({answers, scored:{cells:scored.cells, sections:Object.fromEntries(Object.entries(scored.sections).map(([k,v])=>[k,{score:v.score,status:v.status}]))}},null,2),'utf8');
  console.log(' wrote', file, 'overall', scored.cells.C24);
  return { file, scored };
}
{
  const m=exportOne('evidence-01-mixed', mixedAnswers());
  if(Math.abs(m.scored.cells.C24-0.5161290322580645)>1e-9) no('mixed overall 0.516', String(m.scored.cells.C24)); else ok('mixed overall 0.516');
  writeOne('evidence-02-all-na', allNA());
  writeOne('evidence-03-all-yes', allYes());
}
// evidence-04 photos: 3 items 1,3,10 photos
const jpegMinimal = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAYACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3EKKKKACiiigAooooA//Z","base64");
const photos04=[];
for(let i=0;i<1;i++) photos04.push({itemId:'A1', photoId:'A1-p'+(i+1), name:'a'+(i+1)+'.jpeg', blob: new Uint8Array(jpegMinimal)});
for(let i=0;i<3;i++) photos04.push({itemId:'B1', photoId:'B1-p'+(i+1), name:'b'+(i+1)+'.jpeg', blob: new Uint8Array(jpegMinimal)});
for(let i=0;i<10;i++) photos04.push({itemId:'C1', photoId:'C1-p'+(i+1), name:'c'+(i+1)+'.jpeg', blob: new Uint8Array(jpegMinimal)});
const buf04=ctx.buildMolderWorkbook({answers:{ A1:{response:'yes', observations:'X- A1', action:'Y- A1'}, B1:{response:'yes', observations:'X- B1'}, C1:{response:'yes', observations:'X- C1'} }, targets:{}, targetOverall:0.8, header:{molder:'M',site:'S',program:'P',auditType:'periodic',auditors:'A',auditDate:'2026-12-17'}}, D, null, {photos:photos04});
const file04=path.join(OUTDIR, 'evidence-04-photos.xlsx');
fs.writeFileSync(file04, buf04);
fs.writeFileSync(file04+'.expected.json', JSON.stringify({photos:14},null,2),'utf8');
{
  const entries=ctx.fflate.unzipSync(buf04);
  const media=Object.keys(entries).filter(k=>k.startsWith('xl/media/')).length;
  console.log(' evidence-04 media', media);
  if(media===14) ok('evidence-04 14 inline images'); else no('evidence-04 14 inline images', String(media));
}
// Split test: every checklist entry splits EN/ZH (data sanity, not export language)
{
  let bad=0;
  for(const it of D.items){
    const split=(s)=>{ s=String(s||''); const nl=s.split('\n'); const en=(nl[0]||'').trim(); const zh=(nl.length>1?nl.slice(1).join('\n').trim():''); return [en,zh]; };
    const cp=split(it.checkpoint), ev=split(it.evidence);
    if(!cp[0]||!cp[1]||!ev[0]||!ev[1]) bad++;
  }
  if(bad===0) ok('checklist split EN/ZH every entry'); else no('checklist split EN/ZH', String(bad));
}
// Bilingual-identical export: same audit exported twice gives identical cell values
{
  const audit={answers:mixedAnswers(), targets:{}, targetOverall:0.8, header:{molder:'M',site:'S',program:'P',auditType:'periodic',auditors:'A',auditDate:'2026-12-17'}};
  const b1=ctx.buildMolderWorkbook(audit, D, null, {});
  const b2=ctx.buildMolderWorkbook(audit, D, null, {});
  if(Buffer.compare(Buffer.from(b1), Buffer.from(b2))===0) ok('bilingual export deterministic (identical bytes)');
  else no('bilingual export deterministic (identical bytes)');
  // cell-value equality on key cells (D6, Summary B2/C24)
  const e1=ctx.fflate.unzipSync(b1), e2=ctx.fflate.unzipSync(b2);
  const t1=new TextDecoder().decode(e1['xl/worksheets/sheet2.xml']);
  const t2=new TextDecoder().decode(e2['xl/worksheets/sheet2.xml']);
  if(t1===t2) ok('Checklist sheet identical across exports'); else no('Checklist sheet identical across exports');
  const s1a=new TextDecoder().decode(e1['xl/worksheets/sheet1.xml']);
  const s1b=new TextDecoder().decode(e2['xl/worksheets/sheet1.xml']);
  if(s1a===s1b) ok('Summary sheet identical across exports'); else no('Summary sheet identical across exports');
}
// Unzip: no Photos sheet, no HYPERLINK, inline anchors L..., J counts
{
  const buf=ctx.buildMolderWorkbook({answers:{ A1:{response:'yes'}, B1:{response:'yes'}, C1:{response:'yes'} }, targets:{}, targetOverall:0.8, header:{molder:'M',site:'S',program:'P',auditType:'periodic',auditors:'A',auditDate:'2026-12-17'}}, D, null, {photos:photos04});
  const entries=ctx.fflate.unzipSync(buf);
  const dec=new TextDecoder('utf-8');
  const wb=dec.decode(entries['xl/workbook.xml']);
  if(!wb.includes('Photos')) ok('no Photos sheet in workbook'); else no('no Photos sheet in workbook');
  if(!entries['xl/worksheets/sheet4.xml']) ok('no sheet4.xml member'); else no('no sheet4.xml member');
  const s2=dec.decode(entries['xl/worksheets/sheet2.xml']);
  if(!s2.includes('HYPERLINK')) ok('no HYPERLINK formulas'); else no('no HYPERLINK formulas');
  const media=Object.keys(entries).filter(k=>k.startsWith('xl/media/')).length;
  if(media===14) ok('one picture per stored photo (14)'); else no('one picture per stored photo', String(media));
  const dr=dec.decode(entries['xl/drawings/drawing2.xml']||new Uint8Array());
  const anchors=[...dr.matchAll(/<xdr:oneCellAnchor><xdr:from><xdr:col>(\d+)<\/xdr:col><xdr:colOff>\d+<\/xdr:colOff><xdr:row>(\d+)<\/xdr:row>/g)].map(m=>({col:+m[1], row:+m[2]}));
  // A1 row 6 => row 5, B1 row 9 => row 8, C1 row 14 => row 13
  const want=[{col:11,row:5},{col:11,row:8},{col:12,row:8},{col:13,row:8},{col:11,row:13},{col:12,row:13},{col:13,row:13},{col:14,row:13},{col:15,row:13},{col:16,row:13},{col:17,row:13},{col:18,row:13},{col:19,row:13},{col:20,row:13}];
  let okAnchors = anchors.length===14 && want.every((w,i)=>anchors[i].col===w.col&&anchors[i].row===w.row);
  if(okAnchors) ok('anchors at L.., correct rows in photo order'); else no('anchors at L.., correct rows in photo order', JSON.stringify(anchors));
  if(s2.includes('<c r="J6" s="40"><v>1</v></c>')&&s2.includes('<c r="J9" s="40"><v>3</v></c>')&&s2.includes('<c r="J14" s="40"><v>10</v></c>')) ok('J counts equal picture counts (1,3,10)');
  else no('J counts equal picture counts (1,3,10)');
  // J is blank when there are 0 photos (row 15 has no photos)
  const j15=s2.match(/<c r="J15"[^>]*>.*?<\/c>|<c r="J15"[^>]*\/>/)?.[0]||'';
  if(!j15.includes('<v>')) ok('J blank when 0 photos (row 15)'); else no('J blank when 0 photos', j15);
  // J widened to 17 so the header is not cut off
  if(s2.includes('<col min="10" max="10" width="17"')) ok('J widened to 17'); else no('J widened to 17');
  // photo placement: cols L only, L..N, L..U
  if(anchors.filter(a=>a.row===5).length===1&&anchors.filter(a=>a.row===5)[0].col===11) ok('A1 photo at L only'); else no('A1 photo at L only');
  const bcols=anchors.filter(a=>a.row===8).map(a=>a.col);
  if(JSON.stringify(bcols)===JSON.stringify([11,12,13])) ok('B1 photos L..N'); else no('B1 photos L..N', JSON.stringify(bcols));
  const ccols=anchors.filter(a=>a.row===13).map(a=>a.col);
  if(JSON.stringify(ccols)===JSON.stringify([11,12,13,14,15,16,17,18,19,20])) ok('C1 photos L..U'); else no('C1 photos L..U', JSON.stringify(ccols));
  // heights, extents, headers
  const cyOk=[...dr.matchAll(/<xdr:ext cx="(\d+)" cy="(\d+)"/g)].every(m=>+m[2]===900000);
  if(cyOk) ok('picture height 2.5cm (900000 EMU)'); else no('picture height 2.5cm');
  const cxOk=[...dr.matchAll(/<xdr:ext cx="(\d+)" cy="(\d+)"/g)].every(m=>+m[1]<=940000);
  if(cxOk) ok('picture width capped at column width'); else no('picture width capped');
  if(s2.includes('Photo 1 照片 1')&&s2.includes('Photo 10 照片 10')) ok('photo headers Photo 1..10 bilingual'); else no('photo headers');
  if(Math.abs((s2.match(/<row r="6"[^>]*\sht="([\d.]+)"/)||[])[1]-75)<1e-9) ok('photo row height 75pt'); else no('photo row height 75pt');
}
// Due date serial (due 2026-12-31 = 46387) in mixed (due set)
{
  const buf=ctx.buildMolderWorkbook({answers:mixedAnswers(), targets:{}, targetOverall:0.8, header:{molder:'M',site:'S',program:'P',auditType:'periodic',auditors:'A',auditDate:'2026-12-17'}}, D, null, {});
  const entries=ctx.fflate.unzipSync(buf);
  const s2=new TextDecoder('utf-8').decode(entries['xl/worksheets/sheet2.xml']);
  if(s2.includes('46387') || s2.includes('<v>46387</v>')) ok('due date serial 46387 numeric'); else no('due date serial 46387 numeric');
}
// Export identical when app language differs (Playwright: EN vs zh downloads)
(async()=>{
  const { chromium }=require('playwright');
  const FILE='file:///'+path.resolve(__dirname,'..','public','index.html').replace(/\\/g,'/');
  const CHROME_EXE='C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({ executablePath: CHROME_EXE, headless: true });
  const p=await browser.newPage({ viewport:{width:1280,height:900} });
  p.on('dialog', async d=>{ await d.accept(); });
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(800);
  await p.evaluate(()=> setLanguage('en'));
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.waitForSelector('#module-molder:not(.hidden)');
  await p.click('#mldNewBtn');
  await p.waitForSelector('#mldAuditPanel:not(.hidden)');
  await p.waitForTimeout(400);
  // answer one item the same way in both languages
  await p.click('#mld-item-A1 .mld-responses button[data-code="yes"]');
  await p.waitForTimeout(300);
  const fs2=require('fs'), os=require('os');
  async function grab(tag){
    const [dl]=await Promise.all([
      p.waitForEvent('download',{timeout:20000}),
      p.locator('#barExportBtn').click()
    ]);
    const f=path.join(os.tmpdir(), 'kilo', 'snapwalk-study', 'preview', 'R14_'+tag+'.xlsx');
    await dl.saveAs(f);
    return fs2.readFileSync(f);
  }
  const bufEn=await grab('en');
  await p.evaluate(()=> setLanguage('zh'));
  await p.waitForTimeout(500);
  const bufZh=await grab('zh');
  const eEn=ctx.fflate.unzipSync(bufEn), eZh=ctx.fflate.unzipSync(bufZh);
  const dec=new TextDecoder('utf-8');
  const sEn=dec.decode(eEn['xl/worksheets/sheet2.xml']);
  const sZh=dec.decode(eZh['xl/worksheets/sheet2.xml']);
  // cell values: compare D6 + B6 presence of bilingual text
  if(sEn.includes('Yes 是')&&sZh.includes('Yes 是')) ok('UI export EN/ZH both bilingual D'); else no('UI export EN/ZH both bilingual D');
  if(sEn===sZh) ok('UI export EN vs zh identical Checklist cell values'); else no('UI export EN vs zh identical Checklist cell values');
  const sumEn=dec.decode(eEn['xl/worksheets/sheet1.xml']);
  const sumZh=dec.decode(eZh['xl/worksheets/sheet1.xml']);
  if(sumEn===sumZh) ok('UI export EN vs zh identical Summary cell values'); else no('UI export EN vs zh identical Summary cell values');
  await p.close();
  await browser.close();
  console.log('\nMolder Excel R15: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
