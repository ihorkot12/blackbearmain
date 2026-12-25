# Озвучка слів
- `t/kana.txt` — 191 слово, порядок рядків дорівнює номеру в `VJ`.
- `t/vo.json` — слово, читання, пояснення українською.
- `t/vp.json` — початок і довжина кожного слова в секундах у двох файлах: `w.mp3` (слово цілком), `f.mp3` (по складах, цілком, пояснення).
- Голоси ElevenLabs: Kenzo `b34JylakFZPlGS0BnwyY` (eleven_v4, японська), Kuro sensei `3i8ngKSJRIrwxOCTiVH9` (українська).
- Самі файли лежать у Higgsfield, сайт віддає їх як `/kuma/v/w.mp3` і `/kuma/v/f.mp3` через rewrites у `vercel.json`.
