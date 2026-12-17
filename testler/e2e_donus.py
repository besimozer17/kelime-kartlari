"""Cümledeki kelimeden ekleme / sözlük → "Çalışmaya dön" uçtan uca testi (port 8793, sunucuyu kendisi açıp kapatır).
Koşum (Makale kökünden):  .venv\\Scripts\\python.exe kelime-kartlari\\testler\\e2e_donus.py [cihaz-süzgeci]"""
import json, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
from e2e import CIHAZLAR, SITE, EKRAN

PORT = 8793
ADRES = f'http://localhost:{PORT}/'
SUZ = sys.argv[1] if len(sys.argv) > 1 else ''
HAZIR = "() => { const b = document.querySelector('#balon'); return b && !b.hidden && !b.querySelector('.bl-iskelet'); }"
# tek kartlık oturum: örnek cümlesinde destede / sözlükte olmayan 'zorblax' geçen kendi kartımız
TOHUM = """async kip => {
  const V = await import('./js/veri.js'), O = await import('./js/oturum.js');
  const k = await V.kartKaydet({ en: 'quibblefish', tr: ['deneme balığı'], tur: 'noun', sv: 'B1', oe: 'The quibblefish saw a zorblax near the old house.', ot: 'Deneme.', ob: [4, 15], not: '' });
  const h = V.S.hazirKelimeler.filter(x => x.tr.length && x.oe)[5];
  const og = (id, kp) => ({ id, yon: kp === 'bosluk' ? 'te' : 'et', kip: kp, t: 0 });
  V.durumYaz('aktifOturum', O.oturumBaslat([og(k.id, kip), og(h.id, 'yaz')], { kip }));
  await new Promise(r => setTimeout(r, 300));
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
    yol = lambda: s.evaluate('location.hash')
    def git(h, bekle):
        s.evaluate(f'location.hash = {json.dumps(h)}'); s.wait_for_selector(bekle, timeout=8000); s.wait_for_timeout(250)
    def kur(kip):
        git('#/ana', '#devam'); s.evaluate(TOHUM, kip); git('#/oturum', '#soru')
    def balon(metin, kap):
        s.locator(f'{kap} .kw', has_text=metin).first.click(); s.wait_for_function(HAZIR, timeout=20000)
    def cek(a):
        t = s.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        tamam(f'taşma yok ({a})', t <= 0, f'{t}px'); s.screenshot(path=str(EKRAN / f'donus_{ad}_{a}.png'))

    s.goto(ADRES); s.wait_for_selector('#devam', timeout=20000)
    # 1) cevaptan sonra cümledeki bilinmeyen kelime → Karta ekle → kaydet → aynı cevap ekranı
    kur('yaz'); s.fill('#yanit', 'yanlış cevap'); s.press('#yanit', 'Enter'); s.wait_for_selector('.geri-bildirim')
    balon('zorblax', '.ornek'); s.click('#balon a:has-text("Karta ekle")'); s.wait_for_selector('#fEn')
    tamam('kart ekranında dönüş şeridi', 'Çalışmaya dön' in s.inner_text('#donusSerit')); cek('kart')
    s.evaluate('scrollTo(0, 9999)'); s.wait_for_timeout(200)
    k = s.locator('#donusSerit button').bounding_box(); tamam('şerit kaydırınca da görünür', k and 0 <= k['y'] < 80 and k['height'] >= 44, str(k))
    s.click('#donusSerit button'); s.wait_for_selector('.geri-bildirim')
    tamam('vazgeçip dönünce cevap ekranı duruyor', yol() == '#/oturum' and 'quibblefish' in s.inner_text('.gb-kelime') and 'yanlış cevap' in s.inner_text('.geri-bildirim') and not s.locator('#donusSerit').count())
    balon('zorblax', '.ornek'); s.click('#balon a:has-text("Karta ekle")'); s.wait_for_selector('#fEn')
    s.fill('#fTr input', 'uydurma'); s.click('#kaydet'); s.wait_for_selector('.geri-bildirim', timeout=8000)
    tamam('kaydedince kendiliğinden döner', yol() == '#/oturum' and 'eklendi' in s.inner_text('.bildirimler')); cek('donuldu')
    s.wait_for_timeout(500); balon('zorblax', '.ornek'); tamam('eklenen anlam artık baloncukta', 'uydurma' in s.inner_text('#balon')); s.keyboard.press('Escape')
    # 2) sözlük → sözlükte başka kelime → tek adımda dönüş; küçük ok bir adım geri
    s.click('.gb-araclar a:has-text("Sözlükte aç")'); s.wait_for_selector('#donusSerit')
    git('#/sozluk?q=house', '.madde h1'); cek('sozluk')
    s.click('#geri'); s.wait_for_timeout(400); tamam('sözlükteki ok bir adım geri', 'quibblefish' in yol())
    git('#/sozluk?q=house', '.madde h1')
    s.click('#donusSerit button'); s.wait_for_selector('.geri-bildirim'); tamam('iki sözlük adımından tek tıkla dönüş', yol() == '#/oturum')
    # telefonun geri tuşu çalışmadan forma geri atmaz
    # 3) sonraki soru ve yenileme
    s.wait_for_timeout(450); s.click('#ileri'); s.wait_for_selector('.geri-bildirim', state='detached')
    tamam('sonraki soru temiz gelir', s.input_value('#yanit') == '' and not s.locator('.geri-bildirim').count())
    say = s.evaluate("async () => { const V = await import('./js/veri.js'); return V.durumAl('aktifOturum').yanitlar.length; }"); tamam('yanıt bir kez sayıldı', say == 1, str(say))
    # 4) yanıt vermeden (boşluk kipi): yazılan korunur
    kur('bosluk'); s.fill('#yanit', 'quib'); balon('zorblax', '.cumle'); tamam('balon', True)
    s.click('#balon .bl-eylem a:has-text("Sözlükte aç")'); s.wait_for_selector('#donusSerit button'); s.click('#donusSerit button'); s.wait_for_selector('#soru .cumle')
    tamam('yarım yanıt korunur', s.input_value('#yanit') == 'quib', s.input_value('#yanit'))
    # 5) şıklı kip: şıklar ve işaretler aynı
    kur('secmeli'); ilk = s.locator('.sik .m').all_inner_texts(); s.locator('.sik').first.click(); s.wait_for_selector('.geri-bildirim')
    balon('house', '.ornek'); s.locator('#balon .bl-eylem a').first.click(); s.wait_for_selector('#donusSerit button')
    s.click('#donusSerit button'); s.wait_for_selector('.geri-bildirim')
    tamam('şıklar aynı, doğru işaretli', s.locator('.sik .m').all_inner_texts() == ilk and s.locator('.sik.dogru').count() == 1 and s.locator('.sik:not([disabled])').count() == 0)
    # 6) kelime ekranından ekleme ve sekmeyle ayrılınca şerit kalkar
    git('#/kelime/' + s.evaluate("async () => { const V = await import('./js/veri.js'); return encodeURIComponent(V.S.tumu.find(x => x.en === 'quibblefish').id); }"), '.madde-bas')
    tamam('çalışmadan elle gidilen kelimede de şerit var', s.locator('#donusSerit').count() == 1)
    git('#/ana', '#devam'); tamam('başka sekmede şerit yok', not s.locator('#donusSerit').count())
    git('#/liste', '.liste-ust'); git('#/kart/yeni', '#fEn'); tamam('elle kart eklemede şerit yok', not s.locator('#donusSerit').count())
    # 7) oturum özeti
    kur('yaz'); s.evaluate("async () => { const V = await import('./js/veri.js'); const o = V.durumAl('aktifOturum'); o.sira.length = 1; V.durumYaz('aktifOturum', o); }"); git('#/ana', '#devam'); git('#/oturum', '#soru')
    s.fill('#yanit', 'deneme balığı'); s.press('#yanit', 'Enter'); s.wait_for_selector('.geri-bildirim'); s.wait_for_timeout(450); s.click('#ileri'); s.wait_for_selector('.ozet')
    git('#/sozluk?q=house', '.madde h1'); s.click('#donusSerit button'); s.wait_for_timeout(500); tamam('oturum özetine dönülür', s.locator('.ozet').count() == 1)
    tamam('konsol hatası 0', not hata, '; '.join(hata[:3]))
    tarayici.close()
    return adim


def main():
    sunucu = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', str(SITE)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: urllib.request.urlopen(ADRES, timeout=1); break
        except Exception: time.sleep(0.2)
    kotu = 0
    try:
        with sync_playwright() as p:
            for ad, motor, ayar in CIHAZLAR:
                if SUZ and SUZ not in ad: continue
                try: r = kos(p, ad, motor, ayar)
                except Exception as e: r = [('koşum', False, str(e)[:500])]
                k = [x for x in r if not x[1]]; kotu += len(k)
                print(f"{ad}: {len(r) - len(k)}/{len(r)}" + ''.join(f"\n   KALDI {b} {e}" for b, _, e in k), flush=True)
    finally: sunucu.kill()
    sys.exit(1 if kotu else 0)


if __name__ == '__main__': main()
