import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunlereAyir, gunOzeti, araliktakiler, kodSonuc, tarihCoz, haftaGunu, ayAraligi, sinavSec, sinavOzeti } from '../site/js/gunluk.js';
import { tarihGun, gunTarih, guncelle, sinavGuncelle } from '../site/js/tekrar.js';
import { tohumlu } from '../site/js/oturum.js';

const B = tarihGun('2026-12-17'); // Perşembe
const coz = s => { const r = tarihCoz(s, B); return r && (r.bas === r.bit ? gunTarih(r.bas) : `${gunTarih(r.bas)}..${gunTarih(r.bit)}`); };

test('hafta günü ve ay aralığı', () => {
  assert.equal(haftaGunu(B), 3); assert.equal(haftaGunu(tarihGun('2026-12-14')), 0); assert.equal(haftaGunu(tarihGun('2026-12-20')), 6);
  assert.deepEqual(Object.values(ayAraligi(2024, 2)).map(gunTarih), ['2024-02-01', '2024-02-29']);
  assert.deepEqual(Object.values(ayAraligi(2026, 12)).map(gunTarih), ['2026-12-01', '2026-12-31']);
});

for (const [yazi, beklenen] of [
  ['bugün', '2026-12-17'], ['BUGÜN', '2026-12-17'], ['dün', '2026-12-16'], ['dun', '2026-12-16'], ['önceki gün', '2026-12-15'], ['3 gün önce', '2026-12-14'],
  ['17 aralık', '2026-12-17'], ['17 Aralık 2026', '2026-12-17'], ['17 ARALIK 2026 Perşembe', '2026-12-17'], ['5 kas', '2026-11-05'], ['18 aralık', '2025-12-18'],
  ['17.12.2026', '2026-12-17'], ['17/12/26', '2026-12-17'], ['17-12', '2026-12-17'], ['1.1', '2026-01-01'], ['2026-12-03', '2026-12-03'], ['  9  kasım ', '2026-11-09'],
  ['17', '2026-12-17'], ['18', '2026-11-18'], ['31', '2026-10-31'], ['29 şubat', '2024-02-29'],
  ['salı', '2026-12-15'], ['perşembe', '2026-12-17'], ['cuma', '2026-12-11'],
  ['aralık', '2026-12-01..2026-12-31'], ['ekim 2026', '2026-10-01..2026-10-31'], ['bu hafta', '2026-12-14..2026-12-17'], ['geçen hafta', '2026-12-07..2026-12-13'],
  ['geçen ay', '2026-11-01..2026-11-30'], ['son 7 gün', '2026-12-11..2026-12-17'],
  ['31.02.2026', null], ['45', null], ['0', null], ['apple', null], ['', null], ['   ', null], ['17 elma', null], ['13.13', null], ['son 0 gün', null], ['may', null],
]) test(`tarih: "${yazi}"`, () => assert.equal(coz(yazi), beklenen));

test('geçen ay ocakta önceki yıla geçer', () => {
  const r = tarihCoz('geçen ay', tarihGun('2027-01-05'));
  assert.equal(gunTarih(r.bas), '2026-12-01'); assert.equal(gunTarih(r.bit), '2026-12-31');
});

test('günlere ayırma, özet ve aralık', () => {
  const G = gunlereAyir([
    { id: 'a', yon: 'et', gecmis: [[B - 1, 'Y'], [B, 'D']] }, { id: 'a', yon: 'te', gecmis: [[B, 'N']] },
    { id: 'b', yon: 'et', gecmis: [[B, 'Y'], [B, 'D']] }, { id: 'c', yon: 'et' }, null,
  ]);
  assert.deepEqual([...G.keys()].sort(), [B - 1, B]);
  assert.deepEqual(G.get(B).get('a'), { et: 'D', te: 'N' });
  assert.deepEqual(gunOzeti(G.get(B)), { kelime: 2, dogru: 0, neredeyse: 1, yanlis: 1 });
  assert.deepEqual([...araliktakiler(G, B - 5, B)].sort(), ['a', 'b']);
  assert.deepEqual([...araliktakiler(G, B, B, true)], ['b']);
  assert.equal(kodSonuc(''), null); assert.equal(kodSonuc('DK'), 'dogru');
});

test('sınav seçimi: sayı, yön, tekrar yok, karşılıksız sorulmaz', () => {
  const K = Array.from({ length: 30 }, (_, i) => ({ id: 'w' + i, en: 'w' + i, tr: i === 5 ? [] : ['t' + i] }));
  const s = sinavSec(K, { yon: 'te', boy: 20 }, tohumlu(3));
  assert.equal(s.length, 20); assert.equal(new Set(s.map(x => x.id)).size, 20); assert.ok(s.every(x => x.yon === 'te' && x.yanit === ''));
  const h = sinavSec(K, { yon: 'karisik', boy: 0 }, tohumlu(3));
  assert.equal(h.length, 29); assert.ok(h.some(x => x.yon === 'et') && h.some(x => x.yon === 'te'));
});
test('sınav özeti', () => {
  assert.deepEqual(sinavOzeti(['dogru', 'esanlam', 'neredeyse', 'yanlis'].map(sonuc => ({ sonuc }))), { toplam: 4, dogru: 2, neredeyse: 1, yanlis: 1, oran: 63 });
  assert.equal(sinavOzeti([]).oran, 0);
});

test('sınav: aynı gün doğru bilmek kutuyu ilerletmez, yanlış geri düşürür', () => {
  const k = guncelle(null, 'dogru', B); // kutu 1, yarın
  const d = sinavGuncelle(sinavGuncelle(k, 'dogru', B), 'dogru', B);
  assert.equal(d.kutu, 1); assert.equal(d.vade, B + 1); assert.equal(d.dogru, 3); assert.equal(d.gecmis.length, 3);
  assert.equal(sinavGuncelle(k, 'yanlis', B).kutu, 0);
  const y = guncelle(null, 'yanlis', B);
  assert.equal(sinavGuncelle(y, 'dogru', B).vade, B + 1); assert.equal(sinavGuncelle(y, 'dogru', B).kutu, 0);
});
test('sınav: zamanı gelmiş ya da yeni kelimede normal ilerler', () => {
  assert.equal(sinavGuncelle(null, 'dogru', B).kutu, 1);
  const k = guncelle(null, 'dogru', B - 3);
  assert.equal(sinavGuncelle(k, 'dogru', B).kutu, 2);
  const erken = { ...k, kutu: 4, vade: B + 9 };
  assert.equal(sinavGuncelle(erken, 'dogru', B).kutu, 4); assert.equal(sinavGuncelle(erken, 'dogru', B).vade, B + 9);
});
