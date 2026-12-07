// ==========================================
// 1. 6-BAND RANGE CALCULATOR (200g BALLOON)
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

const ftToM = (ft) => ft * 0.3048;
const mToFt = (m) => m / 0.3048;

function runMath() {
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

  // Total force & elastic energy across all 6 bands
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

  // Rounded estimates so numbers read like practical field estimates
  document.getElementById('distOut').textContent = `~${Math.round(distFt)} ft`;
  document.getElementById('distMOut').textContent = `~${Math.round(x)} m`;
  document.getElementById('velOut').textContent = `~${Math.round(v0)} m/s`;
  document.getElementById('mphOut').textContent = `~${Math.round(mph)} mph`;
  document.getElementById('apexOut').textContent = `~${Math.round(apexFt)} ft`;
  document.getElementById('timeOut').textContent = `Air time: ~${t.toFixed(1)} s`;
  document.getElementById('forceOut').textContent = `~${Math.round(pullLbs)} lbs`;
  document.getElementById('energyOut').textContent = `Energy: ~${Math.round(storedJ)} J`;

  return { pts, distFt, apexFt, h0_ft };
}

function drawPlot(data, progress = 1) {
  const { pts, distFt, apexFt, h0_ft } = data;
  const W = canvas.width;
  const H = canvas.height;
  const padL = 48;
  const padR = 26;
  const padT = 22;
  const padB = 36;

  ctx.clearRect(0, 0, W, H);

  const maxRange = Math.max(40, Math.ceil((distFt * 1.15) / 10) * 10);
  const maxHeight = Math.max(15, Math.ceil((apexFt * 1.25) / 5) * 5);

  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (ft) => padL + (ft / maxRange) * plotW;
  const toY = (ft) => H - padB - (ft / maxHeight) * plotH;

  // Light grid
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.font = '11px monospace';
  ctx.fillStyle = '#64748b';

  const xStep = maxRange <= 80 ? 10 : maxRange <= 180 ? 25 : 50;
  for (let gx = 0; gx <= maxRange; gx += xStep) {
    const cx = toX(gx);
    ctx.beginPath();
    ctx.moveTo(cx, padT);
    ctx.lineTo(cx, H - padB);
    ctx.stroke();
    ctx.fillText(`${gx}ft`, cx - 10, H - padB + 16);
  }

  const yStep = maxHeight <= 30 ? 5 : maxHeight <= 70 ? 10 : 20;
  for (let gy = 0; gy <= maxHeight; gy += yStep) {
    const cy = toY(gy);
    ctx.beginPath();
    ctx.moveTo(padL, cy);
    ctx.lineTo(W - padR, cy);
    ctx.stroke();
    ctx.fillText(`${gy}ft`, 8, cy + 4);
  }

  // Ground
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padL, H - padB);
  ctx.lineTo(W - padR, H - padB);
  ctx.stroke();

  // 5 ft Launcher Frame at x = 0
  const fx = toX(0);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(fx, toY(0));
  ctx.lineTo(fx, toY(5.0));
  ctx.stroke();

  // Release dot
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(fx, toY(h0_ft), 4, 0, Math.PI * 2);
  ctx.fill();

  // Faint full arc
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = toX(mToFt(p.x));
    const py = toY(mToFt(p.y));
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  // Active arc
  const endIdx = Math.max(1, Math.floor(pts.length * progress));
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i < endIdx; i++) {
    const px = toX(mToFt(pts[i].x));
    const py = toY(mToFt(pts[i].y));
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Balloon
  const cur = pts[Math.min(endIdx - 1, pts.length - 1)];
  const bx = toX(mToFt(cur.x));
  const by = toY(mToFt(cur.y));
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
  ctx.fill();

  if (progress >= 1) {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`~${Math.round(distFt)} ft`, Math.min(bx - 22, W - 80), toY(0) - 10);
  }
}

function animateShot() {
  if (animId) cancelAnimationFrame(animId);
  const data = runMath();
  const start = performance.now();
  const duration = 850;

  function frame(now) {
    const p = Math.min(1, (now - start) / duration);
    drawPlot(data, p);
    if (p < 1) animId = requestAnimationFrame(frame);
  }
  animId = requestAnimationFrame(frame);
}

[heightSlider, angleSlider, stretchSlider, stiffnessSlider, dragToggle].forEach((el) => {
  el.addEventListener('input', () => {
    if (animId) cancelAnimationFrame(animId);
    drawPlot(runMath(), 1);
  });
});

launchBtn.addEventListener('click', animateShot);

resetBtn.addEventListener('click', () => {
  heightSlider.value = '2.5';
  angleSlider.value = '40';
  stretchSlider.value = '3.0';
  stiffnessSlider.value = '24';
  dragToggle.checked = true;
  animateShot();
});

// ==========================================
// 2. SHARED TEST VIDEO & BUILD PICS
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
      <div class="video-wrap">
        <video controls preload="metadata" src="${video.url}"></video>
        <div class="video-bar">
          <span>File: <strong>${esc(video.originalName)}</strong></span>
          <button type="button" class="btn danger btn-xs" id="deleteVideoBtn">Delete Video</button>
        </div>
      </div>
    `;
    document.getElementById('deleteVideoBtn').addEventListener('click', async () => {
      if (!confirm('Remove this test video?')) return;
      const res = await fetch('/api/video', { method: 'DELETE' });
      if (res.ok) loadMedia();
      else alert('Could not delete video.');
    });
  } else {
    videoContainer.innerHTML = `
      <form id="videoUploadForm" class="video-form">
        <p style="margin:0; font-weight:600;">No test video uploaded yet.</p>
        <p style="margin:0; font-size:0.84rem; color:#475569;">
          Pick one video clip to share on the page. Anyone visiting the link can view it until deleted.
        </p>
        <input type="file" id="videoInput" accept="video/*" required />
        <button type="submit" class="btn primary" id="uploadVideoBtn">Upload Video</button>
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
        btn.textContent = 'Upload Video';
      }
    });
  }
}

function renderPics(images) {
  if (!images || images.length === 0) {
    galleryGrid.innerHTML = `<div class="empty-msg">No photos uploaded yet.</div>`;
    return;
  }

  galleryGrid.innerHTML = images
    .map(
      (img) => `
      <div class="pic-item">
        <a href="${img.url}" target="_blank" rel="noopener">
          <img src="${img.url}" alt="${esc(img.caption || 'Build pic')}" loading="lazy" />
        </a>
        <div class="pic-meta">
          <span title="${esc(img.caption || 'Build pic')}">${esc(img.caption || 'Build pic')}</span>
          <button type="button" class="btn danger btn-xs" data-del="${img.id}">Delete</button>
        </div>
      </div>
    `
    )
    .join('');

  galleryGrid.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del');
      if (!confirm('Delete this photo?')) return;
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
    uploadImageBtn.textContent = 'Upload Pic';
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

drawPlot(runMath(), 1);
loadMedia();