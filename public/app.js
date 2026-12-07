// ==========================================
// 1. WATER BALLOON TRAJECTORY SIMULATOR
// ==========================================
const MASS_KG = 0.200; // 200 g water balloon
const GRAVITY = 9.81;  // m/s^2
const AIR_DENSITY = 1.225; // kg/m^3
const DRAG_COEFF = 0.47;   // Sphere drag coefficient
// Radius of a 200g spherical water balloon: V = 0.0002 m^3 -> r = (3V / 4pi)^(1/3)
const BALLOON_RADIUS = Math.cbrt((3 * 0.0002) / (4 * Math.PI)); // ~0.0363 m (7.26 cm dia)
const CROSS_AREA = Math.PI * BALLOON_RADIUS * BALLOON_RADIUS;
const TRANSFER_EFFICIENCY = 0.82; // Accounts for band self-mass & pouch drag

const heightSlider = document.getElementById('heightSlider');
const angleSlider = document.getElementById('angleSlider');
const stretchSlider = document.getElementById('stretchSlider');
const stiffnessSlider = document.getElementById('stiffnessSlider');
const dragToggle = document.getElementById('dragToggle');
const launchBtn = document.getElementById('launchBtn');
const resetBtn = document.getElementById('resetBtn');
const canvas = document.getElementById('simCanvas');
const ctx = canvas.getContext('2d');

let animFrameId = null;

function ftToM(ft) {
  return ft * 0.3048;
}

function mToFt(m) {
  return m / 0.3048;
}

function simulateTrajectory() {
  const h0_ft = parseFloat(heightSlider.value);
  const angle_deg = parseFloat(angleSlider.value);
  const stretch_ft = parseFloat(stretchSlider.value);
  const k_single = parseFloat(stiffnessSlider.value); // N/m per 3/8" band
  const useDrag = dragToggle.checked;

  // Update readout labels
  document.getElementById('heightVal').textContent = h0_ft.toFixed(1);
  document.getElementById('heightMVal').textContent = ftToM(h0_ft).toFixed(2);
  document.getElementById('angleVal').textContent = angle_deg;
  document.getElementById('stretchVal').textContent = stretch_ft.toFixed(1);
  document.getElementById('stretchInVal').textContent = Math.round(stretch_ft * 12);
  document.getElementById('stiffnessVal').textContent = k_single;

  // Two parallel 3/8" OD (3/16" hollow) bands
  const k_total = 2 * k_single;
  const dx = ftToM(stretch_ft);
  const y0 = ftToM(h0_ft);
  const theta = (angle_deg * Math.PI) / 180;

  // Peak draw force & elastic potential energy
  const peakForceN = k_total * dx;
  const peakForceLbf = peakForceN * 0.224809;
  const storedEnergyJ = 0.5 * k_total * dx * dx;

  // Launch velocity from kinetic energy transfer
  const kineticEnergyJ = storedEnergyJ * TRANSFER_EFFICIENCY;
  const v0 = Math.sqrt((2 * kineticEnergyJ) / MASS_KG);

  let vx = v0 * Math.cos(theta);
  let vy = v0 * Math.sin(theta);
  let x = 0;
  let y = y0;
  let t = 0;
  let maxY = y0;

  const dt = 0.005;
  const points = [{ x: 0, y: y0, t: 0 }];

  while (y >= 0 && t < 30) {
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
      // Linear interpolation for exact ground impact
      const prev = points[points.length - 1];
      const frac = prev.y / (prev.y - y);
      x = prev.x + frac * (x - prev.x);
      t = prev.t + frac * dt;
      points.push({ x, y: 0, t });
      break;
    }

    points.push({ x, y, t });
  }

  const distFt = mToFt(x);
  const apexFt = mToFt(maxY);
  const mph = v0 * 2.23694;

  document.getElementById('distOut').textContent = `${distFt.toFixed(1)} ft`;
  document.getElementById('distMOut').textContent = `${x.toFixed(1)} m`;
  document.getElementById('velOut').textContent = `${v0.toFixed(1)} m/s`;
  document.getElementById('mphOut').textContent = `${mph.toFixed(1)} mph`;
  document.getElementById('apexOut').textContent = `${apexFt.toFixed(1)} ft`;
  document.getElementById('timeOut').textContent = `Flight: ${t.toFixed(2)} s`;
  document.getElementById('forceOut').textContent = `${peakForceLbf.toFixed(1)} lbf`;
  document.getElementById('energyOut').textContent = `Stored: ${storedEnergyJ.toFixed(1)} J`;

  return { points, distFt, apexFt, h0_ft };
}

function drawScene(simData, progressRatio = 1) {
  const { points, distFt, apexFt, h0_ft } = simData;
  const W = canvas.width;
  const H = canvas.height;
  const padLeft = 54;
  const padRight = 32;
  const padTop = 28;
  const padBottom = 42;

  ctx.clearRect(0, 0, W, H);

  // Dynamic viewport scaling in feet
  const maxRangeFt = Math.max(40, Math.ceil((distFt * 1.12) / 10) * 10);
  const maxHeightFt = Math.max(15, Math.ceil((apexFt * 1.2) / 5) * 5);

  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;

  const toCanvasX = (ftX) => padLeft + (ftX / maxRangeFt) * plotW;
  const toCanvasY = (ftY) => H - padBottom - (ftY / maxHeightFt) * plotH;

  // Gridlines
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 1;
  ctx.font = '11px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#78716c';

  const xStep = maxRangeFt <= 60 ? 10 : maxRangeFt <= 150 ? 20 : 50;
  for (let gx = 0; gx <= maxRangeFt; gx += xStep) {
    const cx = toCanvasX(gx);
    ctx.beginPath();
    ctx.moveTo(cx, padTop);
    ctx.lineTo(cx, H - padBottom);
    ctx.stroke();
    ctx.fillText(`${gx}ft`, cx - 12, H - padBottom + 18);
  }

  const yStep = maxHeightFt <= 25 ? 5 : maxHeightFt <= 60 ? 10 : 20;
  for (let gy = 0; gy <= maxHeightFt; gy += yStep) {
    const cy = toCanvasY(gy);
    ctx.beginPath();
    ctx.moveTo(padLeft, cy);
    ctx.lineTo(W - padRight, cy);
    ctx.stroke();
    ctx.fillText(`${gy}ft`, 10, cy + 4);
  }

  // Ground line
  ctx.strokeStyle = '#44403c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padLeft, H - padBottom);
  ctx.lineTo(W - padRight, H - padBottom);
  ctx.stroke();

  // Draw 5 ft Launcher Frame at x = 0
  const frameX = toCanvasX(0);
  const groundY = toCanvasY(0);
  const topFrameY = toCanvasY(5.0);
  const releaseY = toCanvasY(h0_ft);

  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(frameX, groundY);
  ctx.lineTo(frameX, topFrameY);
  ctx.stroke();

  // Base foot indicator
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(frameX - 10, groundY);
  ctx.lineTo(frameX + 10, groundY);
  ctx.stroke();

  // Release point marker
  ctx.fillStyle = '#c2410c';
  ctx.beginPath();
  ctx.arc(frameX, releaseY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Full faint guide curve
  ctx.strokeStyle = 'rgba(194, 65, 12, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  points.forEach((pt, idx) => {
    const cx = toCanvasX(mToFt(pt.x));
    const cy = toCanvasY(mToFt(pt.y));
    if (idx === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  // Active animated trajectory path
  const limitIdx = Math.max(1, Math.floor(points.length * progressRatio));
  ctx.strokeStyle = '#c2410c';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  for (let i = 0; i < limitIdx; i++) {
    const cx = toCanvasX(mToFt(points[i].x));
    const cy = toCanvasY(mToFt(points[i].y));
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  }
  ctx.stroke();

  // Water balloon marker at current position
  const currentPt = points[Math.min(limitIdx - 1, points.length - 1)];
  const bx = toCanvasX(mToFt(currentPt.x));
  const by = toCanvasY(mToFt(currentPt.y));

  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(bx, by, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Landing splash label when complete
  if (progressRatio >= 1) {
    ctx.fillStyle = '#1c1917';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText(`Impact: ${distFt.toFixed(1)} ft`, Math.min(bx - 35, W - 125), groundY - 12);
  }
}

function runAnimatedLaunch() {
  if (animFrameId) cancelAnimationFrame(animFrameId);
  const simData = simulateTrajectory();
  const durationMs = 950;
  const start = performance.now();

  function step(now) {
    const ratio = Math.min(1, (now - start) / durationMs);
    drawScene(simData, ratio);
    if (ratio < 1) {
      animFrameId = requestAnimationFrame(step);
    }
  }
  animFrameId = requestAnimationFrame(step);
}

[heightSlider, angleSlider, stretchSlider, stiffnessSlider, dragToggle].forEach((el) => {
  el.addEventListener('input', () => {
    if (animFrameId) cancelAnimationFrame(animFrameId);
    const data = simulateTrajectory();
    drawScene(data, 1);
  });
});

launchBtn.addEventListener('click', runAnimatedLaunch);

resetBtn.addEventListener('click', () => {
  heightSlider.value = '3.5';
  angleSlider.value = '42';
  stretchSlider.value = '3.0';
  stiffnessSlider.value = '68';
  dragToggle.checked = true;
  runAnimatedLaunch();
});

// ==========================================
// 2. SHARED VIDEO & IRL GALLERY MANAGEMENT
// ==========================================
const videoContainer = document.getElementById('videoContainer');
const galleryGrid = document.getElementById('galleryGrid');
const imageUploadForm = document.getElementById('imageUploadForm');
const imageInput = document.getElementById('imageInput');
const imageCaption = document.getElementById('imageCaption');
const uploadImageBtn = document.getElementById('uploadImageBtn');

function renderVideoSection(video) {
  if (video) {
    videoContainer.innerHTML = `
      <div class="video-player-box">
        <video controls preload="metadata" src="${video.url}"></video>
        <div class="video-meta-bar">
          <span>Uploaded: <strong>${escapeHtml(video.originalName)}</strong></span>
          <button type="button" class="btn btn-danger btn-sm" id="deleteVideoBtn">Delete Video</button>
        </div>
      </div>
    `;
    document.getElementById('deleteVideoBtn').addEventListener('click', async () => {
      if (!confirm('Delete the shared launch video so a new one can be uploaded?')) return;
      const res = await fetch('/api/video', { method: 'DELETE' });
      if (res.ok) {
        loadMedia();
      } else {
        alert('Could not delete video.');
      }
    });
  } else {
    videoContainer.innerHTML = `
      <form id="videoUploadForm" class="upload-inline-form">
        <p style="margin:0; font-weight:600;">No test video has been uploaded yet.</p>
        <p style="margin:0; font-size:0.86rem; color:var(--text-muted);">
          Upload one MP4/MOV/WebM video. Once uploaded, everyone visiting this site will see it until deleted.
        </p>
        <input type="file" id="videoInput" accept="video/*" required />
        <button type="submit" class="btn btn-primary" id="uploadVideoBtn">Upload Shared Video</button>
      </form>
    `;

    document.getElementById('videoUploadForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('videoInput');
      const btn = document.getElementById('uploadVideoBtn');
      if (!fileInput.files.length) return;

      const formData = new FormData();
      formData.append('video', fileInput.files[0]);

      btn.disabled = true;
      btn.textContent = 'Uploading video...';

      try {
        const res = await fetch('/api/video', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || 'Video upload failed.');
        }
        loadMedia();
      } catch (err) {
        alert('Network error uploading video.');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Upload Shared Video';
      }
    });
  }
}

function renderGallery(images) {
  if (!images || images.length === 0) {
    galleryGrid.innerHTML = `<div class="empty-state">No real-life launcher photos uploaded yet. Use the bar above to add photos.</div>`;
    return;
  }

  galleryGrid.innerHTML = images
    .map(
      (img) => `
      <div class="photo-card">
        <a href="${img.url}" target="_blank" rel="noopener">
          <img src="${img.url}" alt="${escapeHtml(img.caption || 'Water balloon launcher IRL')}" loading="lazy" />
        </a>
        <div class="photo-footer">
          <p class="photo-caption" title="${escapeHtml(img.caption || 'IRL Build Photo')}">
            ${escapeHtml(img.caption || 'IRL Build Photo')}
          </p>
          <button type="button" class="btn btn-danger btn-sm" data-delete-img="${img.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');

  galleryGrid.querySelectorAll('[data-delete-img]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-img');
      if (!confirm('Remove this photo from the gallery?')) return;
      const res = await fetch(`/api/images/${id}`, { method: 'DELETE' });
      if (res.ok) {
        loadMedia();
      } else {
        alert('Failed to delete image.');
      }
    });
  });
}

imageUploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!imageInput.files.length) return;

  const formData = new FormData();
  formData.append('image', imageInput.files[0]);
  formData.append('caption', imageCaption.value);

  uploadImageBtn.disabled = true;
  uploadImageBtn.textContent = 'Uploading...';

  try {
    const res = await fetch('/api/images', {
      method: 'POST',
      body: formData
    });
    if (res.ok) {
      imageInput.value = '';
      imageCaption.value = '';
      loadMedia();
    } else {
      const err = await res.json();
      alert(err.error || 'Failed to upload image.');
    }
  } catch (err) {
    alert('Network error uploading image.');
  } finally {
    uploadImageBtn.disabled = false;
    uploadImageBtn.textContent = 'Add Photo';
  }
});

async function loadMedia() {
  try {
    const res = await fetch('/api/media');
    const data = await res.json();
    renderVideoSection(data.video);
    renderGallery(data.images);
  } catch (err) {
    console.error('Error loading media:', err);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Initialize on page load
drawScene(simulateTrajectory(), 1);
loadMedia();