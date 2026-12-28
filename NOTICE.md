# Avisos de terceros

La licencia de [LICENSE](LICENSE) (todos los derechos reservados) cubre solo la obra propia de Miguel Blanco: el código, el diseño, los textos escritos para la aplicación y las grabaciones propias. Lo que sigue es de otros y se usa con su propia licencia, que prevalece sobre LICENSE para ese material. La mayoría no se guarda en el repositorio: `pipeline/build_data.py` y los demás scripts lo descargan en cada build.

## Textos bíblicos

| Obra | Fuente | Licencia |
| --- | --- | --- |
| Reina-Valera 1909 y Reina-Valera 1865 | [scrollmapper/bible_databases](https://github.com/scrollmapper/bible_databases) | Dominio público |
| Santa Biblia libre para el mundo | eBible.org | Dominio público |
| Reina Valera Gómez | eBible.org | © 2004, 2010 Dr. Humberto Gómez Caballero; redistribuible según eBible.org |
| La Biblia en Español Sencillo | wldeh/bible-api | Dominio público |
| Palabra de Dios para ti | wldeh/bible-api | © 2020 Asociación Bíblica Latinoamericana, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| NBLA, NTV, NIV (API.Bible) y NVI, LBLA (YouVersion) | Se leen en línea desde sus API; no están en el repositorio ni en las descargas | Con derechos de sus editores (The Lockman Foundation, Tyndale House, Biblica). Este repositorio no da ningún permiso sobre ellas |

## Datos de estudio

| Datos | Fuente | Licencia |
| --- | --- | --- |
| Griego y hebreo, morfología, glosas, léxicos breves (TAGNT, TAHOT, TBESG, TBESH) y nombres propios (TIPNR) | [STEPBible Data](https://github.com/STEPBible/STEPBible-Data), Tyndale House, Cambridge | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Con cambios: glosas corregidas, nombres de la RV1909 y descripciones traducidas con IA |
| Referencias cruzadas (también los arcos de /conexiones y su imagen en assets/arcos/) y ubicación de lugares | [OpenBible.info](https://www.openbible.info/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Diccionario de hebreo bíblico y Diccionario del griego del Nuevo Testamento, edición en español (`lexico/`) | [ubsicap/ubs-open-license](https://github.com/ubsicap/ubs-open-license), © Sociedades Bíblicas Unidas, 2023; el griego adapta el léxico de Louw y Nida | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Sin cambios en el texto; lo derivado se comparte con la misma licencia |
| Diccionario bíblico Tyndale en español (`diccionario-es/`) | [Aquifer Open Bible Dictionary](https://github.com/BibleAquifer/AquiferOpenBibleDictionary), © 2026 Mission Mutual, adaptación del Tyndale Open Bible Dictionary © 2023 Tyndale House Publishers | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Con cambios de formato y enlaces; se comparte con la misma licencia |
| Manuales de plantas, animales y objetos de la Biblia (Flora, Fauna and Realia Handbooks, `objetos/`) | [ubsicap/ubs-open-license](https://github.com/ubsicap/ubs-open-license), © Sociedades Bíblicas Unidas, 2025 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Traducidos al español con IA y sin los consejos para traductores; **la traducción también es CC BY-SA 4.0** |
| Imágenes de los manuales (UBS Images), base de las acuarelas de `public/acuarelas/` | [ubsicap/ubs-open-license/images](https://github.com/ubsicap/ubs-open-license/tree/main/images), © Sociedades Bíblicas Unidas, con fotos de sus autores (el crédito de cada una está en `pipeline/acuarelas/catalogo.json`) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) o la licencia libre que dice cada foto (dominio público, CC0, CC BY). Repintadas en acuarela con IA; **cada acuarela se comparte con la licencia de su imagen de partida** |
| Fotos de lugares de Wikimedia Commons (vía OpenBible), base de las acuarelas `public/acuarelas/lugar-*.webp` | Wikimedia Commons; autor y enlace de cada foto en `pipeline/acuarelas/catalogo.json` y en la app bajo cada imagen | La licencia libre de cada foto (CC BY-SA, CC BY, CC0 o dominio público). Repintadas en acuarela con IA como el lugar pudo verse entonces; **las que parten de una foto CC BY-SA se comparten con CC BY-SA**, con crédito y la nota de que fueron modificadas |
| Treasury of Scripture Knowledge (`tsk/`), International Standard Bible Encyclopedia, 1915 (`isbe/`) y Torrey's New Topical Textbook, 1897 (`torrey/`) | Módulos SWORD de [CrossWire](https://www.crosswire.org/sword/), copiados en la versión «fuentes-libros-v1» | Dominio público |
| Alfred Edersheim (*Life and Times of Jesus the Messiah*, *The Temple*, *Sketches of Jewish Social Life*) y Flavio Josefo (trad. Whiston), en `pipeline/teologia/` | [CCEL](https://ccel.org), copiados en la versión «fuentes-libros-v1» | Dominio público |
| Clásicos de apologética: William Paley (*Natural Theology*, 1802; *Evidences of Christianity*, 1794), Simon Greenleaf (*Testimony of the Evangelists*, 1846), Frank Morison (*Who Moved the Stone?*, 1930), J. Gresham Machen (*Christianity and Liberalism*, 1923), *The Fundamentals* (1910-1915), R. A. Torrey (*Difficulties in the Bible*, 1907), A. T. Pierson (*Many Infallible Proofs*, 1886), Joseph Butler (*The Analogy of Religion*, 1736) y James Orr (*The Christian View of God and the World*, 1893), en `pipeline/teologia/` | Project Gutenberg, Internet Archive y CCEL, copiados en la versión «teologia-fuentes-v1» | Dominio público (Morison: publicado en 1930, libre en EE. UU. desde 2026; el autor murió en 1950) |
| Padres antenicenos y nicenos y postnicenos (ANF y NPNF, ed. Philip Schaff y Henry Wace, 1885-1900) *The Seven Ecumenical Councils* (ed. Henry R. Percival, 1900) y la *Summa Theologica* de Tomás de Aquino (trad. 1920, solo Dios, Trinidad, creación y ley), en `pipeline/teologia/` | [CCEL](https://ccel.org/fathers), copiados en la versión «teologia-fuentes-v1» | Dominio público |
| Genealogías | [Theographic Bible Metadata](https://github.com/robertrouse/theographic-bible-metadata), Robert Rouse | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Los datos derivados (árboles y familias de las fichas) se comparten con la misma licencia |
| Fotos de lugares, objetos y mapas | Wikimedia Commons | La de cada foto (dominio público, CC0, CC BY o CC BY-SA), con su autor y licencia junto a la imagen |

Las acuarelas de `public/acuarelas/` hechas a partir de una de esas imágenes son una excepción a LICENSE: cada una se comparte con la licencia de su imagen de partida (casi todas CC BY-SA 4.0), con el crédito y la licencia que la app muestra bajo ella y que guarda `acuarelas/indice.json`. Las pintadas solo desde el texto bíblico (monedas, utensilios del templo y el templo, cuyo crédito dice «pintada desde lo que dice el texto») son obra propia y quedan bajo LICENSE.

## Comentarios

| Obra | Licencia |
| --- | --- |
| Tyndale Open Study Notes, Tyndale House Publishers ([tyndaleopenresources.com](https://tyndaleopenresources.com)) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). **La traducción al español que hace la app también es CC BY-SA 4.0**, no «todos los derechos reservados» |
| Matthew Henry, Jamieson-Fausset-Brown, Adam Clarke, Albert Barnes, Juan Calvino, Keil y Delitzsch, Spurgeon (*El tesoro de David*), John Wesley, Scofield (1917) | Dominio público, desde los módulos SWORD de CrossWire. Las traducciones al español se hacen con IA |
| Padres de la Iglesia (comentario «Padres»): citas por versículo de [Commentaries-Database](https://github.com/HistoricalChristianFaith/Commentaries-Database) (HistoricalChristianFaith, dominio público), solo las que están en los volúmenes ANF y NPNF de Schaff, de autores hasta el año 750 | Dominio público. Las traducciones al español se hacen con IA |
| Enduring Word, David Guzik | Con derechos de autor. Solo se enlaza a su sitio |

## Audio

| Obra | Fuente | Licencia |
| --- | --- | --- |
| Nuevo Testamento griego (Westcott-Hort), leído por Marilyn Phemister | archive.org | [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/). No se guarda: la app lo reproduce desde archive.org |
| Tanaj hebreo, leído por Abraham Shmuelof | archive.org | [CC BY-NC-ND 3.0](https://creativecommons.org/licenses/by-nc-nd/3.0/). No se guarda ni se modifica: la app lo reproduce desde archive.org |
| Tiempos palabra por palabra de esas lecturas (`public/audio/original/`) | Generados con `pipeline/audio_original/alinear.py` | Se usan solo sin fines comerciales, como las grabaciones de las que dependen |
| Reina-Valera 1909, leída por Samuel Montoya | archive.org (item `BibliaEnAudioRVA1909`) | Marcada como dominio público (Public Domain Mark 1.0) por quien la subió. No se guarda: la app la reproduce desde archive.org |
| Reina-Valera 1909, leída por voluntarios de LibriVox | librivox.org / archive.org | Dominio público. No se guarda: la app la reproduce desde archive.org |
| Audio dramatizado y pódcast (`public/audio/`) | Grabaciones propias hechas con ElevenLabs sobre la RV1909 | Cubiertas por LICENSE |

## Si usas este material

Las licencias CC BY y CC BY-SA piden dar crédito al autor original, indicar si hubo cambios y, en el caso de CC BY-SA, compartir lo derivado con la misma licencia. Las CC BY-NC no permiten uso comercial. Para usar el material de terceros, sigue su licencia original desde la fuente, no este repositorio.
