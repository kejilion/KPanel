// Atlantis — KPanel desktop 3D scene pack entry.
// Adapted from https://github.com/Noniv/atlantis (MIT License).
import { onHostCommand, reportCamera, reportError, reportProgress, reportReady } from './bridge.js';
import { Director, SHOTS } from './director.js';
import { startAtlantis } from './engine.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c') || document.body.appendChild(document.createElement('canvas'));

const initialShot = params.has('shot') ? Number(params.get('shot')) | 0 : 0;
const entrance = params.get('entrance') !== 'off';
const director = new Director({
  entrance,
  shot: initialShot,
  onShotChange: (index) => reportCamera(index),
});

startAtlantis({
  canvas,
  params,
  director,
  cameraIds: SHOTS.map((s) => s.id),
  onProgress: reportProgress,
  onReady: reportReady,
  onError: reportError,
  onHostCommand,
}).catch((err) => {
  console.error(err);
  reportError('init_failed');
});
