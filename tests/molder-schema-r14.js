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
const ORDER=['sheetPr','dimension','sheetViews','sheetFormatPr','cols','sheetData','sheetCalcPr','sheetProtection','protectedRanges','scenarios','autoFilter','sortState','dataConsolidate','customSheetViews','mergeCells','phoneticPr','conditionalFormatting','dataValidations','hyperlinks','printOptions','pageMargins','pageSetup','headerFooter','rowBreaks','colBreaks','customProperties','cellWatches','ignoredErrors','smartTags','drawing','legacyDrawing','legacyDrawingHF','picture','oleObjects','controls','webPublishItems','tableParts','extLst'];
function checkSheet(xml, name){
  if(!xml) return;
  const childRe=new RegExp('<(sheetPr|dimension|sheetViews|sheetFormatPr|cols|sheetData|sheetCalcPr|sheetProtection|protectedRanges|scenarios|autoFilter|sortState|dataConsolidate|customSheetViews|mergeCells|phoneticPr|conditionalFormatting|dataValidations|hyperlinks|printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)(?:\\s|>|\\/)','g');
  let prev=-1, m;
  while((m=childRe.exec(xml))){
    const idx=ORDER.indexOf(m[1]);
    if(idx < prev) return false;
    prev=idx;
  }
  return true;
}
function exportBuf(answers, photos){
  return ctx.buildMolderWorkbook({answers, targets:{}, targetOverall:0.8, header:{molder:'M',site:'S',program:'P',auditType:'periodic',auditors:'A',auditDate:'2026-12-17'}}, D, null, {photos:photos||[]});
}
function mixed(){ const a={}; D.items.forEach((it,i)=>{ a[it.id]={response:['yes','partially','no','na'][i%4]}; }); return a; }
const jpeg=Buffer.from([0xFF,0xD8,0xFF,0xE0,0x00,0x10,0x4A,0x46,0x49,0x46,0x00,0x01,0x01,0x00,0x00,0x01,0x00,0x01,0x00,0x00,0xFF,0xC0,0x00,0x0B,0x08,0x00,0x01,0x00,0x01,0x01,0x01,0x11,0x00,0xFF,0xC4,0x00,0x1F,0x00,0x00,0x01,0x05,0x01,0x01,0x01,0x01,0x01,0x01,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0A,0x0B,0xFF,0xDA,0x00,0x08,0x01,0x01,0x00,0x00,0x3F,0x00,0xFB,0xD2,0x8A,0x28,0x03,0xFF,0xD9]);
const photosOne=[{itemId:'A1', photoId:'A1-p1', name:'a.jpeg', blob:new Uint8Array(jpeg)}];
for(const [label, buf] of [['no-photos', exportBuf(mixed())], ['photos', exportBuf({A1:{response:'yes'}}, photosOne)]]){
  const entries=ctx.fflate.unzipSync(buf);
  const dec=new TextDecoder('utf-8');
  if(!entries['xl/worksheets/sheet4.xml']) ok(label+' no Photos sheet member'); else no(label+' no Photos sheet member');
  const wbxml=dec.decode(entries['xl/workbook.xml']);
  if(!wbxml.includes('Photos')) ok(label+' no Photos in workbook.xml'); else no(label+' no Photos in workbook.xml');
  for(const name of ['xl/worksheets/sheet1.xml','xl/worksheets/sheet2.xml','xl/worksheets/sheet3.xml']){
    const xml=entries[name] ? dec.decode(entries[name]) : null;
    if(!xml) { no(label+' missing '+name); continue; }
    if(checkSheet(xml, name)) ok(label+' '+name+' order ok'); else no(label+' '+name+' order bad');
  }
  const ct=dec.decode(entries['[Content_Types].xml']);
  if(!ct.includes('sheet4.xml')) ok(label+' Content_Types has no sheet4'); else no(label+' Content_Types has no sheet4');
  const defaults=(ct.match(/Default Extension="jpeg"/g)||[]).length;
  if(defaults<=1) ok(label+' Content_Types jpeg default once ('+defaults+')'); else no(label+' Content_Types jpeg default once', String(defaults));
  // drawing element in schema order (sheet2 photos case)
  const s2=dec.decode(entries['xl/worksheets/sheet2.xml']);
  if(label==='photos'){
    const di=s2.indexOf('<drawing');
    const pmi=s2.indexOf('</pageMargins>');
    const pso=s2.indexOf('</pageSetup>');
    if(di>pmi && di>pso) ok('drawing after pageMargins/pageSetup'); else no('drawing after pageMargins/pageSetup', di+' '+pmi+' '+pso);
    if(s2.indexOf('<drawing')!==-1 && s2.indexOf('<drawing') < s2.indexOf('tableParts') || s2.indexOf('tableParts')===-1) ok('drawing before tableParts/extLst (or absent)');
    if(/<autoFilter ref="A4:J54"/.test(s2)) ok('autoFilter A4:J54'); else no('autoFilter A4:J54');
    if(/orientation="landscape"/.test(s2) && /fitToWidth="1"/.test(s2)) ok('print landscape fitToWidth 1'); else no('print landscape fitToWidth 1');
    if(/Print_Area/.test(wbxml) && wbxml.includes("localSheetId=\"1\"")) ok('Checklist print area defined'); else no('Checklist print area defined');
    // K hidden, I date style, fills removed
    if(/<col min="11" max="11"[^>]*hidden="1"/.test(s2)) ok('column K hidden'); else no('column K hidden');
    if(/<c r="I6"[^>]*s="39"/.test(s2)) ok('column I uses G/H+date style (s=39)'); else no('column I uses G/H+date style');
    if(/<c r="H1"[^>]*s="36"/.test(s2) && /<c r="I1"[^>]*s="37"/.test(s2) && /<c r="K1"[^>]*s="38"/.test(s2)) ok('H1:I2/K1:K2 no-fill styles'); else no('H1:I2/K1:K2 no-fill styles');
    const st=dec.decode(entries['xl/styles.xml']);
    if(/<cellXfs count="41">/.test(st) && st.includes('numFmtId="165" fontId="6" fillId="2"')) ok('styles has I date style with fill + 165'); else no('styles has I date style');
    if(/<c r="G4"[^>]*t="inlineStr"><is><t[^>]*>Action 措施<\/t>/.test(s2)) ok('G4 bilingual header'); else no('G4 bilingual header');
    if(/<c r="J4"[^>]*t="inlineStr"><is><t[^>]*>Photos 照片<\/t>/.test(s2)) ok('J4 bilingual header'); else no('J4 bilingual header');
    if(/<c r="L4"[^>]*s="4"[^>]*t="inlineStr"><is><t[^>]*>Photo 1 照片 1<\/t>/.test(s2)) ok('L4 photo header same style'); else no('L4 photo header same style');
  }
  // Relationship targets exist
  const rels=Object.keys(entries).filter(k=>k.endsWith('.rels'));
  let missing=0;
  for(const rname of rels){
    const txt=dec.decode(entries[rname]);
    const targets=[...txt.matchAll(/Target="([^"]+)"/g)].map(m=>m[1]);
    for(const t of targets){
      if(/^https?:/.test(t)) continue;
      if(t.startsWith('/')){ if(!entries[t.slice(1)]) missing++; }
      else{
        const baseName=t.split('/').pop();
        const found=Object.keys(entries).some(k=>k.endsWith('/'+baseName)||k===baseName);
        if(!found) missing++;
      }
    }
  }
  if(missing===0) ok(label+' rel targets exist'); else no(label+' rel targets exist', String(missing));
}
console.log('\nMolder schema R14: '+pass+' PASS, '+fail+' FAIL');
process.exit(fail>0?1:0);
