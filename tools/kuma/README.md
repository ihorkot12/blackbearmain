# Кіокушин з Кумою: вихідники

Сторінки `/encyclopedia/kuma` (навчання) і `/gra` (гра, `gra.html`) збираються звідси в `public/kuma`. Програма одна, `data-app="g"` вмикає режим гри. Файли в `public/kuma` руками не правити.

1. Правки вносити в `index.html`: пояси `B`, техніки `X`, пози `S` і `A`, куміте `KI` і `SC`, словник `D`.
2. `cd tools/kuma/t && npm i` (three, шрифти), потрібні також Python-пакети `fonttools brotli playwright`.
3. `python3 fonts.py` після зміни текстів, `python3 build_site.py` збирає сторінку.
4. `cd t && python3 site.py check.py` проганяє всі кнопки, `python3 site.py pre.py` вписує текст у HTML для Google і малює картинку для посилань.
5. `python3 site.py seo.py` (до `pre.py`) збирає сторінки для читання й пошуку `public/kuma/s/*.html`: терміни, пояси, техніка, правила куміте. Адреси прописані у `vercel.json` і `public/sitemap.xml`.

Шрифти Oswald, Inter і Noto Sans JP: ліцензія SIL OFL 1.1.
