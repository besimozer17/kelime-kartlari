// Günlük (#/gunluk): hangi gün hangi kelimeler çalışıldı; tarih / kelime arama, takvim, o günün kelimeleriyle sınav.
import { S, kelime, bugun, aramaMetni } from '../veri.js';
import { hepsi as depoHepsi } from '../depo.js';
import { gunTarih } from '../tekrar.js';
import { gunlereAyir, gunOzeti, kodSonuc, yanlisVar, tarihCoz, haftaGunu, ayAraligi, sinavOzeti, SINAV_YON } from '../gunluk.js';
import { aksansiz } from '../metin.js';
import { oturumKur } from './calis.js';
import { ikon, kac, sayi, geciktir, yolKimlik } from '../ui.js';

const ILK_GUN = 14; // ilk açılışta gösterilen gün sayısı ("daha eski" ile artar)
const VARSAYILAN = { q: '', aralik: null, yanlis: false, ay: null };
let F = { ...VARSAYILAN };

const utc = { timeZone: 'UTC' };
export const gunYaz = (n, b = { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }) => new Date(n * 864e5).toLocaleDateString('tr-TR', { ...b, ...utc });
const harmanla = new Intl.Collator('en', { sensitivity: 'base' }).compare;
const ISARET = { dogru: ['yesil', '✓', 'doğru'], neredeyse: ['sari', '≈', 'neredeyse'], yanlis: ['kirmizi', '✗', 'yanlış'] };

function yonEtiketi(ad, kodlar) {
  const s = kodSonuc(kodlar); if (!s) return '';
  const [renk, im, soz] = ISARET[s];
  return `<span class="etiket ${renk}" title="${ad}: ${soz}${kodlar.length > 1 ? ` (${kodlar.length} kez soruldu)` : ''}">${ad} ${im}<span class="gizli-metin">${soz}</span></span>`;
}

export function gunlukEkrani(main) {
  const g = bugun();
  const G = gunlereAyir(S.ilerleme.values());
  // silinmiş kartlar görünmesin
  for (const [gun, m] of G) { for (const id of m.keys()) if (!S.byId.has(id)) m.delete(id); if (!m.size) G.delete(gun); }
  const gunler = [...G.keys()].sort((a, b) => b - a);
  if (!gunler.length) {
    main.innerHTML = `<div class="ekran ekran-dar"><div class="ekran-bas"><h1>Günlük</h1></div>
      <div class="kutu bos-durum">${ikon('takvim')}<h2>Henüz çalışılmış kelime yok</h2><p>Çalıştığınız kelimeler burada gün gün listelenir; tarihle arayıp o günün kelimelerinden sınav olabilirsiniz.</p><div class="satir"><a class="dg dg-ana" href="#/calis">Çalışmaya başla</a></div></div></div>`;
    return;
  }
  if (F.ay == null) F.ay = F.aralik ? F.aralik.bit : g;
  let sinavlar = [], goster = ILK_GUN;
  const farkli = new Set(); for (const m of G.values()) for (const id of m.keys()) farkli.add(id);

  main.innerHTML = `<div class="ekran">
    <div class="ekran-bas"><h1>Günlük<span class="alt">${sayi(gunler.length)} günde ${sayi(farkli.size)} farklı kelime çalıştınız</span></h1></div>
    <div class="gunluk-izgara">
      <div class="gunluk-sol">
        <div class="ara-kutu">${ikon('ara')}<input type="search" id="gAra" placeholder="17 aralık, dün, salı… ya da kelime" aria-label="Tarih ya da kelime ara" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><button type="button" class="dg dg-ikon dg-hayalet temizle" id="gTemizle" aria-label="Aramayı temizle" hidden>${ikon('kapat')}</button></div>
        <div class="suzgec-cubuk" role="toolbar" aria-label="Hızlı tarih seçimi">
          ${[['', 'Tümü'], ['bugün', 'Bugün'], ['dün', 'Dün'], ['son 7 gün', 'Son 7 gün'], ['son 30 gün', 'Son 30 gün']].map(([v, a]) => `<button type="button" class="cip" data-hizli="${v}">${a}</button>`).join('')}
        </div>
        <section class="kutu takvim" id="takvim" aria-label="Takvim"></section>
      </div>
      <div class="gunluk-sag">
        <div class="liste-bilgi"><span class="yayil" id="gBilgi" aria-live="polite"></span><button type="button" class="cip" id="gYanlis">Yalnız yanlışlar</button></div>
        <div id="gAralikDg"></div>
        <div id="gunler"></div>
      </div>
    </div></div>`;
  const $ = s => main.querySelector(s);
  const ara = $('#gAra'); ara.value = F.q;

  function takvimCiz() {
    const [y, a] = gunTarih(F.ay).split('-').map(Number);
    const { bas, bit } = ayAraligi(y, a);
    const enEski = gunler[gunler.length - 1];
    let h = '';
    for (let i = haftaGunu(bas); i > 0; i--) h += '<span></span>';
    for (let n = bas; n <= bit; n++) {
      const m = G.get(n), s = !m ? 0 : m.size < 10 ? 1 : m.size < 25 ? 2 : m.size < 50 ? 3 : 4;
      const sec = F.aralik && n >= F.aralik.bas && n <= F.aralik.bit;
      h += `<button type="button" data-gun="${n}" data-s="${s}" ${m ? '' : 'disabled'} class="${n === g ? 'bugunku' : ''}" aria-pressed="${!!sec}" aria-label="${gunYaz(n, { day: 'numeric', month: 'long' })}: ${m ? m.size + ' kelime' : 'çalışılmadı'}" title="${m ? m.size + ' kelime' : ''}">${n - bas + 1}</button>`;
    }
    $('#takvim').innerHTML = `<div class="takvim-bas"><button type="button" class="dg dg-k dg-ikon dg-hayalet" data-ay="-1" ${bas <= enEski ? 'disabled' : ''} aria-label="Önceki ay">${ikon('geri')}</button><b>${gunYaz(bas, { month: 'long', year: 'numeric' })}</b><button type="button" class="dg dg-k dg-ikon dg-hayalet" data-ay="1" ${bit >= g ? 'disabled' : ''} aria-label="Sonraki ay">${ikon('ileri')}</button></div>
      <div class="takvim-gunler" aria-hidden="true">${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map(x => `<span>${x}</span>`).join('')}</div><div class="takvim-ic">${h}</div>`;
  }

  /** Süzgece uyan günler: [gün, Map(id → yanıtlar)] */
  function hesapla() {
    const kq = !F.aralik && F.q.trim() ? aksansiz(F.q.trim()) : '';
    const out = [];
    for (const gun of gunler) {
      if (F.aralik && (gun < F.aralik.bas || gun > F.aralik.bit)) continue;
      let m = G.get(gun);
      if (kq || F.yanlis) m = new Map([...m].filter(([id, y]) => (!F.yanlis || yanlisVar(y)) && (!kq || aramaMetni(kelime(id)).includes(kq))));
      if (m.size) out.push([gun, m]);
    }
    return { out, kq };
  }

  function gunIci(gun, m) {
    const sira = [...m].map(([id, y]) => [kelime(id), y]).sort((a, b) => (yanlisVar(b[1]) - yanlisVar(a[1])) || harmanla(a[0].en, b[0].en));
    const sn = sinavlar.filter(x => x.gun === gun);
    return `<div class="satir gun-dugmeler"><a class="dg dg-k dg-ana" href="${sinavYolu(gun, gun)}">${ikon('sinav', 'ikon-k')} Sınav yap</a><button type="button" class="dg dg-k" data-calis="${gun}">${ikon('oynat', 'ikon-k')} Kartlarla çalış</button></div>
      ${sn.length ? `<p class="kucuk soluk gun-sinav">Bu günkü sınavlar: ${sn.map(x => `<span class="etiket mavi" title="${SINAV_YON[x.yon] || ''}">${x.yon === 'et' ? 'EN→TR' : x.yon === 'te' ? 'TR→EN' : 'Karışık'} · ${x.dogru}/${x.toplam} · %${x.oran}</span>`).join(' ')}</p>` : ''}
      <ul class="liste">${sira.map(([k, y]) => `<li><a class="liste-ogesi gun-kelime" href="#/kelime/${yolKimlik(k.id)}"><span class="govde"><span class="k" lang="en">${kac(k.en)}</span><span class="a">${kac((k.tr || []).join(', '))}</span></span><span class="isaretler">${yonEtiketi('EN→TR', y.et)}${yonEtiketi('TR→EN', y.te)}</span></a></li>`).join('')}</ul>`;
  }
  const sinavYolu = (bas, bit) => `#/sinav?bas=${gunTarih(bas)}&bit=${gunTarih(bit)}${F.yanlis ? '&yanlis=1' : ''}`;

  let sonuc = [];
  function ciz() {
    const { out, kq } = hesapla();
    sonuc = out;
    const kume = new Set(); for (const [, m] of out) for (const id of m.keys()) kume.add(id);
    $('#gTemizle').hidden = !F.q;
    $('#gYanlis').setAttribute('aria-pressed', F.yanlis);
    main.querySelectorAll('[data-hizli]').forEach(b => {
      const r = b.dataset.hizli ? tarihCoz(b.dataset.hizli, g) : null;
      b.setAttribute('aria-pressed', r ? !!F.aralik && r.bas === F.aralik.bas && r.bit === F.aralik.bit : !F.aralik && !F.q.trim());
    });
    const ad = F.aralik ? (F.aralik.bas === F.aralik.bit ? gunYaz(F.aralik.bas) : `${gunYaz(F.aralik.bas, { day: 'numeric', month: 'short' })} – ${gunYaz(F.aralik.bit, { day: 'numeric', month: 'short', year: 'numeric' })}`) : '';
    $('#gBilgi').innerHTML = `${ad ? `<b>${ad}</b> · ` : ''}${sayi(kume.size)} kelime${out.length > 1 ? ` · ${sayi(out.length)} gün` : ''}`;
    $('#gAralikDg').innerHTML = F.aralik && out.length > 1 ? `<a class="dg dg-tam gun-aralik" href="${sinavYolu(F.aralik.bas, F.aralik.bit)}">${ikon('sinav')} Bu aralığın tamamından sınav yap</a>` : '';
    if (!out.length) {
      $('#gunler').innerHTML = `<div class="kutu bos-durum">${ikon('takvim')}<h2>${F.aralik ? 'Bu tarihte çalışma yok' : 'Sonuç yok'}</h2><p>${F.yanlis ? 'Bu seçimde yanlış yaptığınız kelime yok.' : F.aralik ? 'Takvimde renkli günler çalıştığınız günlerdir.' : `"${kac(F.q)}" bir tarih olarak anlaşılmadı, çalıştığınız kelimeler arasında da bulunamadı.`}</p></div>`;
      return;
    }
    const acik = kq || F.aralik ? 3 : 1; // en yeni gün(ler) açık gelir
    $('#gunler').innerHTML = out.slice(0, goster).map(([gun, m], i) => {
      const z = gunOzeti(m);
      return `<details class="kutu gun" data-gun="${gun}" ${i < acik ? 'open' : ''}><summary><span class="yayil"><b>${gunYaz(gun)}</b>${gun === g ? ' <span class="etiket mavi">bugün</span>' : gun === g - 1 ? ' <span class="etiket">dün</span>' : ''}<small>${sayi(z.kelime)} kelime · ${z.dogru} doğru${z.neredeyse ? ` · ${z.neredeyse} neredeyse` : ''}${z.yanlis ? ` · ${z.yanlis} yanlış` : ''}</small></span>${ikon('ileri', 'ok')}</summary><div class="gun-ic">${i < acik ? gunIci(gun, m) : ''}</div></details>`;
    }).join('') + (out.length > goster ? `<button type="button" class="dg dg-tam" id="gDaha">Daha eski günler (${sayi(out.length - goster)})</button>` : '');
    // kapalı günün içi açılınca çizilir
    main.querySelectorAll('details.gun').forEach(d => d.addEventListener('toggle', () => {
      const ic = d.querySelector('.gun-ic');
      if (d.open && !ic.innerHTML) ic.innerHTML = gunIci(+d.dataset.gun, sonuc.find(x => x[0] === +d.dataset.gun)[1]);
    }));
  }
  function sec(aralik, q = '') {
    F.aralik = aralik; F.q = q; ara.value = q; goster = ILK_GUN;
    F.ay = aralik ? Math.min(aralik.bit, g) : g;
    takvimCiz(); ciz();
  }

  const araGec = geciktir(() => {
    F.q = ara.value; F.aralik = tarihCoz(ara.value, g); goster = ILK_GUN;
    F.ay = F.aralik ? Math.min(F.aralik.bit, g) : g;
    takvimCiz(); ciz();
  }, 160);
  ara.addEventListener('input', araGec);
  ara.addEventListener('keydown', e => { if (e.key === 'Enter') ara.blur(); });
  main.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.hizli != null) return sec(b.dataset.hizli ? tarihCoz(b.dataset.hizli, g) : null);
    if (b.id === 'gTemizle') { sec(null); ara.focus(); return; }
    if (b.id === 'gYanlis') { F.yanlis = !F.yanlis; return ciz(); }
    if (b.id === 'gDaha') { goster += 30; return ciz(); }
    if (b.dataset.ay) {
      const [y, a] = gunTarih(F.ay).split('-').map(Number), r = ayAraligi(y, a);
      F.ay = b.dataset.ay === '1' ? r.bit + 1 : r.bas - 1;
      return takvimCiz();
    }
    if (b.closest('.takvim-ic')) {
      const n = +b.dataset.gun;
      return sec(F.aralik && F.aralik.bas === n && F.aralik.bit === n ? null : { bas: n, bit: n }); // seçili güne yeniden dokununca kalkar
    }
    if (b.dataset.calis) {
      const m = sonuc.find(x => x[0] === +b.dataset.calis)[1];
      return oturumKur({ ...S.ayar.kurulum, kaynak: 'hepsi', boy: 0 }, [...m.keys()].map(kelime).filter(k => !S.meta.get(k.id)?.cikar));
    }
  });
  takvimCiz(); ciz();
  depoHepsi('oturumlar').then(l => {
    sinavlar = l.filter(x => x.tur === 'sinav');
    if (sinavlar.length && main.isConnected) ciz();
  }).catch(() => { /* sınav geçmişi yoksa liste yine görünür */ });
  return () => araGec.iptal();
}
