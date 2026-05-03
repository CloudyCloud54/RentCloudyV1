window.addEventListener('load', () => {
  if (localStorage.getItem('adminToken')) afficherDashboard()
})

async function seConnecter() {
  const email    = document.getElementById('admin-email').value
  const password = document.getElementById('admin-password').value
  const res = await fetch('/admin/login', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ email, password })
  })
  const data = await res.json()
  if (data.token) { localStorage.setItem('adminToken', data.token); afficherDashboard() }
  else document.getElementById('login-erreur').textContent = data.erreur
}

function afficherDashboard() {
  document.getElementById('login-screen').style.display = 'none'
  document.getElementById('dashboard').style.display = 'block'
  chargerStats(); chargerReservations(); chargerVehicules(); chargerHotels()
}

function seDeconnecter() { localStorage.removeItem('adminToken'); window.location.reload() }

function getH() {
  return { 'Content-Type':'application/json', 'Authorization': localStorage.getItem('adminToken') }
}

function afficherSection(nom, el) {
  document.querySelectorAll('.admin-section').forEach(s => s.style.display = 'none')
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'))
  document.getElementById(`section-${nom}`).style.display = 'block'
  el.classList.add('active')
}

// ── STATS ──────────────────────────────────────────────
async function chargerStats() {
  const [rRes, vRes, hRes, cRes] = await Promise.all([
    fetch('/admin/reservations', { headers:getH() }),
    fetch('/admin/vehicules',    { headers:getH() }),
    fetch('/admin/hotels',       { headers:getH() }),
    fetch('/admin/clients',      { headers:getH() })
  ])
  const resas   = await rRes.json()
  const vehics  = await vRes.json()
  const hotels  = await hRes.json()
  const clients = await cRes.json()

  const revenu = Array.isArray(resas) ? resas.reduce((s,r) => s + (r.prix_total||0), 0) : 0
  document.getElementById('s-resa').textContent     = Array.isArray(resas)   ? resas.length   : 0
  document.getElementById('s-revenu').textContent   = revenu.toLocaleString()
  document.getElementById('s-clients').textContent  = Array.isArray(clients) ? clients.length : 0
  document.getElementById('s-vehicules').textContent= Array.isArray(vehics)  ? vehics.length  : 0
}

// ── RÉSERVATIONS ───────────────────────────────────────
async function chargerReservations() {
  const res  = await fetch('/admin/reservations', { headers:getH() })
  const data = await res.json()
  const c    = document.getElementById('tableau-reservations')

  if (!Array.isArray(data) || !data.length) {
    c.innerHTML = `<div style="text-align:center;padding:3rem;color:#94a3b8;background:white;border-radius:16px;">
      <i class="fas fa-inbox" style="font-size:2.5rem;display:block;margin-bottom:0.75rem;"></i>
      Aucune réservation pour le moment.</div>`
    return
  }

  c.innerHTML = `<div style="background:white;border-radius:16px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.07);border:1px solid rgba(0,0,0,0.06);">
    <table class="admin-table">
      <thead><tr>
        <th>#</th><th>Type</th><th>Item</th><th>Client</th><th>Email</th>
        <th>Début</th><th>Fin</th><th>Total</th><th>Action</th>
      </tr></thead>
      <tbody>
        ${data.map(r => `
          <tr id="resa-row-${r.id}">
            <td><strong>#${r.id}</strong></td>
            <td><span class="badge-resa badge-${r.type}">${r.type === 'vehicule' ? '🚗 Véhicule' : '🏨 Hôtel'}</span></td>
            <td><strong>${r.nom_item || '—'}</strong></td>
            <td>${r.nom_client}</td>
            <td style="color:#64748b;font-size:0.85rem;">${r.email_client}</td>
            <td>${r.date_debut}</td>
            <td>${r.date_fin}</td>
            <td><strong style="color:#10b981;">${r.prix_total.toLocaleString()} F</strong></td>
            <td>
              <button onclick="supprimerReservation(${r.id})" class="btn-small btn-danger">
                <i class="fas fa-trash"></i>
              </button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table></div>`
}

async function supprimerReservation(id) {
  if (!confirm(`Supprimer la réservation #${id} ?`)) return
  const res  = await fetch(`/admin/reservations/${id}`, { method:'DELETE', headers:getH() })
  const data = await res.json()
  if (data.message) { document.getElementById(`resa-row-${id}`)?.remove(); chargerStats() }
  else alert(data.erreur)
}

// ── VÉHICULES ──────────────────────────────────────────
async function chargerVehicules() {
  const res  = await fetch('/admin/vehicules', { headers:getH() })
  const data = await res.json()
  const c    = document.getElementById('liste-vehicules')

  c.innerHTML = `<div style="background:white;border-radius:16px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.07);border:1px solid rgba(0,0,0,0.06);">
    <table class="admin-table">
      <thead><tr><th>#</th><th>Nom</th><th>Type</th><th>Prix/jour</th><th>Places</th><th>Statut</th><th>Actions</th></tr></thead>
      <tbody>
        ${data.map(v => `
          <tr id="v-row-${v.id}">
            <td>#${v.id}</td><td><strong>${v.nom}</strong></td><td>${v.type}</td>
            <td>${v.prix_par_jour.toLocaleString()} FCFA</td>
            <td>${v.places} places</td>
            <td><span class="statut ${v.disponible ? 'actif' : 'inactif'}">${v.disponible ? '✅ Actif' : '⏸️ Inactif'}</span></td>
            <td class="actions">
              <button onclick="toggleVehicule(${v.id})" class="btn-small ${v.disponible ? 'btn-warning' : 'btn-success'}">
                ${v.disponible ? 'Désactiver' : 'Activer'}
              </button>
              <button onclick="supprimerVehicule(${v.id})" class="btn-small btn-danger">Supprimer</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table></div>`
}

async function toggleVehicule(id) {
  const res = await fetch(`/admin/vehicules/${id}/desactiver`, { method:'PUT', headers:getH() })
  const d   = await res.json()
  alert(d.message); chargerVehicules(); chargerStats()
}
async function supprimerVehicule(id) {
  if (!confirm('Supprimer ce véhicule ?')) return
  const res = await fetch(`/admin/vehicules/${id}`, { method:'DELETE', headers:getH() })
  const d   = await res.json()
  alert(d.message); chargerVehicules(); chargerStats()
}
async function ajouterVehicule() {
  const body = {
    nom: document.getElementById('v-nom').value,
    type: document.getElementById('v-type').value,
    prix_par_jour: parseFloat(document.getElementById('v-prix').value),
    places: parseInt(document.getElementById('v-places').value)
  }
  if (!body.nom || !body.type || !body.prix_par_jour || !body.places) {
    document.getElementById('v-msg').textContent = '⚠️ Remplissez tous les champs'; return
  }
  const res  = await fetch('/admin/vehicules', { method:'POST', headers:getH(), body:JSON.stringify(body) })
  const data = await res.json()
  const msg  = document.getElementById('v-msg')
  msg.textContent = data.message || data.erreur
  msg.style.color = data.message ? '#10b981' : '#ef4444'
  if (data.message) { ['v-nom','v-type','v-prix','v-places'].forEach(id => document.getElementById(id).value=''); chargerVehicules(); chargerStats() }
}

// ── HÔTELS ─────────────────────────────────────────────
async function chargerHotels() {
  const res  = await fetch('/admin/hotels', { headers:getH() })
  const data = await res.json()
  const c    = document.getElementById('liste-hotels')

  c.innerHTML = `<div style="background:white;border-radius:16px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.07);border:1px solid rgba(0,0,0,0.06);">
    <table class="admin-table">
      <thead><tr><th>#</th><th>Nom</th><th>Ville</th><th>Prix/nuit</th><th>Étoiles</th><th>Statut</th><th>Actions</th></tr></thead>
      <tbody>
        ${data.map(h => `
          <tr id="h-row-${h.id}">
            <td>#${h.id}</td><td><strong>${h.nom}</strong></td><td>${h.ville}</td>
            <td>${h.prix_par_nuit.toLocaleString()} FCFA</td>
            <td>${'★'.repeat(h.etoiles)}${'☆'.repeat(5-h.etoiles)}</td>
            <td><span class="statut ${h.disponible ? 'actif' : 'inactif'}">${h.disponible ? '✅ Actif' : '⏸️ Inactif'}</span></td>
            <td class="actions">
              <button onclick="toggleHotel(${h.id})" class="btn-small ${h.disponible ? 'btn-warning' : 'btn-success'}">
                ${h.disponible ? 'Désactiver' : 'Activer'}
              </button>
              <button onclick="supprimerHotel(${h.id})" class="btn-small btn-danger">Supprimer</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table></div>`
}

async function toggleHotel(id) {
  const res = await fetch(`/admin/hotels/${id}/desactiver`, { method:'PUT', headers:getH() })
  const d   = await res.json()
  alert(d.message); chargerHotels(); chargerStats()
}
async function supprimerHotel(id) {
  if (!confirm('Supprimer cet hôtel ?')) return
  const res = await fetch(`/admin/hotels/${id}`, { method:'DELETE', headers:getH() })
  const d   = await res.json()
  alert(d.message); chargerHotels(); chargerStats()
}
async function ajouterHotel() {
  const body = {
    nom: document.getElementById('h-nom').value,
    ville: document.getElementById('h-ville').value,
    prix_par_nuit: parseFloat(document.getElementById('h-prix').value),
    etoiles: parseInt(document.getElementById('h-etoiles').value)
  }
  if (!body.nom || !body.ville || !body.prix_par_nuit || !body.etoiles) {
    document.getElementById('h-msg').textContent = '⚠️ Remplissez tous les champs'; return
  }
  const res  = await fetch('/admin/hotels', { method:'POST', headers:getH(), body:JSON.stringify(body) })
  const data = await res.json()
  const msg  = document.getElementById('h-msg')
  msg.textContent = data.message || data.erreur
  msg.style.color = data.message ? '#10b981' : '#ef4444'
  if (data.message) { ['h-nom','h-ville','h-prix','h-etoiles'].forEach(id => document.getElementById(id).value=''); chargerHotels(); chargerStats() }
}

// ── CLIENTS ────────────────────────────────────────────
async function chargerClients() {
  const res  = await fetch('/admin/clients', { headers:getH() })
  const data = await res.json()
  const c    = document.getElementById('liste-clients')

  if (!Array.isArray(data) || !data.length) {
    c.innerHTML = `<div style="text-align:center;padding:3rem;color:#94a3b8;background:white;border-radius:16px;">
      <i class="fas fa-users" style="font-size:2.5rem;display:block;margin-bottom:0.75rem;"></i>Aucun client inscrit.</div>`
    return
  }

  c.innerHTML = `<div style="background:white;border-radius:16px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.07);border:1px solid rgba(0,0,0,0.06);">
    <table class="admin-table">
      <thead><tr><th>#</th><th>Nom</th><th>Email</th><th>Téléphone</th><th>Inscrit le</th><th>Actions</th></tr></thead>
      <tbody>
        ${data.map(c => `
          <tr id="client-row-${c.id}">
            <td>#${c.id}</td>
            <td><strong>${c.nom}</strong></td>
            <td style="color:#64748b;font-size:0.85rem;">${c.email}</td>
            <td>${c.telephone || '—'}</td>
            <td>${new Date(c.created_at).toLocaleDateString('fr-FR')}</td>
            <td class="actions">
              <button onclick="resetPassword(${c.id}, '${c.nom}')" class="btn-small btn-warning">
                <i class="fas fa-key"></i> Réinit. mdp
              </button>
              <button onclick="supprimerClient(${c.id})" class="btn-small btn-danger">
                <i class="fas fa-trash"></i>
              </button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table></div>`
}

async function resetPassword(id, nom) {
  const pwd = prompt(`Nouveau mot de passe pour ${nom} (min. 6 caractères) :`)
  if (!pwd) return
  if (pwd.length < 6) { alert('Minimum 6 caractères !'); return }
  const res  = await fetch(`/admin/clients/${id}/reset-password`, {
    method:'PUT', headers:getH(), body:JSON.stringify({ nouveau_password: pwd })
  })
  const data = await res.json()
  alert(data.message || data.erreur)
}

async function supprimerClient(id) {
  if (!confirm('Supprimer ce client définitivement ?')) return
  const res  = await fetch(`/admin/clients/${id}`, { method:'DELETE', headers:getH() })
  const data = await res.json()
  if (data.message) { document.getElementById(`client-row-${id}`)?.remove(); chargerStats() }
  else alert(data.erreur)
}
