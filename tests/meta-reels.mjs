import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { facebookVideoPublicationState, publicMetaReelRun, checkInstagramReel } from '../worker/index.js';

const worker = await readFile(new URL('../worker/index.js', import.meta.url), 'utf8');
const admin = await readFile(new URL('../src/features/admin.js', import.meta.url), 'utf8');
const page = await readFile(new URL('../administracio.html', import.meta.url), 'utf8');

for (const token of [
  'publishInstagramReel', 'publishFacebookReel', 'media_type:\'REELS\'',
  '/video_reels', 'social-reels:', 'adminSocialReelTest',
  '/admin/social-reels/test', 'SOCIAL_REEL_SLOT', 'socialVideoUrl(key, env, META_VIDEO_LINK_LIFETIME_SECONDS)',
  'uploadFacebookHostedReel', "upload_phase:'start'", "upload_phase:'finish'",
  'file_url:videoUrl', 'checkInstagramReel', 'reelContainerId', 'previousSocialReelOutcomes',
  'claimMetaVideoRun', 'facebookReelVideoId', 'facebookReelUploadUrl', 'facebookReelStage',
  'checkFacebookVideoPublication', 'resumedAfterFinish', "fields:'status'", 'alreadyPublished:true',
]) assert.ok(worker.includes(token), `Falta la protecció o el flux de Reels: ${token}`);

assert.equal(facebookVideoPublicationState({ status:{ publishing_phase:{ status:'complete' } } }), 'published');
assert.equal(facebookVideoPublicationState({ status:{ publishing_phase:{ status:'not_started' } } }), 'pending');
assert.equal(facebookVideoPublicationState({ status:{ publishing_phase:{ status:'failed' } } }), 'failed');
assert.equal(facebookVideoPublicationState({}), 'pending');

const visibleRun=publicMetaReelRun({status:'down',last_checked_at:'2026-12-14T07:00:00Z',detail:JSON.stringify({localDate:'2026-12-14',slot:'morning',outcomes:[{channel:'instagram',ok:false,pending:true,reelContainerId:'123',error:'Encara processa'}, {channel:'facebook',ok:false,responseCode:400,metaCode:100,responseContentType:'application/json',facebookReelUploadUrl:'https://rupload.facebook.com/private',error:'Error https://example.com/?sig=secret'}]})});
assert.equal(visibleRun.outcomes[0].reelContainerId,'123');
assert.equal(visibleRun.outcomes[1].metaCode,100);
assert.equal(visibleRun.outcomes[1].responseContentType,'application/json');
assert.ok(!JSON.stringify(visibleRun).includes('rupload.facebook.com'));
assert.ok(!JSON.stringify(visibleRun).includes('secret'));

const originalFetch=globalThis.fetch;
try {
  globalThis.fetch=async()=>new Response(JSON.stringify({status_code:'ERROR',status:'Media upload has failed with error code 2207085'}),{status:200,headers:{'Content-Type':'application/json'}});
  await assert.rejects(checkInstagramReel('existing-container','test-token',{}),error=>error.reelContainerId==='existing-container'&&error.terminal===true);
} finally { globalThis.fetch=originalFetch; }

assert.match(worker, /request\.method === 'HEAD'/, 'La URL temporal ha d’acceptar comprovacions HEAD de Meta.');
assert.match(worker, /META_VIDEO_LINK_LIFETIME_SECONDS = 4 \* 60 \* 60/, 'El vídeo ha de continuar disponible durant el processament de Meta.');
assert.match(worker, /Content-Length/, 'La URL temporal ha de facilitar la mida del vídeo quan R2 la coneix.');
assert.match(admin, /runSocialReelTest/, 'El panell ha de demanar una prova explícita.');
assert.match(admin, /window\.confirm\(`Vols publicar ara el Short/, 'La prova ha de requerir confirmació humana.');
assert.match(page, /admin-social-reels-morning/, 'Falta el botó de prova del matí.');
assert.match(page, /admin-social-reels-evening/, 'Falta el botó de prova del vespre.');
assert.match(page, /admin-social-reels-inspect-morning/, 'Falta la consulta de només lectura del matí.');
assert.match(worker, /adminSocialReelInspect/, 'Falta la inspecció de Meta de només lectura.');
assert.match(worker, /\/admin\/social-reels\/inspect/, 'Falta la ruta privada d’inspecció.');

console.log('Flux de Reels manual i protegit: correcte');
