EMIKA – VIZUÁLIS FOLYAMATÉPÍTŐ ÉS AJÁNLATKÉRÉS-KEZELŐ
Verzió: V0.02

INDÍTÁS WINDOWS ALATT
1. Csomagold ki a teljes ZIP fájlt egy mappába.
2. A mappában indítsd el az Inditas.bat fájlt.
3. A böngészőben megnyílik az Emika vezérlőpult: http://127.0.0.1:8766/index.html
4. A helyi webkiszolgáló leállításához keresd meg a „Emika helyi webszerver” ablakot, és nyomj Ctrl+C-t.

FŐ MENÜ
- Beérkezett ajánlatkérések: postafiókszerű lista és részletes ügyadatlap. Az első három tétel bemutató adat.
- Vizuális űrlapépítő: grafikus folyamatábra-szerkesztő, kérdés-, válasz-, ügyféladat-, oldal- és logikai blokkokkal.
- Vevői űrlap előnézete: a publikált kérdőív kitöltése. Tesztbeküldés után az ajánlatkérés megjelenik a postafiókban.
- Beállítások: helyi demó admin profilok hozzáadása és törlése.

VIZUÁLIS FOLYAMATÉPÍTŐ – V0.02
- A blokkok a bal oldali palettáról adhatók a vászonhoz.
- Egy Oldal / kérdéscsoport blokk „Kérdések” kimenetére több Kérdésblokk is kapcsolható. Ezek a vevőnél egy oldalon jelennek meg; a kapcsolt kérdések száma határozza meg az oldalon látható kérdések számát.
- Az Oldal blokk „Tovább” kimenete vezeti a kitöltőt a következő oldalra vagy lezáró / logikai blokkra.
- Ügyféladatok blokk is felvehető, szerkeszthető, törölhető. A dupla kattintással megnyíló adatlapban a mezőket hozzáadhatod, átnevezheted, törölheted és kötelezővé teheted.
- Kérdésblokk dupla kattintással vagy jobb gomb > Megnyitás menüponttal nyitható meg. Az adatlapban a kérdés, magyarázat, mezőtípus és kötelezőség szerkeszthető.
- A kérdés adatlapjában a válaszlehetőségek külön Válaszblokkokként kezelhetők. Ezek a kérdés kimeneteiként is látszanak a vásznon.
- A Válaszblokkban megadható, hogy a válasz kiválasztása után jelenjen meg további beviteli mező (szöveg, hosszú szöveg, szám, dátum vagy fájl). Példa: „Egyéb” választás után „Milyen színt szeretne?” mező jelenik meg.
- A piros csillaggal jelölt kérdés kötelező; csillag nélkül opcionális.
- A jobb oldali Tulajdonságok panel megmaradt, és a nyíl gombbal összecsukható / előhívható.
- Dupla kattintás: blokk adatlapja. Jobb kattintás: helyi menü, benne Megnyitás, blokktípus módosítása és törlés.
- A vászon üres hátterét bal egérgombbal húzva pásztázhatod. Az egérgörgő a kurzor pozíciója körül nagyít / kicsinyít.
- Ctrl+Z: visszavonás; Ctrl+Y: újra; Ctrl+A: összes blokk kijelölése; Ctrl+C: kijelölt blokkok másolása; Ctrl+V: beillesztés. A Ctrl+kattintás több blokk kijelölésére használható.
- A „Teljes folyamat középre” gomb a teljes gráfot a látható munkaterülethez igazítja.
- JSON export / import a folyamat fájlba mentésére és visszatöltésére szolgál.

OLDALAK ÉS ELÁGAZÁSOK
- A vevői oldalon az Oldal blokk „Kérdések” kimenetére kötött összes kérdés egyidejűleg jelenik meg.
- A kötelező kérdésekre választ kell adni az oldal továbblépése előtt.
- A válaszblokkok saját „Tovább” kimenettel rendelkeznek. Ha az ugyanazon az oldalon kiválasztott válaszblokkok több, egymástól eltérő útvonalra vezetnek, a tesztkitöltő figyelmeztet, hogy az ágakat közös következő blokkba kell vezetni. Ez a több, egymástól független párhuzamos útvonal-feldolgozás későbbi fejlesztési pont.

FONTOS KORLÁTOK
- Ez továbbra is frontend prototípus. Nincs valódi szerveroldali hitelesítés, központi adatbázis, felhasználói munkamenet vagy nyilvános, interneten megosztható vevői URL.
- A folyamatok, tesztbeküldések és profilok a böngésző helyi tárhelyén tárolódnak.
- A fájlfeltöltés jelenleg a fájl nevét menti, a tényleges fájlt nem tölti fel szerverre.
- Az admin belépés és a profilkezelés bemutató funkció, nem alkalmas éles üzemi hozzáférés-kezelésre.
- A V0.01 és V0.02 eltérő helyi szerverportot használ, ezért a böngésző tárhelye különálló. A régi verzióban exportáld a folyamatot JSON-ba, majd V0.02-ben importáld; az importálás megpróbálja átalakítani a régi kérdésfolyamot az új Ügyféladatok + Oldal blokk szerkezetre. A biztonság kedvéért a régi ZIP-et és az exportált JSON-t őrizd meg.
