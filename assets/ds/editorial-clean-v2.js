'use strict';
(() => {
 function init() {
  const dialog=document.querySelector('#review-dialog');
  if(!dialog) return;
  const title=document.querySelector('#review-dialog-title'), panel=dialog.querySelector('.review-dialog-content'),
        viewport=dialog.querySelector('.review-dialog-layout');
  let origin=null, onBackdrop=false;
  document.addEventListener('click', event=>{
   const detail=event.target.closest('[data-detail]');
   if(!detail)return;
   if(detail.tagName==='A')event.preventDefault();
   const tpl=document.getElementById(detail.dataset.detail);
   if(tpl?.tagName!=='TEMPLATE'||dialog.open)return;
   const fragment=tpl.content.cloneNode(true);
   title.textContent=fragment.querySelector('[data-title]')?.dataset.title||'상세 보기';
   panel.replaceChildren(fragment);origin=detail;dialog.showModal();
   if(viewport)viewport.scrollTop=0;
  });
  dialog.querySelector('.review-close')?.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('pointerdown',e=>{onBackdrop=e.target===dialog;});
  dialog.addEventListener('click',e=>{if(onBackdrop&&e.target===dialog)dialog.close();onBackdrop=false;});
  dialog.addEventListener('close',()=>{origin?.focus({preventScroll:true});origin=null;});
  document.querySelectorAll('.review-cover img').forEach(img=>{
   const art=img.closest('.dfn-cover-art');
   const fallback=()=>{img.hidden=true;const node=art?.querySelector('.review-cover-fallback');if(node)node.hidden=false;};
   img.addEventListener('error',fallback,{once:true});
   if(img.complete&&!img.naturalWidth)fallback();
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
