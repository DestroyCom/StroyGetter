import type { Guide } from "./types";

export const soundcloudGuide: Guide = {
  slug: "how-to-download-soundcloud-tracks",
  source: "SoundCloud",
  landingPath: "/soundcloud",
  updated: "2026-12-31",
  content: {
    en: {
      title: "How to download a SoundCloud track as MP3 or WAV",
      metaTitle: "How to download SoundCloud tracks (MP3, WAV)",
      metaDescription:
        "Step-by-step guide to downloading a SoundCloud track as MP3, WAV or a tagged MP3 with artwork, and how to pick the right format. Free, no account needed.",
      intro:
        "Turn the link of a SoundCloud track into an audio file, with its artwork and tags already filled in. This guide also helps you choose between MP3, WAV and Library Ready.",
      needs: [
        "The link of a SoundCloud track (one track, not a playlist)",
        "A recent browser: Chrome, Firefox, Safari or Edge, on desktop or mobile",
        "No SoundCloud account and no extension",
      ],
      steps: [
        {
          title: "Copy the link of the track",
          body: "In the SoundCloud app, open the track, tap Share, then Copy link. On a computer, open the track page and copy the address from your browser. It looks like soundcloud.com/artist/track. If the track is in a playlist, open it on its own page first.",
        },
        {
          title: "Paste it into StroyGetter",
          body: "Open the SoundCloud downloader, paste the link in the search field and click Search video. Check the title and artwork to make sure it is the right track.",
        },
        {
          title: "Choose the format",
          body: "Library Ready is an MP3 with the artwork, title, artist, genre and year, plus the album and lyrics when they can be found. MP3 is the fastest choice and plays everywhere. WAV is an uncompressed file made for DJ software and audio editors.",
        },
        {
          title: "Download the track",
          body: "Click Download and keep the tab open until your browser saves the file. Library Ready takes a little longer because it looks up the track's information first.",
        },
      ],
      note: {
        title: "WAV doesn't add quality",
        body: "SoundCloud usually streams at 128 to 160 kbps. A WAV file avoids a second lossy compression, which helps if you edit or mix the track, but it can't bring back what the streaming version lost. For everyday listening, MP3 is enough and takes far less space.",
      },
      troubleshooting: [
        {
          problem: "The link is a playlist or a profile",
          solution:
            "Only single tracks are supported. Open the track you want and copy the link of its own page.",
        },
        {
          problem: "The track is protected",
          solution:
            "SoundCloud Go+ tracks are protected or limited to a 30-second preview. StroyGetter refuses them rather than giving you an extract.",
        },
        {
          problem: "There are no lyrics in the Library Ready file",
          solution:
            "Lyrics come from open databases that don't know every independent track. The artwork and tags are still there.",
        },
      ],
      faqs: [
        {
          q: "Which format should I use for DJ software?",
          a: "Rekordbox, Serato and Traktor read both MP3 and WAV. Take WAV if you plan to edit the track, or Library Ready if you want the artwork and tags in your library.",
        },
        {
          q: "Some artists offer their own download button. Should I use it?",
          a: "Yes, when there is one. It gives you the file the artist chose to share, often in better quality than the stream.",
        },
        {
          q: "Can I use a downloaded track in a video or a mix?",
          a: "You need the artist's permission, or a licence that allows it. Some tracks are under Creative Commons: read the terms on the track page.",
        },
      ],
    },
    "fr-FR": {
      title: "Comment télécharger un titre SoundCloud en MP3 ou WAV",
      metaTitle: "Comment télécharger un titre SoundCloud en MP3",
      metaDescription:
        "Le guide pas à pas pour télécharger un titre SoundCloud en MP3, en WAV ou en MP3 avec pochette et tags, et bien choisir son format. Gratuit, sans compte.",
      intro:
        "Transformez le lien d'un titre SoundCloud en fichier audio, avec la pochette et les tags déjà remplis. Ce guide vous aide aussi à choisir entre MP3, WAV et Library Ready.",
      needs: [
        "Le lien d'un titre SoundCloud (un seul titre, pas une playlist)",
        "Un navigateur récent : Chrome, Firefox, Safari ou Edge, sur ordinateur ou mobile",
        "Aucun compte SoundCloud, aucune extension",
      ],
      steps: [
        {
          title: "Copiez le lien du titre",
          body: "Dans l'application SoundCloud, ouvrez le titre, touchez Partager puis Copier le lien. Sur ordinateur, ouvrez la page du titre et copiez l'adresse affichée par le navigateur. Elle ressemble à soundcloud.com/artiste/titre. Si le titre est dans une playlist, ouvrez d'abord sa propre page.",
        },
        {
          title: "Collez-le dans StroyGetter",
          body: "Ouvrez le téléchargeur SoundCloud, collez le lien dans le champ de recherche et cliquez sur Rechercher. Regardez le titre et la pochette pour vérifier que c'est le bon morceau.",
        },
        {
          title: "Choisissez le format",
          body: "Library Ready est un MP3 avec la pochette, le titre, l'artiste, le genre et l'année, plus l'album et les paroles quand on les trouve. Le MP3 est le choix le plus rapide et se lit partout. Le WAV est un fichier non compressé, fait pour les logiciels de DJ et de montage audio.",
        },
        {
          title: "Téléchargez le titre",
          body: "Cliquez sur Télécharger et gardez l'onglet ouvert jusqu'à l'enregistrement du fichier. Library Ready prend un peu plus de temps, car les informations du titre sont d'abord recherchées.",
        },
      ],
      note: {
        title: "Le WAV n'améliore pas la qualité",
        body: "SoundCloud diffuse en général entre 128 et 160 kbps. Le WAV évite une seconde compression avec perte, ce qui est utile pour monter ou mixer le titre, mais il ne récupère pas ce que la version en streaming a perdu. Pour l'écoute de tous les jours, le MP3 suffit et prend bien moins de place.",
      },
      troubleshooting: [
        {
          problem: "Le lien mène à une playlist ou à un profil",
          solution:
            "Seuls les titres seuls sont pris en charge. Ouvrez celui que vous voulez et copiez le lien de sa propre page.",
        },
        {
          problem: "Le titre est protégé",
          solution:
            "Les titres SoundCloud Go+ sont protégés ou limités à un extrait de 30 secondes. StroyGetter les refuse plutôt que de vous donner un extrait.",
        },
        {
          problem: "Le fichier Library Ready n'a pas de paroles",
          solution:
            "Les paroles viennent de bases ouvertes qui ne connaissent pas tous les titres indépendants. La pochette et les tags sont bien présents.",
        },
      ],
      faqs: [
        {
          q: "Quel format choisir pour un logiciel de DJ ?",
          a: "Rekordbox, Serato et Traktor lisent le MP3 et le WAV. Prenez le WAV si vous comptez retravailler le titre, ou Library Ready pour avoir la pochette et les tags dans votre bibliothèque.",
        },
        {
          q: "Certains artistes proposent leur propre bouton de téléchargement. Faut-il l'utiliser ?",
          a: "Oui, quand il existe. Il donne le fichier que l'artiste a choisi de partager, souvent de meilleure qualité que le streaming.",
        },
        {
          q: "Puis-je utiliser un titre téléchargé dans une vidéo ou un mix ?",
          a: "Il vous faut l'accord de l'artiste ou une licence qui le permet. Certains titres sont sous Creative Commons : lisez les conditions sur la page du titre.",
        },
      ],
    },
    "es-419": {
      title: "Cómo descargar una canción de SoundCloud en MP3 o WAV",
      metaTitle: "Cómo descargar canciones de SoundCloud en MP3",
      metaDescription:
        "Guía paso a paso para descargar una canción de SoundCloud en MP3, WAV o MP3 con carátula y etiquetas, y elegir el formato adecuado. Gratis y sin cuenta.",
      intro:
        "Convierte el enlace de una canción de SoundCloud en un archivo de audio, con la carátula y las etiquetas ya completas. Esta guía también te ayuda a elegir entre MP3, WAV y Library Ready.",
      needs: [
        "El enlace de una canción de SoundCloud (una sola, no una playlist)",
        "Un navegador reciente: Chrome, Firefox, Safari o Edge, en computadora o celular",
        "Sin cuenta de SoundCloud y sin extensiones",
      ],
      steps: [
        {
          title: "Copia el enlace de la canción",
          body: "En la app de SoundCloud, abre la canción, toca Compartir y luego Copiar enlace. En la computadora, abre la página de la canción y copia la dirección del navegador. Se ve como soundcloud.com/artista/cancion. Si está en una playlist, abre primero su propia página.",
        },
        {
          title: "Pégalo en StroyGetter",
          body: "Abre el descargador de SoundCloud, pega el enlace en el campo de búsqueda y haz clic en Buscar video. Revisa el título y la carátula para confirmar que es la canción correcta.",
        },
        {
          title: "Elige el formato",
          body: "Library Ready es un MP3 con la carátula, el título, el artista, el género y el año, más el álbum y la letra cuando se encuentran. MP3 es la opción más rápida y se reproduce en todas partes. WAV es un archivo sin comprimir, pensado para software de DJ y editores de audio.",
        },
        {
          title: "Descarga la canción",
          body: "Haz clic en Descargar y no cierres la pestaña hasta que el navegador guarde el archivo. Library Ready tarda un poco más porque primero busca la información de la canción.",
        },
      ],
      note: {
        title: "WAV no agrega calidad",
        body: "SoundCloud suele transmitir entre 128 y 160 kbps. Un WAV evita una segunda compresión con pérdida, lo que ayuda si vas a editar o mezclar la canción, pero no recupera lo que se perdió en el streaming. Para escuchar a diario, el MP3 alcanza y ocupa mucho menos espacio.",
      },
      troubleshooting: [
        {
          problem: "El enlace es de una playlist o de un perfil",
          solution:
            "Solo se admiten canciones individuales. Abre la que quieres y copia el enlace de su propia página.",
        },
        {
          problem: "La canción está protegida",
          solution:
            "Las canciones de SoundCloud Go+ están protegidas o limitadas a un fragmento de 30 segundos. StroyGetter las rechaza en lugar de darte un fragmento.",
        },
        {
          problem: "El archivo Library Ready no tiene letra",
          solution:
            "Las letras vienen de bases abiertas que no conocen todas las canciones independientes. La carátula y las etiquetas sí están.",
        },
      ],
      faqs: [
        {
          q: "¿Qué formato uso para software de DJ?",
          a: "Rekordbox, Serato y Traktor leen MP3 y WAV. Elige WAV si vas a editar la canción, o Library Ready si quieres la carátula y las etiquetas en tu biblioteca.",
        },
        {
          q: "Algunos artistas ofrecen su propio botón de descarga. ¿Conviene usarlo?",
          a: "Sí, cuando existe. Te da el archivo que el artista decidió compartir, muchas veces con mejor calidad que el streaming.",
        },
        {
          q: "¿Puedo usar una canción descargada en un video o en una mezcla?",
          a: "Necesitas el permiso del artista o una licencia que lo permita. Algunas canciones tienen licencia Creative Commons: lee las condiciones en la página de la canción.",
        },
      ],
    },
    "pt-BR": {
      title: "Como baixar uma faixa do SoundCloud em MP3 ou WAV",
      metaTitle: "Como baixar faixas do SoundCloud em MP3",
      metaDescription:
        "Guia passo a passo para baixar uma faixa do SoundCloud em MP3, WAV ou MP3 com capa e tags, e escolher o formato certo. Grátis e sem conta.",
      intro:
        "Transforme o link de uma faixa do SoundCloud em um arquivo de áudio, com capa e tags já preenchidas. Este guia também ajuda a escolher entre MP3, WAV e Library Ready.",
      needs: [
        "O link de uma faixa do SoundCloud (uma só, não uma playlist)",
        "Um navegador recente: Chrome, Firefox, Safari ou Edge, no computador ou no celular",
        "Nenhuma conta do SoundCloud e nenhuma extensão",
      ],
      steps: [
        {
          title: "Copie o link da faixa",
          body: "No app do SoundCloud, abra a faixa, toque em Compartilhar e depois em Copiar link. No computador, abra a página da faixa e copie o endereço do navegador. Ele se parece com soundcloud.com/artista/faixa. Se a faixa estiver em uma playlist, abra antes a página dela.",
        },
        {
          title: "Cole no StroyGetter",
          body: "Abra o baixador do SoundCloud, cole o link no campo de busca e clique em Buscar vídeo. Confira o título e a capa para ter certeza de que é a faixa certa.",
        },
        {
          title: "Escolha o formato",
          body: "Library Ready é um MP3 com capa, título, artista, gênero e ano, além do álbum e da letra quando são encontrados. MP3 é a opção mais rápida e toca em qualquer lugar. WAV é um arquivo sem compressão, feito para softwares de DJ e editores de áudio.",
        },
        {
          title: "Baixe a faixa",
          body: "Clique em Baixar e mantenha a aba aberta até o navegador salvar o arquivo. O Library Ready demora um pouco mais, porque antes busca as informações da faixa.",
        },
      ],
      note: {
        title: "WAV não aumenta a qualidade",
        body: "O SoundCloud costuma transmitir entre 128 e 160 kbps. O WAV evita uma segunda compressão com perda, o que ajuda a editar ou mixar a faixa, mas não recupera o que se perdeu no streaming. Para ouvir no dia a dia, o MP3 basta e ocupa muito menos espaço.",
      },
      troubleshooting: [
        {
          problem: "O link é de uma playlist ou de um perfil",
          solution:
            "Só faixas individuais são compatíveis. Abra a que você quer e copie o link da página dela.",
        },
        {
          problem: "A faixa é protegida",
          solution:
            "Faixas do SoundCloud Go+ são protegidas ou limitadas a uma prévia de 30 segundos. O StroyGetter as recusa em vez de entregar um trecho.",
        },
        {
          problem: "O arquivo Library Ready não tem letra",
          solution:
            "As letras vêm de bases abertas que não conhecem todas as faixas independentes. A capa e as tags continuam lá.",
        },
      ],
      faqs: [
        {
          q: "Qual formato usar em softwares de DJ?",
          a: "Rekordbox, Serato e Traktor leem MP3 e WAV. Escolha WAV se for editar a faixa, ou Library Ready se quiser a capa e as tags na sua biblioteca.",
        },
        {
          q: "Alguns artistas oferecem o próprio botão de download. Devo usá-lo?",
          a: "Sim, quando existir. Ele entrega o arquivo que o artista decidiu compartilhar, muitas vezes com qualidade melhor que a do streaming.",
        },
        {
          q: "Posso usar uma faixa baixada em um vídeo ou mix?",
          a: "Você precisa da permissão do artista ou de uma licença que permita. Algumas faixas usam Creative Commons: leia as condições na página da faixa.",
        },
      ],
    },
  },
};
