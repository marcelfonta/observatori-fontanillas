import assert from 'node:assert/strict';
import { metaVideoProfileIssues } from '../src/core/meta-video-profile.js';

const valid = { streams:[
  {codec_type:'video',codec_name:'h264',width:1080,height:1920,pix_fmt:'yuv420p',color_range:'tv',color_space:'bt709',r_frame_rate:'30/1'},
  {codec_type:'audio',codec_name:'aac',sample_rate:'48000',bit_rate:'128001'},
],format:{duration:'30.0'}};
assert.deepEqual(metaVideoProfileIssues(valid),[]);
const old = structuredClone(valid);
old.streams[0].pix_fmt='yuvj420p';old.streams[0].color_range='pc';
old.streams[1].sample_rate='44100';old.streams[1].bit_rate='192002';
assert.equal(metaVideoProfileIssues(old).length,3);
assert.ok(metaVideoProfileIssues({}).length>=5);
console.log('Perfil tècnic dels Reels: correcte');
