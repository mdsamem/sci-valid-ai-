// Auditoría de accesibilidad propia (sin dependencias): idioma, un h1, saltos de
// encabezado, landmark main, nombres accesibles de controles, SVG decorativos,
// ids duplicados, contraste WCAG AA (4.5:1 / 3:1 en texto grande) y tamaño
// mínimo de objetivos táctiles (24×24, WCAG 2.2) en móvil.
// La misma auditoría pasó sin hallazgos sobre la vista previa en la Fase 9.
import { expect, test, type Page } from "@playwright/test";

// Función evaluada en el navegador (idéntica a la usada sobre la vista previa).
const CHECK: string = "() => {\n  const out = [];\n  const add = (rule, el, extra='') => out.push({rule, el: (el.outerHTML||'').slice(0,140), extra});\n  const name = (el) => {\n    const t = (el.getAttribute('aria-label')||'').trim(); if (t) return t;\n    const lb = el.getAttribute('aria-labelledby'); if (lb) return lb.split(' ').map(i=>document.getElementById(i)?.textContent||'').join(' ').trim();\n    if (el.id) { const l = document.querySelector(`label[for=\"${el.id}\"]`); if (l && l.textContent.trim()) return l.textContent.trim(); }\n    const wrap = el.closest('label'); if (wrap && wrap.textContent.trim()) return wrap.textContent.trim();\n    return (el.textContent||'').trim() || (el.getAttribute('title')||'').trim() || (el.getAttribute('placeholder') && el.tagName==='INPUT' ? '' : '');\n  };\n  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none'; };\n  if (!document.documentElement.lang) add('html-lang', document.documentElement);\n  const h1 = [...document.querySelectorAll('h1')].filter(visible); if (h1.length !== 1) out.push({rule:'one-h1', el:'', extra:String(h1.length)});\n  let prev = 0; for (const h of [...document.querySelectorAll('h1,h2,h3,h4')].filter(visible)) { const l = +h.tagName[1]; if (prev && l > prev+1) add('heading-skip', h, `h${prev}->h${l}`); prev = l; }\n  if (!document.querySelector('main')) out.push({rule:'main-landmark', el:'', extra:''});\n  for (const el of document.querySelectorAll('input:not([type=hidden]),select,textarea')) { if (el.classList.contains('sr-only') && el.type==='file') { if (!el.closest('label')) add('input-name', el); continue; } if (!name(el)) add('input-name', el); }\n  for (const el of document.querySelectorAll('button,a[href],[role=button],[role=tab],[role=menuitem]')) { if (visible(el) && !name(el)) add('control-name', el); }\n  for (const s of document.querySelectorAll('svg')) { if (s.getAttribute('aria-hidden')==='true' || s.closest('[aria-hidden=true]') || s.closest('[role=meter]')) continue; if (!s.querySelector('title') && !s.getAttribute('aria-label')) add('svg-unlabelled', s); }\n  const ids = {}; for (const e of document.querySelectorAll('[id]')) ids[e.id] = (ids[e.id]||0)+1; for (const [k,v] of Object.entries(ids)) if (v>1) out.push({rule:'duplicate-id', el:k, extra:String(v)});\n  // contraste\n  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) { return null; } const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return {r:p[0],g:p[1],b:p[2],a:p[3]===undefined?1:p[3]}; };\n  const lum = ({r,g,b}) => { const f = (v)=>{v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b); };\n  const blend = (fg, bg) => ({r: fg.r*fg.a+bg.r*(1-fg.a), g: fg.g*fg.a+bg.g*(1-fg.a), b: fg.b*fg.a+bg.b*(1-fg.a), a:1});\n  const bgOf = (el) => { const layers=[]; for (let e=el; e; e=e.parentElement) { const s=getComputedStyle(e); if (s.backgroundImage && s.backgroundImage!=='none') return null; const c=parse(s.backgroundColor); if (c && c.a>0) { layers.push(c); if (c.a>=1) break; } } let bg={r:255,g:255,b:255,a:1}; for (const l of layers.reverse()) bg = blend(l,bg); return bg; };\n  const seen = new Set();\n  for (const el of document.querySelectorAll('body *')) {\n    if (!visible(el)) continue;\n    const direct = [...el.childNodes].some(n => n.nodeType===3 && n.textContent.trim().length>1);\n    if (!direct || el.closest('[aria-hidden=true]') || el.closest('.sr-only')) continue;\n    const s = getComputedStyle(el); let fg = parse(s.color); const bg = bgOf(el); if (!fg || !bg) continue;\n    if (s.opacity && +s.opacity < 1) continue;\n    fg = blend(fg, bg);\n    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);\n    const size = parseFloat(s.fontSize), bold = +s.fontWeight >= 700; const large = size >= 24 || (bold && size >= 18.66);\n    const need = large ? 3 : 4.5;\n    if (ratio < need && !el.closest('button:disabled,input:disabled')) { const key = s.color+'|'+JSON.stringify(bg)+'|'+el.className; if (!seen.has(key)) { seen.add(key); add('contrast', el, ratio.toFixed(2)+' < '+need); } }\n  }\n  // objetivos t\u00e1ctiles (WCAG 2.2 AA: 24x24)\n  if (innerWidth < 500) for (const el of document.querySelectorAll('button,a[href],input,select,[role=tab]')) { if (!visible(el) || el.closest('p') || el.closest('label')) continue; const r = el.getBoundingClientRect(); if (r.width < 24 || r.height < 24) add('target-size', el, `${Math.round(r.width)}x${Math.round(r.height)}`); }\n  return out;\n}";

const PUBLIC = ["/", "/platform", "/login", "/register"];
const PRIVATE = ["/dashboard", "/analyses/new", "/analyses/demo", "/analyses/demo/statistics", "/analyses/demo/bias", "/analyses/demo/claims", "/analyses/demo/pathology", "/analyses/demo/relevance", "/library", "/compare?sample=1&ids=demo&ids=demo-3", "/settings"];

async function audit(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  const findings = await page.evaluate(`(${CHECK})()`);
  expect(findings, `${url}: ${JSON.stringify(findings, null, 1)}`).toEqual([]);
}

test.describe("accesibilidad", () => {
  for (const url of PUBLIC) test(`público ${url}`, async ({ page }) => audit(page, url));

  test("páginas con sesión", async ({ page }) => {
    await page.goto("/register");
    await page.fill("#name", "Dra. Ana Ruiz");
    await page.fill("#email", `a11y-${Date.now()}@example.org`);
    await page.fill("#password", "patologia2026");
    await page.fill("#confirmPassword", "patologia2026");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/dashboard");
    for (const url of PRIVATE) await audit(page, url);
  });
});
