const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Allow configuring a Render Persistent Disk path via environment variable,
// falling back to local directories in the repo root.
const DATA_ROOT = process.env.DATA_DIR || __dirname;
const UPLOAD_DIR = path.join(DATA_ROOT, 'uploads');
const DATA_DIR = path.join(DATA_ROOT, 'data');
const MANIFEST_PATH = path.join(DATA_DIR, 'media.json');

// Ensure directories exist on startup
[UPLOAD_DIR, DATA_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Initialize manifest if missing
function readManifest() {
  try {
    if (!fs.existsSync(MANIFEST_PATH)) {
      const initial = { video: null, images: [] };
      fs.writeFileSync(MANIFEST_PATH, JSON.stringify(initial, null, 2));
      return initial;
    }
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (err) {
    console.error('Error reading manifest:', err);
    return { video: null, images: [] };
  }
}

function writeManifest(data) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(data, null, 2));
}

// Configure Multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const safeExt = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 150 * 1024 * 1024 // 150 MB max upload
  }
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));

// Get current shared video & gallery images
app.get('/api/media', (req, res) => {
  res.json(readManifest());
});

// Upload the single shared demonstration video (only allowed if none exists)
app.post('/api/video', upload.single('video'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No video file received.' });
  }

  const manifest = readManifest();
  if (manifest.video) {
    // Delete the newly uploaded file since a video already exists
    fs.unlink(req.file.path, () => {});
    return res.status(409).json({
      error: 'A video is already uploaded. Delete the existing video first before uploading a new one.'
    });
  }

  manifest.video = {
    filename: req.file.filename,
    originalName: req.file.originalname,
    url: `/uploads/${req.file.filename}`,
    uploadedAt: new Date().toISOString()
  };

  writeManifest(manifest);
  res.json(manifest.video);
});

// Delete the shared video
app.delete('/api/video', (req, res) => {
  const manifest = readManifest();
  if (!manifest.video) {
    return res.status(404).json({ error: 'No video to delete.' });
  }

  const filePath = path.join(UPLOAD_DIR, manifest.video.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  manifest.video = null;
  writeManifest(manifest);
  res.json({ success: true });
});

// Upload a real-life launcher photo
app.post('/api/images', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file received.' });
  }

  const manifest = readManifest();
  const entry = {
    id: `${Date.now()}-${Math.round(Math.random() * 1e4)}`,
    filename: req.file.filename,
    caption: (req.body.caption || '').trim().slice(0, 120),
    url: `/uploads/${req.file.filename}`,
    uploadedAt: new Date().toISOString()
  };

  manifest.images.unshift(entry);
  writeManifest(manifest);
  res.json(entry);
});

// Delete a real-life launcher photo
app.delete('/api/images/:id', (req, res) => {
  const manifest = readManifest();
  const idx = manifest.images.findIndex((img) => img.id === req.params.id);

  if (idx === -1) {
    return res.status(404).json({ error: 'Image not found.' });
  }

  const [removed] = manifest.images.splice(idx, 1);
  const filePath = path.join(UPLOAD_DIR, removed.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  writeManifest(manifest);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Water Balloon Launcher app running on http://localhost:${PORT}`);
});