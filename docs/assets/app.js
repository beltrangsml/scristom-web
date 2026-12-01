(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const pad = n => String(n).padStart(2, '0');

  // Menú móvil
  const btn = $('.menu-btn'), menu = $('#menu');
  const abrir = v => { btn.setAttribute('aria-expanded', v); menu.classList.toggle('abierto', v); };
  btn?.addEventListener('click', () => abrir(btn.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && menu?.classList.contains('abierto')) { abrir(false); btn.focus(); }
  });

  // Letra grande
  const letra = $('.letra');
  if (letra) {
    const pinta = () => letra.setAttribute('aria-pressed', document.documentElement.classList.contains('grande'));
    pinta();
    letra.addEventListener('click', () => {
      const on = document.documentElement.classList.toggle('grande');
      try { localStorage.setItem('letra', on ? 'grande' : ''); } catch (e) { /* modo privado */ }
      pinta();
    });
  }

  // Hora de Madrid, esté donde esté el visitante. Se devuelve como fecha "en UTC" para operar sin husos.
  const madrid = () => {
    const forzada = new URLSearchParams(location.search).get('ahora'); // para pruebas: ?ahora=2026-12-24T23:00
    if (forzada) return new Date(forzada + (forzada.length === 16 ? ':00Z' : 'Z'));
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map(x => [x.type, x.value]));
    return new Date(Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute));
  };
  const ahora = madrid();
  const DIA = 864e5;
  const iso = d => d.toISOString().slice(0, 10);
  const utc = (a, m, d) => new Date(Date.UTC(a, m - 1, d));
  const hoy = utc(ahora.getUTCFullYear(), ahora.getUTCMonth() + 1, ahora.getUTCDate());

  // Tiempo litúrgico
  const pascua = a => {
    const g = a % 19, c = Math.floor(a / 100), h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30,
      i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11)),
      j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7, l = i - j,
      m = 3 + Math.floor((l + 40) / 44);
    return utc(a, m, l + 28 - 31 * Math.floor(m / 4));
  };
  const tiempo = d => {
    const a = d.getUTCFullYear(), P = +pascua(a), t = +d;
    const navidad = utc(a, 12, 25);
    const adviento = +navidad - ((navidad.getUTCDay() || 7) + 21) * DIA;
    const epifania = utc(a, 1, 6);
    const bautismo = +epifania + (7 - epifania.getUTCDay()) * DIA;
    if (t >= +navidad || t <= bautismo) return ['Tiempo de Navidad', '#f2e3b3'];
    if (t >= adviento) return ['Tiempo de Adviento', '#b79ad6'];
    if (t >= P - 3 * DIA && t < P) return ['Triduo Pascual', '#e48b8b'];
    if (t >= P - 46 * DIA && t < P) return ['Tiempo de Cuaresma', '#b79ad6'];
    if (t >= P && t <= P + 49 * DIA) return ['Tiempo de Pascua', '#f2e3b3'];
    return ['Tiempo Ordinario', '#8fcf9d'];
  };

  // Próxima misa
  const datos = $('script#misas');
  if (datos) {
    const { misas, festivos, extras } = JSON.parse(datos.textContent);
    const nombres = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const delDia = d => {
      const md = iso(d).slice(5);
      const verano = md >= '07-01' && md <= '09-07';
      const dia = festivos.includes(md) ? 0 : d.getUTCDay();
      const lista = misas.filter(m => m.dias.includes(dia) && !(verano && m.verano === false));
      if (extras[md]) lista.push(extras[md]);
      return lista.map(m => {
        const [h, min] = m.hora.split(':').map(Number);
        return { ...m, cuando: new Date(+d + (h * 60 + min) * 6e4) };
      });
    };
    const pinta = () => {
      const t = madrid();
      const base = utc(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
      const futuras = [0, 1, 2, 3].flatMap(i => delDia(new Date(+base + i * DIA))).filter(m => m.cuando > t).sort((a, b) => a.cuando - b.cuando);
      if (!futuras.length) return;
      const cuandoTxt = m => {
        const dif = Math.round((utc(m.cuando.getUTCFullYear(), m.cuando.getUTCMonth() + 1, m.cuando.getUTCDate()) - base) / DIA);
        return dif === 0 ? 'Hoy' : dif === 1 ? 'Mañana' : nombres[m.cuando.getUTCDay()].replace(/^./, c => c.toUpperCase());
      };
      const hora = m => m.hora.replace(/^0/, '');
      const [p, ...resto] = futuras;
      const falta = Math.round((p.cuando - t) / 6e4);
      $('#prox-hora').textContent = hora(p);
      $('#prox-dia').textContent = `${cuandoTxt(p)} · ${p.lugar}${p.nota ? ' · ' + p.nota : ''}`;
      $('#prox-falta').textContent = falta < 60 ? `Empieza en ${falta} min` : falta < 720 ? `Empieza en ${Math.floor(falta / 60)} h ${falta % 60} min` : '';
      $('#prox-lista').replaceChildren(...resto.slice(0, 3).map(m => {
        const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b');
        a.textContent = `${cuandoTxt(m)}${m.lugar.startsWith('Monasterio') ? ' · Monasterio' : ''}`;
        b.textContent = hora(m);
        li.append(a, b);
        return li;
      }));
      const md = iso(base).slice(5);
      const col = festivos.includes(md) ? 0 : [0, 6].includes(base.getUTCDay()) ? base.getUTCDay() : 1;
      $(`.dia[data-dia="${col}"]`)?.classList.add('hoy');
    };
    pinta();
    setInterval(pinta, 30000);
    const [nombre, color] = tiempo(hoy);
    const chip = $('#tiempo');
    chip.textContent = nombre;
    chip.style.setProperty('--liturgico', color);
    chip.classList.add('con-color');
  }

  // Agenda: fuera lo pasado, límite, y exportación .ics
  $$('.agenda').forEach(lista => {
    $$('li', lista).filter(li => li.dataset.fin < iso(hoy)).forEach(li => li.remove());
    $$('li', lista).slice(+lista.dataset.limite).forEach(li => li.remove());
  });
  $$('.ics').forEach(b => b.addEventListener('click', () => {
    const li = b.closest('li');
    const f = s => s.replaceAll('-', '');
    const fin = iso(new Date(+new Date(li.dataset.fin + 'T00:00:00Z') + DIA));
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SCM//Agenda//ES', 'BEGIN:VEVENT',
      `UID:${f(li.dataset.ini)}-${b.dataset.titulo.replace(/\W/g, '')}@scm`, `DTSTAMP:${f(iso(hoy))}T000000Z`,
      `DTSTART;VALUE=DATE:${f(li.dataset.ini)}`, `DTEND;VALUE=DATE:${f(fin)}`, `SUMMARY:${b.dataset.titulo}`,
      'LOCATION:Parroquia Santo Cristo de la Misericordia (confirmar lugar)', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'evento-parroquia.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }));

  // Copiar IBAN / Bizum
  $$('.copiar').forEach(b => b.addEventListener('click', async () => {
    const texto = b.firstChild.textContent;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.firstChild.textContent = 'Copiado'; }
    catch (e) { const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); getSelection().removeAllRanges(); getSelection().addRange(r); b.firstChild.textContent = 'Seleccionado'; }
    setTimeout(() => { b.firstChild.textContent = texto; }, 2000);
  }));

  // Filtro de grupos
  const etapas = $$('.etapa');
  if (etapas.length) $$('.filtros button[data-f]').forEach(b => b.addEventListener('click', () => {
    $$('.filtros button[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b));
    etapas.forEach(s => { s.hidden = b.dataset.f !== 'todos' && s.dataset.etapa !== b.dataset.f; });
  }));

  // Cuota de suscripción
  $$('.cuota button[data-m]').forEach(b => b.addEventListener('click', () => {
    $$('.cuota button[data-m]').forEach(x => x.setAttribute('aria-pressed', x === b));
    $('#cuota').textContent = `${b.dataset.m} €`;
    $('#anual').textContent = `${b.dataset.m * 12} €`;
  }));

  // Buscador de avisos
  const lista = $('#lista');
  if (lista) {
    const q = $('#q'), cat = $('#cat'), mas = $('#mas'), items = $$('.aviso', lista);
    const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    let visibles = 12;
    const filtrar = () => {
      const t = norm(q.value.trim());
      const ok = items.filter(li => (!cat.value || li.dataset.cat === cat.value) && norm(li.dataset.t).includes(t));
      items.forEach(li => { li.hidden = true; });
      ok.slice(0, visibles).forEach(li => { li.hidden = false; });
      mas.hidden = ok.length <= visibles;
      $('#cuantos').textContent = ok.length ? `${ok.length} ${ok.length === 1 ? 'aviso' : 'avisos'}` : 'No hay avisos con esa búsqueda. Prueba otra palabra o elige «Todos».';
    };
    [q, cat].forEach(x => x.addEventListener('input', () => { visibles = 12; filtrar(); }));
    mas.addEventListener('click', () => { visibles += 12; filtrar(); });
    filtrar();
  }
})();

/* Submenú del podcast y vídeo de fondo de grupos */
(() => {
  const subs = [...document.querySelectorAll('.sub-btn')];
  const cerrar = (salvo) => subs.forEach(b => { if (b !== salvo) b.setAttribute('aria-expanded', 'false'); });
  subs.forEach(b => b.addEventListener('click', ev => {
    ev.stopPropagation();
    const abierto = b.getAttribute('aria-expanded') === 'true';
    cerrar(b); b.setAttribute('aria-expanded', String(!abierto));
  }));
  document.addEventListener('click', ev => { if (!ev.target.closest('.sub')) cerrar(); });
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    const abierto = subs.find(b => b.getAttribute('aria-expanded') === 'true');
    if (abierto) { cerrar(); abierto.focus(); }
  });

  // Vídeo de fondo: solo si no se pide menos movimiento ni ahorro de datos
  const fondo = document.querySelector('.tv-fondo[data-video]');
  const ahorro = navigator.connection && navigator.connection.saveData;
  if (fondo && !ahorro && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const id = fondo.dataset.video;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&modestbranding=1&playsinline=1&rel=0&disablekb=1&iv_load_policy=3`;
    f.title = 'Vídeo de la comunidad parroquial (decorativo, sin sonido)';
    f.allow = 'autoplay; encrypted-media';
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    f.loading = 'eager';
    f.addEventListener('load', () => setTimeout(() => fondo.classList.add('listo'), 900));
    fondo.append(f);
  }
})();

/* Mejoras: reproductor y mapa al pulsar, galería ampliable, buscador y calendario mensual */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const sinAcentos = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Contenidos de terceros que solo se cargan al pulsar
  const alPulsar = (caja, boton, titulo, alto) => {
    if (!caja) return;
    $(boton, caja).addEventListener('click', () => {
      const f = document.createElement('iframe');
      f.src = caja.dataset.src; f.title = titulo; f.loading = 'lazy';
      f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      f.style.height = alto;
      caja.replaceChildren(f); caja.classList.add('cargado');
    });
  };
  alPulsar($('.pod-reproductor'), '.pod-cargar', 'Reproductor de Spotify: Meditación del día', '232px');
  alPulsar($('.mapa'), '.mapa-cargar', 'Mapa de la parroquia en OpenStreetMap', '100%');

  // Galería ampliable
  const figs = $$('.galeria figure');
  if (figs.length) {
    const dlg = document.createElement('dialog');
    dlg.className = 'visor';
    dlg.setAttribute('aria-label', 'Foto ampliada');
    dlg.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure>' +
      '<button type="button" class="v-cerrar" aria-label="Cerrar">✕</button>' +
      '<button type="button" class="v-ant" aria-label="Foto anterior">‹</button>' +
      '<button type="button" class="v-sig" aria-label="Foto siguiente">›</button><p class="v-num"></p>';
    document.body.append(dlg);
    let i = 0;
    const grande = img => {
      const src = (img.getAttribute('srcset') || '').split(',').map(x => x.trim().split(' ')).sort((a, b) => parseInt(b[1]) - parseInt(a[1]))[0];
      return src ? src[0] : img.src;
    };
    const ver = n => {
      i = (n + figs.length) % figs.length;
      const img = $('img', figs[i]);
      $('img', dlg).src = grande(img); $('img', dlg).alt = img.alt;
      $('figcaption', dlg).textContent = $('figcaption', figs[i])?.textContent || '';
      $('.v-num', dlg).textContent = `${i + 1} / ${figs.length}`;
    };
    figs.forEach((f, n) => {
      f.tabIndex = 0; f.setAttribute('role', 'button');
      f.setAttribute('aria-label', 'Ampliar: ' + ($('figcaption', f)?.textContent || 'foto'));
      const abrir = () => { ver(n); dlg.showModal(); };
      f.addEventListener('click', abrir);
      f.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } });
    });
    $('.v-cerrar', dlg).addEventListener('click', () => dlg.close());
    $('.v-ant', dlg).addEventListener('click', () => ver(i - 1));
    $('.v-sig', dlg).addEventListener('click', () => ver(i + 1));
    dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft') ver(i - 1); if (ev.key === 'ArrowRight') ver(i + 1); });
    let x0 = null;
    dlg.addEventListener('touchstart', ev => { x0 = ev.touches[0].clientX; }, { passive: true });
    dlg.addEventListener('touchend', ev => { if (x0 === null) return; const dx = ev.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) ver(i + (dx < 0 ? 1 : -1)); x0 = null; });
  }

  // Buscador general
  const bq = $('.buscador'), lupa = $('.lupa-btn');
  if (bq && lupa) {
    const raiz = lupa.dataset.raiz || '';
    const input = $('#bq', bq), res = $('.bq-res', bq);
    let indice = null;
    const cargar = () => indice || (indice = fetch(raiz + 'assets/buscar.json').then(r => r.json())
      .then(d => d.map(x => ({ ...x, n: sinAcentos(x.t + ' ' + x.d + ' ' + x.k + ' ' + (x.s || '')) }))).catch(() => []));
    const abrir = () => { cargar(); bq.showModal(); input.focus(); input.select(); };
    lupa.addEventListener('click', abrir);
    $('.bq-cerrar', bq).addEventListener('click', () => bq.close());
    bq.addEventListener('click', ev => { if (ev.target === bq) bq.close(); });
    document.addEventListener('keydown', ev => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); abrir(); }
    });
    const pinta = async () => {
      const q = sinAcentos(input.value.trim());
      if (q.length < 2) { res.innerHTML = '<p class="bq-vacio">Escribe al menos dos letras.</p>'; return; }
      const datos = await cargar();
      const terms = q.split(/\s+/);
      const hits = datos.map(x => {
        if (!terms.every(t => x.n.includes(t))) return null;
        const tt = sinAcentos(x.t);
        let p = terms.reduce((s, t) => s + (tt.includes(t) ? 10 : 1), 0);
        if (tt.startsWith(terms[0])) p += 5;
        if (x.k !== 'Aviso') p += 3;
        return [p, x];
      }).filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 12);
      res.innerHTML = hits.length
        ? '<ul>' + hits.map(([, x]) => `<li><a href="${raiz}${x.u}"><span class="bq-tipo">${esc(x.k)}</span><strong>${esc(x.t)}</strong><small>${esc(x.d.slice(0, 120))}</small></a></li>`).join('') + '</ul>'
        : `<p class="bq-vacio">No hay resultados para «${esc(input.value.trim())}». Prueba con otra palabra o llama a secretaría.</p>`;
    };
    input.addEventListener('input', pinta);
    input.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { const a = $('.bq-res a', bq); if (a) location.href = a.href; }
    });
  }

  // Calendario mensual en Grupos
  const caja = $('.cal-mes'), vista = $$('.vista button');
  if (caja && vista.length) {
    const lista = caja.nextElementSibling;
    const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const pad = n => String(n).padStart(2, '0');
    const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const eventos = () => $$('.ag-card', lista).map(li => ({ ini: li.dataset.ini, fin: li.dataset.fin, t: $('h3', li).textContent, li }));
    const hoy = new Date();
    let y = hoy.getFullYear(), m = hoy.getMonth();
    const ev0 = eventos()[0];
    if (ev0) { const d = new Date(ev0.ini + 'T12:00:00'); if (d > hoy) { y = d.getFullYear(); m = d.getMonth(); } }
    const dibuja = () => {
      const evs = eventos();
      const primero = new Date(y, m, 1), dias = new Date(y, m + 1, 0).getDate();
      const hueco = (primero.getDay() + 6) % 7;
      let celdas = '';
      for (let k = 0; k < hueco; k++) celdas += '<div class="cm-dia cm-fuera" aria-hidden="true"></div>';
      for (let d = 1; d <= dias; d++) {
        const f = `${y}-${pad(m + 1)}-${pad(d)}`;
        const aqui = evs.filter(e => e.ini <= f && f <= e.fin);
        const chips = aqui.map(e => `<button type="button" class="cm-ev${e.ini === f ? ' cm-ini' : ''}" data-ini="${e.ini}" title="${esc(e.t)}">${esc(e.t)}</button>`).join('');
        celdas += `<div class="cm-dia${f === iso(hoy) ? ' cm-hoy' : ''}${aqui.length ? ' cm-con' : ''}"><span class="cm-n">${d}</span>${chips}</div>`;
      }
      const delMes = evs.filter(e => e.ini.slice(0, 7) === `${y}-${pad(m + 1)}` || (e.ini.slice(0, 7) < `${y}-${pad(m + 1)}` && e.fin.slice(0, 7) >= `${y}-${pad(m + 1)}`));
      caja.innerHTML = `<div class="cm-cab"><button type="button" class="cm-nav" data-d="-1" aria-label="Mes anterior">‹</button>
        <h3 aria-live="polite">${MES[m]} ${y}</h3><button type="button" class="cm-nav" data-d="1" aria-label="Mes siguiente">›</button></div>
        <div class="cm-sem" aria-hidden="true">${['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(x => `<span>${x}</span>`).join('')}</div>
        <div class="cm-rejilla">${celdas}</div>
        <p class="cm-resumen">${delMes.length ? delMes.length + (delMes.length === 1 ? ' actividad' : ' actividades') + ' este mes' : 'No hay actividades este mes'}</p>`;
      $$('.cm-nav', caja).forEach(b => b.addEventListener('click', () => { m += +b.dataset.d; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } dibuja(); }));
      $$('.cm-ev', caja).forEach(b => b.addEventListener('click', () => {
        const e = evs.find(x => x.ini === b.dataset.ini && x.t === b.title);
        if (!e) return;
        poner('tarjetas');
        e.li.scrollIntoView({ behavior: 'smooth', block: 'center' });
        e.li.classList.add('ag-resalta'); setTimeout(() => e.li.classList.remove('ag-resalta'), 2200);
      }));
    };
    const poner = v => {
      vista.forEach(b => b.setAttribute('aria-pressed', b.dataset.vista === v));
      caja.hidden = v !== 'calendario'; lista.hidden = v === 'calendario';
      if (v === 'calendario') dibuja();
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    };
    vista.forEach(b => b.addEventListener('click', () => poner(b.dataset.vista)));
  }
})();

/* Cómo llegar: Mapas de Apple en iPhone/iPad; Google Maps en Android y ordenador */
(() => {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const apple = document.querySelector('[data-mapa-apple]')?.dataset.mapaApple;
  if (!ios || !apple) return;
  document.querySelectorAll('a[href^="https://www.google.com/maps/dir/"]').forEach(a => { a.href = apple; });
})();

/* Móvil: cabecera que se esconde, pestañas de misas, «hoy», grupos compactos y carruseles */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const movil = matchMedia('(max-width: 860px)');

  // 1. Cabecera: se oculta al bajar y vuelve al subir
  const cab = $('.cab'), menu = $('#menu');
  let ultY = scrollY, acum = 0;
  addEventListener('scroll', () => {
    const y = scrollY, d = y - ultY; ultY = y;
    if (!movil.matches || menu?.classList.contains('abierto') || $('.sub-btn[aria-expanded="true"]')) { cab.classList.remove('oculta'); document.documentElement.classList.remove('sin-cab'); return; }
    acum = Math.sign(d) === Math.sign(acum) ? acum + d : d;
    if (y < 90 || acum < -40) { cab.classList.remove('oculta'); document.documentElement.classList.remove('sin-cab'); }
    else if (acum > 30) { cab.classList.add('oculta'); document.documentElement.classList.add('sin-cab'); }
  }, { passive: true });
  cab.addEventListener('focusin', () => { cab.classList.remove('oculta'); document.documentElement.classList.remove('sin-cab'); });

  // Hora de Madrid
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  const ahoraMin = (+p.hour) * 60 + (+p.minute);
  const diaSem = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday];

  // 2 y 7. Misas: pestañas en móvil, abiertas en el día de hoy; pasadas atenuadas y la siguiente destacada
  $$('.misas').forEach(misas => {
    const tabs = misas.previousElementSibling?.classList.contains('misas-tabs') ? $$('button', misas.previousElementSibling) : [];
    const colHoy = $('.dia.hoy', misas)?.dataset.dia ?? String(diaSem === 0 || diaSem === 6 ? diaSem : 1);
    $(`.dia[data-dia="${colHoy}"]`, misas)?.classList.add('hoy');
    const elegir = d => {
      tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.dia === d));
      $$('.dia', misas).forEach(c => c.classList.toggle('activa', c.dataset.dia === d));
    };
    if (tabs.length) {
      misas.classList.add('con-tabs');
      tabs.forEach(b => {
        if (b.dataset.dia === colHoy) { b.classList.add('es-hoy'); b.title = 'Hoy'; }
        b.addEventListener('click', () => elegir(b.dataset.dia));
      });
      elegir(colHoy);
    }
    const col = $(`.dia[data-dia="${colHoy}"]`, misas);
    let marcada = false;
    $$('li', col).forEach(li => {
      const t = li.querySelector('time')?.textContent.trim().split(':');
      if (!t) return;
      const min = (+t[0]) * 60 + (+t[1]);
      if (min < ahoraMin) li.classList.add('pasada');
      else if (!marcada) { li.classList.add('siguiente'); marcada = true; }
    });
  });

  // 3. Grupos compactos: «Ver más»
  $$('.g-mas').forEach(b => b.addEventListener('click', () => {
    const card = b.closest('.g-card'), abre = !card.classList.contains('abierta');
    card.classList.toggle('abierta', abre);
    b.setAttribute('aria-expanded', abre);
    b.firstChild.textContent = abre ? 'Ver menos' : 'Ver más';
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }));

  // 6. Filtro de grupos fijo (marca para la transición de la cabecera)
  $('.filtros')?.classList.add('filtros-fijos');
  // Al filtrar, subir al principio de la lista
  $$('.filtros button[data-f]').forEach(b => b.addEventListener('click', () => {
    if (!movil.matches) return;
    const destino = $('.etapa:not([hidden])');
    if (destino) scrollTo({ top: destino.getBoundingClientRect().top + scrollY - 140, behavior: 'smooth' });
  }));

  // 4. Carruseles: puntos de posición
  $$('[data-carrusel]').forEach(car => {
    const items = () => [...car.children].filter(x => !x.hidden);
    const puntos = document.createElement('div');
    puntos.className = 'carrusel-puntos'; puntos.setAttribute('aria-hidden', 'true');
    car.after(puntos);
    const pinta = () => {
      const n = items().length;
      if (puntos.children.length !== n) puntos.innerHTML = '<span></span>'.repeat(n);
      const ancho = items()[0]?.getBoundingClientRect().width || 1;
      const i = Math.round(car.scrollLeft / (ancho + 14));
      [...puntos.children].forEach((s, k) => s.classList.toggle('activo', k === Math.min(i, n - 1)));
    };
    car.addEventListener('scroll', pinta, { passive: true });
    addEventListener('resize', pinta);
    setTimeout(pinta, 300);
  });
})();
