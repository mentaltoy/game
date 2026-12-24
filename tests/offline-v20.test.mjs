import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const origin = 'https://island.example';
const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
const worker = read('sw.js');
const key = url => new URL(url, origin).pathname + new URL(url, origin).search;
const source = path => path.split('?')[0].slice(1);

// A minimal CacheStorage fixture for independent install, navigation and
// upgrade checks, without fetching a production deployment in the build.
function fixture() {
  const handlers = {}, stores = new Map(), downloads = [];
  let online = true, fail = '', claims = 0;
  class LocalRequest extends Request {
    constructor(url, options) { super(new URL(url, origin), options); }
  }
  const caches = {
    keys: async () => [...stores.keys()],
    match: async (url, {cacheName}) => stores.get(cacheName)?.get(key(url)),
    delete: async name => stores.delete(name),
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const files = stores.get(name);
      return {
        keys: async () => [...files.keys()].map(path=>new LocalRequest(path)),
        put: async (url, response) => files.set(key(url), response),
        delete: async req => files.delete(key(req.url)),
        async addAll(requests) {
          const paths = Array.from(requests, req=>key(req.url));
          if (fail && paths.includes(fail)) throw Error('missing');
          for (const path of paths) files.set(path, {path});
        },
      };
    },
  };
  const self = { location: {origin}, registration:{active:null},
    addEventListener(type, fn) { handlers[type] = fn; },
    clients:{claim:async()=>{claims++;}} };
  const fetch = async req => {
    if (!online) throw Error('offline');
    downloads.push(key(req.url));
    return { type:'basic', status:200, clone(){return this;}, path:key(req.url) };
  };
  runInNewContext(worker, { self, Request:LocalRequest, Response, URL, caches, fetch });
  const call = (type, request) => {
    let result;
    handlers[type]({request, waitUntil:p=>{result=p;}, respondWith:p=>{result=p;}});
    return result;
  };
  return {
    stores, downloads, self, install:()=>call('install'), activate:()=>call('activate'),
    offline(){online=false;}, fail(path){fail=path;}, claims:()=>claims,
    request:(path, extra={})=>call('fetch', {url:new URL(path,origin).href,method:'GET',headers:new Headers(),...extra}),
  };
}

test('island preloads all current page dependencies, leaving the paintings to first use',async()=>{
  const f=fixture();
  await f.install();
  const files=f.stores.get('island-play-24');
  const required=new Set(['/']);
  function visit(path) {
    if (required.has(path))return;
    required.add(path);
    if (!path.includes('.js'))return;
    for(const [,name] of read(source(path)).matchAll(/from ['"](.+?)['"]/g))visit(key(new URL(name,origin+path)));
  }
  for(const [,path] of read('index.html').matchAll(/(?:src|href)="(.+?)"/g))visit(key(path));
  for(const icon of JSON.parse(read('manifest.webmanifest')).icons)visit(key(icon.src));
  assert.deepEqual(new Set(files.keys()),required);
  assert.equal(f.stores.size,1);
  assert.equal(f.claims(),0);
  await f.activate();
  assert.equal(f.claims(),1);
});

test('one download per drawing, even when a partial first session is resumed',async()=>{
  const f=fixture();
  await f.install();
  await f.activate();
  const first='/assets/interior.png', second='/assets/valley-v20.webp';
  await f.request(first);
  await f.request(first);
  await f.request(second);
  f.offline();
  assert.equal((await f.request(second)).path,second);
  for (const path of ['/','/?start=tunnel','/?start=lab','/?v=24&passo=1&start=scala','/index.html']) {
    assert.equal((await f.request(path,{mode:'navigate'})).path,'/');
  }
  assert.equal((await f.request('/game.js?v=24')).path,'/game.js?v=24');
  assert.deepEqual(f.downloads,[first,second]);
});

test('the worker ignores historical pages, arbitrary URLs, media and other origins',()=>{
  const f=fixture();
  for(const url of ['/?v=19','/?v=20','/?v=21','/?v=22','/?v=23','/?start=tunnel&start=scala','/?v=25','/?x=42','/studio.html','/stair-study/','/admin']) {
    assert.equal(f.request(url,{mode:'navigate'}),undefined);
  }
  for(const url of ['/galleria-v19.mp4','/assets/interior.png?x=5','/game.js?v=25','/assets/idle.png',
    'https://another.example/assets/interior.png','/sw.js'])assert.equal(f.request(url),undefined);
  assert.equal(f.request('/assets/interior.png',{method:'POST'}),undefined);
  assert.equal(f.request('/assets/interior.png',{headers:new Headers({Range:'bytes=0-4'})}),undefined);
});

test('failed updates leave the last game playable and activation only retires stale game files',async()=>{
  const f=fixture();
  f.self.registration.active={};
  f.stores.set('island-play-23',new Map([['/',{path:'previous'}]]));
  f.stores.set('other-site',new Map());
  f.stores.set('island-art',new Map([['/assets/unused.png',{}],['/assets/interior.png',{from:'prior'}]]));
  f.fail('/assets/fall-v23.png');
  await assert.rejects(f.install(),/missing/);
  assert.equal(f.claims(),0);
  assert.ok(f.stores.has('island-play-23'));
  f.fail('');
  await f.install();
  assert.ok(f.stores.has('island-play-23'));
  await f.activate();
  assert.ok(!f.stores.has('island-play-23'));
  assert.ok(f.stores.has('other-site'));
  assert.equal(f.stores.get('island-art').size,36);
  assert.equal(f.stores.get('island-art').get('/assets/interior.png').from,'prior');
  assert.ok(!f.stores.get('island-art').has('/assets/unused.png'));
});
