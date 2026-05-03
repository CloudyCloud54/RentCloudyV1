const express = require('express')
const router = express.Router()
const db = require('./database')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const multer = require('multer')
const path = require('path')
const fs = require('fs')

const SECRET = 'renteasy_client_secret_2024'

// ─── MULTER ──────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '..', 'public', 'uploads')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `client_${req.client.id}_${Date.now()}${ext}`)
  }
})
const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)
      ? cb(null, true)
      : cb(new Error('Format non supporté (JPG, PNG, WEBP uniquement)'))
  }
})

// ─── MIDDLEWARE ───────────────────────────────────────
function verifierClient(req, res, next) {
  const token = req.headers['authorization']
  if (!token) return res.status(401).json({ erreur: 'Connexion requise' })
  try { req.client = jwt.verify(token, SECRET); next() }
  catch { res.status(401).json({ erreur: 'Session expirée, reconnectez-vous' }) }
}

// ─── INSCRIPTION ─────────────────────────────────────
router.post('/inscription', async (req, res) => {
  const { nom, email, password, telephone } = req.body
  if (!nom || !email || !password) return res.status(400).json({ erreur: 'Tous les champs sont requis' })
  if (password.length < 6) return res.status(400).json({ erreur: 'Mot de passe trop court (min 6 caractères)' })
  try {
    if (db.prepare('SELECT id FROM clients WHERE email = ?').get(email))
      return res.status(409).json({ erreur: 'Un compte existe déjà avec cet email' })
    const hash = await bcrypt.hash(password, 10)
    const result = db.prepare('INSERT INTO clients (nom, email, password, telephone) VALUES (?, ?, ?, ?)').run(nom, email, hash, telephone || null)
    const token = jwt.sign({ id: result.lastInsertRowid, email, nom }, SECRET, { expiresIn: '7d' })
    res.status(201).json({ message: '✅ Compte créé !', token, nom, email })
  } catch (err) { res.status(500).json({ erreur: err.message }) }
})

// ─── CONNEXION ───────────────────────────────────────
router.post('/connexion', async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ erreur: 'Email et mot de passe requis' })
  try {
    const client = db.prepare('SELECT * FROM clients WHERE email = ?').get(email)
    if (!client || !(await bcrypt.compare(password, client.password)))
      return res.status(401).json({ erreur: 'Email ou mot de passe incorrect' })
    const token = jwt.sign({ id: client.id, email: client.email, nom: client.nom }, SECRET, { expiresIn: '7d' })
    res.json({ message: '✅ Connexion réussie', token, nom: client.nom, email: client.email })
  } catch (err) { res.status(500).json({ erreur: err.message }) }
})

// ─── PROFIL ──────────────────────────────────────────
router.get('/profil', verifierClient, (req, res) => {
  try {
    const c = db.prepare('SELECT id, nom, email, telephone, photo_profil, created_at FROM clients WHERE id = ?').get(req.client.id)
    if (!c) return res.status(404).json({ erreur: 'Compte introuvable' })
    res.json(c)
  } catch (err) { res.status(500).json({ erreur: err.message }) }
})

// ─── MODIFIER PROFIL ─────────────────────────────────
router.put('/profil', verifierClient, async (req, res) => {
  const { nom, telephone, password } = req.body
  try {
    if (password) {
      if (password.length < 6) return res.status(400).json({ erreur: 'Mot de passe trop court' })
      const hash = await bcrypt.hash(password, 10)
      db.prepare('UPDATE clients SET nom=?, telephone=?, password=? WHERE id=?').run(nom, telephone, hash, req.client.id)
    } else {
      db.prepare('UPDATE clients SET nom=?, telephone=? WHERE id=?').run(nom, telephone, req.client.id)
    }
    res.json({ message: '✅ Profil mis à jour' })
  } catch (err) { res.status(500).json({ erreur: err.message }) }
})

// ─── UPLOAD PHOTO ────────────────────────────────────
router.post('/upload-photo', verifierClient, (req, res, next) => {
  upload.single('photo')(req, res, (err) => {
    if (err) return res.status(400).json({ erreur: err.message })
    if (!req.file) return res.status(400).json({ erreur: 'Aucun fichier reçu' })

    // Supprimer l'ancienne
    const ancien = db.prepare('SELECT photo_profil FROM clients WHERE id=?').get(req.client.id)
    if (ancien?.photo_profil) {
      const p = path.join(__dirname, '..', 'public', ancien.photo_profil)
      if (fs.existsSync(p)) fs.unlinkSync(p)
    }

    const url = `uploads/${req.file.filename}`
    db.prepare('UPDATE clients SET photo_profil=? WHERE id=?').run(url, req.client.id)
    res.json({ message: '✅ Photo mise à jour', photo_profil: url })
  })
})

// ─── MES RÉSERVATIONS ────────────────────────────────
router.get('/mes-reservations', verifierClient, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT r.*,
        CASE WHEN r.type='vehicule' THEN v.nom  WHEN r.type='hotel' THEN h.nom  END AS nom_item,
        CASE WHEN r.type='vehicule' THEN v.image WHEN r.type='hotel' THEN h.image END AS image_item
      FROM reservations r
      LEFT JOIN vehicules v ON r.type='vehicule' AND r.item_id=v.id
      LEFT JOIN hotels h    ON r.type='hotel'    AND r.item_id=h.id
      WHERE r.email_client = ?
      ORDER BY r.created_at DESC
    `).all(req.client.email)
    res.json(rows)
  } catch (err) { res.status(500).json({ erreur: err.message }) }
})

module.exports = { router, verifierClient }
