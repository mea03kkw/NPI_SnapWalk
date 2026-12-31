#!/usr/bin/env node
'use strict';
const { execSync }=require('child_process');
try{
  execSync('powershell -ExecutionPolicy Bypass -File "C:\\Work\\snapwalk-port\\n-work\\tests\\molder-gate-r14.ps1"', { stdio:'inherit' });
  console.log('\nMolder gate R14: PASS');
  process.exit(0);
}catch(e){
  console.log('\nMolder gate R14: FAIL');
  process.exit(1);
}
