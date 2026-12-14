export function metaVideoProfileIssues(probe) {
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const video = streams.find(stream => stream.codec_type === 'video');
  const audio = streams.find(stream => stream.codec_type === 'audio');
  const issues = [];
  if (video?.codec_name !== 'h264') issues.push('El vídeo ha de ser H.264.');
  if (video?.width !== 1080 || video?.height !== 1920) issues.push('El vídeo ha de ser vertical de 1080 × 1920.');
  if (video?.pix_fmt !== 'yuv420p' || video?.color_range !== 'tv') issues.push('El vídeo ha de tenir YUV 4:2:0 de rang limitat.');
  if (video?.color_space !== 'bt709') issues.push('El vídeo ha de declarar color BT.709.');
  const frameRate = String(video?.r_frame_rate || '').split('/').map(Number);
  const fps = frameRate.length === 2 ? frameRate[0] / frameRate[1] : NaN;
  if (!Number.isFinite(fps) || fps < 23 || fps > 60) issues.push('El vídeo ha de tenir entre 23 i 60 fotogrames per segon.');
  if (audio?.codec_name !== 'aac' || Number(audio?.sample_rate) !== 48000) issues.push('L’àudio ha de ser AAC a 48 kHz.');
  if (!Number.isFinite(Number(audio?.bit_rate)) || Number(audio.bit_rate) > 132000) issues.push('L’àudio ha de ser de 128 kb/s com a màxim.');
  const duration = Number(probe?.format?.duration);
  if (!Number.isFinite(duration) || duration < 3 || duration > 900) issues.push('La durada ha de ser de 3 a 900 segons.');
  return issues;
}
