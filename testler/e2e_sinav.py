"""Günlük + Kısa sınav uçtan uca testi (port 8792, sunucuyu kendisi açıp kapatır).
Koşum (Makale kökünden):  .venv\\Scripts\\python.exe kelime-kartlari\\testler\\e2e_sinav.py [cihaz-süzgeci]"""
import json, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
from e2e import CIHAZLAR, SITE, EKRAN

PORT = 8792
ADRES = f'http://localhost:{PORT}/'
SUZ = sys.argv[1] if len(sys.argv) > 1 else ''

# Üç güne yayılmış geçmiş: bugün 12 kelime, dün 5, 20 gün önce 30
TOHUM = """async () => {
  const V = await import('./js/veri.js'), T = await import('./js/tekrar.js');
  const g = V.bugun(), l = V.S.hazirKelimeler.filter(k => k.tr.length && k.sv === 'B1');
  const yaz = (k, yon, gun, s) => V.kayitYaz(k.id, yon, T.guncelle(V.kayit(k.id, yon), s, gun));
  for (let i = 20; i < 50; i++) yaz(l[i], 'et', g - 20, i % 4 ? 'dogru' : 'yanlis');
  for (let i = 10; i < 15; i++) yaz(l[i], 'te', g - 1, 'dogru');
  for (let i = 0; i < 12; i++) yaz(l[i], 'et', g, i < 3 ? 'yanlis' : 'dogru');
  await new Promise(r => setTimeout(r, 500));
  return [V.S.gunluk.size, l[0].en];
}"""


def kos(p, ad, motor, ayar):
    tarayici = getattr(p, motor).launch()
    if isinstance(ayar, str):
        ayar = dict(p.devices.get(ayar) or {'viewport': {'width': 810, 'height': 1080}}); ayar.pop('default_browser_type', None)
    s = tarayici.new_context(**ayar).new_page()
    hata, adim = [], []
    s.on('console', lambda m: m.type == 'error' and hata.append(m.text[:200]))
    s.on('pageerror', lambda e: hata.append('pageerror: ' + str(e)[:200]))
    tamam = lambda b, kosul, ek='': adim.append((b, bool(kosul), ek))
    ev = lambda js: s.evaluate("async () => { const V = await import('./js/veri.js'); " + js + ' }')
    def git(h, bekle):
        s.evaluate(f'location.hash = {json.dumps(h)}'); s.wait_for_selector(bekle, timeout=8000); s.wait_for_timeout(250)
    def cek(a):
        t = s.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        tamam(f'taşma yok ({a})', t <= 0, f'{t}px')
        s.screenshot(path=str(EKRAN / f'sinav_{ad}_{a}.png'))

    s.goto(ADRES); s.wait_for_selector('#devam', timeout=20000)
    git('#/gunluk', '.bos-durum'); tamam('boş günlük', 'Henüz' in s.inner_text('main'))
    git('#/sinav', '#sBaslat'); tamam('geçmiş yokken kaynak = bütün kelimeler', s.get_attribute('[data-kaynak="hepsi"]', 'aria-pressed') == 'true' and s.is_enabled('#sBaslat'))
    s.evaluate(TOHUM)
    git('#/ana', '#devam'); cek('ana')
    git('#/calis', '.sinav-baglanti'); cek('calis')

    # ---- günlük
    s.click('.ray a[data-sekme="gunluk"]'); s.wait_for_selector('details.gun'); s.wait_for_timeout(250)
    tamam('üç gün listelenir', s.locator('details.gun').count() == 3)
    tamam('bugün 12 kelime', '12 kelime' in s.locator('details.gun').first.inner_text())
    tamam('yanlışlar önce', '✗' in s.locator('.gun-kelime').first.inner_text())
    cek('gunluk')
    s.locator('details.gun summary').nth(1).click(); s.wait_for_timeout(200)
    tamam('kapalı gün açılınca dolar', s.locator('details.gun').nth(1).locator('.gun-kelime').count() == 5)
    ara = lambda q: (s.fill('#gAra', q), s.wait_for_timeout(350))
    ara('dün'); tamam('arama: dün', s.locator('.gun-kelime').count() == 5)
    d20 = ev("const { gunYaz } = await import('./js/ekran/gunluk.js'); return gunYaz(V.bugun() - 20, { day: 'numeric', month: 'long' });")
    ara(d20); tamam(f'arama: {d20}', s.locator('.gun-kelime').count() == 30)
    ara('31.12.2020'); tamam('boş tarih iletisi', 'Bu tarihte çalışma yok' in s.inner_text('#gunler'))
    kel = ev("return V.S.hazirKelimeler.filter(k => k.tr.length && k.sv === 'B1')[0].en;")
    ara(kel); tamam('arama: kelime', kel in s.inner_text('#gunler'))
    ara('qqzzxx'); tamam('bulunamadı iletisi', 'bulunamadı' in s.inner_text('#gunler'))
    s.click('#gTemizle'); s.wait_for_timeout(200); tamam('temizle', s.locator('details.gun').count() == 3)
    s.locator('.takvim-ic button[data-s="2"]').first.click(); s.wait_for_timeout(200)
    tamam('takvimden gün', s.locator('details.gun').count() == 1)
    s.click('[data-hizli="bugün"]'); s.click('#gYanlis'); s.wait_for_timeout(200)
    tamam('yalnız yanlışlar', s.locator('.gun-kelime').count() == 3); cek('gunluk_bugun')
    s.click('#gYanlis'); s.click('.gun-dugmeler a'); s.wait_for_selector('#sBaslat'); s.wait_for_timeout(200)

    # ---- sınav kurulumu + EN→TR kâğıt
    tamam('günlükten gelince 12 soru', s.inner_text('#adaySay') == '12 soru', s.inner_text('#adaySay')); cek('kurulum')
    s.click('#sBaslat'); s.wait_for_selector('.sinav-liste'); s.wait_for_timeout(250)
    tamam('12 satır alt alta', s.locator('.sinav-liste li').count() == 12)
    tamam('boşken bitir kapalı', not s.is_enabled('#bitir'))
    cevap = ev("const o = V.durumAl('aktifSinav'); return o.sorular.map(q => V.kelime(q.id).tr[0]);")
    s.fill('#y0', cevap[0]); s.press('#y0', 'Enter')
    tamam('Enter sonraki soruya geçer', s.evaluate('document.activeElement.id') == 'y1')
    for i in range(1, 9): s.fill(f'#y{i}', cevap[i])
    s.fill('#y9', 'qwxqwx'); cek('kagit')
    s.wait_for_timeout(700); s.reload(); s.wait_for_selector('.sinav-liste'); s.wait_for_timeout(250)
    tamam('yenilemede yanıtlar durur', s.input_value('#y9') == 'qwxqwx' and s.inner_text('#dolu') == '10 / 12')
    s.click('#kapat'); s.wait_for_selector('.uyari-kutu.bilgi'); s.click('.uyari-kutu.bilgi a'); s.wait_for_selector('.sinav-liste')
    once = ev("const o = V.durumAl('aktifSinav'); return o.sorular.map(q => (V.kayit(q.id, 'et') || {}).kutu);")
    s.click('#bitir'); s.wait_for_selector('dialog.pencere[open]'); tamam('boş uyarısı', '2 soru boş' in s.inner_text('dialog.pencere'))
    s.click('dialog .pencere-alt button[value="e"]'); s.wait_for_selector('.sinav-sonuc'); s.wait_for_timeout(250)
    say = [x.strip() for x in s.locator('.ozet-sayilar strong').all_inner_texts()]
    tamam('sonuç 9 doğru 3 yanlış %75', say == ['%75', '9', '0', '3'], str(say)); cek('sonuc')
    sonra = ev("const o = V.durumAl('aktifSinav'); return o.sorular.map(q => V.kayit(q.id, 'et').kutu);")
    tamam('aynı gün doğru kutuyu ilerletmez', sonra[:9] == once[:9], f'{once} → {sonra}')
    tamam('günlük sayaç', ev("const b = V.bugunku(); return [b.kart, b.dogru, b.yanlis];") == [12, 9, 3])
    s.click('[data-dogru-say]'); s.wait_for_timeout(250)
    tamam('doğru say', s.locator('.ozet-sayilar strong').nth(1).inner_text() == '10' and ev("const b = V.bugunku(); return [b.kart, b.dogru, b.yanlis];") == [12, 10, 2])
    s.locator('.sinav-yildiz').first.click()
    tamam('yıldız', ev("return V.meta(V.durumAl('aktifSinav').sorular[0].id).bilinmeyen === true;"))
    s.locator('.sinav-sonuc .k').first.locator('*').first.click(); s.wait_for_timeout(300)

    # ---- bilemediklerim, ters yön
    s.keyboard.press('Escape'); s.click('#yeniden'); s.wait_for_selector('.sinav-liste'); s.wait_for_timeout(200)
    tamam('bilemediklerim 2 soru', s.locator('.sinav-liste li').count() == 2)
    cevap = ev("return V.durumAl('aktifSinav').sorular.map(q => V.kelime(q.id).tr[0]);")
    for i, c in enumerate(cevap): s.fill(f'#y{i}', c)
    s.click('#bitir'); s.wait_for_selector('.sinav-sonuc'); tamam('%100', s.locator('.ozet-sayilar strong').first.inner_text() == '%100')
    s.click('#ters'); s.wait_for_selector('.sinav-liste'); s.wait_for_timeout(200)
    tamam('ters yön TR→EN', s.get_attribute('.sinav-liste .s', 'lang') == 'tr' and 'harf' in s.inner_text('.sinav-liste li')); cek('kagit_te')
    cevap = ev("return V.durumAl('aktifSinav').sorular.map(q => V.kelime(q.id).en);")
    for i, c in enumerate(cevap): s.fill(f'#y{i}', c.upper() + ' ')
    s.click('#bitir'); s.wait_for_selector('.sinav-sonuc'); tamam('TR→EN %100', s.locator('.ozet-sayilar strong').first.inner_text() == '%100')
    git('#/gunluk', 'details.gun'); s.wait_for_timeout(300)
    s.click('[data-hizli=""]') ; s.wait_for_timeout(200)
    tamam('günlükte 3 sınav sonucu', s.locator('.gun-sinav .etiket').count() == 3, str(s.locator('.gun-sinav').all_inner_texts())); cek('gunluk_sinavli')
    y = ev('const y = await V.yedekAl(); return [y.oturumlar.length, y.durum.some(d => d.k === "aktifSinav")];')
    tamam('yedekte sınav geçmişi var, yarım sınav yok', y == [3, False], str(y))

    # ---- 8.000 kelimelik uç durum yerine 50 soru, karışık yön; koyu tema
    git('#/sinav', '#sBaslat'); s.click('[data-kaynak="hepsi"]'); s.click('[data-alan="yon"] [data-v="karisik"]'); s.click('[data-alan="boy"] [data-v="50"]')
    s.evaluate("document.documentElement.dataset.tema = 'koyu'")
    s.click('#sBaslat'); s.wait_for_selector('.sinav-liste'); s.wait_for_timeout(200)
    tamam('50 soru karışık', s.locator('.sinav-liste li').count() == 50 and s.locator('.s[lang="tr"]').count() and s.locator('.s[lang="en"]').count()); cek('kagit_koyu')
    tamam('konsol hatası yok', not hata, ' | '.join(hata[:4]))
    tarayici.close()
    return adim


def main():
    sunucu = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', str(SITE)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    top = gec = 0
    try:
        for _ in range(60):  # sunucu hazır olana dek bekle
            try: urllib.request.urlopen(ADRES, timeout=1).close(); break
            except OSError: time.sleep(0.25)
        with sync_playwright() as p:
            for ad, motor, ayar in CIHAZLAR:
                if SUZ and not any(x in ad for x in SUZ.split(',')): continue
                try: adim = kos(p, ad, motor, ayar)
                except Exception as e: adim = [('çökme', False, str(e)[:600])]
                top += len(adim); gec += sum(a[1] for a in adim)
                print(f'{ad}: {sum(a[1] for a in adim)}/{len(adim)}', flush=True)
                for b, ok, ek in adim:
                    if not ok: print(f'   HATA {b}: {ek}')
    finally: sunucu.terminate()
    print(f'SONUÇ: {gec}/{top}')
    return 0 if gec == top else 1


if __name__ == '__main__': sys.exit(main())
