import type { Guide } from "./types";

export const twitchGuide: Guide = {
  slug: "how-to-download-twitch-clips",
  source: "Twitch",
  landingPath: "/twitch",
  updated: "2026-12-31",
  content: {
    en: {
      title: "How to download a Twitch clip as MP4 or MP3",
      metaTitle: "How to download Twitch clips (MP4 or MP3)",
      metaDescription:
        "Step-by-step guide to downloading any public Twitch clip in source quality, a smaller size, or audio only. What to do if the file won't play. Free, no account.",
      intro:
        "Twitch lets streamers download their own clips, but not everyone else's. Here is how to save any public clip from its link, choose the resolution and fix a file that won't play.",
      needs: [
        "The link of a public Twitch clip",
        "A recent browser: Chrome, Firefox, Safari or Edge, on desktop or mobile",
        "No Twitch account and no subscription",
      ],
      steps: [
        {
          title: "Copy the clip link",
          body: "Open the clip, click Share and copy the link, or copy the address from your browser. It looks like clips.twitch.tv/ClipName or twitch.tv/channel/clip/ClipName. A link that contains /videos/ is a full broadcast, not a clip.",
        },
        {
          title: "Paste it into StroyGetter",
          body: "Open the Twitch clip downloader, paste the link in the search field and click Search video. The clip title and thumbnail appear so you can confirm it is the right one.",
        },
        {
          title: "Choose the resolution, or audio only",
          body: "Pick Video and select a resolution in the list. The highest one is the quality of the stream itself, and lower ones make smaller files. Pick Audio MP3 to keep only the sound at 192 kbps.",
        },
        {
          title: "Download the clip",
          body: "Click Download and keep the tab open until your browser saves the file. Clips are short, so this usually takes a few seconds.",
        },
      ],
      note: {
        title: "Recent clips use H.265",
        body: "Twitch now serves many clips in H.265 (HEVC). It looks good at a smaller size, but some Windows PCs and browsers can't play it. If your file opens with a black picture or not at all, try VLC, which is free.",
      },
      troubleshooting: [
        {
          problem: "The clip can't be found",
          solution:
            "The streamer or Twitch may have deleted it. If its page no longer opens on Twitch, it can't be downloaded.",
        },
        {
          problem: "The video doesn't play, but you hear the sound",
          solution: "Your player doesn't support H.265. Open the file with VLC.",
        },
        {
          problem: "The link is refused",
          solution:
            "Check that it is a clip. Live streams and full broadcasts (VODs) are not supported.",
        },
      ],
      faqs: [
        {
          q: "Can I download a whole Twitch stream?",
          a: "No. StroyGetter only downloads clips. If you need one moment of a broadcast, create a clip of it on Twitch, then download that clip.",
        },
        {
          q: "Can I use a clip in my own video?",
          a: "Ask the streamer first: the clip belongs to them. Watch out for music in the background too, as it may have its own rights holder.",
        },
        {
          q: "Is the chat included?",
          a: "No. You get the picture and sound of the stream, without the chat next to it, unless the streamer shows the chat on screen.",
        },
      ],
    },
    "fr-FR": {
      title: "Comment télécharger un clip Twitch en MP4 ou MP3",
      metaTitle: "Comment télécharger un clip Twitch (MP4 ou MP3)",
      metaDescription:
        "Le guide pas à pas pour télécharger un clip Twitch public en qualité source, en plus léger ou en audio seul, et que faire si le fichier ne se lit pas. Gratuit.",
      intro:
        "Twitch laisse les streamers télécharger leurs propres clips, mais pas ceux des autres. Voici comment enregistrer un clip public à partir de son lien, choisir sa résolution et régler un problème de lecture.",
      needs: [
        "Le lien d'un clip Twitch public",
        "Un navigateur récent : Chrome, Firefox, Safari ou Edge, sur ordinateur ou mobile",
        "Aucun compte Twitch, aucun abonnement",
      ],
      steps: [
        {
          title: "Copiez le lien du clip",
          body: "Ouvrez le clip, cliquez sur Partager et copiez le lien, ou copiez l'adresse affichée par le navigateur. Il ressemble à clips.twitch.tv/NomDuClip ou twitch.tv/chaine/clip/NomDuClip. Un lien qui contient /videos/ mène à une rediffusion complète, pas à un clip.",
        },
        {
          title: "Collez-le dans StroyGetter",
          body: "Ouvrez le téléchargeur de clips Twitch, collez le lien dans le champ de recherche et cliquez sur Rechercher. Le titre et la miniature s'affichent pour confirmer que c'est le bon clip.",
        },
        {
          title: "Choisissez la résolution, ou l'audio seul",
          body: "Choisissez Vidéo puis une résolution dans la liste. La plus haute correspond à la qualité du stream, les autres donnent des fichiers plus légers. Choisissez Audio MP3 pour ne garder que le son, à 192 kbps.",
        },
        {
          title: "Téléchargez le clip",
          body: "Cliquez sur Télécharger et gardez l'onglet ouvert jusqu'à l'enregistrement du fichier. Les clips sont courts : quelques secondes suffisent en général.",
        },
      ],
      note: {
        title: "Les clips récents sont en H.265",
        body: "Twitch diffuse désormais beaucoup de clips en H.265 (HEVC). Ce format est beau et léger, mais certains PC Windows et navigateurs ne savent pas le lire. Si l'image reste noire ou si le fichier ne s'ouvre pas, essayez VLC, qui est gratuit.",
      },
      troubleshooting: [
        {
          problem: "Le clip est introuvable",
          solution:
            "Le streamer ou Twitch l'a peut-être supprimé. Si sa page ne s'ouvre plus sur Twitch, il ne peut pas être téléchargé.",
        },
        {
          problem: "Il y a du son mais pas d'image",
          solution: "Votre lecteur ne prend pas en charge le H.265. Ouvrez le fichier avec VLC.",
        },
        {
          problem: "Le lien est refusé",
          solution:
            "Vérifiez qu'il s'agit bien d'un clip. Les directs et les rediffusions complètes (VOD) ne sont pas pris en charge.",
        },
      ],
      faqs: [
        {
          q: "Peut-on télécharger un stream Twitch entier ?",
          a: "Non. StroyGetter ne télécharge que les clips. Si un moment d'une rediffusion vous intéresse, créez un clip sur Twitch, puis téléchargez ce clip.",
        },
        {
          q: "Puis-je utiliser un clip dans ma propre vidéo ?",
          a: "Demandez d'abord au streamer : le clip lui appartient. Attention aussi à la musique de fond, qui peut avoir son propre ayant droit.",
        },
        {
          q: "Le chat est-il inclus ?",
          a: "Non. Vous obtenez l'image et le son du stream, sans le chat affiché à côté, sauf si le streamer le montre à l'écran.",
        },
      ],
    },
    "es-419": {
      title: "Cómo descargar un clip de Twitch en MP4 o MP3",
      metaTitle: "Cómo descargar clips de Twitch (MP4 o MP3)",
      metaDescription:
        "Guía paso a paso para descargar un clip público de Twitch en calidad original, en menor tamaño o solo el audio, y qué hacer si no se reproduce. Gratis.",
      intro:
        "Twitch permite a los streamers descargar sus propios clips, pero no los de los demás. Aquí te mostramos cómo guardar un clip público desde su enlace, elegir la resolución y resolver un archivo que no se reproduce.",
      needs: [
        "El enlace de un clip público de Twitch",
        "Un navegador reciente: Chrome, Firefox, Safari o Edge, en computadora o celular",
        "Sin cuenta de Twitch y sin suscripción",
      ],
      steps: [
        {
          title: "Copia el enlace del clip",
          body: "Abre el clip, haz clic en Compartir y copia el enlace, o copia la dirección del navegador. Se ve como clips.twitch.tv/NombreDelClip o twitch.tv/canal/clip/NombreDelClip. Un enlace que contiene /videos/ es una transmisión completa, no un clip.",
        },
        {
          title: "Pégalo en StroyGetter",
          body: "Abre el descargador de clips de Twitch, pega el enlace en el campo de búsqueda y haz clic en Buscar video. Aparecen el título y la miniatura para confirmar que es el clip correcto.",
        },
        {
          title: "Elige la resolución, o solo el audio",
          body: "Elige Video y selecciona una resolución de la lista. La más alta es la calidad de la transmisión y las demás generan archivos más livianos. Elige Audio MP3 para conservar solo el sonido a 192 kbps.",
        },
        {
          title: "Descarga el clip",
          body: "Haz clic en Descargar y no cierres la pestaña hasta que el navegador guarde el archivo. Los clips son cortos, así que suele tardar unos segundos.",
        },
      ],
      note: {
        title: "Los clips recientes usan H.265",
        body: "Twitch ahora ofrece muchos clips en H.265 (HEVC). Se ve bien y pesa poco, pero algunas PC con Windows y algunos navegadores no pueden reproducirlo. Si la imagen queda en negro o el archivo no se abre, prueba VLC, que es gratis.",
      },
      troubleshooting: [
        {
          problem: "No se encuentra el clip",
          solution:
            "Es posible que el streamer o Twitch lo hayan eliminado. Si su página ya no se abre en Twitch, no se puede descargar.",
        },
        {
          problem: "Se escucha el sonido, pero no hay imagen",
          solution: "Tu reproductor no es compatible con H.265. Abre el archivo con VLC.",
        },
        {
          problem: "El enlace es rechazado",
          solution:
            "Comprueba que sea un clip. Las transmisiones en vivo y las completas (VOD) no son compatibles.",
        },
      ],
      faqs: [
        {
          q: "¿Puedo descargar una transmisión completa de Twitch?",
          a: "No. StroyGetter solo descarga clips. Si te interesa un momento de una transmisión, crea un clip en Twitch y luego descárgalo.",
        },
        {
          q: "¿Puedo usar un clip en mi propio video?",
          a: "Pregúntale primero al streamer: el clip le pertenece. Ten cuidado también con la música de fondo, que puede tener su propio titular de derechos.",
        },
        {
          q: "¿Incluye el chat?",
          a: "No. Obtienes la imagen y el sonido de la transmisión, sin el chat que aparece al lado, salvo que el streamer lo muestre en pantalla.",
        },
      ],
    },
    "pt-BR": {
      title: "Como baixar um clipe da Twitch em MP4 ou MP3",
      metaTitle: "Como baixar clipes da Twitch (MP4 ou MP3)",
      metaDescription:
        "Guia passo a passo para baixar um clipe público da Twitch na qualidade original, em tamanho menor ou só o áudio, e o que fazer se ele não abrir. Grátis.",
      intro:
        "A Twitch deixa os streamers baixarem os próprios clipes, mas não os dos outros. Veja como salvar um clipe público a partir do link, escolher a resolução e resolver um arquivo que não abre.",
      needs: [
        "O link de um clipe público da Twitch",
        "Um navegador recente: Chrome, Firefox, Safari ou Edge, no computador ou no celular",
        "Nenhuma conta da Twitch e nenhuma assinatura",
      ],
      steps: [
        {
          title: "Copie o link do clipe",
          body: "Abra o clipe, clique em Compartilhar e copie o link, ou copie o endereço do navegador. Ele se parece com clips.twitch.tv/NomeDoClipe ou twitch.tv/canal/clip/NomeDoClipe. Um link que contém /videos/ é uma transmissão completa, não um clipe.",
        },
        {
          title: "Cole no StroyGetter",
          body: "Abra o baixador de clipes da Twitch, cole o link no campo de busca e clique em Buscar vídeo. O título e a miniatura aparecem para você confirmar que é o clipe certo.",
        },
        {
          title: "Escolha a resolução, ou só o áudio",
          body: "Escolha Vídeo e selecione uma resolução na lista. A mais alta é a qualidade da transmissão, e as outras geram arquivos menores. Escolha Áudio MP3 para guardar só o som, a 192 kbps.",
        },
        {
          title: "Baixe o clipe",
          body: "Clique em Baixar e mantenha a aba aberta até o navegador salvar o arquivo. Os clipes são curtos, então costuma levar alguns segundos.",
        },
      ],
      note: {
        title: "Clipes recentes usam H.265",
        body: "A Twitch agora oferece muitos clipes em H.265 (HEVC). O formato é bonito e leve, mas alguns PCs com Windows e alguns navegadores não conseguem reproduzi-lo. Se a imagem ficar preta ou o arquivo não abrir, tente o VLC, que é gratuito.",
      },
      troubleshooting: [
        {
          problem: "O clipe não é encontrado",
          solution:
            "O streamer ou a Twitch pode tê-lo excluído. Se a página não abre mais na Twitch, ele não pode ser baixado.",
        },
        {
          problem: "Há som, mas não há imagem",
          solution: "Seu player não é compatível com H.265. Abra o arquivo com o VLC.",
        },
        {
          problem: "O link é recusado",
          solution:
            "Confira se é mesmo um clipe. Transmissões ao vivo e completas (VODs) não são compatíveis.",
        },
      ],
      faqs: [
        {
          q: "Dá para baixar uma transmissão inteira da Twitch?",
          a: "Não. O StroyGetter só baixa clipes. Se você quer um momento de uma transmissão, crie um clipe na Twitch e depois baixe esse clipe.",
        },
        {
          q: "Posso usar um clipe no meu próprio vídeo?",
          a: "Peça antes ao streamer: o clipe pertence a ele. Cuidado também com a música de fundo, que pode ter outro titular de direitos.",
        },
        {
          q: "O chat vem junto?",
          a: "Não. Você recebe a imagem e o som da transmissão, sem o chat ao lado, a menos que o streamer o mostre na tela.",
        },
      ],
    },
  },
};
