import { execFileSync } from 'node:child_process';
import { metaVideoProfileIssues } from '../src/core/meta-video-profile.js';

const file = process.argv[2];
if (!file) throw new Error('Ús: node scripts/check-meta-video.mjs <fitxer.mp4>');
const probe = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_entries','stream=codec_name,codec_type,width,height,pix_fmt,color_range,color_space,r_frame_rate,sample_rate,bit_rate:format=duration','-of','json',file], { encoding:'utf8' }));
const issues = metaVideoProfileIssues(probe);
if (issues.length) throw new Error(`Perfil de Reel incompatible amb Meta: ${issues.join(' ')}`);
console.log('Perfil de Reel verificat: H.264, 1080 × 1920, 30 fps, BT.709, AAC 48 kHz / 128 kb/s.');
