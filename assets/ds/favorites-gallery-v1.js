/* Optional presentation for saved cards. Does not access or modify storage. */
(() => {
  'use strict';
  const list = document.querySelector('.favorites-page #favorites-list');
  if (!list || !window.MutationObserver) return;
  const REPORT_PATH = /^\/design-ui-daily-reports\/reports\/(\d{4}-\d{2}-\d{2})\.html$/;
  const IMAGE_PATH = /^\/design-ui-daily-reports\/assets\/covers-v2\/[a-f0-9]{24}-([0-9]{3,4})\.webp$/;
  const SIZES = '(max-width: 720px) calc(100vw - 64px), (max-width: 1384px) calc((100vw - 172px) / 2), 600px';
  const MAX_HTML_BYTES = 1_500_000;
  const MAX_CACHE_DAYS = 90;
  const reportCache = new Map();
  const pending = new WeakMap();
  const mounted = new WeakSet();

  function address(raw, base) {
    if (typeof raw !== 'string' || !raw || /[\u0000-\u0020\\]/u.test(raw)) return null;
    try {
      const parsed = new URL(raw, base);
      return /^[a-z]+:$/i.test(parsed.protocol) && ['http:', 'https:'].includes(parsed.protocol)
        && !parsed.username && !parsed.password ? parsed : null;
    } catch (_) {return null;}
  }
  function website(raw, base) {
    const value = address(raw,base);
    if (!value) return null;
    value.hash = '';
    return value.href;
  }
  function reportAddress(raw) {
    const url=address(raw,document.baseURI);
    if (!url || url.origin!==location.origin || url.hash || url.search) return null;
    const match=REPORT_PATH.exec(url.pathname);
    if (!match) return null;
    const date=new Date(match[1]+'T00:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10)===match[1] ? url.href : null;
  }
  function coverAddress(raw, base) {
    const url=address(raw,base);
    if (!url || url.origin!==location.origin || url.hash || url.search) return null;
    const match=IMAGE_PATH.exec(url.pathname);
    const width=match ? Number(match[1]) : 0;
    return width>=300 && width<=1120 ? [url.href,width] : null;
  }
  function variants(raw, report) {
    if (!raw || raw.length>1024) return '';
    const tokens=raw.split(',');
    if (!tokens.length || tokens.length>2) return '';
    const seen=new Map();
    for (const token of tokens) {
      const parts=token.trim().split(/\s+/u);
      const match=parts.length===2 && /^(\d{3,4})w$/.exec(parts[1]);
      const url=match && coverAddress(parts[0],report);
      if (!url || Number(match[1])!==url[1] || seen.has(url[1])) return '';
      seen.set(url[1],url[0]);
    }
    return [...seen].sort((a,b)=>a[0]-b[0]).map(([width,url])=>url+' '+width+'w').join(', ');
  }

  async function readBounded(response) {
    if (!response.body || typeof response.body.getReader!=='function') return null;
    const reader=response.body.getReader();
    const decoder=new TextDecoder();
    let size=0, text='';
    try {
      for (;;) {
        const {value,done}=await reader.read();
        if (done) return text+decoder.decode();
        size+=value.byteLength;
        if (size>MAX_HTML_BYTES) {await reader.cancel(); return null;}
        text+=decoder.decode(value,{stream:true});
      }
    } finally {
      reader.releaseLock();
    }
  }
  async function fetchImages(report) {
    try {
      const response=await fetch(report,{
        credentials:'omit',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',
        signal:typeof AbortSignal.timeout==='function' ? AbortSignal.timeout(8000) : undefined,
      });
      if (response.status!==200 || response.url!==report || !/^text\/html(?:\s*;|$)/i.test(response.headers.get('Content-Type')||'')) return null;
      const html=await readBounded(response);
      if (!html) return null;
      // A detached template has inert content even while parsing asset-bearing HTML.
      // No report nodes, submitted forms, scripts or URL-bearing elements are copied.
      const inert=document.createElement('template');
      inert.innerHTML=html;
      const covers=new Map();
      for (const card of inert.content.querySelectorAll('article.card')) {
        const actual=website(card.querySelector('.visit-link')?.getAttribute('href'),report);
        if (!actual) continue;
        if (covers.has(actual)) {covers.set(actual,null);continue;}
        const image=card.querySelector('.review-cover img');
        const source=coverAddress(image?.getAttribute('src'),report);
        covers.set(actual,source ? {
          src:source[0],srcset:variants(image.getAttribute('srcset'),report),
        } : null);
      }
      return covers;
    } catch (_) {return null;}
  }
  function imageMap(report) {
    if (!reportCache.has(report)) {
      if (reportCache.size>=MAX_CACHE_DAYS) return Promise.resolve(null);
      reportCache.set(report,fetchImages(report));
    }
    return reportCache.get(report);
  }
  async function publishImage(target) {
    const item=pending.get(target);
    if (!item || !target.isConnected) return;
    const assets=await imageMap(item.report);
    const cover=assets?.get(item.actual);
    if (!cover || !target.isConnected) return;
    const img=document.createElement('img');
    img.alt='';
    img.loading='lazy';
    img.decoding='async';
    img.referrerPolicy='no-referrer';
    img.addEventListener('error',()=>img.remove(),{once:true});
    if (cover.srcset) {
      img.sizes=SIZES;
      img.srcset=cover.srcset;
    }
    img.src=cover.src;
    item.art.append(img);
  }
  const visibility=typeof IntersectionObserver==='function'
    ? new IntersectionObserver(entries=>{
      for (const entry of entries) if (entry.isIntersecting) {
        visibility.unobserve(entry.target);
        publishImage(entry.target);
      }
    })
    : null;

  function mount(card) {
    if (mounted.has(card)) return;
    mounted.add(card);
    const ownLinks=card.querySelectorAll('.saved-links a');
    const title=card.querySelector('h2')?.textContent || '저장한 사이트';
    const actual=website(ownLinks[0]?.getAttribute('href'),document.baseURI);
    const report=reportAddress(ownLinks[2]?.getAttribute('href'));
    const cover=document.createElement(report?'a':'div');
    cover.className='dfn-cover saved-cover';
    if (report) {
      cover.href=report;
      cover.setAttribute('aria-label',title+' 저장한 리포트 읽기');
    } else {
      cover.setAttribute('aria-hidden','true');
    }
    const art=document.createElement('span');
    art.className='dfn-cover-art';
    art.setAttribute('aria-hidden','true');
    const stamp=document.createElement('span');
    stamp.className='saved-cover-stamp';
    const label=document.createElement('strong');
    label.textContent=title;
    const detail=document.createElement('small');
    detail.textContent='타이포그래피 표지 · 실제 화면 아님';
    stamp.append(label,detail);
    art.append(stamp);
    cover.append(art);
    if (report) {
      const hint=document.createElement('span');
      hint.className='dfn-cover-cta';
      hint.setAttribute('aria-hidden','true');
      hint.textContent='리포트 읽기';
      cover.append(hint);
    }
    card.prepend(cover);
    if (report && actual && visibility && typeof fetch==='function') {
      pending.set(cover,{report,actual,art});
      visibility.observe(cover);
    }
  }
  const update=()=>list.querySelectorAll('.saved-card').forEach(mount);
  new MutationObserver(records=>{
    if (visibility) for (const record of records) for (const node of record.removedNodes) {
      const cover=node.nodeType===1 ? node.querySelector('.saved-cover') : null;
      if (cover) visibility.unobserve(cover);
    }
    update();
  }).observe(list,{childList:true});
  update();
})();
