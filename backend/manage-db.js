#!/usr/bin/env node
/**
 * ─── SCRIPT DE GESTION DE LA BASE DE DONNÉES ───────────────────────
 * Usage :
 *   node backend/manage-db.js list-users
 *   node backend/manage-db.js list-admins
 *   node backend/manage-db.js reset-password client <id_ou_email> <nouveau_mot_de_passe>
 *   node backend/manage-db.js reset-password admin  <id_ou_email> <nouveau_mot_de_passe>
 *   node backend/manage-db.js create-admin <email> <mot_de_passe>
 *   node backend/manage-db.js stats
 */

require('dotenv').config()
const Database = require('better-sqlite3')
const bcrypt = require('bcrypt')
const path = require('path')

const db = new Database(path.join(__dirname, 'renteasy.db'))
const [,, commande, ...args] = process.argv

async function main() {
  switch (commande) {

    case 'list-users': {
      const clients = db.prepare(
        'SELECT id, nom, email, telephone, created_at FROM clients ORDER BY id'
      ).all()
      if (clients.length === 0) {
        console.log('⚠️  Aucun client enregistré.')
      } else {
        console.log(`\n📋 CLIENTS (${clients.length}) :\n`)
        clients.forEach(c => {
          console.log(`  [${c.id}] ${c.nom} — ${c.email} — ${c.telephone || 'pas de tél'} — inscrit le ${c.created_at}`)
        })
      }
      break
    }

    case 'list-admins': {
      const admins = db.prepare('SELECT id, email FROM admins ORDER BY id').all()
      console.log(`\n🔑 ADMINS (${admins.length}) :\n`)
      admins.forEach(a => console.log(`  [${a.id}] ${a.email}`))
      break
    }

    case 'reset-password': {
      const [cible, identifiant, nouveauMdp] = args
      if (!cible || !identifiant || !nouveauMdp) {
        console.error('Usage : node manage-db.js reset-password <client|admin> <id_ou_email> <nouveau_mdp>')
        process.exit(1)
      }
      if (nouveauMdp.length < 6) {
        console.error('❌ Le mot de passe doit faire au moins 6 caractères')
        process.exit(1)
      }

      const table = cible === 'admin' ? 'admins' : 'clients'
      const isId = /^\d+$/.test(identifiant)
      const row = isId
        ? db.prepare(`SELECT id, email FROM ${table} WHERE id = ?`).get(identifiant)
        : db.prepare(`SELECT id, email FROM ${table} WHERE email = ?`).get(identifiant)

      if (!row) {
        console.error(`❌ ${cible} introuvable : "${identifiant}"`)
        process.exit(1)
      }

      const hash = await bcrypt.hash(nouveauMdp, 10)
      db.prepare(`UPDATE ${table} SET password = ? WHERE id = ?`).run(hash, row.id)
      console.log(`✅ Mot de passe réinitialisé pour ${row.email} (${cible} #${row.id})`)
      break
    }

    case 'create-admin': {
      const [email, mdp] = args
      if (!email || !mdp) {
        console.error('Usage : node manage-db.js create-admin <email> <mot_de_passe>')
        process.exit(1)
      }
      const hash = await bcrypt.hash(mdp, 10)
      try {
        const result = db.prepare('INSERT INTO admins (email, password) VALUES (?, ?)').run(email, hash)
        console.log(`✅ Admin créé : ${email} (id=${result.lastInsertRowid})`)
      } catch (e) {
        console.error(`❌ Erreur : ${e.message}`)
      }
      break
    }

    case 'stats': {
      const s = {
        clients: db.prepare('SELECT COUNT(*) as n FROM clients').get().n,
        admins: db.prepare('SELECT COUNT(*) as n FROM admins').get().n,
        vehicules: db.prepare('SELECT COUNT(*) as n FROM vehicules').get().n,
        hotels: db.prepare('SELECT COUNT(*) as n FROM hotels').get().n,
        reservations: db.prepare('SELECT COUNT(*) as n FROM reservations').get().n,
        ca_total: db.prepare("SELECT COALESCE(SUM(prix_total),0) as t FROM reservations WHERE statut_paiement='paye'").get().t
      }
      console.log('\n📊 STATISTIQUES :\n')
      console.log(`  Clients       : ${s.clients}`)
      console.log(`  Admins        : ${s.admins}`)
      console.log(`  Véhicules     : ${s.vehicules}`)
      console.log(`  Hôtels        : ${s.hotels}`)
      console.log(`  Réservations  : ${s.reservations}`)
      console.log(`  CA payé       : ${s.ca_total.toLocaleString('fr-FR')} FCFA\n`)
      break
    }

    default:
      console.log(`
🛠️  COMMANDES DISPONIBLES :

  node backend/manage-db.js list-users
      → Liste tous les clients

  node backend/manage-db.js list-admins
      → Liste tous les admins

  node backend/manage-db.js reset-password client <id|email> <nouveau_mdp>
      → Réinitialise le mot de passe d'un client

  node backend/manage-db.js reset-password admin <id|email> <nouveau_mdp>
      → Réinitialise le mot de passe d'un admin

  node backend/manage-db.js create-admin <email> <mot_de_passe>
      → Crée un nouveau compte admin

  node backend/manage-db.js stats
      → Affiche les statistiques générales
`)
  }

  db.close()
}

main().catch(err => { console.error(err.message); process.exit(1) })
