// Günlük (hangi gün hangi kelime çalışıldı) ve kısa sınav: saf işlevler (DOM / depo yok). Testler: testler/gunluk.test.mjs
import { tarihGun, gunTarih } from './tekrar.js';
import { aksansiz } from './metin.js';
import { karistir } from './oturum.js';

/* ------------------------------------------------------------------ günlere ayırma */

/**
 * İlerleme kayıtlarının geçmişinden gün → kelime dökümü.
 * @param {Iterable<{id:string, yon:string, gecmis?:[number,string][]}>} kayitlar
 * @returns {Map<number, Map<string, {et:string, te:string}>>}  et / te: o gün verilen yanıt kodları ("DYD")
 */
export function gunlereAyir(kayitlar) {
  const G = new Map();
  for (const x of kayitlar) {
    if (!x || !x.id || (x.yon !== 'et' && x.yon !== 'te')) continue;
    for (const [gun, kod] of x.gecmis || []) {
      if (!G.has(gun)) G.set(gun, new Map());
      const g = G.get(gun);
      if (!g.has(x.id)) g.set(x.id, { et: '', te: '' });
      g.get(x.id)[x.yon] += kod;
    }
  }
  return G;
}

/** Yanıt kodlarının özeti: 'yanlis' (bir kez bile yanlışsa) · 'neredeyse' · 'dogru' · null. */
export function kodSonuc(kodlar) {
  if (!kodlar) return null;
  if (kodlar.includes('Y')) return 'yanlis';
  if (/[NZ]/.test(kodlar)) return 'neredeyse';
  return 'dogru';
}
export const yanlisVar = y => (y.et + y.te).includes('Y');

/** Bir günün sayıları. */
export function gunOzeti(gunMap) {
  const s = { kelime: gunMap.size, dogru: 0, neredeyse: 0, yanlis: 0 };
  for (const y of gunMap.values()) s[kodSonuc(y.et + y.te) || 'dogru']++;
  return s;
}

/** [bas, bit] aralığında çalışılan kelimelerin kimlikleri. */
export function araliktakiler(G, bas, bit, yalnizYanlis = false) {
  const s = new Set();
  for (const [gun, m] of G) {
    if (gun < bas || gun > bit) continue;
    for (const [id, y] of m) if (!yalnizYanlis || yanlisVar(y)) s.add(id);
  }
  return s;
}

/* ------------------------------------------------------------------ yazılan tarihi anlama */

const AYLAR = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
const GUNLER = ['pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi', 'pazar'];
/** Pazartesi = 0 … Pazar = 6 */
export const haftaGunu = gun => (((gun + 3) % 7) + 7) % 7;

function ayBul(s) {
  if (s.length < 3) return -1;
  return AYLAR.findIndex(a => a.startsWith(s));
}
/** Geçerli takvim günü → gün numarası; 31.02 gibi olmayan tarih → null. */
function gunKur(y, a, g) {
  if (a < 1 || a > 12 || g < 1 || g > 31) return null;
  const t = `${String(y).padStart(4, '0')}-${String(a).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
  const n = tarihGun(t);
  return Number.isFinite(n) && gunTarih(n) === t ? n : null;
}
const yilAc = y => (y < 100 ? 2000 + y : y);
/** Ayın ilk ve son günü (a: 1–12). */
export function ayAraligi(y, a) {
  const bas = gunKur(y, a, 1);
  return { bas, bit: gunKur(a === 12 ? y + 1 : y, a === 12 ? 1 : a + 1, 1) - 1 };
}

/**
 * "17 aralık", "17.12.2026", "17/12", "17", "2026-12-17", "dün", "salı", "geçen hafta", "son 10 gün", "aralık 2026" …
 * Yıl (ya da ay) yazılmadıysa bugünden geriye doğru en yakın olan alınır.
 * @returns {{bas:number, bit:number}|null}  tarih değilse null
 */
export function tarihCoz(metin, bugun) {
  const s = aksansiz(String(metin || '')).replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const tek = n => (n == null ? null : { bas: n, bit: n });
  const [by, ba] = gunTarih(bugun).split('-').map(Number);
  const pzt = bugun - haftaGunu(bugun);
  const ayOnce = ba === 1 ? [by - 1, 12] : [by, ba - 1];
  switch (s) {
    case 'bugun': return tek(bugun);
    case 'dun': return tek(bugun - 1);
    case 'onceki gun': case 'evvelsi gun': case 'evvelki gun': return tek(bugun - 2);
    case 'bu hafta': return { bas: pzt, bit: bugun };
    case 'gecen hafta': return { bas: pzt - 7, bit: pzt - 1 };
    case 'bu ay': return { bas: ayAraligi(by, ba).bas, bit: bugun };
    case 'gecen ay': return ayAraligi(...ayOnce);
    case 'bu yil': return { bas: gunKur(by, 1, 1), bit: bugun };
  }
  let m = /^son (\d{1,3}) (gun|hafta|ay)$/.exec(s);
  if (m && +m[1] > 0) return { bas: bugun - +m[1] * { gun: 1, hafta: 7, ay: 30 }[m[2]] + 1, bit: bugun };
  m = /^(\d{1,3}) gun once$/.exec(s);
  if (m) return tek(bugun - +m[1]);
  // 2026-12-17
  m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(s);
  if (m) return tek(gunKur(+m[1], +m[2], +m[3]));
  // 17.12.2026 · 17/12/26 · 17-12 · 17 12
  m = /^(\d{1,2})[-./ ](\d{1,2})(?:[-./ ](\d{4}|\d{2}))?\.?$/.exec(s);
  if (m) {
    if (m[3]) return tek(gunKur(yilAc(+m[3]), +m[2], +m[1]));
    return tek(yilsiz(+m[1], +m[2]));
  }
  // 17 aralık [2026] [perşembe]
  m = /^(\d{1,2}) ?([a-z]+)(?: (\d{4}|\d{2}))?(?: ([a-z]+))?$/.exec(s);
  if (m && ayBul(m[2]) >= 0 && (!m[4] || GUNLER.includes(m[4]))) {
    const a = ayBul(m[2]) + 1;
    return tek(m[3] ? gunKur(yilAc(+m[3]), a, +m[1]) : yilsiz(+m[1], a));
  }
  // aralık [2026]
  m = /^([a-z]+)(?: (\d{4}))?$/.exec(s);
  if (m && AYLAR.includes(m[1])) {
    const a = AYLAR.indexOf(m[1]) + 1;
    return ayAraligi(m[2] ? +m[2] : a > ba ? by - 1 : by, a);
  }
  if (GUNLER.includes(s)) return tek(bugun - ((haftaGunu(bugun) - GUNLER.indexOf(s) + 7) % 7));
  // yalnız gün: 17
  m = /^(\d{1,2})$/.exec(s);
  if (m) {
    let y = by, a = ba;
    for (let i = 0; i < 12; i++) {
      const n = gunKur(y, a, +m[1]);
      if (n != null && n <= bugun) return tek(n);
      if (--a === 0) { a = 12; y--; }
    }
  }
  return null;

  function yilsiz(g, a) {
    // 29 Şubat için birkaç yıl geriye bakılır
    for (let y = by; y > by - 8; y--) { const n = gunKur(y, a, g); if (n != null && n <= bugun) return n; }
    return null;
  }
}

/* ------------------------------------------------------------------ kısa sınav */

export const SINAV_YON = { et: 'İngilizce → Türkçe', te: 'Türkçe → İngilizce', karisik: 'Karışık yön' };

/** Sınav sorularını seç: karışık sıra, kelime başına tek soru. boy 0 = hepsi. */
export function sinavSec(kelimeler, { yon = 'et', boy = 20 } = {}, rnd = Math.random) {
  const uygun = kelimeler.filter(k => k && k.en && k.tr && k.tr.length);
  const s = karistir(uygun, rnd);
  return (boy > 0 ? s.slice(0, boy) : s)
    .map(k => ({ id: k.id, yon: yon === 'karisik' ? (rnd() < 0.5 ? 'et' : 'te') : yon, yanit: '' }));
}

/** Sınav sonucu: eşanlam doğru, yazım hatası yarım sayılır. */
export function sinavOzeti(sorular) {
  const s = { toplam: sorular.length, dogru: 0, neredeyse: 0, yanlis: 0, oran: 0 };
  for (const q of sorular) {
    if (q.sonuc === 'dogru' || q.sonuc === 'esanlam') s.dogru++;
    else if (q.sonuc === 'neredeyse') s.neredeyse++;
    else s.yanlis++;
  }
  s.oran = s.toplam ? Math.round(((s.dogru + s.neredeyse / 2) / s.toplam) * 100) : 0;
  return s;
}
