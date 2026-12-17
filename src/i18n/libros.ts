// Nombre y abreviatura de los libros de la Biblia en los otros idiomas de la app (src/lib/i18n.ts). En español
// salen de books.json. Los nombres en español se siguen entendiendo al buscar y en las marcas ⟪…⟫ de la IA.
type Nombres = Record<string, [nombre: string, abbr: string]>;

const ids = 'gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos jol amo oba jon mic nam hab zep hag zec mal mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev'.split(' ');

const armar = (lista: string): Nombres =>
  Object.fromEntries(
    lista
      .trim()
      .split('\n')
      .map((linea, i) => {
        const [nombre, abbr] = linea.split('|').map((x) => x.trim());
        return [ids[i], [nombre, abbr]];
      }),
  );

export const LIBROS_EN = armar(`
Genesis|Gen
Exodus|Ex
Leviticus|Lev
Numbers|Num
Deuteronomy|Deut
Joshua|Josh
Judges|Judg
Ruth|Ruth
1 Samuel|1 Sam
2 Samuel|2 Sam
1 Kings|1 Kgs
2 Kings|2 Kgs
1 Chronicles|1 Chr
2 Chronicles|2 Chr
Ezra|Ezra
Nehemiah|Neh
Esther|Esth
Job|Job
Psalms|Ps
Proverbs|Prov
Ecclesiastes|Eccl
Song of Songs|Song
Isaiah|Isa
Jeremiah|Jer
Lamentations|Lam
Ezekiel|Ezek
Daniel|Dan
Hosea|Hos
Joel|Joel
Amos|Amos
Obadiah|Obad
Jonah|Jonah
Micah|Mic
Nahum|Nah
Habakkuk|Hab
Zephaniah|Zeph
Haggai|Hag
Zechariah|Zech
Malachi|Mal
Matthew|Matt
Mark|Mark
Luke|Luke
John|John
Acts|Acts
Romans|Rom
1 Corinthians|1 Cor
2 Corinthians|2 Cor
Galatians|Gal
Ephesians|Eph
Philippians|Phil
Colossians|Col
1 Thessalonians|1 Thess
2 Thessalonians|2 Thess
1 Timothy|1 Tim
2 Timothy|2 Tim
Titus|Titus
Philemon|Phlm
Hebrews|Heb
James|Jas
1 Peter|1 Pet
2 Peter|2 Pet
1 John|1 John
2 John|2 John
3 John|3 John
Jude|Jude
Revelation|Rev
`);

export const LIBROS_PT = armar(`
Gênesis|Gn
Êxodo|Êx
Levítico|Lv
Números|Nm
Deuteronômio|Dt
Josué|Js
Juízes|Jz
Rute|Rt
1 Samuel|1Sm
2 Samuel|2Sm
1 Reis|1Rs
2 Reis|2Rs
1 Crônicas|1Cr
2 Crônicas|2Cr
Esdras|Ed
Neemias|Ne
Ester|Et
Jó|Jó
Salmos|Sl
Provérbios|Pv
Eclesiastes|Ec
Cânticos|Ct
Isaías|Is
Jeremias|Jr
Lamentações|Lm
Ezequiel|Ez
Daniel|Dn
Oseias|Os
Joel|Jl
Amós|Am
Obadias|Ob
Jonas|Jn
Miqueias|Mq
Naum|Na
Habacuque|Hc
Sofonias|Sf
Ageu|Ag
Zacarias|Zc
Malaquias|Ml
Mateus|Mt
Marcos|Mc
Lucas|Lc
João|Jo
Atos|At
Romanos|Rm
1 Coríntios|1Co
2 Coríntios|2Co
Gálatas|Gl
Efésios|Ef
Filipenses|Fp
Colossenses|Cl
1 Tessalonicenses|1Ts
2 Tessalonicenses|2Ts
1 Timóteo|1Tm
2 Timóteo|2Tm
Tito|Tt
Filemom|Fm
Hebreus|Hb
Tiago|Tg
1 Pedro|1Pe
2 Pedro|2Pe
1 João|1Jo
2 João|2Jo
3 João|3Jo
Judas|Jd
Apocalipse|Ap
`);
