/** Build local sem CDN: TypeScript + templates Vue pré-compilados. */
import fs from 'node:fs';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));
const version=process.env.APP_VERSION || fs.readFileSync(path.join(root,'../VERSION'),'utf8').trim();
if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/.test(version))throw new Error('APP_VERSION inválida');
const dist=path.join(root,'dist');fs.rmSync(dist,{recursive:true,force:true});fs.mkdirSync(dist,{recursive:true});
const compiler=process.env.TSC_BINARY || (fs.existsSync(path.join(root,'node_modules/typescript/bin/tsc')) ? path.join(root,'node_modules/typescript/bin/tsc') : 'tsc');
execFileSync(compiler,['-p',path.join(root,'tsconfig.json')],{stdio:'inherit'});
execFileSync(compiler,['-p',path.join(root,'tsconfig.editor.json')],{stdio:'inherit'});
// Pacote do editor exclusivo do Gestor, servido pela instalação e incluído no cache da PWA.
const require=createRequire(import.meta.url);
const modules=['prosemirror-commands','prosemirror-history','prosemirror-keymap','prosemirror-model','prosemirror-state','prosemirror-transform','prosemirror-view','orderedmap','rope-sequence','w3c-keyname'];
const licenses=modules.map(name=>{
 const folder=path.resolve(path.dirname(require.resolve(name)),name==='w3c-keyname'?'.':'..');
 return name+'\n'+fs.readFileSync(path.join(folder,'LICENSE'),'utf8');
}).join('\n');
buildSync({entryPoints:[path.join(root,'src/document-engine.ts')],bundle:true,format:'iife',globalName:'PigeEngine',target:'es2022',minify:true,
  banner:{js:'/*! '+licenses+' */'},outfile:path.join(dist,'document-engine.js')});
const source=fs.readFileSync(path.join(root,'vendor/vue-3.5.13.global.prod.js'),'utf8');
// O compilador browser do Vue usa um elemento temporário somente para decodificar entidades.
const decodeEntities=(value)=>value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,entity)=>{
  if(entity[0]==='#')return String.fromCodePoint(entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10));
  return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0'})[entity.toLowerCase()];
});
const sandbox={console,document:{createElement(){return {textContent:'',get innerHTML(){return this.textContent},set innerHTML(value){this.textContent=decodeEntities(value);this.children=[{getAttribute(){return decodeEntities(value.slice(10,-2))}}]}}}}};vm.createContext(sandbox);vm.runInContext(source,sandbox);
execFileSync(compiler,['-p',path.join(root,'tsconfig.portal.json')],{stdio:'inherit'});
execFileSync(compiler,['-p',path.join(root,'tsconfig.news.json')],{stdio:'inherit'});
execFileSync(compiler,['-p',path.join(root,'tsconfig.family.json')],{stdio:'inherit'});
execFileSync(compiler,['-p',path.join(root,'tsconfig.teacher.json')],{stdio:'inherit'});
// A página pública e os três ambientes autenticados usam a mesma ficha de autoria.
function systemAbout() {
 const contact=JSON.parse(fs.readFileSync(path.join(root,'../backend/app/credits/contact.json'),'utf8'));
 const escape=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const phones=contact.phones.map(phone=>{
  const number=phone.replace(/\D/g,'');
  if(!/^55\d{11}$/.test(number))throw new Error('Telefone inválido na ficha de autoria');
  return '<div class="system-about-phone"><a href="tel:+'+number+'">'+escape(phone)+'</a>'+
   '<a href="https://wa.me/'+number+'" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp '+escape(phone)+'">WhatsApp</a></div>';
 });
 return fs.readFileSync(path.join(root,'templates/system-about.html'),'utf8')
  .replace('@@VERSION@@',version).replace('@@NAME@@',escape(contact.name))
  .replace('@@COMPANY@@',escape(contact.company)).replaceAll('@@EMAIL@@',escape(contact.email))
  .replace('@@PHONES@@',phones.join(''));
}
const about=systemAbout();
const renders={};
for(const name of ['documentEditor','workshops','operationPortal','operations','operationField','operationPager','asaas','contractValue','enrollmentWorkflow','academicPreparation','notificationEmail','assistantCore','assistantOperator','app','portal','familyPortal','teacherPortal','portalMail','portalProtocols','actionDialog','expansion','camera','users','assist','diagnostics','diary','educacenso','contracts','signing','reports','legacyImport','learning','community','news','mailcow','audit','email','lifecycle']){
 const fragment=key=>fs.readFileSync(path.join(root,'templates',key+'.html'),'utf8');
 const template=fs.readFileSync(path.join(root,'templates',name+'.html'),'utf8').replaceAll('<!-- SYSTEM-ABOUT -->',about).replaceAll('<!-- MFA-MANAGE -->',fragment('mfa-manage')).replaceAll('<!-- MFA-CHALLENGE -->',fragment('mfa-challenge')).replaceAll('<!-- FAMILY -->',fragment('family')).replaceAll('<!-- FAMILY-AUTO-PIX -->',fragment('family-auto-pix')).replaceAll('<!-- FAMILY-CARD -->',fragment('family-card')).replaceAll('<!-- WORKSHOP-ORDER-FIELDS -->',fragment('workshop-order-fields')).replaceAll('<!-- FORM-FIELDS -->',fragment('form-fields')).replaceAll('<!-- WEBSITE-VISITS -->',fragment('websiteVisits'));
 const errors=[];
 const render=sandbox.Vue.compile(template,{hoistStatic:false,onError:error=>errors.push(String(error))});
 if(errors.length)throw new Error(name+': '+errors.join('; '));
 const code=render.toString();if(code.includes('_hoisted_'))throw new Error('Render contém constantes externas.');
 renders[name]=code;
}
function writeRenders(filename, names) {
 const entries=names.map(name=>name+':'+renders[name]);
 fs.writeFileSync(path.join(dist,filename),'/* Vue pré-compilado; sem eval em runtime. */\nvar _Vue=Vue; var PigeRenders={'+entries.join(',')+'};\n');
}
writeRenders('renders.js',Object.keys(renders));
writeRenders('family-renders.js',['assistantOperator','workshops','operationPortal','familyPortal','learning','portalMail','portalProtocols','actionDialog']);
writeRenders('teacher-renders.js',['assistantOperator','workshops','teacherPortal','diary','portalMail','portalProtocols','actionDialog']);
fs.cpSync(path.join(root,'public'),dist,{recursive:true});
fs.mkdirSync(path.join(dist,'vendor'),{recursive:true});fs.copyFileSync(path.join(root,'vendor/vue-3.5.13.global.prod.js'),path.join(dist,'vendor/vue-3.5.13.global.prod.js'));
// Leitor local para navegadores sem BarcodeDetector. O Gestor só executa o código ao abrir a câmera.
const qrLicense=fs.readFileSync(require.resolve('jsqr/LICENSE'),'utf8');
buildSync({entryPoints:[require.resolve('jsqr')],bundle:true,format:'iife',globalName:'PigeQR',target:'es2022',minify:true,
  banner:{js:'/*! jsQR 1.4.0 (minificado)\n'+qrLicense+' */'},outfile:path.join(dist,'vendor/jsqr.js')});
// The website and its private preview share one local font, fetched only for handwritten titles.
// The release stages frontend sources below the checkout and inherits its installed dependencies.
fs.copyFileSync(require.resolve('@fontsource/caveat/files/caveat-latin-700-normal.woff2'),path.join(dist,'vendor/caveat-bold.woff2'));
fs.copyFileSync(require.resolve('@fontsource/caveat/LICENSE'),path.join(dist,'vendor/Caveat-OFL.txt'));
fs.copyFileSync(path.join(root,'src/app.css'),path.join(dist,'app.css'));
const staticFiles=['/','/index.html','/app.js','/document-engine.js','/portal.js','/family.js','/teacher.js','/news.js','/renders.js','/family-renders.js','/teacher-renders.js','/app.css','/vendor/jsqr.js','/vendor/vue-3.5.13.global.prod.js'];
function collectPublic(dir,prefix='') { for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
 const name=prefix+'/'+entry.name;
 if(entry.isDirectory()){if(!['/branding','/fonts'].includes(name))collectPublic(path.join(dir,entry.name),name);}
 else if(!staticFiles.includes(name))staticFiles.push(name);
} }
collectPublic(path.join(root,'public'));
const fingerprint=createHash('sha256');fingerprint.update(version);
for(const asset of [...new Set(staticFiles.map(f=>f==='/'?'/index.html':f))].sort()){fingerprint.update(asset);fingerprint.update(fs.readFileSync(path.join(dist,asset.slice(1))));}
const hash=fingerprint.digest('hex').slice(0,16);
for(const name of ['index.html','online.html','news.html','family.html','professor.html']){
 const file=path.join(dist,name);
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/(src|href)="(\/(?!api\/)[^"?]+\.(?:js|css))"/g,(_,attr,url)=>`${attr}="${url}?v=${hash}"`));
}
// Cache route URLs for the local shell only. Dedicated portal origins own their own login.
const shellRoutes={'/index.html':'/','/online.html':'/online','/news.html':'/news','/first-access.html':'/first-access'};
const offlineAssets=[...new Set(staticFiles.filter(f=>!['/family.html','/professor.html'].includes(f)).map(f=>shellRoutes[f]||f))];
const sw=`const CACHE='pige360-shell-${hash}'; const ASSETS=${JSON.stringify(offlineAssets)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('pige360-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==location.origin)return;
 const publicIdentity=url.pathname==='/manifest.webmanifest'||url.pathname==='/api/v1/institution/identity'||url.pathname==='/api/v1/institution/theme.css'||url.pathname==='/api/v1/institution/icon.png'||url.pathname.startsWith('/api/v1/institution/assets/');
 if(publicIdentity){event.respondWith(caches.open('pige360-public-identity').then(async cache=>{try{const response=await fetch(event.request);if(response.ok){await cache.put(event.request,response.clone());const keys=await cache.keys();await Promise.all(keys.slice(0,Math.max(0,keys.length-24)).map(key=>cache.delete(key)));}return response;}catch(error){const cached=await cache.match(event.request);if(cached)return cached;throw error;}}));return;}
 if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/health/'))return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match(['/online','/news','/first-access'].includes(url.pathname)?url.pathname:'/')));return;}
 // Nunca atender uma URL de outro build com bytes deste cache.
 if(ASSETS.includes(url.pathname))event.respondWith((url.searchParams.has('v')&&url.searchParams.get('v')!=='${hash}')?fetch(event.request):caches.open(CACHE).then(cache=>cache.match(event.request,{ignoreSearch:true})).then(cached=>cached||fetch(event.request)));
});\n`;
fs.writeFileSync(path.join(dist,'sw.js'),sw);
fs.writeFileSync(path.join(dist,'build-info.json'),JSON.stringify({product:'PIGE360 Self',version,vue:'3.5.13',build_id:hash,pipeline:'typescript-vue-precompiled',external_cdn:false},null,2)+'\n');
execFileSync(process.execPath,[path.join(root,'tests/render-smoke.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/admission-fee-flow.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/contract-reopening-flow.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/enrollment-profile-flow.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/integration-navigation.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/asaas-flow.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/diary-flow.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/educacenso-flow.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/portal-protocols.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/mailcow-flow.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/api-download.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/active-school.mjs')],{stdio:'inherit'});
execFileSync(process.execPath,[path.join(root,'tests/email-flow.mjs')],{stdio:'inherit'});
for (const suite of ['admissions', 'contracts', 'enrollment', 'portal']) {
  execFileSync(process.execPath, [path.join(root, 'tests', suite+'-usability.mjs')], {stdio:'inherit'});
}
execFileSync(process.execPath,[path.join(root,'tests/report-editor-flow.mjs')],{stdio:'inherit'});
console.log('PWA compilada:',hash);
execFileSync(process.execPath,[path.join(root,'tests/website-editor-flow.mjs')],{stdio:'inherit'});
