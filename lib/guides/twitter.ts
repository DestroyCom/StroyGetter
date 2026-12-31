import type { Guide } from "./types";

export const twitterGuide: Guide = {
  slug: "how-to-download-twitter-videos",
  source: "X (Twitter)",
  landingPath: "/twitter",
  updated: "2026-12-31",
  content: {
    en: {
      title: "How to download a video from X (Twitter)",
      metaTitle: "How to download videos from X (Twitter)",
      metaDescription:
        "Step-by-step guide to saving a video or GIF from a public X (Twitter) post as MP4, or its sound as MP3, including posts with several videos. Free, no account.",
      intro:
        "Save the video or GIF of any public X post as an MP4, or keep only its sound. This guide also covers the case most tools miss: a post that contains several videos.",
      needs: [
        "The link of a public X post that contains a video or a GIF",
        "A recent browser: Chrome, Firefox, Safari or Edge, on desktop or mobile",
        "No X account, no app and no extension",
      ],
      steps: [
        {
          title: "Copy the link of the post",
          body: "On X, tap the share icon under the post, then Copy link. On a computer, you can also open the post and copy the address from your browser. It contains /status/ followed by a number. Links from x.com and twitter.com both work.",
        },
        {
          title: "Paste it into StroyGetter",
          body: "Open the X video downloader, paste the link in the search field and click Search video. Check the title and thumbnail to make sure it is the right video.",
        },
        {
          title: "Choose the resolution, or audio only",
          body: "Pick Video and select a resolution: the highest one X offers is chosen for you, and a lower one makes a smaller file. Pick Audio MP3 to keep only the sound at 192 kbps.",
        },
        {
          title: "Download the file",
          body: "Click Download and keep the tab open until your browser saves the file.",
        },
      ],
      note: {
        title: "Several videos in one post",
        body: "StroyGetter takes the first video of the post. For another one, open it on X and copy the link from the address bar: it ends with /video/2, /video/3 and so on. Paste that link instead.",
      },
      troubleshooting: [
        {
          problem: "No video is found in the post",
          solution:
            "Check that the post has a video or a GIF. Photos are not supported, and X hides some posts from visitors who are not logged in.",
        },
        {
          problem: "The post comes from a protected account",
          solution: "Only approved followers can see it, so it can't be downloaded.",
        },
        {
          problem: "There is no audio option",
          solution: "The post contains a GIF. X turns GIFs into short silent videos.",
        },
      ],
      faqs: [
        {
          q: "Why is my GIF saved as an MP4?",
          a: "X converts every GIF to a short MP4 when it is posted. StroyGetter gives you that file as it is.",
        },
        {
          q: "Can I download photos, Spaces or live broadcasts from X?",
          a: "No. Only the videos and GIFs of a post are supported.",
        },
        {
          q: "Can I save a video someone else quoted?",
          a: "Open the original post first, then copy its own link. That way you are sure to get the right video.",
        },
      ],
    },
    "fr-FR": {
      title: "Comment télécharger une vidéo X (Twitter)",
      metaTitle: "Comment télécharger une vidéo X (Twitter)",
      metaDescription:
        "Le guide pas à pas pour enregistrer la vidéo ou le GIF d'un post X (Twitter) public en MP4, ou son audio en MP3, même avec plusieurs vidéos. Gratuit, sans compte.",
      intro:
        "Enregistrez la vidéo ou le GIF d'un post X public en MP4, ou gardez seulement le son. Ce guide explique aussi le cas que beaucoup d'outils oublient : un post qui contient plusieurs vidéos.",
      needs: [
        "Le lien d'un post X public qui contient une vidéo ou un GIF",
        "Un navigateur récent : Chrome, Firefox, Safari ou Edge, sur ordinateur ou mobile",
        "Aucun compte X, aucune application, aucune extension",
      ],
      steps: [
        {
          title: "Copiez le lien du post",
          body: "Sur X, touchez l'icône de partage sous le post, puis Copier le lien. Sur ordinateur, vous pouvez aussi ouvrir le post et copier l'adresse affichée par le navigateur. Elle contient /status/ suivi d'un nombre. Les liens x.com et twitter.com fonctionnent tous les deux.",
        },
        {
          title: "Collez-le dans StroyGetter",
          body: "Ouvrez le téléchargeur de vidéos X, collez le lien dans le champ de recherche et cliquez sur Rechercher. Regardez le titre et la miniature pour vérifier que c'est la bonne vidéo.",
        },
        {
          title: "Choisissez la résolution, ou l'audio seul",
          body: "Choisissez Vidéo puis une résolution : la plus haute proposée par X est sélectionnée d'office, une plus basse donne un fichier plus léger. Choisissez Audio MP3 pour ne garder que le son, à 192 kbps.",
        },
        {
          title: "Téléchargez le fichier",
          body: "Cliquez sur Télécharger et gardez l'onglet ouvert jusqu'à ce que le navigateur enregistre le fichier.",
        },
      ],
      note: {
        title: "Plusieurs vidéos dans un même post",
        body: "StroyGetter prend la première vidéo du post. Pour une autre, ouvrez-la sur X et copiez le lien de la barre d'adresse : il se termine par /video/2, /video/3, etc. Collez ce lien à la place.",
      },
      troubleshooting: [
        {
          problem: "Aucune vidéo n'est trouvée dans le post",
          solution:
            "Vérifiez que le post contient une vidéo ou un GIF. Les photos ne sont pas prises en charge, et X cache certains posts aux visiteurs non connectés.",
        },
        {
          problem: "Le post vient d'un compte protégé",
          solution: "Seuls les abonnés approuvés peuvent le voir : il ne peut pas être téléchargé.",
        },
        {
          problem: "L'option audio n'apparaît pas",
          solution: "Le post contient un GIF. X transforme les GIF en courtes vidéos muettes.",
        },
      ],
      faqs: [
        {
          q: "Pourquoi mon GIF est-il enregistré en MP4 ?",
          a: "X convertit chaque GIF en un court MP4 au moment de la publication. StroyGetter vous donne ce fichier tel quel.",
        },
        {
          q: "Peut-on télécharger les photos, les Spaces ou les directs de X ?",
          a: "Non. Seuls les vidéos et les GIF d'un post sont pris en charge.",
        },
        {
          q: "Comment enregistrer une vidéo citée dans un autre post ?",
          a: "Ouvrez d'abord le post d'origine, puis copiez son propre lien. Vous êtes ainsi sûr d'obtenir la bonne vidéo.",
        },
      ],
    },
    "es-419": {
      title: "Cómo descargar un video de X (Twitter)",
      metaTitle: "Cómo descargar videos de X (Twitter)",
      metaDescription:
        "Guía paso a paso para guardar el video o GIF de una publicación pública de X (Twitter) en MP4, o su sonido en MP3, incluso con varios videos. Gratis, sin cuenta.",
      intro:
        "Guarda el video o GIF de una publicación pública de X en MP4, o conserva solo el sonido. Esta guía también explica el caso que muchas herramientas olvidan: una publicación con varios videos.",
      needs: [
        "El enlace de una publicación pública de X con un video o un GIF",
        "Un navegador reciente: Chrome, Firefox, Safari o Edge, en computadora o celular",
        "Sin cuenta de X, sin app y sin extensiones",
      ],
      steps: [
        {
          title: "Copia el enlace de la publicación",
          body: "En X, toca el ícono de compartir debajo de la publicación y luego Copiar enlace. En la computadora, también puedes abrir la publicación y copiar la dirección del navegador. Contiene /status/ seguido de un número. Funcionan los enlaces de x.com y de twitter.com.",
        },
        {
          title: "Pégalo en StroyGetter",
          body: "Abre el descargador de videos de X, pega el enlace en el campo de búsqueda y haz clic en Buscar video. Revisa el título y la miniatura para confirmar que es el video correcto.",
        },
        {
          title: "Elige la resolución, o solo el audio",
          body: "Elige Video y selecciona una resolución: la más alta que ofrece X ya viene seleccionada, y una más baja genera un archivo más liviano. Elige Audio MP3 para conservar solo el sonido a 192 kbps.",
        },
        {
          title: "Descarga el archivo",
          body: "Haz clic en Descargar y no cierres la pestaña hasta que el navegador guarde el archivo.",
        },
      ],
      note: {
        title: "Varios videos en una publicación",
        body: "StroyGetter toma el primer video de la publicación. Para otro, ábrelo en X y copia el enlace de la barra de direcciones: termina en /video/2, /video/3, etc. Pega ese enlace en su lugar.",
      },
      troubleshooting: [
        {
          problem: "No se encuentra ningún video en la publicación",
          solution:
            "Comprueba que la publicación tenga un video o un GIF. Las fotos no son compatibles, y X oculta algunas publicaciones a los visitantes sin sesión iniciada.",
        },
        {
          problem: "La publicación es de una cuenta protegida",
          solution: "Solo los seguidores aprobados pueden verla, así que no se puede descargar.",
        },
        {
          problem: "No aparece la opción de audio",
          solution:
            "La publicación contiene un GIF. X convierte los GIF en videos cortos sin sonido.",
        },
      ],
      faqs: [
        {
          q: "¿Por qué mi GIF se guarda como MP4?",
          a: "X convierte cada GIF en un MP4 corto al publicarlo. StroyGetter te da ese archivo tal cual.",
        },
        {
          q: "¿Puedo descargar fotos, Spaces o transmisiones en vivo de X?",
          a: "No. Solo son compatibles los videos y GIF de una publicación.",
        },
        {
          q: "¿Cómo guardo un video citado en otra publicación?",
          a: "Abre primero la publicación original y copia su propio enlace. Así te aseguras de obtener el video correcto.",
        },
      ],
    },
    "pt-BR": {
      title: "Como baixar um vídeo do X (Twitter)",
      metaTitle: "Como baixar vídeos do X (Twitter)",
      metaDescription:
        "Guia passo a passo para salvar o vídeo ou GIF de um post público do X (Twitter) em MP4, ou o som em MP3, mesmo com vários vídeos. Grátis e sem conta.",
      intro:
        "Salve o vídeo ou GIF de um post público do X em MP4, ou fique só com o som. Este guia também explica o caso que muitas ferramentas esquecem: um post com vários vídeos.",
      needs: [
        "O link de um post público do X com um vídeo ou GIF",
        "Um navegador recente: Chrome, Firefox, Safari ou Edge, no computador ou no celular",
        "Nenhuma conta do X, nenhum app e nenhuma extensão",
      ],
      steps: [
        {
          title: "Copie o link do post",
          body: "No X, toque no ícone de compartilhar abaixo do post e depois em Copiar link. No computador, você também pode abrir o post e copiar o endereço do navegador. Ele contém /status/ seguido de um número. Links de x.com e twitter.com funcionam.",
        },
        {
          title: "Cole no StroyGetter",
          body: "Abra o baixador de vídeos do X, cole o link no campo de busca e clique em Buscar vídeo. Confira o título e a miniatura para ter certeza de que é o vídeo certo.",
        },
        {
          title: "Escolha a resolução, ou só o áudio",
          body: "Escolha Vídeo e selecione uma resolução: a mais alta oferecida pelo X já vem selecionada, e uma mais baixa gera um arquivo menor. Escolha Áudio MP3 para guardar só o som, a 192 kbps.",
        },
        {
          title: "Baixe o arquivo",
          body: "Clique em Baixar e mantenha a aba aberta até o navegador salvar o arquivo.",
        },
      ],
      note: {
        title: "Vários vídeos no mesmo post",
        body: "O StroyGetter usa o primeiro vídeo do post. Para outro, abra-o no X e copie o link da barra de endereço: ele termina em /video/2, /video/3 e assim por diante. Cole esse link no lugar.",
      },
      troubleshooting: [
        {
          problem: "Nenhum vídeo é encontrado no post",
          solution:
            "Confira se o post tem um vídeo ou GIF. Fotos não são compatíveis, e o X esconde alguns posts de visitantes que não fizeram login.",
        },
        {
          problem: "O post é de uma conta protegida",
          solution: "Só seguidores aprovados podem vê-lo, então ele não pode ser baixado.",
        },
        {
          problem: "A opção de áudio não aparece",
          solution: "O post contém um GIF. O X transforma GIFs em vídeos curtos sem som.",
        },
      ],
      faqs: [
        {
          q: "Por que meu GIF é salvo em MP4?",
          a: "O X converte cada GIF em um MP4 curto na publicação. O StroyGetter entrega esse arquivo como ele é.",
        },
        {
          q: "Dá para baixar fotos, Spaces ou transmissões ao vivo do X?",
          a: "Não. Somente os vídeos e GIFs de um post são compatíveis.",
        },
        {
          q: "Como salvar um vídeo citado em outro post?",
          a: "Abra primeiro o post original e copie o link dele. Assim você garante que vai baixar o vídeo certo.",
        },
      ],
    },
  },
};
