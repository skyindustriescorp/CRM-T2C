// Uso: node pdf.cjs. Gera o PDF na raiz do repositório.
const path = require('path');
const { chromium } = require('playwright');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage();
await p.goto('file://' + path.join(__dirname, 'manual.html')); await p.waitForTimeout(800);
await p.pdf({ path:path.resolve(__dirname, '../../Manual-Sistema-CRM-T2C.pdf'), format:'A4', printBackground:true, preferCSSPageSize:true, displayHeaderFooter:true,
 headerTemplate:'<span></span>', footerTemplate:'<div style="width:100%;font-size:8px;color:#8293a3;padding:0 17mm;display:flex;justify-content:space-between;font-family:sans-serif"><span>Manual do Sistema CRM T2C</span><span class="pageNumber"></span></div>' });
await b.close(); })();
