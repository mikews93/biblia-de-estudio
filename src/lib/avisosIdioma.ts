// Los avisos (push y los que la app programa en el teléfono) en el idioma de cada dispositivo. El servidor los arma en
// español, como siempre, y justo antes de enviarlos a un dispositivo en inglés o portugués se traducen aquí, frase por
// frase. Lo que no está en la lista (un nombre, un título de plan, lo que alguien escribió) sale tal cual.
// Sin dependencias: lo usan el servidor (api/_push.ts) y la app.

import type { Aviso } from './avisosTexto';

export type IdiomaAviso = 'es' | 'en' | 'pt';

/** Español, inglés y portugués. {x} es lo que cambia (un nombre, un número); se traduce también si está en la lista. */
const FRASES: [string, string, string][] = [
  ["Tu racha de {n} te espera", "Your {n} streak is waiting", "Sua sequência de {n} te espera"],
  ["Sueles abrir la Biblia por esta hora.", "You usually open the Bible around this time.", "Você costuma abrir a Bíblia por volta desta hora."],
  ["Hoy es el último día para no perderla: diez minutos bastan.", "Today is the last day to keep it: ten minutes is enough.", "Hoje é o último dia para não perdê-la: dez minutos bastam."],
  ["Un rato a solas con Dios", "A moment alone with God", "Um tempo a sós com Deus"],
  ["Llevas {n} con tu devocional.", "You've kept your devotional for {n}.", "Você está há {n} com seu devocional."],
  ["Un pasaje, una pregunta y una oración, cuando puedas hoy.", "A passage, a question and a prayer, whenever you can today.", "Uma passagem, uma pergunta e uma oração, quando puder hoje."],
  ["{n} caminando con la Palabra", "{n} walking with the Word", "{n} caminhando com a Palavra"],
  ["Ya usaste tu día libre de esta semana.", "You already used this week's free day.", "Você já usou seu dia livre desta semana."],
  ["Si hoy haces tu devocional, la racha sigue.", "If you do your devotional today, the streak continues.", "Se você fizer seu devocional hoje, a sequência continua."],
  // Saludo de Año Nuevo (src/lib/avisoEspecial.ts).
  ["¡Feliz año nuevo!", "Happy New Year!", "Feliz Ano Novo!"],
  ["¡Feliz 2027!", "Happy 2027!", "Feliz 2027!"],
  ["«He aquí que yo hago cosa nueva» (Isaías 43:19).", "“Behold, I will do a new thing” (Isaiah 43:19).", "“Eis que faço uma coisa nova” (Isaías 43:19)."],
  ["Hoy empieza «La Biblia en un año, juntos».", "“The Bible in a year, together” starts today.", "“A Bíblia em um ano, juntos” começa hoje."],
  ["Empecemos 2027 con la Palabra.", "Let's start 2027 with the Word.", "Vamos começar 2027 com a Palavra."],
  ["«La Biblia en un año, juntos» empezó ayer y aún estás a tiempo de sumarte.", "“The Bible in a year, together” started yesterday and there's still time to join.", "“A Bíblia em um ano, juntos” começou ontem e ainda dá tempo de entrar."],
  ["«Venid a mí…»", "“Come to me…”", "“Vinde a mim…”"],
  ["Jesús sigue invitando.", "Jesus keeps inviting.", "Jesus continua convidando."],
  ["Tu devocional de hoy cuida tu racha de {n}.", "Today's devotional keeps your {n} streak.", "O devocional de hoje cuida da sua sequência de {n}."],
  ["Tu momento de hoy", "Your moment today", "Seu momento de hoje"],
  ["Sin prisa: el devocional de hoy toma unos diez minutos y mantiene tus {n}.", "No rush: today's devotional takes about ten minutes and keeps your {n}.", "Sem pressa: o devocional de hoje leva uns dez minutos e mantém seus {n}."],
  ["Aún hay tiempo hoy", "There's still time today", "Ainda há tempo hoje"],
  ["Quedan unas horas para cuidar tus {n}.", "There are a few hours left to keep your {n}.", "Restam algumas horas para cuidar dos seus {n}."],
  ["Un pasaje corto y una oración bastan.", "A short passage and a prayer are enough.", "Uma passagem curta e uma oração bastam."],
  ["Y si hoy no alcanzas, lo vivido no se pierde.", "And if you don't make it today, what you've lived isn't lost.", "E se hoje não der, o que você viveu não se perde."],
  ["Antes de dormir", "Before bed", "Antes de dormir"],
  ["Cerrar el día con la Palabra hace bien.", "Ending the day with the Word does you good.", "Fechar o dia com a Palavra faz bem."],
  ["Tu racha de {n} sigue si haces el devocional antes de medianoche.", "Your {n} streak continues if you do the devotional before midnight.", "Sua sequência de {n} continua se você fizer o devocional antes da meia-noite."],
  ["Tu llama sigue encendida", "Your flame is still burning", "Sua chama continua acesa"],
  ["{n} seguidos.", "{n} in a row.", "{n} seguidos."],
  ["Diez minutos antes de dormir y mañana sigue ardiendo.", "Ten minutes before bed and tomorrow it keeps burning.", "Dez minutos antes de dormir e amanhã continua ardendo."],
  ["«En paz me acostaré…»", "“I will lie down in peace…”", "“Em paz me deitarei…”"],
  ["Un último momento con Dios hoy cuida tus {n} de devocional.", "One last moment with God today keeps your {n} of devotionals.", "Um último momento com Deus hoje cuida dos seus {n} de devocional."],
  ["{n} leyendo la Biblia", "{n} reading the Bible", "{n} lendo a Bíblia"],
  ["Sueles leer por esta hora.", "You usually read around this time.", "Você costuma ler por volta desta hora."],
  ["Un capítulo hoy y tu racha de lectura sigue.", "A chapter today and your reading streak continues.", "Um capítulo hoje e sua sequência de leitura continua."],
  ["{l} hoy y tu racha de lectura sigue.", "{l} today and your reading streak continues.", "{l} hoje e sua sequência de leitura continua."],
  ["Tu capítulo de hoy", "Today's chapter", "Seu capítulo de hoje"],
  ["Llevas {n} con la Palabra.", "You've been with the Word for {n}.", "Você está há {n} com a Palavra."],
  ["Hoy es el último día para no perder la racha.", "Today is the last day to keep your streak.", "Hoje é o último dia para não perder a sequência."],
  ["Una página más", "One more page", "Mais uma página"],
  ["Un capítulo, a tu ritmo.", "A chapter, at your own pace.", "Um capítulo, no seu ritmo."],
  ["{l}, a tu ritmo.", "{l}, at your own pace.", "{l}, no seu ritmo."],
  ["Así sigue tu racha de {n}.", "That's how your {n} streak continues.", "Assim continua sua sequência de {n}."],
  ["Aún puedes leer hoy", "You can still read today", "Você ainda pode ler hoje"],
  ["Un capítulo antes de medianoche mantiene tus {n} de lectura.", "A chapter before midnight keeps your {n} of reading.", "Um capítulo antes da meia-noite mantém seus {n} de leitura."],
  ["{l} antes de medianoche mantiene tus {n} de lectura.", "{l} before midnight keeps your {n} of reading.", "{l} antes da meia-noite mantém seus {n} de leitura."],
  ["Si no alcanzas, mañana empiezas de nuevo con gusto.", "If you don't make it, tomorrow you start again gladly.", "Se não der, amanhã você começa de novo com alegria."],
  ["Para cerrar el día", "To end the day", "Para fechar o dia"],
  ["Unos minutos con la Biblia antes de dormir cuidan tu racha de {n}.", "A few minutes with the Bible before bed keep your {n} streak.", "Alguns minutos com a Bíblia antes de dormir cuidam da sua sequência de {n}."],
  ["Lámpara es a mis pies", "A lamp unto my feet", "Lâmpada para os meus pés"],
  ["Tu racha de lectura de {n} sigue si lees un capítulo hoy.", "Your {n} reading streak continues if you read a chapter today.", "Sua sequência de leitura de {n} continua se você ler um capítulo hoje."],
  ["Tu racha de lectura de {n} sigue si lees {l} hoy.", "Your {n} reading streak continues if you read {l} today.", "Sua sequência de leitura de {n} continua se você ler {l} hoje."],
  ["Pasa a saludar", "Stop by and say hi", "Passe para dar um oi"],
  ["Llevas {n} entrando a Zarza.", "You've been opening Zarza for {n}.", "Você está há {n} entrando no Zarza."],
  ["El versículo de hoy te espera.", "Today's verse is waiting for you.", "O versículo de hoje te espera."],
  ["El versículo de hoy", "Today's verse", "O versículo de hoje"],
  ["Ábrelo un momento y tus {n} en Zarza siguen.", "Open it for a moment and your {n} on Zarza continue.", "Abra por um momento e seus {n} no Zarza continuam."],
  ["Un minuto basta", "A minute is enough", "Um minuto basta"],
  ["Entrar hoy mantiene tu racha de {n}.", "Opening it today keeps your {n} streak.", "Entrar hoje mantém sua sequência de {n}."],
  ["¿Un versículo para el camino?", "A verse for the road?", "Um versículo para o caminho?"],
  ["Antes de que acabe el día", "Before the day ends", "Antes que o dia acabe"],
  ["Abre Zarza un momento y tus {n} siguen.", "Open Zarza for a moment and your {n} continue.", "Abra o Zarza por um momento e seus {n} continuam."],
  ["Un versículo para dormir en paz.", "A verse to sleep in peace.", "Um versículo para dormir em paz."],
  ["Un versículo para la noche", "A verse for the night", "Um versículo para a noite"],
  ["Tu racha de {n} en Zarza sigue si entras hoy.", "Your {n} streak on Zarza continues if you open it today.", "Sua sequência de {n} no Zarza continua se você entrar hoje."],
  ["Te falta un día para los {m}.", "You're one day away from {m}.", "Falta um dia para os {m}."],
  ["Te faltan {f} días para los {m}.", "You're {f} days away from {m}.", "Faltam {f} dias para os {m}."],
  ["Con eso también cuidas tu racha de lectura y tus días en Zarza.", "That also keeps your reading streak and your days on Zarza.", "Com isso você também cuida da sua sequência de leitura e dos seus dias no Zarza."],
  ["Con eso también cuidas tu racha de lectura.", "That also keeps your reading streak.", "Com isso você também cuida da sua sequência de leitura."],
  ["Con eso también cuidas tu racha de días en Zarza.", "That also keeps your streak of days on Zarza.", "Com isso você também cuida da sua sequência de dias no Zarza."],
  ["1 día", "1 day", "1 dia"],
  ["{n} días", "{n} days", "{n} dias"],
  ["Buenos días ☀", "Good morning ☀", "Bom dia ☀"],
  ["Ya pasaron tus diez minutos.", "Your ten minutes are up.", "Seus dez minutos já passaram."],
  ["La música suave y la Palabra te esperan.", "Soft music and the Word are waiting for you.", "A música suave e a Palavra te esperam."],
  ["Música suave, el versículo del día y {l} te esperan.", "Soft music, the verse of the day and {l} are waiting for you.", "Música suave, o versículo do dia e {l} te esperam."],
  ["Toca para empezar el día con la Palabra.", "Tap to start the day with the Word.", "Toque para começar o dia com a Palavra."],
  ["Música suave y el versículo del día te esperan.", "Soft music and the verse of the day are waiting for you.", "Música suave e o versículo do dia te esperam."],
  ["Tu lectura de hoy", "Today's reading", "Sua leitura de hoje"],
  ["Un rato con la Palabra", "A moment with the Word", "Um tempo com a Palavra"],
  ["¿Seguimos leyendo?", "Shall we keep reading?", "Vamos continuar lendo?"],
  ["{l} te espera.", "{l} is waiting for you.", "{l} te espera."],
  ["Sin prisa. Cuando quieras, aquí estamos.", "No rush. Whenever you want, we're here.", "Sem pressa. Quando quiser, estamos aqui."],
  ["Unos minutos con la Palabra hacen bien al alma.", "A few minutes with the Word do the soul good.", "Alguns minutos com a Palavra fazem bem à alma."],
  ["También tienes 1 tarjeta para repasar.", "You also have 1 card to review.", "Você também tem 1 cartão para revisar."],
  ["También tienes {n} tarjetas para repasar.", "You also have {n} cards to review.", "Você também tem {n} cartões para revisar."],
  ["¿Abrimos la Biblia?", "Shall we open the Bible?", "Vamos abrir a Bíblia?"],
  ["Repaso de hoy", "Today's review", "Revisão de hoje"],
  ["1 tarjeta te espera para no olvidar lo que estudiaste.", "1 card is waiting so you don't forget what you studied.", "1 cartão te espera para você não esquecer o que estudou."],
  ["{n} tarjetas te esperan para no olvidar lo que estudiaste.", "{n} cards are waiting so you don't forget what you studied.", "{n} cartões te esperam para você não esquecer o que estudou."],
  ["{x} · Día {d}", "{x} · Day {d}", "{x} · Dia {d}"],
  ["Hoy toca {l}.", "Today it's {l}.", "Hoje é {l}."],
  ["Día {d} de {n}", "Day {d} of {n}", "Dia {d} de {n}"],
  ["Tu plan: {x}", "Your plan: {x}", "Seu plano: {x}"],
  ["Unos minutos y sigues.", "A few minutes and you keep going.", "Alguns minutos e você continua."],
  ["Hoy hay lectura nueva.", "There's a new reading today.", "Hoje tem leitura nova."],
  ["Y tienes 1 tarjeta para repasar.", "And you have 1 card to review.", "E você tem 1 cartão para revisar."],
  ["Y tienes {n} tarjetas para repasar.", "And you have {n} cards to review.", "E você tem {n} cartões para revisar."],
  ["Te guardamos tu lugar", "We saved your place", "Guardamos seu lugar"],
  ["¡Listo! Las notificaciones funcionan", "Done! Notifications are working", "Pronto! As notificações funcionam"],
  ["Te recordaremos tu lectura cada día a las {h} de la madrugada.", "We'll remind you of your reading every day at {h} a.m.", "Vamos lembrar da sua leitura todo dia às {h} da madrugada."],
  ["Te recordaremos tu lectura cada día a las {h} de la mañana.", "We'll remind you of your reading every day at {h} a.m.", "Vamos lembrar da sua leitura todo dia às {h} da manhã."],
  ["Te recordaremos tu lectura cada día a las {h} de la tarde.", "We'll remind you of your reading every day at {h} p.m.", "Vamos lembrar da sua leitura todo dia às {h} da tarde."],
  ["Te recordaremos tu lectura cada día a las {h} de la noche.", "We'll remind you of your reading every day at {h} p.m.", "Vamos lembrar da sua leitura todo dia às {h} da noite."],
  ["Tu tarea de la semana · {t}", "Your task for the week · {t}", "Sua tarefa da semana · {t}"],
  ["Tu tarea de {d} · {t}", "Your task for {d} · {t}", "Sua tarefa de {d} · {t}"],
  ["Repaso · {t}", "Review · {t}", "Revisão · {t}"],
  ["¿Te acuerdas?", "Do you remember?", "Você lembra?"],
  ["Dos preguntas del mensaje, en un minuto.", "Two questions from the message, in a minute.", "Duas perguntas da mensagem, em um minuto."],
  ["Dos preguntas del capítulo, en un minuto.", "Two questions from the chapter, in a minute.", "Duas perguntas do capítulo, em um minuto."],
  ["hoy", "today", "hoje"],
  ["mañana", "tomorrow", "amanhã"],
  ["lunes", "Monday", "segunda-feira"],
  ["martes", "Tuesday", "terça-feira"],
  ["miércoles", "Wednesday", "quarta-feira"],
  ["jueves", "Thursday", "quinta-feira"],
  ["viernes", "Friday", "sexta-feira"],
  ["sábado", "Saturday", "sábado"],
  ["domingo", "Sunday", "domingo"],
  ["Alguien", "Someone", "Alguém"],
  ["{a} empezó la lectura en vivo", "{a} started the live reading", "{a} começou a leitura ao vivo"],
  ["Toca para leer con el grupo.", "Tap to read with the group.", "Toque para ler com o grupo."],
  ["Un fallo nuevo en {x}", "A new bug on {x}", "Uma falha nova em {x}"],
  ["Alguien reportó un problema en {x}", "Someone reported a problem on {x}", "Alguém relatou um problema em {x}"],
  ["«Conocernos» terminó", "“Getting to know each other” ended", "“Conhecer-nos” terminou"],
  ["La otra persona decidió cerrarlo.", "The other person decided to close it.", "A outra pessoa decidiu encerrar."],
  ["Un no es normal: pueden seguir siendo hermanos y amigos en el círculo.", "A no is normal: you can still be siblings and friends in the circle.", "Um não é normal: vocês podem continuar sendo irmãos e amigos no círculo."],
  ["Bienvenido a {c}", "Welcome to {c}", "Bem-vindo a {c}"],
  ["Tu entrada al círculo fue aprobada.", "Your entry to the circle was approved.", "Sua entrada no círculo foi aprovada."],
  ["Lee la pregunta de esta semana.", "Read this week's question.", "Leia a pergunta desta semana."],
  ["Tu pedido al círculo", "Your request to the circle", "Seu pedido ao círculo"],
  ["Esta vez no fue aprobado.", "It wasn't approved this time.", "Desta vez não foi aprovado."],
  ["Si quieres saber por qué, habla con un líder de tu iglesia.", "If you want to know why, talk to a leader at your church.", "Se quiser saber por quê, fale com um líder da sua igreja."],
  ["Ahora eres líder de un círculo", "You're now a circle leader", "Agora você é líder de um círculo"],
  ["Aprueba a quienes pidan entrar y acompaña al grupo.", "Approve those who ask to join and walk with the group.", "Aprove quem pedir para entrar e acompanhe o grupo."],
  ["{a} aceptó tu invitación", "{a} accepted your invitation", "{a} aceitou seu convite"],
  ["Ya pueden empezar su primer plan en pareja.", "You can now start your first plan as a couple.", "Vocês já podem começar seu primeiro plano a dois."],
  ["{a} también respondió", "{a} answered too", "{a} também respondeu"],
  ["Ya pueden ver lo que escribió cada uno.", "You can now see what each of you wrote.", "Vocês já podem ver o que cada um escreveu."],
  ["{a} oró por ti hoy", "{a} prayed for you today", "{a} orou por você hoje"],
  ["Abre «En pareja» para orar también.", "Open “As a couple” to pray too.", "Abra “A dois” para orar também."],
  ["Revisamos la postulación de tu iglesia", "We reviewed your church's application", "Revisamos a inscrição da sua igreja"],
  ["{x}: aún no pudimos aprobarla.", "{x}: we couldn't approve it yet.", "{x}: ainda não conseguimos aprová-la."],
  ["Mira el motivo en Zarza.", "See the reason in Zarza.", "Veja o motivo no Zarza."],
  ["¡Tu iglesia ya es anfitriona!", "Your church is now a host!", "Sua igreja já é anfitriã!"],
  ["{x} ya tiene su código.", "{x} now has its code.", "{x} já tem seu código."],
  ["Compártelo con tu congregación desde Zarza.", "Share it with your congregation from Zarza.", "Compartilhe com sua congregação pelo Zarza."],
  ["Un plan espera revisión", "A plan is awaiting review", "Um plano aguarda revisão"],
  ["«{t}» quiere salir en Descubrir.", "“{t}” wants to appear in Discover.", "“{t}” quer aparecer em Descobrir."],
  ["{n} personas dicen que algo suena raro en {p}", "{n} people say something sounds off in {p}", "{n} pessoas dizem que algo soa estranho em {p}"],
  ["Revísalo en «Cuidar Zarza» y, si hace falta, prepara el estudio de nuevo.", "Check it in “Look after Zarza” and, if needed, prepare the study again.", "Revise em “Cuidar do Zarza” e, se for preciso, prepare o estudo de novo."],
  ["Reto del mensaje · {t}", "Message challenge · {t}", "Desafio da mensagem · {t}"],
  ["Reto en {g} · {t}", "Challenge in {g} · {t}", "Desafio em {g} · {t}"],
  ["{a} preparó {n} preguntas para hacer juntos.", "{a} prepared {n} questions to do together.", "{a} preparou {n} perguntas para fazer juntos."],
  ["Al responder ves lo que eligieron los demás.", "When you answer you see what the others chose.", "Ao responder você vê o que os outros escolheram."],
  ["{a} hizo el reto que le pasaste", "{a} did the challenge you passed on", "{a} fez o desafio que você passou"],
  ["«{t}»: ya van {n} personas que lo hicieron por ti.", "“{t}”: {n} people have now done it because of you.", "“{t}”: já são {n} pessoas que fizeram por sua causa."],
  ["«{t}»: entra a ver lo que respondió la comunidad.", "“{t}”: come see what the community answered.", "“{t}”: entre para ver o que a comunidade respondeu."],
  ["{a} te invita a un reto", "{a} invites you to a challenge", "{a} te convida para um desafio"],
  ["«{t}»: {n} preguntas para hacer juntos esta semana.", "“{t}”: {n} questions to do together this week.", "“{t}”: {n} perguntas para fazer juntos nesta semana."],
  ["{a} empezó en vivo: «{t}»", "{a} went live: “{t}”", "{a} começou ao vivo: “{t}”"],
  ["{g} · Toca para seguir el mensaje en tu teléfono.", "{g} · Tap to follow the message on your phone.", "{g} · Toque para acompanhar a mensagem no seu celular."],
  ["{a} te envió ánimo", "{a} sent you encouragement", "{a} te enviou ânimo"],
  ["{a} comentó tu publicación", "{a} commented on your post", "{a} comentou sua publicação"],
  ["{a} quiere ser tu amigo", "{a} wants to be your friend", "{a} quer ser seu amigo"],
  ["Acepta su invitación para ver lo que lee y comparte en la comunidad.", "Accept their invitation to see what they read and share in the community.", "Aceite o convite para ver o que a pessoa lê e compartilha na comunidade."],
  ["{a} se unió a Zarza con tu invitación", "{a} joined Zarza with your invitation", "{a} entrou no Zarza com seu convite"],
  ["Ya son amigos: verán lo que cada uno lee y comparte.", "You're now friends: you'll see what each other reads and shares.", "Agora vocês são amigos: verão o que cada um lê e compartilha."],
  ["{a} te envió un versículo", "{a} sent you a verse", "{a} te enviou um versículo"],
  ["{a} dijo «Amén»", "{a} said “Amen”", "{a} disse “Amém”"],
  ["{a} te dio las gracias", "{a} thanked you", "{a} te agradeceu"],
  ["Por el versículo que le enviaste: {r}.", "For the verse you sent them: {r}.", "Pelo versículo que você enviou: {r}."],
  ["{a} oró por ti", "{a} prayed for you", "{a} orou por você"],
  ["{a} dijo «Amén» a tu pregunta", "{a} said “Amen” to your question", "{a} disse “Amém” à sua pergunta"],
  ["{a} dijo «Amén» a lo que compartiste", "{a} said “Amen” to what you shared", "{a} disse “Amém” ao que você compartilhou"],
  ["A {a} le habló tu pregunta", "Your question spoke to {a}", "Sua pergunta falou com {a}"],
  ["A {a} le habló lo que compartiste", "What you shared spoke to {a}", "O que você compartilhou falou com {a}"],
  ["{a} te dejó unas palabras", "{a} left you a few words", "{a} te deixou umas palavras"],
  ["Dios respondió · {q}", "God answered · {q}", "Deus respondeu · {q}"],
  ["Gracias por orar.", "Thank you for praying.", "Obrigado por orar."],
  ["Ábrela para verla.", "Open it to see it.", "Abra para ver."],
  ["Alguien de {g} podría necesitar compañía", "Someone in {g} may need company", "Alguém de {g} pode precisar de companhia"],
  ["Una petición habla de un momento muy duro.", "A request speaks of a very hard moment.", "Um pedido fala de um momento muito difícil."],
  ["La petición de {a} habla de un momento muy duro.", "{a}'s request speaks of a very hard moment.", "O pedido de {a} fala de um momento muito difícil."],
  ["Acércate con cariño y, si hace falta, ayúdale a buscar ayuda.", "Reach out with care and, if needed, help them find help.", "Aproxime-se com carinho e, se for preciso, ajude a pessoa a buscar ajuda."],
  ["{a} aceptó tu amistad", "{a} accepted your friendship", "{a} aceitou sua amizade"],
  ["Ahora verán lo que cada uno lee y comparte.", "Now you'll see what each other reads and shares.", "Agora verão o que cada um lê e compartilha."],
  ["{a} se unió a {g}", "{a} joined {g}", "{a} entrou em {g}"],
  ["Aceptó tu invitación.", "They accepted your invitation.", "Aceitou seu convite."],
  ["Ya puede leer el plan con el grupo.", "They can now read the plan with the group.", "Já pode ler o plano com o grupo."],
  ["Es mutuo", "It's mutual", "É mútuo"],
  ["{a} también quiere conocerte.", "{a} also wants to get to know you.", "{a} também quer te conhecer."],
  ["Empiecen «Conocernos»: siete días con la Palabra.", "Start “Getting to know each other”: seven days with the Word.", "Comecem “Conhecer-nos”: sete dias com a Palavra."],
  ["{a} quiere entrar a {c}", "{a} wants to join {c}", "{a} quer entrar em {c}"],
  ["Revisa su pedido: tú decides si entra al círculo.", "Review their request: you decide whether they join the circle.", "Revise o pedido: você decide se entra no círculo."],
  ["Piden acompañamiento", "They're asking for guidance", "Pedem acompanhamento"],
  ["{a} y {b} se están conociendo y quieren que un líder los acompañe.", "{a} and {b} are getting to know each other and want a leader to walk with them.", "{a} e {b} estão se conhecendo e querem que um líder os acompanhe."],
  ["Un reporte en el círculo", "A report in the circle", "Uma denúncia no círculo"],
  ["Una persona quedó en pausa hasta que la revises.", "A person is paused until you review it.", "Uma pessoa ficou em pausa até você revisar."],
  ["Motivo: {m}", "Reason: {m}", "Motivo: {m}"],
  ["Tu plan ya está en Descubrir", "Your plan is now in Discover", "Seu plano já está em Descobrir"],
  ["«{t}» ya lo puede encontrar cualquiera en Zarza.", "Anyone on Zarza can now find “{t}”.", "Qualquer pessoa no Zarza já pode encontrar “{t}”."],
  ["Tu plan no salió en Descubrir", "Your plan didn't make it into Discover", "Seu plano não saiu em Descobrir"],
  ["Esta semana oraron por ti", "This week people prayed for you", "Nesta semana oraram por você"],
  ["Lo que compartiste ayudó a alguien", "What you shared helped someone", "O que você compartilhou ajudou alguém"],
  ["Tu semana en Comunidad", "Your week in Community", "Sua semana na Comunidade"],
  ["1 persona oró por ti", "1 person prayed for you", "1 pessoa orou por você"],
  ["{n} personas oraron por ti", "{n} people prayed for you", "{n} pessoas oraram por você"],
  ["lo que compartiste le habló a una persona", "what you shared spoke to one person", "o que você compartilhou falou com uma pessoa"],
  ["lo que compartiste le habló a {n} personas", "what you shared spoke to {n} people", "o que você compartilhou falou com {n} pessoas"],
  ["1 reacción a lo que compartiste", "1 reaction to what you shared", "1 reação ao que você compartilhou"],
  ["{n} reacciones a lo que compartiste", "{n} reactions to what you shared", "{n} reações ao que você compartilhou"],
  ["1 comentario nuevo", "1 new comment", "1 comentário novo"],
  ["{n} comentarios nuevos", "{n} new comments", "{n} comentários novos"],
  ["1 mensaje sobre capítulos que leíste", "1 message about chapters you read", "1 mensagem sobre capítulos que você leu"],
  ["{n} mensajes sobre capítulos que leíste", "{n} messages about chapters you read", "{n} mensagens sobre capítulos que você leu"],
  ["tus amigos leyeron 1 capítulo", "your friends read 1 chapter", "seus amigos leram 1 capítulo"],
  ["tus amigos leyeron {n} capítulos", "your friends read {n} chapters", "seus amigos leram {n} capítulos"],
];

type Patron = { re: RegExp; nombres: string[]; en: string; pt: string; largo: number };

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let exactas: Map<string, [string, string]> | null = null;
let patrones: Patron[] = [];

function preparar() {
  if (exactas) return exactas;
  exactas = new Map();
  for (const [es, en, pt] of FRASES) {
    if (!es.includes('{')) {
      exactas.set(es, [en, pt]);
      continue;
    }
    const nombres: string[] = [];
    const re = new RegExp(
      `^${es
        .split(/(\{\w+\})/)
        .map((p) => {
          const m = /^\{(\w+)\}$/.exec(p);
          if (!m) return escapar(p);
          nombres.push(m[1]);
          return '(.+?)';
        })
        .join('')}$`,
    );
    patrones.push({ re, nombres, en, pt, largo: es.replace(/\{\w+\}/g, '').length });
  }
  // Primero los que tienen más texto fijo: «{a} dijo «Amén» a tu pregunta» antes que «{a} dijo «Amén»».
  patrones = patrones.sort((a, b) => b.largo - a.largo);
  return exactas;
}

/** Una frase completa, o null si no está en la lista. */
function frase(texto: string, idioma: 'en' | 'pt', hondo = true): string | null {
  const ex = preparar().get(texto);
  if (ex) return ex[idioma === 'en' ? 0 : 1];
  for (const p of patrones) {
    const m = p.re.exec(texto);
    if (!m) continue;
    const valores: Record<string, string> = {};
    p.nombres.forEach((n, i) => {
      const v = m[i + 1];
      valores[n] = hondo ? (frase(v, idioma, false) ?? v) : v;
    });
    return (idioma === 'en' ? p.en : p.pt).replace(/\{(\w+)\}/g, (k, n: string) => valores[n] ?? k);
  }
  return null;
}

/** Un trozo: tal cual, o con la primera letra en minúscula y sin el punto final (el resumen de la semana los une así). */
function trozo(texto: string, idioma: 'en' | 'pt'): string {
  const t = frase(texto, idioma);
  if (t != null) return t;
  const punto = texto.endsWith('.') ? '.' : '';
  const base = punto ? texto.slice(0, -1) : texto;
  const min = base.charAt(0).toLowerCase() + base.slice(1);
  if (min !== base || punto) {
    const t2 = frase(min, idioma) ?? frase(base, idioma);
    if (t2 != null) return (min !== base ? t2.charAt(0).toUpperCase() + t2.slice(1) : t2) + punto;
  }
  return texto;
}

/** Un título o un cuerpo: entero si está; si no, oración por oración y, dentro de cada una, por « · ». */
export function traducirTexto(texto: string, idioma: string | null | undefined): string {
  if (!texto || (idioma !== 'en' && idioma !== 'pt')) return texto;
  const entero = frase(texto, idioma);
  if (entero != null) return entero;
  return texto
    .split(/(?<=[.!?…»])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«0-9])/)
    .map((o) => {
      const t = frase(o, idioma);
      if (t != null) return t;
      return o.includes(' · ') ? o.split(' · ').map((p) => trozo(p, idioma)).join(' · ') : trozo(o, idioma);
    })
    .join(' ');
}

/** El aviso en el idioma del dispositivo (sin idioma o en español, igual). */
export function traducirAviso<A extends Pick<Aviso, 'title' | 'body'>>(aviso: A, idioma: string | null | undefined): A {
  if (idioma !== 'en' && idioma !== 'pt') return aviso;
  return { ...aviso, title: traducirTexto(aviso.title, idioma), body: traducirTexto(aviso.body, idioma) };
}
