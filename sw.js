'use strict';
const VERSION='1.0.10';
const CACHE='polygraph-trainer-assets-'+VERSION;
const BASE=new URL('./',self.location.href);
const ASSETS=['./index.html','./styles.css?v='+VERSION,'./engine.js?v='+VERSION,'./app.js?v='+VERSION,'./audio.js?v='+VERSION,'./auditory-audio.js?v='+VERSION,'./manifest.webmanifest?v='+VERSION,'./icons/icon.svg?v='+VERSION,'./icons/icon-180.png?v='+VERSION,'./icons/icon-192.png?v='+VERSION,'./icons/icon-512.png?v='+VERSION,'./visuals/fist-right.webp?v='+VERSION,'./visuals/fist-left.webp?v='+VERSION,'./visuals/coin.webp?v='+VERSION,'./visuals/ring.webp?v='+VERSION];
self.addEventListener('install',event=>{event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(ASSETS.map(path=>new Request(new URL(path,BASE),{cache:'reload'})));await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('polygraph-trainer-assets-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})());});
self.addEventListener('fetch',event=>{
  const req=event.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==BASE.origin||!u.pathname.startsWith(BASE.pathname))return;
  // Never cache the remote version check, nor substitute offline HTML for JSON.
  if(u.pathname===new URL('./version.json',BASE).pathname){event.respondWith(fetch(req,{cache:'no-store'}));return;}
  if(req.mode==='navigate'){
    // A fresh navigation checks the network; a cached shell is only the offline fallback.
    event.respondWith((async()=>{try{const response=await fetch(req,{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);return response;}catch(_){const cached=await caches.match(new URL('./index.html',BASE));return cached||new Response('Sem conexão. Abra o aplicativo uma vez com internet para preparar o modo offline.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}})());return;
  }
  const known=ASSETS.some(path=>new URL(path,BASE).pathname===u.pathname);
  if(!known)return;
  event.respondWith((async()=>{const cached=await caches.match(req);if(cached)return cached;const response=await fetch(req,{cache:'no-store'});if(response.ok){const cache=await caches.open(CACHE);await cache.put(req,response.clone());}return response;})());
});
