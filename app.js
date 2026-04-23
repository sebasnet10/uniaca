'use strict';

/* ============================================================
   DB — IndexedDB
   ============================================================ */
var _db = null;

function dbOpen() {
  if (_db) return Promise.resolve(_db);
  return new Promise(function(resolve, reject) {
    var req = indexedDB.open('UNIACA_DB', 5);
    req.onupgradeneeded = function(e) {
      var db = e.target.result;
      if (!db.objectStoreNames.contains('personal')) {
        var s = db.createObjectStore('personal', { keyPath: 'id' });
        s.createIndex('grado',   'grado',   { unique: false });
        s.createIndex('nombres', 'nombres', { unique: false });
      }
      if (!db.objectStoreNames.contains('instructores'))
        db.createObjectStore('instructores', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('cursos'))
        db.createObjectStore('cursos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('inscripciones')) {
        var ins = db.createObjectStore('inscripciones', { keyPath: 'id' });
        ins.createIndex('cursoId',    'cursoId',    { unique: false });
        ins.createIndex('edicionId',  'edicionId',  { unique: false });
        ins.createIndex('personalId', 'personalId', { unique: false });
      }
      if (!db.objectStoreNames.contains('meta'))
        db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = function(e) { _db = e.target.result; resolve(_db); };
    req.onerror   = function(e) {
      _db = null;
      var del = indexedDB.deleteDatabase('UNIACA_DB');
      del.onsuccess = function() {
        var r2 = indexedDB.open('UNIACA_DB', 5);
        r2.onupgradeneeded = req.onupgradeneeded;
        r2.onsuccess = function(e2) { _db = e2.target.result; resolve(_db); };
        r2.onerror   = function(e2) { reject(e2.target.error); };
      };
      del.onerror = function() { reject(e.target.error); };
    };
    req.onblocked = function() { if (_db) { _db.close(); _db = null; } };
  });
}

function dbGetAll(store) {
  return dbOpen().then(function(db) {
    return new Promise(function(res, rej) {
      var req = db.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = function() { res(req.result); };
      req.onerror   = function() { rej(req.error); };
    });
  });
}

function dbPut(store, record) {
  return dbOpen().then(function(db) {
    return new Promise(function(res, rej) {
      var req = db.transaction(store, 'readwrite').objectStore(store).put(record);
      req.onsuccess = function() { res(req.result); };
      req.onerror   = function() { rej(req.error); };
    });
  });
}

function dbDelete(store, id) {
  return dbOpen().then(function(db) {
    return new Promise(function(res, rej) {
      var req = db.transaction(store, 'readwrite').objectStore(store).delete(id);
      req.onsuccess = function() { res(); };
      req.onerror   = function() { rej(req.error); };
    });
  });
}

function dbBulkLoad(store, records) {
  return dbOpen().then(function(db) {
    return new Promise(function(res, rej) {
      var tx = db.transaction(store, 'readwrite');
      var st = tx.objectStore(store);
      records.forEach(function(r) { st.put(r); });
      tx.oncomplete = function() { res(records.length); };
      tx.onerror    = function() { rej(tx.error); };
    });
  });
}

function dbCount(store) {
  return dbOpen().then(function(db) {
    return new Promise(function(res, rej) {
      var req = db.transaction(store, 'readonly').objectStore(store).count();
      req.onsuccess = function() { res(req.result); };
      req.onerror   = function() { rej(req.error); };
    });
  });
}

/* ============================================================
   UI
   ============================================================ */
function toast(msg, tipo, dur) {
  tipo = tipo || 'success'; dur = dur || 3200;
  var c  = document.getElementById('toast-container');
  var el = document.createElement('div');
  el.className = 'toast ' + tipo;
  var ico = { success:'✓', error:'✕', info:'ℹ' };
  el.innerHTML = '<span>' + (ico[tipo]||'•') + '</span> ' + msg;
  c.appendChild(el);
  setTimeout(function() {
    el.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(function() { el.remove(); }, 300);
  }, dur);
}

function abrirModal(id)  { var e = document.getElementById(id); if (e) e.classList.add('open'); }
function cerrarModal(id) { var e = document.getElementById(id); if (e) e.classList.remove('open'); }

document.addEventListener('click', function(e) {
  if (e.target.classList.contains('modal-overlay')) e.target.classList.remove('open');
});

function mostrarSeccion(id) {
  ['menu-section','instructores-section','personal-section','cursos-section'].forEach(function(s) {
    var el = document.getElementById(s);
    if (el) el.style.display = (s === id) ? 'block' : 'none';
  });
  document.querySelectorAll('.topbar-btn').forEach(function(b) { b.classList.remove('active'); });
  var mapa = { 'menu-section':'nav-menu', 'instructores-section':'nav-instructores', 'personal-section':'nav-personal', 'cursos-section':'nav-cursos' };
  var nb = document.getElementById(mapa[id]);
  if (nb) nb.classList.add('active');
}

function mostrarApp() {
  var l = document.getElementById('login-section');
  var m = document.getElementById('main-content');
  var t = document.getElementById('topbar');
  if (l) l.style.display = 'none';
  if (m) m.style.display = 'block';
  if (t) t.style.display = 'flex';
  var u = document.getElementById('topbar-user');
  if (u) u.textContent = sessionStorage.getItem('uniaca_user') || '';
  ['menu-section','instructores-section','personal-section','cursos-section'].forEach(function(s) {
    var el = document.getElementById(s); if (el) el.style.display = 'none';
  });
}

/* ============================================================
   AUTH
   ============================================================ */
var USUARIOS = [
  { user:'admin',   pass:'1234',       rol:'admin'   },
  { user:'admin',   pass:'dinoes2026', rol:'admin'   },
  { user:'uniaca',  pass:'uniaca123',  rol:'lectura' },
  { user:'coronel', pass:'oliva2026',  rol:'admin'   },
];

function acceder() {
  var u = ((document.getElementById('userInput')||{}).value||'').trim().toLowerCase();
  var p = ((document.getElementById('passInput')||{}).value||'').trim();
  var m = USUARIOS.find(function(x) { return x.user===u && x.pass===p; });
  if (m) {
    sessionStorage.setItem('uniaca_user', u.toUpperCase());
    sessionStorage.setItem('uniaca_rol',  m.rol);
    mostrarApp();
    App.init();
  } else {
    var e = document.getElementById('login-error');
    if (e) e.textContent = 'Usuario o contraseña incorrectos.';
    setTimeout(function() { var e2 = document.getElementById('login-error'); if (e2) e2.textContent=''; }, 3000);
  }
}

function verificarSesion() { return !!sessionStorage.getItem('uniaca_user'); }
function salir() { sessionStorage.clear(); location.reload(); }

/* ============================================================
   JERARQUÍA PNP
   ============================================================ */
var JERARQUIA = [
  { label:'GRAL.',   orden:1,  clase:'rank-general',    nombre:'General PNP'          },
  { label:'TGRAL.',  orden:2,  clase:'rank-general',    nombre:'Tte. General PNP'     },
  { label:'CRNL.',   orden:4,  clase:'rank-coronel',    nombre:'Coronel PNP'          },
  { label:'CMDTE.',  orden:5,  clase:'rank-comandante', nombre:'Comandante PNP'       },
  { label:'MAY. S',  orden:6,  clase:'rank-mayor',      nombre:'Mayor S PNP'          },
  { label:'MAY.',    orden:6,  clase:'rank-mayor',      nombre:'Mayor PNP'            },
  { label:'CAP.',    orden:7,  clase:'rank-capitan',    nombre:'Capitán PNP'          },
  { label:'TNTE.',   orden:8,  clase:'rank-teniente',   nombre:'Teniente PNP'         },
  { label:'ALFZ.',   orden:9,  clase:'rank-alferez',    nombre:'Alférez PNP'          },
  { label:'SS',      orden:10, clase:'rank-suboficial', nombre:'Sub. Superior PNP'    },
  { label:'SB',      orden:11, clase:'rank-suboficial', nombre:'Sub. Brigadier PNP'   },
  { label:'ST1',     orden:12, clase:'rank-suboficial', nombre:'Sub. Técnico 1ra PNP' },
  { label:'ST2',     orden:13, clase:'rank-suboficial', nombre:'Sub. Técnico 2da PNP' },
  { label:'ST3',     orden:14, clase:'rank-suboficial', nombre:'Sub. Técnico 3ra PNP' },
  { label:'S1',      orden:15, clase:'rank-suboficial', nombre:'Sub. 1ra PNP'         },
  { label:'S2',      orden:16, clase:'rank-suboficial', nombre:'Sub. 2da PNP'         },
  { label:'S3 S.',   orden:17, clase:'rank-suboficial', nombre:'Sub. 3ra S. PNP'      },
  { label:'S3',      orden:17, clase:'rank-suboficial', nombre:'Sub. 3ra PNP'         },
  { label:'EC. TE.', orden:18, clase:'rank-civil',      nombre:'Emp. Civil Técnico'   },
  { label:'EC. AA.', orden:18, clase:'rank-civil',      nombre:'Emp. Civil Auxiliar'  },
  { label:'EC. PC.', orden:18, clase:'rank-civil',      nombre:'Emp. Civil Prof.'     },
  { label:'EC.',     orden:18, clase:'rank-civil',      nombre:'Empleado Civil'       },
  { label:'CAS',     orden:19, clase:'rank-civil',      nombre:'CAS'                  },
];

function getJerarquia(grado) {
  if (!grado) return { orden:99, clase:'rank-suboficial', nombre:'Sin Grado' };
  var g = grado.trim().toUpperCase();
  return JERARQUIA.find(function(j){ return g===j.label; })
      || JERARQUIA.find(function(j){ return g.startsWith(j.label+' ') || g.startsWith(j.label); })
      || { orden:99, clase:'rank-suboficial', nombre:g };
}

function ordenarPorJerarquia(lista) {
  return lista.slice().sort(function(a,b) {
    var oa = getJerarquia(a.grado||a.rango).orden;
    var ob = getJerarquia(b.grado||b.rango).orden;
    if (oa!==ob) return oa-ob;
    return (a.nombres||a.nombre||'').localeCompare(b.nombres||b.nombre||'');
  });
}

function clrJerarq(clase) {
  return { 'rank-general':'#1a1a4e','rank-coronel':'#003a70','rank-comandante':'#1a5276',
           'rank-mayor':'#054f4b','rank-capitan':'#1a6632','rank-teniente':'#3a6611',
           'rank-alferez':'#7b5e00','rank-suboficial':'#6b3a1a','rank-civil':'#555' }[clase] || '#888';
}

/* ============================================================
   CATÁLOGO DE CURSOS (compartido Cursos + App)
   ============================================================ */
var IMG_CURSO = 'imagenes/cursos_imagenes/';

var CATALOGO_CURSOS = [
  { id:'contra',    nombre:'CURSO ANTITERRORISTA (CONTRA)',                     acronimo:'CONTRA',    logo:IMG_CURSO+'CONTRA.png',             logoFB:'🛡️', desc:'Lucha contraterrorista PNP',           ediciones:[] },
  { id:'caoe',      nombre:'CURSO AVANZADO DE OPERACIONES ESPECIALES',          acronimo:'CAOE',      logo:IMG_CURSO+'AVANZADO.png',           logoFB:'⚡',  desc:'Avanzado en Lucha Contraterrorista',   ediciones:[{id:'caoe_2008',nombre:'1ER CAOE',fechaInicio:'04FEB2008',fechaFin:'15MAR2008',participantes:[]}] },
  { id:'brechas',   nombre:'CURSO DE BRECHAS Y DEMOLICIONES',                   acronimo:'BRECHAS',   logo:IMG_CURSO+'DEMOLICIONES.jpeg',      logoFB:'💥',  desc:'Brechas y demoliciones',               ediciones:[{id:'brechas_2017',nombre:'BRECHAS 2017',fechaInicio:'2017',fechaFin:'2017',participantes:[]}] },
  { id:'divcomin1', nombre:'DESTRUCCIÓN ESTRUCTURAS – INTERDICCIÓN MINERÍA I',  acronimo:'DIVCOMIN-1',logo:IMG_CURSO+'DIVCOMIN SIN FONDO.png', logoFB:'⛏️', desc:'Interdicción minería/tala ilegal',      ediciones:[{id:'dc1_e1',nombre:'DIVCOMIN I – 1RA ED.',fechaInicio:'',fechaFin:'',participantes:[]}] },
  { id:'divcomin2', nombre:'DESTRUCCIÓN ESTRUCTURAS – INTERDICCIÓN MINERÍA II', acronimo:'DIVCOMIN-2',logo:IMG_CURSO+'DIVCOMIN SIN FONDO.png', logoFB:'⛏️', desc:'Interdicción minería/tala ilegal 2',    ediciones:[{id:'dc2_e1',nombre:'DIVCOMIN II – 1RA ED.',fechaInicio:'',fechaFin:'',participantes:[]}] },
  { id:'codir',     nombre:'CURSO CODIR (DIVOOP)',                               acronimo:'CODIR',     logo:IMG_CURSO+'MROP - DIVOOP.png',      logoFB:'🎖️', desc:'DIVOOP – Curso CODIR',                  ediciones:[{id:'codir_e1',nombre:'CODIR – 1RA ED.',fechaInicio:'',fechaFin:'',participantes:[]}] },
  { id:'omrop',     nombre:'CURSO OMROP (DIVOOP)',                               acronimo:'OMROP',     logo:IMG_CURSO+'OPERACIONES URBANAS.jpg',logoFB:'🎯', desc:'DIVOOP – Curso OMROP',                  ediciones:[{id:'omrop_e1',nombre:'OMROP – 1RA ED.',fechaInicio:'',fechaFin:'',participantes:[]},{id:'omrop_e2',nombre:'OMROP – 2DA ED.',fechaInicio:'',fechaFin:'',participantes:[]}] },
  { id:'franco',    nombre:'CURSO DE FRANCOTIRADORES',                           acronimo:'FRANCO',    logo:IMG_CURSO+'FRANCO.jpeg',            logoFB:'🔭', desc:'5 relaciones',                          ediciones:Array.from({length:5},function(_,i){return{id:'franco_e'+(i+1),nombre:'FRANCO – REL.'+(i+1),fechaInicio:'',fechaFin:'',participantes:[]};}) },
  { id:'para',      nombre:'CURSO DE PARACAIDISMO',                              acronimo:'PARA',      logo:IMG_CURSO+'PARACAIDISMO.jpeg',      logoFB:'🪂', desc:'~25 relaciones',                        ediciones:Array.from({length:25},function(_,i){return{id:'para_e'+(i+1),nombre:'PARA – REL.'+(i+1),fechaInicio:'',fechaFin:'',participantes:[]};}) },
  { id:'rescate',   nombre:'CURSO DE RESCATE',                                   acronimo:'RESCATE',   logo:IMG_CURSO+'RESCATE.jpg',            logoFB:'🚑', desc:'~12 relaciones',                        ediciones:Array.from({length:12},function(_,i){return{id:'rescate_e'+(i+1),nombre:'RESCATE – REL.'+(i+1),fechaInicio:'',fechaFin:'',participantes:[]};}) },
];

function logoFallback(c) {
  return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56'%3E%3Ccircle cx='28' cy='28' r='28' fill='%23054f4b'/%3E%3Ctext x='28' y='36' text-anchor='middle' font-size='24' fill='white'%3E" + encodeURIComponent(c.logoFB) + "%3C/text%3E%3C/svg%3E";
}

/* ============================================================
   EXPORTAR PDF (window.print con estilos de impresión)
   ============================================================ */
function exportarPDF(seccion) {
  // Asegurar que la sección activa sea visible para print
  var el = document.getElementById(seccion + '-section');
  if (el) el.style.display = 'block';
  var titulo = { instructores:'Organigrama de Instructores UNIACA', personal:'Personal DINOES PNP', cursos:'Relación de Cursos UNIACA' }[seccion] || 'UNIACA';
  document.title = titulo + ' — ' + new Date().toLocaleDateString('es-PE');
  window.print();
  document.title = 'UNIACA DINOES PNP';
}

/* ============================================================
   RESETEAR BD
   ============================================================ */
function resetearBD() {
  if (!confirm('¿Resetear la base de datos local?\nSe eliminarán los instructores agregados manualmente. El personal se recargará desde personal_data.js.')) return;
  _db = null;
  var req = indexedDB.deleteDatabase('UNIACA_DB');
  req.onsuccess = function() { toast('BD reseteada. Recargando…', 'info', 2000); setTimeout(function(){ location.reload(); }, 2000); };
  req.onerror   = function() { toast('Error al resetear. Cierre otras pestañas e intente.', 'error'); };
}

/* ============================================================
   MÓDULO: INSTRUCTORES
   ============================================================ */
var Instructores = (function() {
  var _lista = [];
  var _zoom  = 1;
  var IMG_INST = 'imagenes/instructores/';

  var _DEFAULT = [
    { id:1, nombre:'OLIVA ANGULO, VICTOR ALBERTO', cargo:'Jefe UNIACA',       rango:'CRNL.', foto:IMG_INST+'coronel-oliva.jpg' },
    { id:2, nombre:'WONG LOYOLA, JORGE MANUEL',    cargo:'Instructor de Área', rango:'SS',    foto:IMG_INST+'wong-loyola.jpg'    },
    { id:3, nombre:'UNOCC YANA, ANDRES FORTUNATO', cargo:'Instructor de Área', rango:'SS',    foto:IMG_INST+'unocc-yana.jpg'     },
  ];

  var FB = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='90'%3E%3Ccircle cx='45' cy='45' r='45' fill='%231e2d3d'/%3E%3Ctext x='45' y='62' text-anchor='middle' font-size='44' fill='%23546e8a'%3E%F0%9F%91%A4%3C/text%3E%3C/svg%3E";

  async function init() {
    mostrarSeccion('instructores-section');
    var cont = document.getElementById('lista-instructores');
    if (cont) cont.innerHTML = '<div class="loading-indicator"><div class="spinner"></div><br>Cargando organigrama…</div>';
    try {
      await dbOpen();
      if (await dbCount('instructores') === 0) await dbBulkLoad('instructores', _DEFAULT);
      _lista = await dbGetAll('instructores');
    } catch(e) {
      console.warn('DB error instructores:', e);
      _lista = _DEFAULT.slice();
    }
    _render();
  }

  function _render() {
    var cont = document.getElementById('lista-instructores');
    if (!cont) return;

    if (!_lista || _lista.length === 0) {
      cont.innerHTML = '<p style="color:var(--muted);padding:40px;text-align:center;">No hay instructores. Use "+ Nuevo".</p>';
      _stat(); return;
    }

    // Ordenar por jerarquía — CORONEL (CRNL.) primero
    var ordenados = ordenarPorJerarquia(_lista.map(function(i) { return Object.assign({}, i, {grado: i.rango}); }));

    // Agrupar por nivel
    var grupos = {};
    ordenados.forEach(function(p) {
      var k = getJerarquia(p.rango).orden;
      if (!grupos[k]) grupos[k] = [];
      grupos[k].push(p);
    });
    var niveles = Object.keys(grupos).sort(function(a,b){return+a-+b;}).map(function(k){return grupos[k];});

    var html = '<div class="org-scale-wrap"><div class="org-tree" id="orgTreeInner" style="transform-origin:top center;transform:scale('+_zoom+');transition:transform 0.2s;">';

    niveles.forEach(function(nivel, ni) {
      var last = ni === niveles.length - 1;
      if (ni===0 && nivel.length===1) {
        html += _nodo(nivel[0], true);
        if (!last) html += '<div class="org-connector-down"></div>';
      } else {
        if (nivel.length===1) {
          html += '<div class="org-connector-down"></div>' + _nodo(nivel[0], false);
        } else {
          html += '<div class="org-children-row">';
          nivel.forEach(function(p) {
            html += '<div class="org-child-col"><div class="org-connector-down"></div>' + _nodo(p, false) + '</div>';
          });
          html += '</div>';
        }
        if (!last) html += '<div class="org-connector-down"></div>';
      }
    });

    html += '</div></div>';
    cont.innerHTML = html;
    _stat();
  }

  function _nodo(inst, esRaiz) {
    var j    = getJerarquia(inst.rango);
    var root = esRaiz ? ' root-node' : '';
    var adm  = sessionStorage.getItem('uniaca_rol') !== 'lectura';
    var src  = inst.foto || FB;

    // Intentar .jpg .jpeg .png si la imagen falla
    var alts = [src];
    if (inst.foto) {
      alts.push(inst.foto.replace(/\.(jpg|jpeg|png)$/i,'.jpg'));
      alts.push(inst.foto.replace(/\.(jpg|jpeg|png)$/i,'.jpeg'));
      alts.push(inst.foto.replace(/\.(jpg|jpeg|png)$/i,'.png'));
    }
    alts.push(FB);
    var onerr = "var t=this,a="+JSON.stringify(alts)+",i=(t._i=((t._i||0)+1));i<a.length?t.src=a[i]:t.src='"+FB+"';t.onerror=null;";

    return '<div class="org-node'+root+'">'
      +'<div class="org-node-top-stripe '+j.clase+'"></div>'
      +'<div class="org-stripe-txt">UNIACA · DINOES</div>'
      +'<div class="org-photo-ring">'
      +'<img class="org-node-photo" src="'+src+'" onerror="'+onerr+'" alt="'+inst.nombre+'">'
      +'</div>'
      +'<div class="org-node-body">'
      +'<div class="org-rango-pill '+j.clase+'">'+inst.rango+'</div>'
      +'<div class="org-nombre">'+inst.nombre+'</div>'
      +'<div class="org-cargo">'+inst.cargo+'</div>'
      +'</div>'
      +(adm?'<div class="org-node-footer">'
        +'<button class="org-btn-edit" onclick="Instructores.editarModal('+inst.id+')">✏️ Editar</button>'
        +'<button class="org-btn-del"  onclick="Instructores.eliminar('+inst.id+')">🗑 Eliminar</button>'
        +'</div>':'')
      +'</div>';
  }

  function _stat() {
    var el = document.getElementById('stat-instructores');
    if (el) el.textContent = _lista.length;
  }

  function zoom(d) {
    _zoom = Math.min(1.8, Math.max(0.3, _zoom+d));
    var t = document.getElementById('orgTreeInner');
    if (t) t.style.transform = 'scale('+_zoom+')';
  }

  function resetZoom() {
    _zoom = 1;
    var t = document.getElementById('orgTreeInner');
    if (t) t.style.transform = 'scale(1)';
  }

  function buscar() {
    var q = ((document.getElementById('searchInst')||{}).value||'').trim().toLowerCase();
    document.querySelectorAll('.org-node').forEach(function(n) {
      n.style.opacity = (!q || n.innerText.toLowerCase().includes(q)) ? '1' : '0.15';
    });
  }

  function abrirNuevo() {
    document.getElementById('instModalTitle').textContent = 'Nuevo Instructor';
    ['i_nombre','i_cargo','i_rango','i_foto','i_editId'].forEach(function(id){ var e=document.getElementById(id); if(e) e.value=''; });
    abrirModal('modalInst');
  }

  function editarModal(id) {
    var inst = _lista.find(function(i){return i.id===id;});
    if (!inst) return;
    document.getElementById('instModalTitle').textContent = 'Editar Instructor';
    document.getElementById('i_nombre').value = inst.nombre||'';
    document.getElementById('i_cargo').value  = inst.cargo||'';
    document.getElementById('i_rango').value  = inst.rango||'';
    document.getElementById('i_foto').value   = inst.foto||'';
    document.getElementById('i_editId').value = inst.id;
    abrirModal('modalInst');
  }

  async function guardar() {
    var n  = ((document.getElementById('i_nombre')||{}).value||'').trim();
    var c  = ((document.getElementById('i_cargo') ||{}).value||'').trim();
    var r  = ((document.getElementById('i_rango') ||{}).value||'').trim();
    var fv = ((document.getElementById('i_foto')  ||{}).value||'').trim();
    var eid= ((document.getElementById('i_editId')||{}).value||'');
    if (!n||!c) { toast('Complete nombre y cargo.','error'); return; }
    var foto = (fv && !fv.includes('/') && !fv.startsWith('http')) ? 'imagenes/instructores/'+fv : fv;
    if (eid) {
      var d = {id:+eid, nombre:n.toUpperCase(), cargo:c.toUpperCase(), rango:r.toUpperCase(), foto:foto};
      await dbPut('instructores', d);
      var ix = _lista.findIndex(function(i){return i.id===+eid;});
      if (ix>=0) _lista[ix]=d;
      toast('Instructor actualizado.','success');
    } else {
      var nw = {id:Date.now(), nombre:n.toUpperCase(), cargo:c.toUpperCase(), rango:r.toUpperCase(), foto:foto};
      await dbPut('instructores', nw);
      _lista.push(nw);
      toast('Instructor registrado.','success');
    }
    _render(); cerrarModal('modalInst');
  }

  async function eliminar(id) {
    var inst = _lista.find(function(i){return i.id===id;});
    if (!inst||!confirm('¿Eliminar a '+inst.nombre+'?')) return;
    await dbDelete('instructores', id);
    _lista = _lista.filter(function(i){return i.id!==id;});
    _render(); toast('Instructor eliminado.','error');
  }

  return { init, zoom, resetZoom, buscar, abrirNuevo, editarModal, guardar, eliminar };
})();

/* ============================================================
   MÓDULO: PERSONAL
   ============================================================ */
var Personal = (function() {
  var _todos    = [];
  var _filtrado = [];
  var _pagina   = 1;
  var _filas    = 50;
  var _editId   = null;

  async function init() {
    mostrarSeccion('personal-section');
    var ldg = document.getElementById('loading-personal');
    var tw  = document.getElementById('table-wrap');
    if (ldg) ldg.style.display = 'block';
    if (tw)  tw.style.display  = 'none';

    try {
      await dbOpen();
      var cnt = await dbCount('personal');
      if (cnt===0 && typeof PERSONAL_DATA!=='undefined' && PERSONAL_DATA.length>0) {
        toast('Cargando '+PERSONAL_DATA.length+' efectivos…','info',7000);
        for (var i=0; i<PERSONAL_DATA.length; i+=500)
          await dbBulkLoad('personal', PERSONAL_DATA.slice(i,i+500));
      }
      _todos = await dbGetAll('personal');
    } catch(e) {
      console.warn('DB error personal:', e);
      if (typeof PERSONAL_DATA!=='undefined') {
        _todos = PERSONAL_DATA.slice();
        toast('Modo sin caché ('+_todos.length+' efectivos).','info');
      }
    }

    if (ldg) ldg.style.display = 'none';
    if (tw)  tw.style.display  = '';
    buscar();
  }

  function buscar() {
    var q  = ((document.getElementById('searchPers') ||{}).value||'').trim().toLowerCase();
    var fc = ((document.getElementById('filterCurso')||{}).value||'');
    var fg = ((document.getElementById('filterGrado')||{}).value||'');
    var fd = ((document.getElementById('filterDenom')||{}).value||'').trim().toLowerCase();

    _filtrado = _todos.filter(function(p) {
      var txt = (p.grado+' '+p.nombres+' '+p.cip+' '+p.dni+' '+p.labor+' '+p.denom).toLowerCase();
      var mq  = !q  || txt.includes(q);
      var mc  = !fc || (fc==='con'&&p.contra&&p.contra!=='NO TIENE') || (fc==='sin'&&(!p.contra||p.contra==='NO TIENE'));
      var mg  = !fg || (p.grado||'').toUpperCase()===fg.toUpperCase();
      var md  = !fd || (p.denom||'').toLowerCase().includes(fd);
      return mq&&mc&&mg&&md;
    });

    _filtrado = ordenarPorJerarquia(_filtrado);
    _pagina   = 1;
    _render();
  }

  function sortBy() { buscar(); }

  function _render() {
    var total = _filtrado.length;
    var tpag  = Math.ceil(total/_filas)||1;
    if (_pagina>tpag) _pagina=tpag;
    var ini  = (_pagina-1)*_filas;
    var pag  = _filtrado.slice(ini, ini+_filas);
    var tbody = document.getElementById('bodyPers');
    if (!tbody) return;

    var adm = sessionStorage.getItem('uniaca_rol')!=='lectura';

    if (!pag.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:32px;">Sin resultados.</td></tr>';
    } else {
      tbody.innerHTML = pag.map(function(p,idx) {
        var j    = getJerarquia(p.grado);
        var dot  = '<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:'+clrJerarq(j.clase)+';margin-right:4px;vertical-align:middle;flex-shrink:0;"></span>';
        var badge= (p.contra&&p.contra!=='NO TIENE')
          ? '<span class="badge badge-contra">✓ '+p.contra+'</span>'
          : '<span class="badge badge-none">Sin curso</span>';
        var acc  = '<div class="acciones-cell">'
          +'<button class="btn-icon btn-icon-ver"  onclick="Personal.verDetalle('+p.id+')" title="Ver">👁</button>'
          +(adm ? '<button class="btn-icon btn-icon-edit" onclick="Personal.editar('+p.id+')"     title="Editar">✏️</button>'
                + '<button class="btn-icon btn-icon-del"  onclick="Personal.eliminar('+p.id+')"   title="Eliminar">🗑</button>' : '')
          +'</div>';
        return '<tr>'
          +'<td style="color:var(--muted);font-size:.7rem;text-align:center;">'+(ini+idx+1)+'</td>'
          +'<td style="white-space:nowrap;">'+dot+(p.grado||'—')+'</td>'
          +'<td style="font-weight:600;">'+(p.nombres||'—')+'</td>'
          +'<td class="col-cip">'+(p.cip||'—')+'</td>'
          +'<td>'+(p.dni||'—')+'</td>'
          +'<td class="col-labor" style="font-size:.78rem;color:var(--muted);">'+(p.denom||'—')+'</td>'
          +'<td>'+badge+'</td>'
          +'<td>'+acc+'</td>'
          +'</tr>';
      }).join('');
    }

    var ctr = document.getElementById('totalCounter');
    if (ctr) ctr.textContent = total.toLocaleString()+' efectivos';
    var pi = document.getElementById('page-info');
    if (pi) pi.textContent = 'Pág. '+_pagina+' / '+tpag;
    _pag(tpag);
  }

  function _pag(tp) {
    var c = document.getElementById('page-controls');
    if (!c) return;
    var h = '<button class="page-btn" onclick="Personal.irPagina('+(_pagina-1)+')" '+(_pagina===1?'disabled':'')+'>‹</button>';
    var r = 2;
    for (var i=1;i<=tp;i++) {
      if (i===1||i===tp||(i>=_pagina-r&&i<=_pagina+r))
        h+='<button class="page-btn '+(i===_pagina?'active':'')+'" onclick="Personal.irPagina('+i+')">' +i+'</button>';
      else if (i===_pagina-r-1||i===_pagina+r+1)
        h+='<button class="page-btn" disabled>…</button>';
    }
    h+='<button class="page-btn" onclick="Personal.irPagina('+(_pagina+1)+')" '+(_pagina>=tp?'disabled':'')+'>›</button>';
    c.innerHTML = h;
  }

  function irPagina(n) {
    var tp = Math.ceil(_filtrado.length/_filas)||1;
    if (n<1||n>tp) return;
    _pagina=n; _render();
  }

  function cambiarFilas() {
    _filas = parseInt((document.getElementById('rowsPerPage')||{value:'50'}).value,10);
    _pagina=1; _render();
  }

  function abrirNuevo() {
    _editId=null;
    document.getElementById('modalPersTitle').textContent='Nuevo Efectivo';
    ['p_grado','p_nombres','p_cip','p_dni','p_labor','p_denom','p_fnac','p_finc','p_cel','p_otros','p_contra_detail'].forEach(function(id){var e=document.getElementById(id);if(e)e.value='';});
    var s=document.getElementById('p_contra');if(s)s.value='NO TIENE';
    _tc(false); abrirModal('modalPers');
  }

  function editar(id) {
    var p=_todos.find(function(x){return x.id===id;});
    if(!p) return;
    _editId=id;
    document.getElementById('modalPersTitle').textContent='Editar Efectivo';
    ['grado','nombres','cip','dni','labor','denom','fnac','finc','cel','otros'].forEach(function(k){var e=document.getElementById('p_'+k);if(e)e.value=p[k]||'';});
    var tiene=p.contra&&p.contra!=='NO TIENE';
    document.getElementById('p_contra').value=tiene?'SI':'NO TIENE';
    document.getElementById('p_contra_detail').value=tiene?p.contra:'';
    _tc(tiene); abrirModal('modalPers');
  }

  async function guardar() {
    function v(id,up){var e=document.getElementById(id);var x=(e?e.value.trim():'');return up?x.toUpperCase():x;}
    var cv=v('p_contra',false); var cd=v('p_contra_detail',true);
    var data={
      grado:v('p_grado',true), nombres:v('p_nombres',true), cip:v('p_cip',false), dni:v('p_dni',false),
      labor:v('p_labor',true), denom:v('p_denom',true), fnac:v('p_fnac',false), finc:v('p_finc',false),
      cel:v('p_cel',false), contra:cv==='SI'?(cd||'SI'):'NO TIENE', otros:v('p_otros',true),
    };
    if(!data.nombres){toast('El nombre es obligatorio.','error');return;}
    if(_editId){data.id=_editId;await dbPut('personal',data);var ix=_todos.findIndex(function(p){return p.id===_editId;});if(ix>=0)_todos[ix]=data;toast('Actualizado.','success');}
    else{data.id=Date.now();await dbPut('personal',data);_todos.push(data);toast('Registrado.','success');}
    buscar(); cerrarModal('modalPers');
  }

  async function eliminar(id) {
    var p=_todos.find(function(x){return x.id===id;});
    if(!p||!confirm('¿Eliminar a '+p.nombres+'?'))return;
    await dbDelete('personal',id);
    _todos=_todos.filter(function(x){return x.id!==id;});
    _filtrado=_filtrado.filter(function(x){return x.id!==id;});
    _render(); toast('Eliminado.','error');
  }

  function verDetalle(id) {
    var p=_todos.find(function(x){return x.id===id;});
    if(!p)return;
    var j=getJerarquia(p.grado);
    var filas=[
      ['Grado PNP',p.grado||'—'],['Apellidos y Nombres',p.nombres||'—'],
      ['CIP',p.cip||'—'],['DNI',p.dni||'—'],['Labor',p.labor||'—'],
      ['Unidad / Denom.',p.denom||'—'],['Celular',p.cel||'—'],
      ['F. Nacimiento',p.fnac||'—'],['F. Incorporación',p.finc||'—'],
      ['Curso CONTRA',p.contra||'NO TIENE'],['Tipo sangre / Ref',p.otros||'—'],
    ];
    document.getElementById('detalleContenido').innerHTML=
      '<div style="display:flex;align-items:center;gap:10px;padding-bottom:12px;margin-bottom:12px;border-bottom:2px solid #f0f2f5;">'
      +'<div style="width:10px;height:44px;border-radius:3px;background:'+clrJerarq(j.clase)+';flex-shrink:0;"></div>'
      +'<div><div style="font-family:\'Barlow Condensed\',sans-serif;font-weight:800;font-size:.82rem;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;">'+j.nombre+'</div>'
      +'<div style="font-weight:700;font-size:.95rem;">'+p.nombres+'</div></div></div>'
      +filas.map(function(r){return'<div class="detail-row"><span class="detail-key">'+r[0]+'</span><span class="detail-val">'+r[1]+'</span></div>';}).join('');
    abrirModal('modalDetalle');
  }

  function _tc(show){var e=document.getElementById('contra_detail_group');if(e)e.style.display=show?'block':'none';}
  function onChangeCursoContra(){_tc((document.getElementById('p_contra')||{}).value==='SI');}
  function getTotales(){var c=_todos.filter(function(p){return p.contra&&p.contra!=='NO TIENE';}).length;return{total:_todos.length,conCurso:c};}

  return { init, buscar, sortBy, cambiarFilas, irPagina, abrirNuevo, editar, guardar, eliminar, verDetalle, onChangeCursoContra, getTotales };
})();

/* ============================================================
   MÓDULO: CURSOS
   ============================================================ */
var Cursos = (function() {
  var _activo    = null;
  var _edicion   = null;
  var _inscrips  = [];
  var _personal  = [];

  async function init() {
    mostrarSeccion('cursos-section');
    try {
      _personal = await dbGetAll('personal');
      _inscrips = await dbGetAll('inscripciones');
    } catch(e) {
      if (typeof PERSONAL_DATA!=='undefined') _personal = PERSONAL_DATA.slice();
    }
    _chips(); _resultado();
  }

  function _chips() {
    var c = document.getElementById('cursos-chips-cont');
    if (!c) return;
    c.innerHTML = CATALOGO_CURSOS.map(function(cur) {
      var act = (_activo&&_activo.id===cur.id)?' active':'';
      return '<div class="curso-chip'+act+'" onclick="Cursos.seleccionarCurso(\''+cur.id+'\')">'
        +'<img class="curso-chip-logo" src="'+cur.logo+'" onerror="this.onerror=null;this.src=\''+logoFallback(cur)+'\'" alt="'+cur.acronimo+'">'
        +'<span>'+cur.acronimo+'</span>'
        +'</div>';
    }).join('');
  }

  function seleccionarCurso(id) {
    _activo  = CATALOGO_CURSOS.find(function(c){return c.id===id;})||null;
    _edicion = _activo&&_activo.ediciones&&_activo.ediciones[0]?_activo.ediciones[0]:null;
    _chips(); _resultado();
  }

  function seleccionarEdicion(edId) {
    if (!_activo) return;
    _edicion = _activo.ediciones.find(function(e){return e.id===edId;})||null;
    _resultado();
  }

  function _getParts() {
    if (!_activo) return [];
    var pre  = (_edicion&&_edicion.participantes)||[];
    var ins  = _inscrips.filter(function(i){return _edicion&&i.edicionId===_edicion.id;})
                        .map(function(i){return _personal.find(function(p){return p.id===i.personalId;})||i;})
                        .filter(Boolean);
    var ext  = (_activo.id==='contra') ? _personal.filter(function(p){return p.contra&&p.contra!=='NO TIENE';}) : [];
    var ids  = new Set();
    return [].concat(pre,ins,ext).filter(function(p){var k=p.cip||p.id;if(ids.has(k))return false;ids.add(k);return true;});
  }

  function _resultado() {
    var cont = document.getElementById('cursos-resultado-cont');
    if (!cont) return;
    if (!_activo) {
      cont.innerHTML = '<div style="text-align:center;padding:50px 20px;color:var(--muted);">'
        +'<div style="font-size:3rem;margin-bottom:12px;">📋</div>'
        +'<div style="font-family:\'Barlow Condensed\',sans-serif;font-size:1rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;margin-bottom:6px;color:var(--dk);">Seleccione un curso</div>'
        +'<div style="font-size:.82rem;">Use los botones de arriba para filtrar</div>'
        +'</div>';
      return;
    }

    var parts = ordenarPorJerarquia(_getParts());
    var fbLg  = logoFallback(_activo);

    var edOpts = (_activo.ediciones||[]).map(function(e){
      return '<option value="'+e.id+'" '+(_edicion&&_edicion.id===e.id?'selected':'')+'>'+e.nombre+(e.fechaInicio?' · '+e.fechaInicio+(e.fechaFin?' al '+e.fechaFin:''):'')+' </option>';
    }).join('');

    var q = ((document.getElementById('searchCursoTabla')||{}).value||'').trim().toLowerCase();
    var filt = q ? parts.filter(function(p){return (p.grado+' '+p.nombres+' '+p.cip+' '+p.dni).toLowerCase().includes(q);}) : parts;

    var filas = filt.map(function(p,idx){
      var j=getJerarquia(p.grado);
      return '<tr>'
        +'<td style="color:var(--muted);font-size:.7rem;text-align:center;">'+(idx+1)+'</td>'
        +'<td><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:'+clrJerarq(j.clase)+';margin-right:4px;vertical-align:middle;"></span>'+(p.grado||'—')+'</td>'
        +'<td style="font-weight:600;">'+(p.nombres||'—')+'</td>'
        +'<td>'+(p.cip||'—')+'</td>'
        +'<td>'+(p.dni||'—')+'</td>'
        +'<td><span class="badge badge-contra">✓ Cert.</span></td>'
        +'</tr>';
    }).join('')||'<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:28px;">Sin participantes. Importe datos con "Importar Excel".</td></tr>';

    cont.innerHTML = '<div class="cursos-resultado">'
      +'<div class="curso-info-banner">'
      +'<img src="'+_activo.logo+'" onerror="this.onerror=null;this.src=\''+fbLg+'\'" alt="'+_activo.acronimo+'" style="width:56px;height:56px;border-radius:10px;object-fit:contain;border:2px solid rgba(255,255,255,.3);padding:4px;background:rgba(255,255,255,.1);">'
      +'<div style="flex:1;">'
      +'<div style="font-family:\'Barlow Condensed\',sans-serif;font-size:1rem;font-weight:800;color:#fff;letter-spacing:.06em;text-transform:uppercase;">'+_activo.nombre+'</div>'
      +'<div style="font-size:.76rem;color:rgba(255,255,255,.7);margin-top:2px;">'+_activo.desc+' · <strong style="color:var(--accent);">'+filt.length+'</strong> participantes</div>'
      +'</div>'
      +(edOpts?'<select class="curso-edicion-select" onchange="Cursos.seleccionarEdicion(this.value)">'+edOpts+'</select>':'')
      +'</div>'
      +'<div class="cursos-subtoolbar">'
      +'<input type="text" class="search-input" id="searchCursoTabla" placeholder="Buscar nombre, CIP, DNI…" oninput="Cursos.filtrarTabla()" style="max-width:300px;">'
      +'<span class="counter-badge" id="cursoBadge">'+filt.length+' participantes</span>'
      +'<div style="margin-left:auto;display:flex;gap:8px;">'
      +'<button class="btn btn-pdf btn-sm" onclick="exportarPDF(\'cursos\')">📄 PDF</button>'
      +'<button class="btn btn-success btn-sm" onclick="Cursos.abrirImportExcel()">📊 Importar Excel</button>'
      +'<button class="btn btn-gray btn-sm" onclick="Cursos.exportarLista()">⬇️ Exportar</button>'
      +'</div></div>'
      +'<div class="table-wrap"><table>'
      +'<thead><tr><th>#</th><th>Grado</th><th>Apellidos y Nombres</th><th>CIP</th><th>DNI</th><th>Estado</th></tr></thead>'
      +'<tbody id="bodyTabCurso">'+filas+'</tbody>'
      +'</table></div></div>';
  }

  function filtrarTabla() {
    if (!_activo) return;
    var q    = ((document.getElementById('searchCursoTabla')||{}).value||'').trim().toLowerCase();
    var all  = ordenarPorJerarquia(_getParts());
    var filt = q?all.filter(function(p){return(p.grado+' '+p.nombres+' '+p.cip+' '+p.dni).toLowerCase().includes(q);}):all;
    var ctr  = document.getElementById('cursoBadge');
    if (ctr) ctr.textContent = filt.length+' participantes';
    var tbody = document.getElementById('bodyTabCurso');
    if (!tbody) return;
    tbody.innerHTML = filt.map(function(p,idx){
      var j=getJerarquia(p.grado);
      return '<tr>'
        +'<td style="color:var(--muted);font-size:.7rem;text-align:center;">'+(idx+1)+'</td>'
        +'<td><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:'+clrJerarq(j.clase)+';margin-right:4px;vertical-align:middle;"></span>'+(p.grado||'—')+'</td>'
        +'<td style="font-weight:600;">'+(p.nombres||'—')+'</td>'
        +'<td>'+(p.cip||'—')+'</td>'
        +'<td>'+(p.dni||'—')+'</td>'
        +'<td><span class="badge badge-contra">✓ Cert.</span></td>'
        +'</tr>';
    }).join('')||'<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">Sin resultados.</td></tr>';
  }

  function abrirImportExcel() {
    if (!_activo){toast('Seleccione un curso primero.','error');return;}
    abrirModal('modalImportExcel');
    var e=document.getElementById('importCursoNombre');if(e)e.textContent=_activo.nombre;
    var f=document.getElementById('importExcelFile');if(f)f.value='';
    var p=document.getElementById('importPreview');if(p)p.innerHTML='';
  }

  async function procesarExcel() {
    var fi=document.getElementById('importExcelFile');
    var file=fi&&fi.files&&fi.files[0];
    if(!file){toast('Seleccione un archivo.','error');return;}
    try {
      if(typeof XLSX==='undefined'){toast('XLSX no disponible.','error');return;}
      var data=await file.arrayBuffer();
      var wb=XLSX.read(data,{type:'array'});
      var ws=wb.Sheets[wb.SheetNames[0]];
      var rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:''});
      if(rows.length<2){toast('Archivo vacío.','error');return;}
      var hdr=rows[0].map(function(c){return String(c).toUpperCase().trim();});
      var iG=hdr.findIndex(function(h){return h.includes('GRADO');});
      var iN=hdr.findIndex(function(h){return h.includes('APELLIDO')||h.includes('NOMBRE');});
      var iC=hdr.findIndex(function(h){return h.includes('CIP');});
      var iD=hdr.findIndex(function(h){return h.includes('DNI');});
      if(iN<0){toast('No se encontró columna de nombres.','error');return;}
      var regs=rows.slice(1).filter(function(r){return r[iN]&&r[iN].toString().trim();}).map(function(r){
        return{id:Date.now()+Math.random(),grado:(iG>=0?r[iG]:'').toString().trim().toUpperCase(),nombres:r[iN].toString().trim().toUpperCase(),cip:(iC>=0?r[iC]:'').toString().trim(),dni:(iD>=0?r[iD]:'').toString().trim()};
      });
      var pv=document.getElementById('importPreview');
      if(pv){
        pv.innerHTML='<div style="margin-top:10px;background:#f5f7f9;border-radius:8px;overflow:hidden;">'
          +'<div style="padding:8px 12px;background:var(--dk);color:#fff;font-family:\'Barlow Condensed\',sans-serif;font-size:.8rem;font-weight:700;letter-spacing:.06em;">VISTA PREVIA — '+regs.length+' REGISTROS</div>'
          +'<div style="max-height:180px;overflow-y:auto;"><table style="width:100%;font-size:.76rem;border-collapse:collapse;">'
          +'<thead><tr>'+['#','Grado','Nombres','CIP','DNI'].map(function(h){return'<th style="padding:6px 10px;background:#ebeff3;color:var(--pnp);text-align:left;">'+h+'</th>';}).join('')+'</tr></thead>'
          +'<tbody>'+regs.slice(0,20).map(function(r,i){return'<tr style="border-bottom:1px solid #f0f2f5;"><td style="padding:5px 10px;color:var(--muted);">'+(i+1)+'</td><td style="padding:5px 10px;">'+r.grado+'</td><td style="padding:5px 10px;font-weight:600;">'+r.nombres+'</td><td style="padding:5px 10px;">'+r.cip+'</td><td style="padding:5px 10px;">'+r.dni+'</td></tr>';}).join('')
          +(regs.length>20?'<tr><td colspan="5" style="padding:7px 10px;text-align:center;color:var(--muted);">... y '+(regs.length-20)+' más</td></tr>':'')
          +'</tbody></table></div></div>'
          +'<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">'
          +'<button class="btn btn-gray btn-sm" onclick="cerrarModal(\'modalImportExcel\')">Cancelar</button>'
          +'<button class="btn btn-success btn-sm" id="btnCI">✓ Importar '+regs.length+' registros</button>'
          +'</div>';
        document.getElementById('btnCI').addEventListener('click',function(){_confirmarImport(regs);});
      }
    } catch(err){toast('Error: '+err.message,'error');}
  }

  async function _confirmarImport(regs) {
    if(!_edicion||!_activo)return;
    _edicion.participantes=(_edicion.participantes||[]).concat(regs);
    for(var r of regs){
      await dbPut('inscripciones',{id:Date.now()+Math.random(),cursoId:_activo.id,edicionId:_edicion.id,personalId:r.id,grado:r.grado,nombres:r.nombres,cip:r.cip,dni:r.dni});
    }
    _inscrips=await dbGetAll('inscripciones');
    cerrarModal('modalImportExcel');
    _resultado();
    toast(regs.length+' participantes importados.','success');
  }

  function exportarLista() {
    if(!_activo)return;
    var pts=ordenarPorJerarquia(_getParts());
    var txt='N°\tGRADO\tAPELLIDOS Y NOMBRES\tCIP\tDNI\n'+pts.map(function(p,i){return(i+1)+'\t'+(p.grado||'')+'\t'+(p.nombres||'')+'\t'+(p.cip||'')+'\t'+(p.dni||'');}).join('\n');
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([txt],{type:'text/plain;charset=utf-8'}));
    a.download=_activo.acronimo+'_'+new Date().toISOString().slice(0,10)+'.txt';
    a.click(); toast('Lista exportada.','success');
  }

  return { init, seleccionarCurso, seleccionarEdicion, filtrarTabla, abrirImportExcel, procesarExcel, exportarLista };
})();

/* ============================================================
   APP — Orquestador
   ============================================================ */
var App = (function() {

  async function init() {
    try { await dbOpen(); } catch(e) { console.warn('DB open error:', e); }
    await _stats();
    _renderCursosStrip();
    mostrarSeccion('menu-section');
  }

  async function _stats() {
    try {
      var tp = await dbCount('personal');
      var ti = await dbCount('instructores');
      var sp = document.getElementById('stat-total-personal');
      var si = document.getElementById('stat-instructores');
      if (sp) sp.textContent = tp.toLocaleString();
      if (si) si.textContent = ti;
      var todos = await dbGetAll('personal');
      var con = todos.filter(function(p){return p.contra&&p.contra!=='NO TIENE';}).length;
      var sc = document.getElementById('stat-con-curso');
      if (sc) sc.textContent = con;
      var sub = document.getElementById('menu-personal-count');
      if (sub&&tp>0) sub.textContent = tp.toLocaleString()+' efectivos registrados';
    } catch(e) { console.warn('stats error:', e); }
  }

  // Render tira de logos de cursos en el inicio
  function _renderCursosStrip() {
    var cont = document.getElementById('menu-cursos-strip');
    if (!cont) return;
    cont.innerHTML = CATALOGO_CURSOS.map(function(c) {
      return '<div class="strip-curso" onclick="App.abrirModulo(\'cursos\');setTimeout(function(){Cursos.seleccionarCurso(\''+c.id+'\');},300);">'
        +'<img src="'+c.logo+'" onerror="this.onerror=null;this.src=\''+logoFallback(c)+'\'" alt="'+c.acronimo+'">'
        +'<span>'+c.acronimo+'</span>'
        +'</div>';
    }).join('');
  }

  async function abrirModulo(mod) {
    if (mod==='menu') {
      await _stats();
      _renderCursosStrip();
      mostrarSeccion('menu-section');
    } else if (mod==='instructores') {
      await Instructores.init();
    } else if (mod==='personal') {
      await Personal.init();
    } else if (mod==='cursos') {
      await Cursos.init();
    }
  }

  return { init, abrirModulo };
})();

/* ============================================================
   ARRANQUE
   ============================================================ */
window.addEventListener('DOMContentLoaded', function() {
  if (verificarSesion()) { mostrarApp(); App.init(); }
  var pw = document.getElementById('passInput');
  if (pw) pw.addEventListener('keydown', function(e){ if(e.key==='Enter') acceder(); });
});
