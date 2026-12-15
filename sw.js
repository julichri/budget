const CACHE='a-deux-budget-reorganise-v83';
const SHELL=["./", "./index.html", "./manifest.json", "./css/base.css", "./js/core/constants.js", "./js/core/state-storage-functions.js", "./js/core/app-state.js", "./js/core/expense-calculations.js", "./js/core/account-evolution.js", "./js/views/suivi-monthly-curve.js", "./js/views/shared-view-helpers.js", "./js/views/housing-view.js", "./js/views/home-view.js", "./js/views/expenses-view.js", "./js/views/suivi-view.js", "./js/views/income-view.js", "./js/views/tracking-view.js", "./js/views/settings-view.js", "./js/views/modals.js", "./js/core/data-actions.js", "./js/app.js", "./js/netlify-badge-compat.js", "./js/share-qr-settings.js", "./assets/icons/icon-192.png", "./assets/icons/icon-512.png", "./assets/icons/apple-touch-icon.png"];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==location.origin)return;
 const isAppDocument=event.request.mode==='navigate'||url.pathname.endsWith('/index.html')||url.pathname==='/';
 event.respondWith((async()=>{
  if(isAppDocument){
   try{
    const response=await fetch(event.request);
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}
    return response;
   }catch(error){return (await caches.match(event.request))||(await caches.match('./index.html'))}
  }
  const cached=await caches.match(event.request);
  if(cached)return cached;
  try{
   const response=await fetch(event.request);
   if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}
   return response;
  }catch(error){return caches.match('./index.html')}
 })());
});