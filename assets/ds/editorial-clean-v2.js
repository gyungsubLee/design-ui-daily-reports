'use strict';
(() => {
/* Shared report/favorite case card. The catalog is public presentation data only. */
const ROOT = '/design-ui-daily-reports/';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const REPORT_SIZES = '(max-width: 720px) calc(100vw - 64px), (max-width: 1384px) calc((100vw - 172px) / 2), 600px';
function http(value, base) {
 try {
  if (typeof value!=='string' || !value || /[\u0000-\u0020\\]/u.test(value)) return null;
  const result=new URL(value,base);
  return ['https:','http:'].includes(result.protocol)&&!result.username&&!result.password ? result : null;
 } catch (_) {return null;}
}
function linkKey(value, loose=false) {
 const u=http(value);
 if (!u) return '';
 u.hash='';
 if (loose) {u.pathname=u.pathname.replace(/\/+$/,'')||'/';}
 return u.href;
}
function canonicalReport(raw, dateHint) {
 const u=http(raw);
 const repo='https://gyungsublee.github.io'+ROOT;
 if (!u || !(u.origin===location.origin || u.href.startsWith(repo))) return null;
 const dated=/^reports\/(\d{4}-\d{2}-\d{2})\.html$/.exec(u.pathname.slice(ROOT.length));
 if (!u.pathname.startsWith(ROOT)) return null;
 const day=dated?.[1] || (u.pathname===ROOT+'latest.html' && DATE.test(dateHint||'') ? dateHint : null);
 if (!day) return null;
 const parsed=new Date(day+'T00:00:00Z');
 if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==day) return null;
 return {day,href:ROOT+'reports/'+day+'.html'};
}
function validatedAsset(raw) {
 const u=http(raw,location.origin);
 if (!u || u.hash) return null;
 // Only serve repository-owned, content-addressed WebP covers.
 return u.origin===location.origin &&
  /^\/design-ui-daily-reports\/assets\/covers-v2\/[0-9a-f]{24}-\d{3,4}\.webp$/.test(u.pathname) && !u.search ? u.href : null;
}
function syncCover(art,image,fallback) {
 function update(ok) {if (fallback) fallback.hidden=ok;image.hidden=!ok;}
 image.addEventListener('error',()=>update(false),{once:true});
 image.addEventListener('load',()=>update(true),{once:true});
 if (image.complete && image.getAttribute('src')) update(Boolean(image.naturalWidth));
 art.dataset.caseCover='';
}
const catalogCache=new Map();
function requestCatalog(path) {
 if (!catalogCache.has(path)) {
  const promise=(async()=>{
   const response=await fetch(ROOT+path,{mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(8000):undefined});
   if (response.status===404) return null;
   if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) throw Error('Catalog unavailable');
   const value=await response.json();
   if (value?.v!==1 || !value.days || typeof value.days!=='object') throw Error('Invalid catalog');
   return value.days;
  })().catch(()=>{catalogCache.delete(path);return null;});
  catalogCache.set(path,promise);
 }
 return catalogCache.get(path);
}
async function findCard(day,source,actual) {
 const archival=day<='2026-12-13' ? await requestCatalog('assets/case-cards/archive-v1.json') : null;
 const days=archival?.[day] ? archival : await requestCatalog('assets/case-cards/'+day+'.json');
 const rows=days?.[day];
 if (!Array.isArray(rows)) return null;
 const valid=rows.filter(r=>Array.isArray(r)&&Number.isInteger(r[0])&&r[0]>0&&r[0]<=9999);
 const keys=valid.map(r=>[r,linkKey(r[1]),linkKey(r[2])]);
 const exact=keys.filter(([,s,a])=>s===source&&a===actual);
 if (exact.length===1) return exact[0][0];
 // A legacy record may differ by a trailing slash. Never pick between ambiguous matches.
 const both=keys.filter(([r])=>linkKey(r[1],true)===linkKey(source,true)&&linkKey(r[2],true)===linkKey(actual,true));
 if (both.length===1) return both[0][0];
 const same=keys.filter(([r])=>linkKey(r[2],true)===linkKey(actual,true));
 return same.length===1?same[0][0]:null;
}
function showSavedCover(art,fallback,preview) {
 const [raw,sizes]=Array.isArray(preview)?preview:[];
 const src=validatedAsset(raw);
 if (!src) return;
 const img=document.createElement('img');
 img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.hidden=true;
 const seen=new Set(), candidates=[];
 for(const row of Array.isArray(sizes)?sizes.slice(0,4):[]) {
  if(!Array.isArray(row))continue;
  const u=validatedAsset(row[0]),w=row[1];
  // Commas are valid in some direct CDN transform URLs, but not in our srcset.
  if(u&&!u.includes(',')&&Number.isInteger(w)&&w>=100&&w<=2400&&!seen.has(w)) {
   seen.add(w);candidates.push(u+' '+w+'w');
  }
 }
 syncCover(art,img,fallback);
 art.append(img);
 if(candidates.length){img.sizes=REPORT_SIZES;img.srcset=candidates.join(', ');}
 img.src=src;
 // A hidden lazy image never intersects. Keep it paintable behind the placeholder until loaded.
 img.hidden=false;
}
function initSaved(list) {
 const pending=new WeakMap(), mounted=new WeakSet();
 const load=async target=>{
  const context=pending.get(target);
  if(!context||!target.isConnected)return;
  const {report,source,actual,art,stamp,links,title}=context;
  const matched=await findCard(report.day,source,actual);
  if(!matched||!target.isConnected)return;
  const href=report.href+'#case-'+matched[0];
  target.href=href;target.setAttribute('aria-label',title+' 리포트에서 사례 열기');
  links.href=href;
  target.querySelector('.dfn-cover-cta').textContent='사례 열기';
  showSavedCover(art,stamp,matched[3]);
 };
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);load(entry.target);}
 },{rootMargin:'480px'}):null;
 const mount=card=>{
  if(mounted.has(card))return;
  mounted.add(card);
  const links=card.querySelectorAll('.saved-links a');
  if(links.length!==3)return;
  const [visit,source,reportLink]=links;
  const title=card.querySelector('h2')?.textContent||'저장한 사이트';
  const report=canonicalReport(reportLink.getAttribute('href'),card.dataset.reportDate);
  const cover=document.createElement(report?'a':'div');
  cover.className='dfn-cover saved-cover';
  if(report){cover.href=report.href;cover.setAttribute('aria-label',title+' 저장한 리포트 읽기');}
  else cover.setAttribute('aria-hidden','true');
  const art=document.createElement('span'),stamp=document.createElement('span'),label=document.createElement('strong'),note=document.createElement('small');
  art.className='dfn-cover-art';art.setAttribute('aria-hidden','true');
  stamp.className='saved-cover-stamp';label.textContent=title;note.textContent='타이포그래피 표지 · 실제 화면 아님';
  stamp.append(label,note);art.append(stamp);cover.append(art);
  if(report){
   const cta=document.createElement('span');cta.className='dfn-cover-cta';cta.setAttribute('aria-hidden','true');cta.textContent='리포트 읽기';cover.append(cta);
  }
  card.prepend(cover);
  const actual=linkKey(visit.getAttribute('href')), original=linkKey(source.getAttribute('href'));
  if(report&&actual&&original){pending.set(cover,{report,source:original,actual,art,stamp,links:reportLink,title});if(observer)observer.observe(cover);else load(cover);}
 };
 const update=()=>list.querySelectorAll('.saved-card').forEach(mount);
 new MutationObserver(records=>{
  if(observer)for(const record of records)for(const node of record.removedNodes){
   const cover=node.nodeType===1&&node.querySelector('.saved-cover');
   if(cover)observer.unobserve(cover);
  }
  update();
 }).observe(list,{childList:true});
 update();
}

 function init() {
  const saved=document.querySelector('.favorites-page #favorites-list');
  if(saved){initSaved(saved);return;}
  const dialog=document.querySelector('#review-dialog');
  if(!dialog) return;
  const title=document.querySelector('#review-dialog-title'), panel=dialog.querySelector('.review-dialog-content'),
        viewport=dialog.querySelector('.review-dialog-layout');
  let origin=null, onBackdrop=false;
  function openDetail(detail) {
   if(!detail)return;
   const tpl=document.getElementById(detail.dataset.detail);
   if(tpl?.tagName!=='TEMPLATE'||dialog.open)return;
   const fragment=tpl.content.cloneNode(true);
   title.textContent=fragment.querySelector('[data-title]')?.dataset.title||'상세 보기';
   panel.replaceChildren(fragment);origin=detail;dialog.showModal();
   if(viewport)viewport.scrollTop=0;
  }
  document.addEventListener('click',event=>{
   const detail=event.target.closest('[data-detail]');
   if(!detail)return;
   if(detail.tagName==='A')event.preventDefault();
   openDetail(detail);
  });
  function openCaseHash() {
   if(!/^#case-[1-9]\d{0,3}$/.test(location.hash))return;
   const detail=document.querySelector('.review-title[data-detail="'+location.hash.slice(1)+'"]');
   if(detail&&!dialog.open){detail.closest('.review-card')?.scrollIntoView({block:'center'});openDetail(detail);}
  }
  window.addEventListener('hashchange',openCaseHash);
  openCaseHash();

  dialog.querySelector('.review-close')?.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('pointerdown',e=>{onBackdrop=e.target===dialog;});
  dialog.addEventListener('click',e=>{if(onBackdrop&&e.target===dialog)dialog.close();onBackdrop=false;});
  dialog.addEventListener('close',()=>{origin?.focus({preventScroll:true});origin=null;});
  document.querySelectorAll('.review-cover img').forEach(img=>{
   const art=img.closest('.dfn-cover-art');
   if(art)syncCover(art,img,art.querySelector('.review-cover-fallback'));
  });
  // Move, never replace, the existing live controls and their event listeners.
  document.querySelectorAll('.review-card').forEach(card=>{
   const actions=card.querySelector('.review-actions');
   if(!actions)return;
   let mount=actions.querySelector('.review-personal');
   if(!mount){mount=document.createElement('div');mount.className='review-personal';actions.append(mount);}
   const rating=card.querySelector('.report-rating-label'), save=card.querySelector('.favorite-toggle');
   if(rating)mount.append(rating);
   if(save){if(save.disabled&&!save.getAttribute('aria-label'))save.setAttribute('aria-label',save.textContent);mount.append(save);}
  });
  const mast=document.querySelector('.dfn-mast'), fav=document.querySelector('.favorites-nav'), auth=document.getElementById('favorites-auth');
  if(mast&&(fav||auth)){
   let actions=mast.querySelector('.review-mast-actions');
   if(!actions){actions=document.createElement('div');actions.className='review-mast-actions';mast.append(actions);}
   if(fav)actions.prepend(fav);
   if(auth){const details=document.createElement('details'); details.className='review-account';
    const summary=document.createElement('summary');summary.textContent='계정';details.append(summary,auth);actions.append(details);}
  }
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
