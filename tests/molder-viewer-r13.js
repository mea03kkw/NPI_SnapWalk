#!/usr/bin/env node
'use strict';
const path=require('path');
const { chromium }=require('playwright');
const FILE='file:///'+path.resolve(__dirname,'..','public','index.html').replace(/\\/g,'/');
const CHROME_EXE='C:/Program Files/Google/Chrome/Application/chrome.exe';
let pass=0,fail=0;
function ok(l){pass++;console.log('  PASS',l);}
function no(l,d){fail++;console.error('  FAIL',l,d||'');}
(async()=>{
  const browser=await chromium.launch({ executablePath: CHROME_EXE, headless: true });
  const p=await browser.newPage({ viewport:{width:360,height:740} });
  p.on('dialog', async d=>{await d.accept();});
  let windows=0;
  // Playwright doesn't easily intercept window.open, track via evaluate flag
  await p.goto(FILE,{waitUntil:'load'});
  await p.waitForTimeout(800);
  await p.evaluate(()=>{ window.__opened=0; const old=window.open.bind(window); window.open=(u,t)=>{ window.__opened++; return null; }; });
  await p.click('#appMenuBtn'); await p.waitForSelector('#appMenuOverlay:not(.hidden)'); await p.click('#molderMenuItem');
  await p.click('#mldNewBtn'); await p.waitForSelector('#mldAuditPanel:not(.hidden)'); await p.waitForTimeout(400);
  const files=[{ name:'v.png', mimeType:'image/png', buffer: Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAYACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3EKKKKACiiigAooooA//Z','base64') }];
  await p.locator('#mld-photo-input-A1').setInputFiles(files);
  await p.waitForTimeout(1500);
  const hrefBefore=await p.evaluate(()=> location.href);
  await p.locator('#mld-photos-A1 .mld-thumb').first().click();
  await p.waitForTimeout(500);
  const viewer=await p.evaluate(()=> !!document.getElementById('mldViewer'));
  if(viewer) ok('viewer overlay open'); else no('viewer overlay open');
  const hrefAfter=await p.evaluate(()=> location.href);
  const opened=await p.evaluate(()=> window.__opened);
  if(hrefAfter===hrefBefore && opened===0) ok('tap never navigates/opens'); else no('tap never navigates/opens', hrefAfter+' opened '+opened);
  // Escape closes, focus returns to thumb
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  const closed=await p.evaluate(()=> !document.getElementById('mldViewer'));
  const focused=await p.evaluate(()=> document.activeElement && document.activeElement.className && document.activeElement.className.includes('mld-thumb'));
  if(closed && focused) ok('Escape closes and focus returns'); else no('Escape closes and focus returns', closed+' '+focused);
  // Close button also closes
  await p.locator('#mld-photos-A1 .mld-thumb').first().click();
  await p.waitForTimeout(400);
  await p.locator('.mld-viewer-close').click();
  await p.waitForTimeout(300);
  const closed2=await p.evaluate(()=> !document.getElementById('mldViewer'));
  if(closed2) ok('Close button closes'); else no('Close button closes');
  await p.close();
  await browser.close();
  console.log('\nMolder viewer R13: '+pass+' PASS, '+fail+' FAIL');
  process.exit(fail>0?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
