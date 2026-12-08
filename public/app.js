// ==========================================
// 1. SIDE-VIEW LAUNCHER & ZOOM-OUT SIMULATOR
// ==========================================
const MASS_KG = 0.200; // 200 g water balloon
const GRAVITY = 9.81;
const AIR_DENSITY = 1.225;
const DRAG_COEFF = 0.47;
const BALLOON_RADIUS = Math.cbrt((3 * 0.0002) / (4 * Math.PI)); // ~3.63 cm
const CROSS_AREA = Math.PI * BALLOON_RADIUS * BALLOON_RADIUS;
const BAND_COUNT = 6; // 2 top + 2 middle (reflection line) + 2 bottom
const EFFICIENCY = 0.80;

const heightSlider = document.getElementById('heightSlider');
const angleSlider = document.getElementById('angleSlider');
const stretchSlider = document.getElementById('stretchSlider');
const stiffnessSlider = document.getElementById('stiffnessSlider');
const dragToggle = document.getElementById('dragToggle');
const launchBtn = document.getElementById('launchBtn');
const resetBtn = document.getElementById('resetBtn');
const canvas = document.getElementById('simCanvas');
const ctx = canvas.getContext('2d');

let animId = null;

// Camera view state in world feet: [xMin, xMax, yMin, yMax]
// Starts zoomed in closely on the 5 ft side-view launcher (-6.5 ft to +5.5 ft)
const CLOSE_CAM = { xMin: -6.5, xMax: 5.5, yMin: -0.7, yMax: 6.3 };
let currentCam = { ...CLOSE_CAM };
let isLaunchedView = false;

const ftToM = (ft) => ft * 0.3048;
const mToFt = (m) => m / 0.3048;
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function computePhysics() {
  const h0_ft = parseFloat(heightSlider.value);
  const angle_deg = parseFloat(angleSlider.value);
  const stretch_ft = parseFloat(stretchSlider.value);
  const k_single = parseFloat(stiffnessSlider.value);
  const useDrag = dragToggle.checked;

  const k_total = BAND_COUNT * k_single;

  document.getElementById('heightVal').textContent = h0_ft.toFixed(1);
  document.getElementById('angleVal').textContent = angle_deg;
  document.getElementById('stretchVal').textContent = stretch_ft.toFixed(1);
  document.getElementById('stretchInVal').textContent = Math.round(stretch_ft * 12);
  document.getElementById('stiffnessVal').textContent = k_single;
  document.getElementById('totalKVal').textContent = k_total;

  const dx = ftToM(stretch_ft);
  const y0 = ftToM(h0_ft);
  const theta = (angle_deg * Math.PI) / 180;

  const pullForceN = k_total * dx;
  const pullLbs = pullForceN * 0.224809;
  const storedJ = 0.5 * k_total * dx * dx;
  const v0 = Math.sqrt((2 * storedJ * EFFICIENCY) / MASS_KG);

  let vx = v0 * Math.cos(theta);
  let vy = v0 * Math.sin(theta);
  let x = 0;
  let y = y0;
  let t = 0;
  let maxY = y0;

  const dt = 0.005;
  const pts = [{ x: 0, y: y0 }];

  while (y >= 0 && t < 25) {
    const v = Math.hypot(vx, vy);
    let ax = 0;
    let ay = -GRAVITY;

    if (useDrag && v > 0) {
      const fDrag = 0.5 * AIR_DENSITY * DRAG_COEFF * CROSS_AREA * v * v;
      ax -= (fDrag / MASS_KG) * (vx / v);
      ay -= (fDrag / MASS_KG) * (vy / v);
    }

    vx += ax * dt;
    vy += ay * dt;
    x += vx * dt;
    y += vy * dt;
    t += dt;

    if (y > maxY) maxY = y;

    if (y < 0) {
      const prev = pts[pts.length - 1];
      const frac = prev.y / (prev.y - y);
      x = prev.x + frac * (x - prev.x);
      pts.push({ x, y: 0 });
      break;
    }

    pts.push({ x, y });
  }

  const distFt = mToFt(x);
  const apexFt = mToFt(maxY);
  const mph = v0 * 2.23694;

  document.getElementById('distOut').textContent = `~${Math.round(distFt)} ft`;
  document.getElementById('distMOut').textContent = `~${Math.round(x)} m`;
  document.getElementById('velOut').textContent = `~${Math.round(v0)} m/s`;
  document.getElementById('mphOut').textContent = `~${Math.round(mph)} mph`;
  document.getElementById('apexOut').textContent = `~${Math.round(apexFt)} ft`;
  document.getElementById('timeOut').textContent = `Flight: ~${t.toFixed(1)} s`;
  document.getElementById('forceOut').textContent = `~${Math.round(pullLbs)} lbs`;
  document.getElementById('energyOut').textContent = `Stored: ~${Math.round(storedJ)} J`;

  return { pts, distFt, apexFt, h0_ft, angle_deg, stretch_ft };
}

function getZoomedOutCam(simData) {
  const xMax = Math.max(45, Math.ceil((simData.distFt * 1.12) / 10) * 10);
  const yMax = Math.max(18, Math.ceil((simData.apexFt * 1.25) / 5) * 5);
  // Keep negative x margin so the 5 ft launcher on the left remains clearly visible
  const xMin = -Math.max(8, xMax * 0.08);
  const yMin = -Math.max(1.2, yMax * 0.07);
  return { xMin, xMax, yMin, yMax };
}

/**
 * Draws the entire scene using the active camera window (cam).
 * bandPullRatio: 1.0 = fully pulled back at launch angle; 0.0 = snapped forward to frame.
 * flightRatio: 0.0 = pre-launch; > 0.0 to 1.0 = trajectory progress.
 */
function renderScene(simData, cam, bandPullRatio = 1.0, flightRatio = 0.0) {
  const { pts, distFt, h0_ft, angle_deg, stretch_ft } = simData;
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);

  // Dark sky gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#070d19');
  bgGrad.addColorStop(1, '#0f1b33');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const worldW = cam.xMax - cam.xMin;
  const worldH = cam.yMax - cam.yMin;

  const toX = (ftX) => ((ftX - cam.xMin) / worldW) * W;
  const toY = (ftY) => H - ((ftY - cam.yMin) / worldH) * H;
  const scaleX = (ftLen) => (ftLen / worldW) * W;
  const scaleY = (ftLen) => (ftLen / worldH) * H;

  // Gridlines & axis labels
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  ctx.font = '11px monospace';
  ctx.fillStyle = '#64748b';

  const xStep = worldW <= 20 ? 2 : worldW <= 80 ? 10 : worldW <= 180 ? 25 : 50;
  const firstX = Math.ceil(cam.xMin / xStep) * xStep;
  for (let gx = firstX; gx <= cam.xMax; gx += xStep) {
    const cx = toX(gx);
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, H);
    ctx.stroke();
    if (gx >= 0) {
      ctx.fillText(`${gx}ft`, cx + 3, toY(0) + 15);
    }
  }

  const yStep = worldH <= 10 ? 1 : worldH <= 35 ? 5 : worldH <= 80 ? 10 : 20;
  const firstY = Math.max(yStep, Math.ceil(cam.yMin / yStep) * yStep);
  for (let gy = firstY; gy <= cam.yMax; gy += yStep) {
    const cy = toY(gy);
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(W, cy);
    ctx.stroke();
    ctx.fillText(`${gy}ft`, 8, cy - 4);
  }

  // Ground fill & surface line
  const groundY = toY(0);
  ctx.fillStyle = '#091324';
  ctx.fillRect(0, groundY, W, H - groundY);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(W, groundY);
  ctx.stroke();

  // ==========================================================
  // DRAW SIDE-VIEW 5 FT LAUNCHER AT x = 0 (scales with zoom!)
  // ==========================================================
  const postX = toX(0);
  const topY = toY(5.0);
  const midY = toY(2.5);
  const botY = toY(0.45);
  const topAnchorY = toY(4.55);

  const postThick = Math.max(3, Math.min(12, scaleX(0.32)));
  const baseHalfLen = Math.max(8, scaleX(1.65));
  const baseThick = Math.max(3, Math.min(10, scaleY(0.25)));

  // Ground stabilizer base foot (side profile)
  ctx.fillStyle = '#475569';
  ctx.fillRect(postX - baseHalfLen, groundY - baseThick, baseHalfLen * 2, baseThick);

  // Diagonal side support brace
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = Math.max(2, postThick * 0.65);
  ctx.beginPath();
  ctx.moveTo(postX - baseHalfLen * 0.8, groundY - baseThick);
  ctx.lineTo(postX, toY(1.8));
  ctx.moveTo(postX + baseHalfLen * 0.8, groundY - baseThick);
  ctx.lineTo(postX, toY(1.8));
  ctx.stroke();

  // Main 5 ft vertical frame upright (side view)
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(postX - postThick / 2, topY, postThick, groundY - topY);

  // 3 Side-Profile Anchor Mounts (each represents a left+right pair = 6 bands total)
  const anchorRadius = Math.max(2.2, Math.min(5.5, postThick * 0.55));
  const anchorYs = [topAnchorY, midY, botY];
  ctx.fillStyle = '#38bdf8';
  anchorYs.forEach((ay) => {
    ctx.beginPath();
    ctx.arc(postX, ay, anchorRadius, 0, Math.PI * 2);
    ctx.fill();
  });

  // Calculate Pouch Position from Release Height, Aim Angle, and Stretch
  // Pulling DOWN and BACK at angle_deg launches UP and FORWARD at angle_deg
  const theta = (angle_deg * Math.PI) / 180;
  const effectivePullFt = (0.75 + stretch_ft) * bandPullRatio; // 0.75 ft relaxed slack + draw stretch
  const pouchWorldX = -effectivePullFt * Math.cos(theta);
  const pouchWorldY = h0_ft - effectivePullFt * Math.sin(theta);

  const pouchX = toX(pouchWorldX);
  const pouchY = toY(pouchWorldY);

  // Draw all 3 side-view band pairs (top pair, middle reflection pair, bottom pair)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = Math.max(1.5, Math.min(3.5, postThick * 0.35));
  anchorYs.forEach((ay) => {
    ctx.beginPath();
    ctx.moveTo(postX, ay);
    ctx.lineTo(pouchX, pouchY);
    ctx.stroke();
  });

  // Draw Pouch Cradle
  const pouchSize = Math.max(4, Math.min(13, scaleX(0.45)));
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(pouchX, pouchY, pouchSize * 0.55, 0, Math.PI * 2);
  ctx.fill();

  // Pre-launch visual guides when zoomed in on the launcher
  if (flightRatio === 0) {
    // Dashed aim trajectory line forward from pouch
    const aimLenFt = 3.2;
    const aimEndX = toX(pouchWorldX + aimLenFt * Math.cos(theta));
    const aimEndY = toY(pouchWorldY + aimLenFt * Math.sin(theta));

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(pouchX, pouchY);
    ctx.lineTo(aimEndX, aimEndY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Dimension label on launcher when zoomed in
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px monospace';
    ctx.fillText('5 ft Frame (Side View)', postX + 12, topY + 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`Angle: ${angle_deg}° | Pull: ${stretch_ft.toFixed(1)} ft`, pouchX - 30, pouchY + 24);
  }

  // ==========================================================
  // TRAJECTORY CURVE & BALLOON POSITION
  // ==========================================================
  if (flightRatio > 0) {
    // Faint guide path
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const px = toX(mToFt(p.x));
      const py = toY(mToFt(p.y));
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    // Active flight curve
    const endIdx = Math.max(1, Math.floor(pts.length * flightRatio));
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < endIdx; i++) {
      const px = toX(mToFt(pts[i].x));
      const py = toY(mToFt(pts[i].y));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Flying water balloon
    const cur = pts[Math.min(endIdx - 1, pts.length - 1)];
    const bx = toX(mToFt(cur.x));
    const by = toY(mToFt(cur.y));
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (flightRatio >= 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`Landing: ~${Math.round(distFt)} ft`, Math.min(bx - 42, W - 125), groundY - 12);
    }
  } else {
    // Balloon sitting inside the pulled-back pouch before launch
    const balloonR = Math.max(4, Math.min(11, scaleX(0.38)));
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(pouchX, pouchY, balloonR, 0, Math.PI * 2);
    ctx.fill();
  }
}

function animateLaunchSequence() {
  if (animId) cancelAnimationFrame(animId);
  const simData = computePhysics();
  const startCam = { ...currentCam };
  const targetCam = getZoomedOutCam(simData);

  const snapDuration = 160;   // Bands snap forward
  const zoomDuration = 650;   // Smooth camera zoom out
  const flightDuration = 950; // Balloon arc flight
  const startTime = performance.now();

  function tick(now) {
    const elapsed = now - startTime;

    // 1. Band snap (1 -> 0)
    const bandPullRatio = Math.max(0, 1 - elapsed / snapDuration);

    // 2. Smooth zoom-out interpolation
    const zoomRaw = Math.min(1, elapsed / zoomDuration);
    const zoomEase = easeInOutCubic(zoomRaw);
    currentCam = {
      xMin: lerp(startCam.xMin, targetCam.xMin, zoomEase),
      xMax: lerp(startCam.xMax, targetCam.xMax, zoomEase),
      yMin: lerp(startCam.yMin, targetCam.yMin, zoomEase),
      yMax: lerp(startCam.yMax, targetCam.yMax, zoomEase)
    };

    // 3. Balloon flight starts right after bands snap
    const flightElapsed = Math.max(0, elapsed - snapDuration * 0.7);
    const flightRatio = Math.min(1, flightElapsed / flightDuration);

    renderScene(simData, currentCam, bandPullRatio, flightRatio);

    if (zoomRaw < 1 || flightRatio < 1) {
      animId = requestAnimationFrame(tick);
    } else {
      isLaunchedView = true;
    }
  }

  animId = requestAnimationFrame(tick);
}

function animateZoomBackToLauncher() {
  if (animId) cancelAnimationFrame(animId);
  const simData = computePhysics();
  const startCam = { ...currentCam };
  const duration = 520;
  const startTime = performance.now();

  function tick(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const ease = easeInOutCubic(t);

    currentCam = {
      xMin: lerp(startCam.xMin, CLOSE_CAM.xMin, ease),
      xMax: lerp(startCam.xMax, CLOSE_CAM.xMax, ease),
      yMin: lerp(startCam.yMin, CLOSE_CAM.yMin, ease),
      yMax: lerp(startCam.yMax, CLOSE_CAM.yMax, ease)
    };

    renderScene(simData, currentCam, 1.0, 0.0);

    if (t < 1) {
      animId = requestAnimationFrame(tick);
    } else {
      isLaunchedView = false;
    }
  }

  animId = requestAnimationFrame(tick);
}

// Live slider updates: smoothly zoom back in if currently zoomed out so user sees the pull change
[heightSlider, angleSlider, stretchSlider, stiffnessSlider, dragToggle].forEach((el) => {
  el.addEventListener('input', () => {
    const simData = computePhysics();
    if (isLaunchedView) {
      animateZoomBackToLauncher();
    } else {
      if (animId) cancelAnimationFrame(animId);
      currentCam = { ...CLOSE_CAM };
      renderScene(simData, currentCam, 1.0, 0.0);
    }
  });
});

launchBtn.addEventListener('click', animateLaunchSequence);

resetBtn.addEventListener('click', () => {
  heightSlider.value = '2.5';
  angleSlider.value = '40';
  stretchSlider.value = '3.0';
  stiffnessSlider.value = '24';
  dragToggle.checked = true;
  animateZoomBackToLauncher();
});

// ==========================================
// 2. SHARED TEST CLIP & FIELD PHOTOS
// ==========================================
const videoContainer = document.getElementById('videoContainer');
const galleryGrid = document.getElementById('galleryGrid');
const imageUploadForm = document.getElementById('imageUploadForm');
const imageInput = document.getElementById('imageInput');
const imageCaption = document.getElementById('imageCaption');
const uploadImageBtn = document.getElementById('uploadImageBtn');

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderVideo(video) {
  if (video) {
    videoContainer.innerHTML = `
      <div class="video-container-inner">
        <video controls preload="metadata" src="${video.url}"></video>
        <div class="video-footer">
          <span>Uploaded: <strong>${esc(video.originalName)}</strong></span>
          <button type="button" class="btn btn-del btn-xs" id="deleteVideoBtn">Delete Video</button>
        </div>
      </div>
    `;
    document.getElementById('deleteVideoBtn').addEventListener('click', async () => {
      if (!confirm('Delete this test clip so another one can be uploaded?')) return;
      const res = await fetch('/api/video', { method: 'DELETE' });
      if (res.ok) loadMedia();
      else alert('Could not delete video.');
    });
  } else {
    videoContainer.innerHTML = `
      <form id="videoUploadForm" class="video-upload-form">
        <p style="margin:0; font-weight:600; color:#f1f5f9;">No test video uploaded yet.</p>
        <p style="margin:0; font-size:0.84rem; color:#94a3b8;">
          Choose one video file. Once uploaded, anyone opening this site can view it until deleted.
        </p>
        <input type="file" id="videoInput" accept="video/*" required />
        <button type="submit" class="btn btn-launch" id="uploadVideoBtn">Upload Test Clip</button>
      </form>
    `;

    document.getElementById('videoUploadForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('videoInput');
      const btn = document.getElementById('uploadVideoBtn');
      if (!fileInput.files.length) return;

      const fd = new FormData();
      fd.append('video', fileInput.files[0]);

      btn.disabled = true;
      btn.textContent = 'Uploading...';

      try {
        const res = await fetch('/api/video', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) alert(data.error || 'Upload failed.');
        loadMedia();
      } catch {
        alert('Error uploading video.');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Upload Test Clip';
      }
    });
  }
}

function renderPics(images) {
  if (!images || images.length === 0) {
    galleryGrid.innerHTML = `<div class="empty-note">No field photos uploaded yet.</div>`;
    return;
  }

  galleryGrid.innerHTML = images
    .map(
      (img) => `
      <div class="photo-card">
        <a href="${img.url}" target="_blank" rel="noopener">
          <img src="${img.url}" alt="${esc(img.caption || 'Field photo')}" loading="lazy" />
        </a>
        <div class="photo-foot">
          <span title="${esc(img.caption || 'Field photo')}">${esc(img.caption || 'Field photo')}</span>
          <button type="button" class="btn btn-del btn-xs" data-del="${img.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');

  galleryGrid.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del');
      if (!confirm('Remove this photo?')) return;
      const res = await fetch(`/api/images/${id}`, { method: 'DELETE' });
      if (res.ok) loadMedia();
      else alert('Could not delete photo.');
    });
  });
}

imageUploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!imageInput.files.length) return;

  const fd = new FormData();
  fd.append('image', imageInput.files[0]);
  fd.append('caption', imageCaption.value);

  uploadImageBtn.disabled = true;
  uploadImageBtn.textContent = 'Uploading...';

  try {
    const res = await fetch('/api/images', { method: 'POST', body: fd });
    if (res.ok) {
      imageInput.value = '';
      imageCaption.value = '';
      loadMedia();
    } else {
      const err = await res.json();
      alert(err.error || 'Upload failed.');
    }
  } catch {
    alert('Error uploading image.');
  } finally {
    uploadImageBtn.disabled = false;
    uploadImageBtn.textContent = 'Add Photo';
  }
});

async function loadMedia() {
  try {
    const res = await fetch('/api/media');
    const data = await res.json();
    renderVideo(data.video);
    renderPics(data.images);
  } catch (err) {
    console.error(err);
  }
}

// Initial render: zoomed in on the side-view launcher
renderScene(computePhysics(), currentCam, 1.0, 0.0);
loadMedia();