#!/usr/bin/env node
/**
 * NPI SnapWalk — Quick Photo regression suite
 *
 * Usage (from project root): node tests/quick-photo-smoke.js
 *
 * Covers the bottom Quick Photo action only. Playwright can validate the
 * input configuration and the save pipeline; it cannot validate the real
 * OS camera experience on Android or iPadOS.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '..', 'public');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TEST_IMAGE = path.join(__dirname, 'screenshots', 'smoke', 'S1-load-mobile-light.png');
const SHOTS = path.join(__dirname, 'screenshots', 'quick-photo');

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json'
};

let pass = 0;
let fail = 0;
const failures = [];

function ok(label) {
    pass++;
    console.log('  PASS ' + label);
}

function no(label, detail) {
    fail++;
    const msg = detail ? label + ' — ' + detail : label;
    failures.push(msg);
    console.error('  FAIL ' + msg);
}

function section(title) {
    console.log('\n── ' + title + ' ──');
}

function startServer() {
    return new Promise(function(resolve) {
        const srv = http.createServer(function(req, res) {
            let p = req.url.split('?')[0];
            if (p === '/' || p === '') p = '/index.html';
            const full = path.join(ROOT, p.replace(/\//g, path.sep));
            try {
                const data = fs.readFileSync(full);
                res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
                res.end(data);
            } catch (e) {
                res.writeHead(404);
                res.end('not found');
            }
        });
        srv.listen(0, '127.0.0.1', function() {
            resolve(srv);
        });
    });
}

async function waitApp(page) {
    await page.waitForFunction(function() {
        return !document.body.classList.contains('preload');
    }, { timeout: 15000 });
    await page.waitForSelector('#observationContainer tr.obs-row-main', { state: 'attached', timeout: 10000 });
    await page.waitForTimeout(400);
}

async function newPage(browser, baseUrl, options) {
    const ctx = await browser.newContext(options || {});
    const page = await ctx.newPage();
    page.on('pageerror', function(err) {
        no('page error', err.message);
    });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await waitApp(page);
    return { ctx: ctx, page: page };
}

async function overlayHidden(page) {
    return page.evaluate(function() {
        const el = document.getElementById('photoSourceOverlay');
        return !!el && el.classList.contains('hidden');
    });
}

async function barLabel(page) {
    return page.evaluate(function() {
        const el = document.querySelector('.bar-photo .bar-label');
        return el ? el.textContent.trim() : null;
    });
}

async function thumbCount(page) {
    return page.evaluate(function() {
        return document.querySelectorAll('.obs-photo-thumb').length;
    });
}

async function tempInputCount(page) {
    return page.evaluate(function() {
        return document.querySelectorAll('input.photo-temp-input').length;
    });
}

async function obsRowCount(page) {
    return page.evaluate(function() {
        return document.querySelectorAll('#observationContainer tr.obs-row-main').length;
    });
}

async function idbPhotoCount(page) {
    return page.evaluate(function() {
        return new Promise(function(resolve) {
            const req = indexedDB.open('npisnapwalk', 1);
            req.onsuccess = function(ev) {
                const db = ev.target.result;
                try {
                    const tx = db.transaction('eb-photos', 'readonly');
                    const countReq = tx.objectStore('eb-photos').count();
                    countReq.onsuccess = function() { resolve(countReq.result); };
                    countReq.onerror = function() { resolve(-1); };
                } catch (e) {
                    resolve(-1);
                }
            };
            req.onerror = function() { resolve(-1); };
        });
    });
}

async function openQuickPhoto(page) {
    await blurActiveElement(page);
    const chooserPromise = page.waitForEvent('filechooser', { timeout: 8000 });
    await page.click('.bar-photo');
    return chooserPromise;
}

async function blurActiveElement(page) {
    await page.evaluate(function() {
        const el = document.activeElement;
        if (el && typeof el.blur === 'function') el.blur();
    });
    await page.waitForTimeout(250);
}

async function cancelTempInput(page) {
    await page.evaluate(function() {
        const input = document.querySelector('input.photo-temp-input');
        if (input) input.dispatchEvent(new Event('cancel'));
    });
    await page.waitForTimeout(200);
}

async function waitForThumb(page) {
    await page.waitForFunction(function() {
        return document.querySelectorAll('.obs-photo-thumb').length > 0;
    }, { timeout: 25000 });
}

async function fillFirstObservation(page) {
    const row = page.locator('#observationContainer tr.obs-row-main').first();
    await row.locator('select.obs-category').selectOption({ index: 1 });
    await row.locator('input.obs-process-id').fill('OP-15');
    await page.locator('#observationContainer tr.obs-desc-row textarea.obs-description').first().fill('Quick Photo test observation');
}

async function fillRequiredHeader(page) {
    await page.fill('#projectName', 'Quick Photo Test');
    await page.fill('#buildIdentity', 'EB1');
    await page.fill('#buildDate', '2026-11-15');
    await page.fill('#planQuantity', '50');
}

(async function main() {
    fs.mkdirSync(SHOTS, { recursive: true });

    if (!fs.existsSync(TEST_IMAGE)) {
        console.error('Test image missing:', TEST_IMAGE);
        process.exit(1);
    }

    const server = await startServer();
    const baseUrl = 'http://127.0.0.1:' + server.address().port + '/';
    const launchOptions = { headless: true };
    if (fs.existsSync(CHROME)) launchOptions.executablePath = CHROME;
    const browser = await chromium.launch(launchOptions);

    console.log('  Server: ' + baseUrl);
    console.log('  Browser: ' + browser.version());

    try {
        /* T1. Desktop Quick Photo */
        section('T1 — Desktop Quick Photo: direct file picker');
        {
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;

            (await barLabel(page)) === 'Quick Photo' ? ok('bottom label is Quick Photo') : no('bottom label', await barLabel(page));
            (await overlayHidden(page)) ? ok('source overlay hidden before tap') : no('source overlay visible before tap');

            const beforeRows = await obsRowCount(page);
            const chooser = await openQuickPhoto(page);
            const info = await chooser.element().evaluate(function(el) {
                return {
                    type: el.type,
                    accept: el.getAttribute('accept'),
                    capture: el.getAttribute('capture')
                };
            });

            info.type === 'file' ? ok('file chooser opened with a file input') : no('input type', info.type);
            info.accept === 'image/*' ? ok('input accept is image/*') : no('input accept', info.accept);
            info.capture === null ? ok('desktop input has no capture attribute') : no('desktop capture attribute', info.capture);
            (await overlayHidden(page)) ? ok('source overlay stays hidden after tap') : no('source overlay visible after tap');

            await chooser.setFiles(TEST_IMAGE);
            await waitForThumb(page);
            (await thumbCount(page)) === 1 ? ok('selected photo is displayed') : no('thumbnail count', await thumbCount(page));
            (await idbPhotoCount(page)) === 1 ? ok('selected photo saved to IndexedDB') : no('IDB photo count', await idbPhotoCount(page));
            (await tempInputCount(page)) === 0 ? ok('temporary input cleaned up') : no('temporary input remains', await tempInputCount(page));
            (await obsRowCount(page)) === beforeRows ? ok('empty observation row reused (no duplicate)') : no('observation row count', await obsRowCount(page));
            await page.screenshot({ path: path.join(SHOTS, 'T1-desktop-captured.png') });

            await app.ctx.close();
        }

        /* T2. Mobile Quick Photo */
        section('T2 — Mobile Quick Photo: rear-camera input');
        {
            const app = await newPage(browser, baseUrl, devices['Galaxy S24']);
            const page = app.page;

            (await page.evaluate(function() {
                return matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches;
            })) ? ok('mobile context reports coarse pointer / no hover') : no('mobile pointer media');

            (await overlayHidden(page)) ? ok('source overlay hidden before tap') : no('source overlay visible before tap');
            const chooser = await openQuickPhoto(page);
            const info = await chooser.element().evaluate(function(el) {
                return {
                    type: el.type,
                    accept: el.getAttribute('accept'),
                    capture: el.getAttribute('capture')
                };
            });

            info.type === 'file' ? ok('file chooser opened with a file input') : no('input type', info.type);
            info.accept === 'image/*' ? ok('input accept is image/*') : no('input accept', info.accept);
            info.capture === 'environment' ? ok('mobile input uses capture="environment"') : no('mobile capture attribute', info.capture);
            (await overlayHidden(page)) ? ok('source overlay stays hidden after tap') : no('source overlay visible after tap');

            await chooser.setFiles(TEST_IMAGE);
            await waitForThumb(page);
            (await thumbCount(page)) === 1 ? ok('captured photo is displayed') : no('thumbnail count', await thumbCount(page));
            (await idbPhotoCount(page)) === 1 ? ok('captured photo follows the save pipeline') : no('IDB photo count', await idbPhotoCount(page));
            await page.screenshot({ path: path.join(SHOTS, 'T2-mobile-captured.png') });

            await app.ctx.close();
        }

        /* T3. Observation Photo unchanged */
        section('T3 — Observation Photo: source selector preserved');
        {
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;

            await page.click('.obs-photo-add');
            (await overlayHidden(page)) ? no('observation overlay did not open') : ok('observation overlay opens');

            const cameraPromise = page.waitForEvent('filechooser', { timeout: 8000 });
            await page.locator('.photo-source-action').nth(0).click();
            const cameraChooser = await cameraPromise;
            const cameraCapture = await cameraChooser.element().evaluate(function(el) {
                return el.getAttribute('capture');
            });
            cameraCapture === 'environment' ? ok('Observation Take Photo uses capture="environment"') : no('Observation Take Photo capture', cameraCapture);
            await cancelTempInput(page);

            await page.click('.obs-photo-add');
            (await overlayHidden(page)) ? no('observation overlay did not reopen') : ok('observation overlay reopens');

            const galleryPromise = page.waitForEvent('filechooser', { timeout: 8000 });
            await page.locator('.photo-source-action').nth(1).click();
            const galleryChooser = await galleryPromise;
            const galleryCapture = await galleryChooser.element().evaluate(function(el) {
                return el.getAttribute('capture');
            });
            galleryCapture === null ? ok('Observation Choose Existing Photo has no capture') : no('Observation gallery capture', galleryCapture);
            await cancelTempInput(page);
            (await overlayHidden(page)) ? ok('observation overlay hidden after cancel') : no('observation overlay visible after cancel');

            await app.ctx.close();
        }

        /* T4. Rapid repeated taps */
        section('T4 — Rapid repeated Quick Photo taps');
        {
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;

            await page.evaluate(function() {
                window.__quickClicks = 0;
                window.__origInputClick = HTMLInputElement.prototype.click;
                HTMLInputElement.prototype.click = function() {
                    if (this.classList && this.classList.contains('photo-temp-input')) {
                        window.__quickClicks++;
                        return;
                    }
                    return window.__origInputClick.call(this);
                };
            });

            const beforeRows = await obsRowCount(page);
            await page.evaluate(function() {
                barPhoto();
                barPhoto();
                barPhoto();
            });
            await page.waitForTimeout(150);

            (await page.evaluate(function() { return window.__quickClicks; })) === 1
                ? ok('only one picker launch from three rapid taps')
                : no('picker launch count', await page.evaluate(function() { return window.__quickClicks; }));
            (await tempInputCount(page)) === 1 ? ok('only one temporary Quick Photo input exists') : no('temporary input count', await tempInputCount(page));
            (await obsRowCount(page)) === beforeRows ? ok('no duplicate observation created') : no('observation row count', await obsRowCount(page));

            /* A change with no file is the same cleanup path used by cancel;
               it must release the launch lock. */
            await page.evaluate(function() {
                const input = document.querySelector('input.photo-temp-input');
                if (input) input.dispatchEvent(new Event('change'));
            });
            await page.waitForTimeout(250);
            await page.evaluate(function() { barPhoto(); });
            await page.waitForTimeout(150);
            (await page.evaluate(function() { return window.__quickClicks; })) === 2
                ? ok('launch lock released after an empty change')
                : no('launch lock not released', await page.evaluate(function() { return window.__quickClicks; }));

            /* Secondary release path for browsers without a cancel event. */
            await page.evaluate(function() { window.dispatchEvent(new Event('focus')); });
            await page.waitForTimeout(100);
            await page.evaluate(function() { barPhoto(); });
            await page.waitForTimeout(150);
            (await page.evaluate(function() { return window.__quickClicks; })) === 3
                ? ok('launch lock released on window focus fallback')
                : no('focus fallback did not release lock', await page.evaluate(function() { return window.__quickClicks; }));

            await page.evaluate(function() { document.dispatchEvent(new Event('visibilitychange')); });
            await page.waitForTimeout(100);
            await page.evaluate(function() { barPhoto(); });
            await page.waitForTimeout(150);
            (await page.evaluate(function() { return window.__quickClicks; })) === 4
                ? ok('launch lock released on visibility fallback')
                : no('visibility fallback did not release lock', await page.evaluate(function() { return window.__quickClicks; }));

            /* An exception during input.click() must not leave a permanent lock. */
            await cancelTempInput(page);
            await page.evaluate(function() {
                window.__throwNextInputClick = true;
                HTMLInputElement.prototype.click = function() {
                    if (this.classList && this.classList.contains('photo-temp-input')) {
                        if (window.__throwNextInputClick) {
                            window.__throwNextInputClick = false;
                            throw new Error('forced click failure');
                        }
                        window.__quickClicks++;
                        return;
                    }
                    return window.__origInputClick.call(this);
                };
            });
            await page.evaluate(function() { barPhoto(); });
            await page.waitForTimeout(200);
            (await tempInputCount(page)) === 0
                ? ok('temporary input removed after launch exception')
                : no('temporary input remains after launch exception', await tempInputCount(page));
            (await obsRowCount(page)) === beforeRows
                ? ok('pending observation cleaned after launch exception')
                : no('row count after launch exception', await obsRowCount(page));
            await page.evaluate(function() { barPhoto(); });
            await page.waitForTimeout(150);
            (await page.evaluate(function() { return window.__quickClicks; })) === 5
                ? ok('launch lock released after click exception')
                : no('lock stuck after click exception', await page.evaluate(function() { return window.__quickClicks; }));

            await app.ctx.close();
        }

        /* T5. Cancellation */
        section('T5 — Cancellation cleanup');
        {
            /* T5a: a newly created empty row is removed. */
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;
            await fillFirstObservation(page);
            const beforeRows = await obsRowCount(page);

            await openQuickPhoto(page);
            (await obsRowCount(page)) === beforeRows + 1
                ? ok('new empty observation created for the new photo')
                : no('new row count', await obsRowCount(page));
            await cancelTempInput(page);
            (await tempInputCount(page)) === 0 ? ok('temporary input removed on cancel') : no('temporary input remains after cancel', await tempInputCount(page));
            (await obsRowCount(page)) === beforeRows ? ok('newly created empty observation removed on cancel') : no('row not removed after cancel', await obsRowCount(page));
            (await overlayHidden(page)) ? ok('source overlay remains hidden') : no('source overlay visible');

            /* Lock release: a second Quick Photo launch must be possible. */
            const secondChooser = await openQuickPhoto(page);
            ok('launch lock released after cancel');
            await cancelTempInput(page);
            await secondChooser.setFiles([]).catch(function() {});
            (await obsRowCount(page)) === beforeRows ? ok('second cancel leaves row count stable') : no('row count after second cancel', await obsRowCount(page));

            await app.ctx.close();
        }
        {
            /* T5b: an existing reusable empty observation is not deleted. */
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;
            (await obsRowCount(page)) === 1 ? ok('blank observation exists before tap') : no('initial row count', await obsRowCount(page));

            await openQuickPhoto(page);
            (await obsRowCount(page)) === 1 ? ok('blank observation reused (no new row)') : no('row count after tap', await obsRowCount(page));
            await cancelTempInput(page);
            (await obsRowCount(page)) === 1 ? ok('reused empty observation survives cancel') : no('reused row was deleted', await obsRowCount(page));

            await app.ctx.close();
        }

        /* T6. Failure recovery */
        section('T6 — Failure recovery and launch-lock release');
        {
            /* T6a: compression failure. */
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;
            const dialogs = [];
            page.on('dialog', async function(d) {
                dialogs.push(d.message());
                await d.dismiss();
            });

            await page.evaluate(function() {
                window.__origCompressImage = compressImage;
                compressImage = function() {
                    return Promise.reject(new Error('forced compression failure'));
                };
            });

            let chooser = await openQuickPhoto(page);
            await chooser.setFiles(TEST_IMAGE);
            await page.waitForTimeout(1200);
            dialogs.some(function(m) { return /Failed to process photo/.test(m); })
                ? ok('compression failure surfaced through the existing error path')
                : no('compression failure alert missing', dialogs.join(' | '));
            (await tempInputCount(page)) === 0 ? ok('temporary input removed after compression failure') : no('temporary input remains', await tempInputCount(page));
            (await thumbCount(page)) === 0 ? ok('no broken thumbnail after compression failure') : no('unexpected thumbnail', await thumbCount(page));

            await page.evaluate(function() { compressImage = window.__origCompressImage; });
            chooser = await openQuickPhoto(page);
            await chooser.setFiles(TEST_IMAGE);
            await waitForThumb(page);
            (await thumbCount(page)) === 1 ? ok('Quick Photo succeeds after compression recovery') : no('retry thumbnail count', await thumbCount(page));
            (await idbPhotoCount(page)) === 1 ? ok('retry persists to IndexedDB') : no('retry IDB count', await idbPhotoCount(page));

            await app.ctx.close();
        }
        {
            /* T6b: storage failure. */
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;

            await page.evaluate(function() {
                window.__origSaveEbPhoto = saveEbPhoto;
                saveEbPhoto = function() {
                    return Promise.reject(new Error('forced storage failure'));
                };
            });

            const chooser = await openQuickPhoto(page);
            await chooser.setFiles(TEST_IMAGE);
            await waitForThumb(page);
            const warning = await page.evaluate(function() {
                const box = document.getElementById('appWarnings');
                return box ? box.textContent : '';
            });
            /could not be saved/i.test(warning)
                ? ok('storage failure surfaced through the existing warning')
                : no('storage warning missing', warning);
            (await idbPhotoCount(page)) === 0 ? ok('failed storage write left no IDB record') : no('IDB count after failed write', await idbPhotoCount(page));

            await page.click('.obs-remove-btn');
            await page.waitForFunction(function() {
                return document.querySelectorAll('.obs-photo-thumb').length === 0;
            }, { timeout: 8000 });
            await page.evaluate(function() { saveEbPhoto = window.__origSaveEbPhoto; });

            const retryChooser = await openQuickPhoto(page);
            await retryChooser.setFiles(TEST_IMAGE);
            await waitForThumb(page);
            (await thumbCount(page)) === 1 ? ok('Quick Photo succeeds after storage recovery') : no('retry thumbnail count', await thumbCount(page));
            (await idbPhotoCount(page)) === 1 ? ok('recovered capture persists to IndexedDB') : no('recovered IDB count', await idbPhotoCount(page));

            await app.ctx.close();
        }

        /* T7. Persistence, export and deletion */
        section('T7 — Persistence, Excel export and deletion');
        {
            const app = await newPage(browser, baseUrl, { viewport: { width: 1280, height: 800 } });
            const page = app.page;

            const chooser = await openQuickPhoto(page);
            await chooser.setFiles(TEST_IMAGE);
            await waitForThumb(page);
            await fillRequiredHeader(page);
            await fillFirstObservation(page);
            await page.evaluate(function() { saveDraftImmediate(); });
            await page.waitForTimeout(500);

            await page.reload({ waitUntil: 'domcontentloaded' });
            await waitApp(page);
            (await thumbCount(page)) === 1 ? ok('photo survives reload') : no('photo missing after reload', await thumbCount(page));
            (await idbPhotoCount(page)) === 1 ? ok('IndexedDB record survives reload') : no('IDB count after reload', await idbPhotoCount(page));
            const restoredSrc = await page.evaluate(function() {
                const img = document.querySelector('.obs-photo-thumb');
                return img ? img.getAttribute('src') : null;
            });
            restoredSrc && restoredSrc.indexOf('blob:') === 0
                ? ok('restored thumbnail uses a Blob URL')
                : no('restored thumbnail src', restoredSrc);
            (await barLabel(page)) === 'Quick Photo' ? ok('label remains Quick Photo after restore') : no('label after restore', await barLabel(page));

            await page.waitForFunction(function() { return !!window.ExcelJS; }, { timeout: 25000 });
            await page.evaluate(function() {
                window.__exportBlob = null;
                window.saveAs = function(blob) { window.__exportBlob = blob; };
            });

            const exportDialogs = [];
            page.on('dialog', async function(d) {
                exportDialogs.push(d.message());
                await d.dismiss();
            });
            await page.evaluate(function() { return exportToExcel(); });
            await page.waitForFunction(function() { return !!window.__exportBlob; }, { timeout: 25000 });

            exportDialogs.length === 0
                ? ok('Excel export completed without validation or generation alerts')
                : no('export alert', exportDialogs.join(' | '));

            const exportInfo = await page.evaluate(async function() {
                const blob = window.__exportBlob;
                if (!blob) return { hasMedia: false, size: 0 };
                const bytes = new Uint8Array(await blob.arrayBuffer());
                let text = '';
                try { text = new TextDecoder('latin1').decode(bytes); } catch (e) {}
                return {
                    hasMedia: text.indexOf('xl/media/') !== -1,
                    hasJpeg: text.indexOf('image1.jpeg') !== -1,
                    size: blob.size
                };
            });
            exportInfo.hasMedia ? ok('Excel workbook contains an embedded media entry') : no('Excel media entry missing', 'size=' + exportInfo.size);
            exportInfo.hasJpeg ? ok('Excel workbook contains the JPEG image') : no('Excel JPEG entry missing', 'size=' + exportInfo.size);

            await page.click('.obs-remove-btn');
            await page.waitForFunction(function() {
                return document.querySelectorAll('.obs-photo-thumb').length === 0;
            }, { timeout: 8000 });
            (await idbPhotoCount(page)) === 0 ? ok('deletion removes the IndexedDB record') : no('IDB count after deletion', await idbPhotoCount(page));

            await page.reload({ waitUntil: 'domcontentloaded' });
            await waitApp(page);
            (await thumbCount(page)) === 0 ? ok('deleted photo does not return after reload') : no('deleted photo restored', await thumbCount(page));

            await app.ctx.close();
        }

        /* T8. UI and layout */
        section('T8 — Bottom-bar UI and layout');
        {
            const sizes = [
                { width: 320, height: 700 },
                { width: 360, height: 740 },
                { width: 390, height: 844 },
                { width: 768, height: 1024 },
                { width: 1280, height: 800 }
            ];
            for (const size of sizes) {
                const app = await newPage(browser, baseUrl, { viewport: size });
                const page = app.page;
                await blurActiveElement(page);
                const info = await page.evaluate(function() {
                    const bar = document.querySelector('.bottom-bar-card');
                    const add = document.querySelector('.bar-add');
                    const photo = document.querySelector('.bar-photo');
                    const exp = document.querySelector('.bar-export');
                    const label = photo ? photo.querySelector('.bar-label') : null;
                    const cs = function(el) { return el ? getComputedStyle(el) : null; };
                    const rect = photo ? photo.getBoundingClientRect() : { width: 0, height: 0 };
                    return {
                        label: label ? label.textContent.trim() : null,
                        children: bar ? bar.children.length : 0,
                        photoDisplay: cs(photo) ? cs(photo).display : null,
                        photoW: rect.width,
                        photoH: rect.height,
                        labelOverflow: label ? label.scrollWidth > label.clientWidth + 1 : true,
                        colors: [cs(add) ? cs(add).backgroundColor : null,
                                 cs(photo) ? cs(photo).backgroundColor : null,
                                 cs(exp) ? cs(exp).backgroundColor : null]
                    };
                });
                const tag = size.width + '×' + size.height;
                info.label === 'Quick Photo' ? ok(tag + ': label is Quick Photo') : no(tag + ': label', info.label);
                info.children === 3 ? ok(tag + ': three bottom actions') : no(tag + ': action count', info.children);
                (info.photoDisplay !== 'none' && info.photoW > 0 && info.photoH > 0)
                    ? ok(tag + ': Quick Photo visible')
                    : no(tag + ': Quick Photo not visible', JSON.stringify(info));
                !info.labelOverflow ? ok(tag + ': label fits') : no(tag + ': label overflow');
                const distinct = info.colors.every(function(c) { return !!c && c !== 'rgba(0, 0, 0, 0)'; }) &&
                    new Set(info.colors).size === 3;
                distinct ? ok(tag + ': green / yellow / blue actions remain distinct') : no(tag + ': action colors', info.colors.join(', '));
                if (size.width === 320 || size.width === 390) {
                    await page.screenshot({ path: path.join(SHOTS, 'T8-bar-' + size.width + '.png'), clip: { x: 0, y: size.height - 104, width: size.width, height: 104 } });
                }
                await app.ctx.close();
            }

            const app = await newPage(browser, baseUrl, { viewport: { width: 390, height: 844 } });
            const page = app.page;
            await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#capacityMenuItem');
            await page.waitForTimeout(500);
            (await page.evaluate(function() {
                return getComputedStyle(document.querySelector('.bar-photo')).display;
            })) === 'none'
                ? ok('Quick Photo hidden in Run@Rate')
                : no('Quick Photo visible in Run@Rate');
            await page.click('#appMenuBtn'); await page.waitForSelector('#appMenuOverlay:not(.hidden)'); await page.click('#ebMenuItem');
            await page.waitForTimeout(500);
            (await page.evaluate(function() {
                return getComputedStyle(document.querySelector('.bar-photo')).display;
            })) !== 'none'
                ? ok('Quick Photo visible in EB Report')
                : no('Quick Photo missing in EB Report');
            await app.ctx.close();
        }
    } finally {
        await browser.close();
        await new Promise(function(resolve) { server.close(resolve); });
    }

    console.log('\n──────────────────────────────');
    console.log('Quick Photo: ' + pass + ' PASS, ' + fail + ' FAIL');
    if (failures.length) {
        console.log('\nFailures:');
        failures.forEach(function(f) { console.log('  - ' + f); });
    }
    process.exit(fail > 0 ? 1 : 0);
})().catch(function(err) {
    console.error(err);
    process.exit(1);
});
