// Kısa sınav: kurulum (#/sinav) ve sınav kâğıdı + sonuç (#/sinav/kagit). Kelimeler alt alta, hepsi bir arada yanıtlanır.
import { S, kelime, kayit, suz, meta, metaYaz, kabulEkle, sinavKaydet, yanlisSayisi, gunlukEkle, xpEkle, durumAl, durumYaz, ayarKaydet, bugun, trdenEn, tumDesteler, SEVIYELER, TURLER } from '../veri.js';
import { koy as depoKoy } from '../depo.js';
import { gunTarih, tarihGun } from '../tekrar.js';
import { gunlereAyir, araliktakiler, sinavSec, sinavOzeti, SINAV_YON } from '../gunluk.js';
import { denetleTr, denetleEn } from '../denetim.js';
import { kartPuani } from '../puan.js';
import { harfSayisi } from '../metin.js';
import { enSar } from '../balon.js';
import { oku } from '../ses.js';
import { ikon, kac, sayi, bildir, onay, sureYaz, geciktir } from '../ui.js';

const KAYNAKLAR = [
  ['bugun', 'Bugün'], ['dun', 'Dün'], ['hafta', 'Son 7 gün'], ['ay', 'Son 30 gün'], ['tarih', 'Tarih seç'],
  ['yanlis', 'Yanlış yaptıklarım'], ['yildiz', '★ Yıldızlılar'], ['hepsi', 'Bütün kelimeler'],
];
const TARIHLI = new Set(['bugun', 'dun', 'hafta', 'ay', 'tarih']);
const YON_AC = { et: 'İngilizcesi verilir, Türkçe anlamını yazarsınız.', te: 'Türkçesi verilir, İngilizcesini yazarsınız.', karisik: 'Her soruda yön rastgele seçilir.' };
const ADLAR = Object.fromEntries(KAYNAKLAR);
export const yarimSinav = () => { const o = durumAl('aktifSinav'); return o && !o.bitti && o.sorular ? o : null; };
const yanitli = o => o.sorular.filter(q => q.yanit.trim()).length;

export function sinavEkrani(main, parca = [], sorgu = new URLSearchParams()) {
  return parca[1] === 'kagit' ? kagitEkrani(main) : sinavKurulum(main, sorgu);
}

/* ================================================================== kurulum */
function sinavKurulum(main, sorgu) {
  const g = bugun();
  const G = gunlereAyir(S.ilerleme.values());
  const k = { ...S.ayar.sinav, bas: g, bit: g, yalnizYanlis: false };
  if (sorgu.get('bas')) { // Günlük'ten gelindi
    const bas = tarihGun(sorgu.get('bas')), bit = tarihGun(sorgu.get('bit') || sorgu.get('bas'));
    if (Number.isFinite(bas) && Number.isFinite(bit)) Object.assign(k, { kaynak: 'tarih', bas, bit, sv: [], deste: '' });
    k.yalnizYanlis = sorgu.get('yanlis') === '1';
  }
  const aralik = kaynak => ({ bugun: [g, g], dun: [g - 1, g - 1], hafta: [g - 6, g], ay: [g - 29, g], tarih: [Math.min(k.bas, k.bit), Math.max(k.bas, k.bit)] }[kaynak]);
  function adaylar(kaynak = k.kaynak, duz = false) {
    let l = duz ? suz({ cikarHaric: true }) : suz({ cikarHaric: true, sv: k.sv, deste: k.deste });
    if (TARIHLI.has(kaynak)) { const s = araliktakiler(G, ...aralik(kaynak), !duz && k.yalnizYanlis); l = l.filter(x => s.has(x.id)); }
    if (kaynak === 'yanlis') l = l.filter(x => yanlisSayisi(x.id) > 0);
    if (kaynak === 'yildiz') l = l.filter(x => S.meta.get(x.id)?.bilinmeyen);
    return l;
  }
  const say = Object.fromEntries(KAYNAKLAR.map(([v]) => [v, v === 'tarih' ? null : adaylar(v, true).length]));
  // hatırlanan kaynak bugün boşsa dolu olan ilk kaynağa geç
  if (k.kaynak !== 'tarih' && !say[k.kaynak]) k.kaynak = KAYNAKLAR.map(x => x[0]).find(v => say[v]) || 'hepsi';
  const yarim = yarimSinav();
  const bol = (ad, liste, deger) => `<div class="bolumlu" data-alan="${ad}">${liste.map(([v, a]) => `<button type="button" data-v="${v}" aria-pressed="${String(deger) === String(v)}">${a}</button>`).join('')}</div>`;
  main.innerHTML = `<div class="ekran ekran-dar">
    <div class="ekran-bas"><h1>Kısa sınav<span class="alt">Kelimeler alt alta sorulur; hepsini yazıp sonunda denetlersiniz.</span></h1></div>
    ${yarim ? `<div class="uyari-kutu bilgi" style="margin-bottom:14px">${ikon('sinav')}<div class="yayil">Yarım kalan sınavınız var: ${yanitli(yarim)} / ${yarim.sorular.length} yanıtlandı.</div><a class="dg dg-k dg-ana" href="#/sinav/kagit">Devam et</a></div>` : ''}
    <div class="kurulum">
      <section class="kutu"><h2>Soru yönü</h2>${bol('yon', [['et', 'EN → TR'], ['te', 'TR → EN'], ['karisik', 'Karışık']], k.yon)}<p class="kucuk soluk" id="yonAc" style="margin-top:8px"></p></section>
      <section class="kutu"><h2>Hangi kelimeler</h2>
        <div class="cip-grup" id="kaynak">${KAYNAKLAR.map(([v, a]) => `<button type="button" class="cip" data-kaynak="${v}" aria-pressed="${v === k.kaynak}">${a}${say[v] == null ? '' : ` <span class="say">${sayi(say[v])}</span>`}</button>`).join('')}</div>
        <div class="form-izgara iki tarih-alan" id="tarihAlan"><label class="alan"><span>Başlangıç</span><input type="date" id="sBas" max="${gunTarih(g)}" value="${gunTarih(k.bas)}"></label><label class="alan"><span>Bitiş</span><input type="date" id="sBit" max="${gunTarih(g)}" value="${gunTarih(k.bit)}"></label></div>
        <button type="button" class="cip" id="yalnizYanlis" style="margin-top:12px" aria-pressed="${k.yalnizYanlis}">Yalnız o gün yanlış yaptıklarım</button>
      </section>
      <section class="kutu"><h2>Kaç soru</h2>${bol('boy', [[10, '10'], [20, '20'], [30, '30'], [50, '50'], [0, 'Hepsi']], k.boy)}</section>
      <section class="kutu"><h2>Seviye ve deste <span class="soluk kucuk">(isteğe bağlı)</span></h2>
        <div class="cip-grup" id="sv">${SEVIYELER.map(s => `<button type="button" class="cip" data-sv="${s}" aria-pressed="${k.sv.includes(s)}">${s}</button>`).join('')}</div>
        <div class="alan" style="margin-top:12px"><span>Deste</span><select id="sDeste" aria-label="Deste"><option value="">Bütün desteler</option>${tumDesteler().map(d => `<option value="${kac(d.kod)}" ${d.kod === k.deste ? 'selected' : ''}>${kac(d.ad)} (${d.adet})</option>`).join('')}</select></div>
      </section>
      <div class="baslat-cubuk"><div class="yayil"><b id="adaySay">…</b><small id="adayAd"></small></div><button type="button" class="dg dg-ana" id="sBaslat">${ikon('oynat')} Başlat</button></div>
    </div></div>`;
  const $ = s => main.querySelector(s);
  function guncelle(sakla = true) {
    if (sakla) ayarKaydet({ sinav: { yon: k.yon, boy: k.boy, sv: k.sv, deste: k.deste, kaynak: k.kaynak === 'tarih' ? S.ayar.sinav.kaynak : k.kaynak } });
    $('#yonAc').textContent = YON_AC[k.yon];
    $('#tarihAlan').hidden = k.kaynak !== 'tarih';
    $('#yalnizYanlis').hidden = !TARIHLI.has(k.kaynak);
    const n = adaylar().length, soru = k.boy ? Math.min(k.boy, n) : n;
    $('#adaySay').textContent = n ? `${sayi(soru)} soru` : 'Uygun kelime yok';
    $('#adayAd').textContent = n > soru ? `${sayi(n)} kelimeden rastgele` : n ? 'kelimelerin hepsi sorulur' : 'başka bir kaynak ya da tarih seçin';
    $('#sBaslat').disabled = !n;
  }
  main.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const bolum = b.closest('.bolumlu');
    if (bolum) { const a = bolum.dataset.alan; k[a] = a === 'boy' ? Number(b.dataset.v) : b.dataset.v; bolum.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); return guncelle(); }
    if (b.dataset.kaynak) { k.kaynak = b.dataset.kaynak; main.querySelectorAll('[data-kaynak]').forEach(x => x.setAttribute('aria-pressed', x === b)); return guncelle(); }
    if (b.dataset.sv) { const v = b.dataset.sv; k.sv = k.sv.includes(v) ? k.sv.filter(x => x !== v) : [...k.sv, v]; b.setAttribute('aria-pressed', k.sv.includes(v)); return guncelle(); }
    if (b.id === 'yalnizYanlis') { k.yalnizYanlis = !k.yalnizYanlis; b.setAttribute('aria-pressed', k.yalnizYanlis); return guncelle(); }
    if (b.id === 'sBaslat') {
      if (yarim && yanitli(yarim) && !await onay('Yarım kalan sınavınızdaki yanıtlar silinecek.', { baslik: 'Yeni sınav başlasın mı?', tamam: 'Yeni sınav' })) return;
      const [x, y] = aralik(k.kaynak) || [];
      const kisa = n => new Date(n * 864e5).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      sinavBaslat(adaylar(), { yon: k.yon, boy: k.boy, ad: k.kaynak === 'tarih' ? (x === y ? kisa(x) : `${kisa(x)} – ${kisa(y)}`) : ADLAR[k.kaynak] });
    }
  });
  main.addEventListener('change', e => {
    if (e.target.id === 'sDeste') { k.deste = e.target.value; return guncelle(); }
    const n = tarihGun(e.target.value); if (!Number.isFinite(n)) return;
    if (e.target.id === 'sBas') { k.bas = n; if (k.bit < n) { k.bit = n; $('#sBit').value = e.target.value; } guncelle(); }
    if (e.target.id === 'sBit') { k.bit = n; if (k.bas > n) { k.bas = n; $('#sBas').value = e.target.value; } guncelle(); }
  });
  guncelle(false);
}

/** Verilen kelimelerden sınav kur ve kâğıdı aç. */
export function sinavBaslat(kelimeler, { yon, boy = 0, ad = '' }) {
  sorularlaBaslat(sinavSec(kelimeler, { yon, boy }), yon, ad);
}
function sorularlaBaslat(sorular, yon, ad) {
  if (!sorular.length) { bildir('Bu seçimde sorulabilecek kelime yok.', { tur: 'hata' }); return; }
  durumYaz('aktifSinav', { v: 1, id: 's' + Date.now().toString(36), basla: Date.now(), sure: 0, ad, yon, sorular, bitti: false });
  if (location.hash === '#/sinav/kagit') dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/sinav/kagit';
}

/* ================================================================== sınav kâğıdı */
const trSoru = k => k.tr.slice(0, 3).join(', ');

function kagitEkrani(main) {
  const o = durumAl('aktifSinav');
  if (o && o.sorular) o.sorular = o.sorular.filter(q => kelime(q.id)); // bu arada silinen kartlar
  if (!o || !o.sorular || !o.sorular.length) {
    main.innerHTML = `<div class="ekran ekran-dar"><div class="bos-durum">${ikon('sinav')}<h2>Süren sınav yok</h2><p>Yeni bir kısa sınav başlatın.</p><div class="satir"><a class="dg dg-ana" href="#/sinav">Kısa sınav</a></div></div></div>`;
    return;
  }
  if (o.bitti) return sonucEkrani(main, o);
  document.body.classList.add('odak');
  const n = o.sorular.length;
  main.innerHTML = `<div class="ekran ekran-dar sinav">
    <div class="sinav-ust"><button type="button" class="dg dg-ikon dg-hayalet" id="kapat" aria-label="Sınavı kapat (yanıtlar saklanır)">${ikon('kapat')}</button>
      <div class="yayil"><h1>Kısa sınav</h1><small class="soluk">${SINAV_YON[o.yon]}${o.ad ? ' · ' + kac(o.ad) : ''}</small></div></div>
    <form id="kagit" autocomplete="off"><ol class="kutu sinav-liste">${o.sorular.map((q, i) => {
      const k = kelime(q.id), et = q.yon === 'et';
      return `<li><span class="no">${i + 1}</span><label for="y${i}"><span class="s" lang="${et ? 'en' : 'tr'}">${kac(et ? k.en : trSoru(k))}</span><small>${kac(TURLER[k.tur] || k.tur || '')}${et ? '' : ` · ${harfSayisi(k.en)} harf`}</small></label>
        <input type="text" id="y${i}" data-i="${i}" value="${kac(q.yanit)}" placeholder="${et ? 'Türkçesi' : 'İngilizcesi'}" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="${i < n - 1 ? 'next' : 'done'}"></li>`;
    }).join('')}</ol>
    <div class="baslat-cubuk"><div class="yayil"><b id="dolu"></b><small>yanıtlandı</small></div><button type="submit" class="dg dg-ana" id="bitir">${ikon('dogru')} Bitir ve denetle</button></div></form></div>`;
  const $ = s => main.querySelector(s);
  const kutular = [...main.querySelectorAll('.sinav-liste input')];
  const bas = Date.now(), sure0 = o.sure || 0;
  const kaydet = () => { o.sure = sure0 + (Date.now() - bas); durumYaz('aktifSinav', o); };
  const kaydetGec = geciktir(kaydet, 400);
  const sayac = () => { const d = yanitli(o); $('#dolu').textContent = `${d} / ${n}`; $('#bitir').disabled = !d; };
  let bitti = false;

  $('#kagit').addEventListener('input', e => {
    const i = e.target.dataset.i; if (i == null) return;
    o.sorular[i].yanit = e.target.value; sayac(); kaydetGec();
  });
  $('#kagit').addEventListener('keydown', e => {
    const i = Number(e.target.dataset.i); if (Number.isNaN(i) || e.isComposing) return;
    const git = e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!git) return;
    e.preventDefault(); // Enter sınavı yanlışlıkla bitirmesin
    const h = kutular[i + git];
    if (h) { h.focus(); h.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    else if (git > 0 && e.key === 'Enter') $('#bitir').focus();
  });
  $('#kagit').addEventListener('submit', async e => {
    e.preventDefault();
    if (bitti) return;
    const bos = n - yanitli(o);
    if (bos && !await onay(`${bos} soru boş kaldı. Boş sorular yanlış sayılır.`, { baslik: 'Sınav bitsin mi?', tamam: 'Bitir' })) { kutular.find(x => !x.value.trim())?.focus(); return; }
    if (bitti || !main.isConnected) return;
    bitti = true; kaydetGec.iptal();
    o.sure = sure0 + (Date.now() - bas);
    denetle(o);
    document.body.classList.remove('odak');
    const yeni = main.cloneNode(false); main.replaceWith(yeni); // sınav dinleyicileri kalmasın
    scrollTo(0, 0);
    sonucEkrani(yeni, o);
  });
  $('#kapat').onclick = () => { location.hash = '#/sinav'; };
  sayac();
  if (matchMedia('(pointer: fine)').matches) (kutular.find(x => !x.value.trim()) || kutular[0]).focus({ preventScroll: true });
  return () => { document.body.classList.remove('odak'); kaydetGec.iptal(); if (!bitti) kaydet(); };
}

/** Bütün yanıtları denetle; ilerleme, günlük ve puanı bir kez işle. */
function denetle(o) {
  const b = { tolerans: S.ayar.tolerans, digerTr: S.trKume, enKume: S.enKume, trdenEn };
  const t = { kart: 0, dogru: 0, neredeyse: 0, yanlis: 0, puan: 0, yeni: 0, sure: Math.round(o.sure / 1000) };
  for (const q of o.sorular) {
    const k = kelime(q.id), m = meta(q.id), bos = !q.yanit.trim();
    const r = bos ? { sonuc: 'yanlis', not: 'bos' } : q.yon === 'et' ? denetleTr(q.yanit, { ...k, kabulTr: m.kabulTr }, b) : denetleEn(q.yanit, { ...k, kabulEn: m.kabulEn }, b);
    q.sonuc = r.sonuc === 'bos' ? 'yanlis' : r.sonuc;
    q.not = r.not; q.eslesen = r.eslesen;
    q.once = kayit(q.id, q.yon); // "Doğru say" bu kayda dönüp yeniden işler
    q.puan = kartPuani({ sonuc: q.sonuc, kip: 'yaz' });
    sinavKaydet(q.id, q.yon, q.sonuc, q.once);
    t.kart++; t.puan += q.puan;
    t[q.sonuc === 'esanlam' ? 'dogru' : q.sonuc]++;
    if (!q.once || q.once.son == null) t.yeni++;
  }
  o.bitti = true; o.gun = bugun();
  gunlukEkle(t); if (t.puan) xpEkle(t.puan);
  durumYaz('aktifSinav', o);
  gecmiseYaz(o);
}

async function gecmiseYaz(o) {
  const z = sinavOzeti(o.sorular);
  const kayitli = { tur: 'sinav', id: o.id, gun: o.gun, yon: o.yon, ad: o.ad, dogru: z.dogru, toplam: z.toplam, oran: z.oran, sure: Math.round(o.sure / 1000) };
  if (o.no != null) kayitli.no = o.no;
  try { const no = await depoKoy('oturumlar', kayitli); if (o.no == null) { o.no = no; if (durumAl('aktifSinav') === o) durumYaz('aktifSinav', o); } } catch (e) { console.warn('Sınav geçmişi yazılamadı', e); }
}

/* ================================================================== sonuç */
const IM = { dogru: 'dogru', esanlam: 'dogru', neredeyse: 'yakin', yanlis: 'yanlis' };

function sonucEkrani(main, o) {
  const satir = (q, i) => {
    const k = kelime(q.id); if (!k) return '';
    const sinif = q.sonuc === 'esanlam' ? 'dogru' : q.sonuc, yazilan = q.yanit.trim();
    const aciklama = q.sonuc === 'esanlam' ? `Eşanlamlısını yazdınız: <b>${kac(yazilan)}</b>`
      : q.sonuc === 'neredeyse' ? `Yazdığınız: <b>${kac(yazilan)}</b> · yazım hatası`
      : q.sonuc === 'yanlis' ? (yazilan ? `Yazdığınız: <s>${kac(yazilan)}</s>` : 'Boş bıraktınız')
      : q.yon === 'et' ? `Yazdığınız: <b>${kac(yazilan)}</b>` : '';
    const yildiz = !!meta(k.id).bilinmeyen;
    return `<li class="s-${sinif}"><span class="im">${ikon(IM[q.sonuc])}<span class="gizli-metin">${sinif === 'dogru' ? 'doğru' : sinif === 'neredeyse' ? 'neredeyse' : 'yanlış'}</span></span>
      <div class="govde"><div class="sk"><span class="no">${i + 1}.</span> <span class="k" lang="en">${enSar(k.en)}</span> <button type="button" class="dg dg-k dg-ikon dg-hayalet ses-dg" data-oku="${kac(k.en)}" aria-label="${kac(k.en)} sesli oku">${ikon('ses', 'ikon-k')}</button></div>
        <div class="anlam">${kac(k.tr.join(', '))}</div>${aciklama ? `<div class="yazilan">${aciklama}</div>` : ''}
        ${yazilan && (q.sonuc === 'yanlis' || q.sonuc === 'neredeyse') ? `<button type="button" class="dg dg-k" data-dogru-say="${i}">Bunu doğru say</button>` : ''}</div>
      <button type="button" class="sinav-yildiz" data-yildiz="${kac(k.id)}" aria-pressed="${yildiz}" aria-label="${kac(k.en)}: yıldızla" title="Yıldızlılara ekle / çıkar">${yildiz ? '★' : '☆'}</button></li>`;
  };
  function ciz() {
    const z = sinavOzeti(o.sorular), ters = o.yon === 'et' ? 'te' : o.yon === 'te' ? 'et' : null, kalan = z.yanlis + z.neredeyse;
    main.innerHTML = `<div class="ekran ekran-dar sinav">
      <div class="ekran-bas"><h1>Sınav sonucu<span class="alt">${SINAV_YON[o.yon]}${o.ad ? ' · ' + kac(o.ad) : ''} · ${sureYaz(o.sure / 1000)}</span></h1></div>
      <section class="kutu ozet sinav-ozet"><div class="ozet-sayilar"><div><strong>%${z.oran}</strong><span>başarı</span></div><div class="s-dogru"><strong>${z.dogru}</strong><span>doğru</span></div><div class="s-neredeyse"><strong>${z.neredeyse}</strong><span>yazım hatası</span></div><div class="s-yanlis"><strong>${z.yanlis}</strong><span>yanlış</span></div></div>
        <div class="satir" style="justify-content:center">${kalan ? `<button type="button" class="dg dg-ana" id="yeniden">Bilemediklerimi yeniden sor (${kalan})</button>` : ''}${ters ? `<button type="button" class="dg" id="ters">Aynı kelimeler, ${SINAV_YON[ters]}</button>` : ''}<a class="dg" href="#/sinav">Yeni sınav</a></div></section>
      <ol class="kutu sinav-sonuc">${o.sorular.map(satir).join('')}</ol></div>`;
  }
  main.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.oku) return void oku(b.dataset.oku);
    if (b.dataset.yildiz) {
      const id = b.dataset.yildiz, v = !meta(id).bilinmeyen;
      metaYaz(id, { bilinmeyen: v }); b.setAttribute('aria-pressed', v); b.textContent = v ? '★' : '☆'; return;
    }
    if (b.dataset.dogruSay) {
      const q = o.sorular[b.dataset.dogruSay], puan = kartPuani({ sonuc: 'dogru', kip: 'yaz' });
      kabulEkle(q.id, q.yon === 'et' ? 'kabulTr' : 'kabulEn', q.yanit);
      sinavKaydet(q.id, q.yon, 'dogru', q.once);
      gunlukEkle({ [q.sonuc]: -1, dogru: 1, puan: puan - q.puan }); xpEkle(puan - q.puan);
      q.sonuc = 'dogru'; q.not = 'kabul'; q.puan = puan;
      durumYaz('aktifSinav', o); gecmiseYaz(o);
      bildir('Kabul edildi: bu yanıt artık bu kelimede doğru sayılır.', { tur: 'tamam' });
      const y = scrollY; ciz(); scrollTo(0, y); return;
    }
    if (b.id === 'yeniden') return sorularlaBaslat(sinavKaristir(o.sorular.filter(q => q.sonuc === 'yanlis' || q.sonuc === 'neredeyse')), o.yon, o.ad);
    if (b.id === 'ters') return sinavBaslat(o.sorular.map(q => kelime(q.id)), { yon: o.yon === 'et' ? 'te' : 'et', ad: o.ad });
  });
  ciz();
}
/** Aynı soruları (yönleriyle) boş yanıtla, karışık sırada yeniden kur. */
function sinavKaristir(sorular) {
  const yon = new Map(sorular.map(q => [q.id, q.yon]));
  return sinavSec(sorular.map(q => kelime(q.id)), { boy: 0 }).map(q => ({ ...q, yon: yon.get(q.id) }));
}
