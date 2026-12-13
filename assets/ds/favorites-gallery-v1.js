/* Compatibility entry for previously cached favorites HTML. */
(() => {
 const path='assets/ds/editorial-clean-v2.js?v=case-card-1';
 if ([...document.scripts].some(script=>script.getAttribute('src')===path)) return;
 const shared=document.createElement('script');
 shared.src=path;
 document.head.append(shared);
})();
