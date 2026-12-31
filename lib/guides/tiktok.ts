import type { Guide } from "./types";

export const tiktokGuide: Guide = {
  slug: "how-to-download-tiktok-videos",
  source: "TikTok",
  landingPath: "/tiktok",
  updated: "2026-12-31",
  content: {
    en: {
      title: "How to download a TikTok video without the watermark",
      metaTitle: "How to download TikTok videos without watermark",
      metaDescription:
        "Step-by-step guide to saving a TikTok video as a clean MP4, keeping only the sound as MP3, or downloading the photos of a slideshow. Free, no app, no account.",
      intro:
        "Save a public TikTok as a clean MP4, keep only its sound as an MP3, or grab the pictures of a photo post. It all happens in your browser, on a phone or a computer.",
      needs: [
        "The link of a public TikTok video or photo post",
        "A recent browser: Chrome, Firefox, Safari or Edge, on desktop or mobile",
        "No TikTok account, no app and no extension",
      ],
      steps: [
        {
          title: "Copy the TikTok link",
          body: "In the TikTok app, open the video, tap Share, then Copy link. On a computer, open the video on tiktok.com and copy the address from your browser. Full links (tiktok.com/@user/video/…) and short links from the app (vm.tiktok.com/…) are both accepted.",
        },
        {
          title: "Paste it into StroyGetter",
          body: "Open the TikTok downloader, paste the link in the search field and click Search video. The title and thumbnail appear, so you can check that it is the right post.",
        },
        {
          title: "Choose what to keep",
          body: "No watermark gives you the original video without the TikTok logo. With watermark keeps the version TikTok shares, logo included. Audio only extracts the sound as a 192 kbps MP3. If the link is a photo post, you get the pictures instead: browse them and download the ones you want.",
        },
        {
          title: "Download the file",
          body: "Click Download and keep the tab open until your browser saves the file. On iPhone, the file goes to the Files app: open it there, then use Share and Save Video to move it to your photos.",
        },
      ],
      note: {
        title: "Why there is no quality menu",
        body: "StroyGetter picks the best version it finds for you. It never upscales or re-encodes the picture, so the result can't be sharper than what the creator uploaded.",
      },
      troubleshooting: [
        {
          problem: "The post can't be found",
          solution:
            "Check that it still opens in a private browser window. Deleted, private and friends-only posts can't be downloaded.",
        },
        {
          problem: "A short link doesn't work",
          solution:
            "Open it in your browser first, then copy the full address shown once the video has loaded.",
        },
        {
          problem: "You only wanted one picture of a slideshow",
          solution: "Photos are saved one by one: go to the picture you want, then download it.",
        },
      ],
      faqs: [
        {
          q: "Does removing the watermark lower the quality?",
          a: "No. Nothing is erased or cropped. StroyGetter downloads a version of the video that never had the logo.",
        },
        {
          q: "Can I download a TikTok slideshow?",
          a: "Yes. Photo posts are supported, and each picture is saved as its own file.",
        },
        {
          q: "Will the creator know that I downloaded the video?",
          a: "StroyGetter doesn't use your TikTok account and sends nothing to the creator. If you share the video again, ask for permission and credit them.",
        },
      ],
    },
    "fr-FR": {
      title: "Comment télécharger une vidéo TikTok sans filigrane",
      metaTitle: "Comment télécharger une vidéo TikTok sans filigrane",
      metaDescription:
        "Le guide pas à pas pour enregistrer une vidéo TikTok en MP4 sans logo, garder seulement le son en MP3 ou récupérer les photos d'un diaporama. Gratuit, sans compte.",
      intro:
        "Enregistrez un TikTok public en MP4 sans logo, gardez seulement le son en MP3 ou récupérez les images d'un post photo. Tout se passe dans votre navigateur, sur téléphone comme sur ordinateur.",
      needs: [
        "Le lien d'une vidéo ou d'un post photo TikTok public",
        "Un navigateur récent : Chrome, Firefox, Safari ou Edge, sur ordinateur ou mobile",
        "Aucun compte TikTok, aucune application, aucune extension",
      ],
      steps: [
        {
          title: "Copiez le lien TikTok",
          body: "Dans l'application TikTok, ouvrez la vidéo, touchez Partager puis Copier le lien. Sur ordinateur, ouvrez la vidéo sur tiktok.com et copiez l'adresse affichée par le navigateur. Les liens complets (tiktok.com/@user/video/…) et les liens courts de l'application (vm.tiktok.com/…) sont acceptés.",
        },
        {
          title: "Collez-le dans StroyGetter",
          body: "Ouvrez le téléchargeur TikTok, collez le lien dans le champ de recherche et cliquez sur Rechercher. Le titre et la miniature s'affichent : vous pouvez vérifier que c'est le bon post.",
        },
        {
          title: "Choisissez ce que vous gardez",
          body: "Sans filigrane donne la vidéo d'origine, sans le logo TikTok. Avec filigrane garde la version que TikTok partage, logo compris. Audio seul extrait le son en MP3 à 192 kbps. Si le lien mène à un post photo, vous obtenez les images : parcourez-les et téléchargez celles qui vous intéressent.",
        },
        {
          title: "Téléchargez le fichier",
          body: "Cliquez sur Télécharger et gardez l'onglet ouvert jusqu'à l'enregistrement du fichier. Sur iPhone, il arrive dans l'application Fichiers : ouvrez-le, puis utilisez Partager et Enregistrer la vidéo pour le placer dans vos photos.",
        },
      ],
      note: {
        title: "Pourquoi il n'y a pas de choix de qualité",
        body: "StroyGetter prend pour vous la meilleure version trouvée. L'image n'est jamais agrandie ni réencodée : le résultat ne peut pas être plus net que ce que le créateur a publié.",
      },
      troubleshooting: [
        {
          problem: "Le post est introuvable",
          solution:
            "Vérifiez qu'il s'ouvre encore dans une fenêtre de navigation privée. Les posts supprimés, privés ou réservés aux amis ne peuvent pas être téléchargés.",
        },
        {
          problem: "Un lien court ne fonctionne pas",
          solution:
            "Ouvrez-le d'abord dans votre navigateur, puis copiez l'adresse complète affichée une fois la vidéo chargée.",
        },
        {
          problem: "Vous ne vouliez qu'une image d'un diaporama",
          solution:
            "Les photos s'enregistrent une par une : affichez celle que vous voulez, puis téléchargez-la.",
        },
      ],
      faqs: [
        {
          q: "La version sans filigrane est-elle de moins bonne qualité ?",
          a: "Non. Rien n'est effacé ni recadré. StroyGetter télécharge une version de la vidéo qui n'a jamais eu le logo.",
        },
        {
          q: "Peut-on télécharger un diaporama TikTok ?",
          a: "Oui. Les posts photo sont pris en charge et chaque image est enregistrée dans son propre fichier.",
        },
        {
          q: "Le créateur saura-t-il que j'ai téléchargé sa vidéo ?",
          a: "StroyGetter n'utilise pas votre compte TikTok et n'envoie rien au créateur. Si vous repartagez la vidéo, demandez-lui l'autorisation et citez-le.",
        },
      ],
    },
    "es-419": {
      title: "Cómo descargar un video de TikTok sin marca de agua",
      metaTitle: "Cómo descargar videos de TikTok sin marca de agua",
      metaDescription:
        "Guía paso a paso para guardar un video de TikTok en MP4 sin logo, conservar solo el sonido en MP3 o descargar las fotos de un carrusel. Gratis y sin cuenta.",
      intro:
        "Guarda un TikTok público en MP4 sin logo, conserva solo el sonido en MP3 o descarga las imágenes de una publicación de fotos. Todo ocurre en tu navegador, en el celular o en la computadora.",
      needs: [
        "El enlace de un video o de una publicación de fotos pública de TikTok",
        "Un navegador reciente: Chrome, Firefox, Safari o Edge, en computadora o celular",
        "Sin cuenta de TikTok, sin app y sin extensiones",
      ],
      steps: [
        {
          title: "Copia el enlace de TikTok",
          body: "En la app de TikTok, abre el video, toca Compartir y luego Copiar enlace. En la computadora, abre el video en tiktok.com y copia la dirección del navegador. Se aceptan los enlaces completos (tiktok.com/@user/video/…) y los enlaces cortos de la app (vm.tiktok.com/…).",
        },
        {
          title: "Pégalo en StroyGetter",
          body: "Abre el descargador de TikTok, pega el enlace en el campo de búsqueda y haz clic en Buscar video. Aparecen el título y la miniatura para que confirmes que es la publicación correcta.",
        },
        {
          title: "Elige qué conservar",
          body: "Sin marca de agua te da el video original sin el logo de TikTok. Con marca de agua conserva la versión que TikTok comparte, con el logo. Solo audio extrae el sonido en MP3 a 192 kbps. Si el enlace es de una publicación de fotos, obtienes las imágenes: recórrelas y descarga las que quieras.",
        },
        {
          title: "Descarga el archivo",
          body: "Haz clic en Descargar y no cierres la pestaña hasta que el navegador guarde el archivo. En iPhone, llega a la app Archivos: ábrelo ahí y usa Compartir y Guardar video para pasarlo a tus fotos.",
        },
      ],
      note: {
        title: "Por qué no hay menú de calidad",
        body: "StroyGetter elige por ti la mejor versión que encuentra. Nunca amplía ni recodifica la imagen, así que el resultado no puede ser más nítido que lo que subió el creador.",
      },
      troubleshooting: [
        {
          problem: "No se encuentra la publicación",
          solution:
            "Comprueba que todavía se abre en una ventana privada del navegador. Las publicaciones eliminadas, privadas o solo para amigos no se pueden descargar.",
        },
        {
          problem: "Un enlace corto no funciona",
          solution:
            "Ábrelo primero en tu navegador y copia la dirección completa que aparece cuando carga el video.",
        },
        {
          problem: "Solo querías una imagen del carrusel",
          solution: "Las fotos se guardan una por una: ve a la que quieres y descárgala.",
        },
      ],
      faqs: [
        {
          q: "¿La versión sin marca de agua tiene menos calidad?",
          a: "No. No se borra ni se recorta nada. StroyGetter descarga una versión del video que nunca tuvo el logo.",
        },
        {
          q: "¿Puedo descargar un carrusel de fotos de TikTok?",
          a: "Sí. Las publicaciones de fotos son compatibles y cada imagen se guarda en su propio archivo.",
        },
        {
          q: "¿El creador sabrá que descargué su video?",
          a: "StroyGetter no usa tu cuenta de TikTok y no le envía nada al creador. Si vuelves a compartir el video, pide permiso y dale crédito.",
        },
      ],
    },
    "pt-BR": {
      title: "Como baixar um vídeo do TikTok sem marca d'água",
      metaTitle: "Como baixar vídeos do TikTok sem marca d'água",
      metaDescription:
        "Guia passo a passo para salvar um vídeo do TikTok em MP4 sem logo, ficar só com o som em MP3 ou baixar as fotos de um carrossel. Grátis, sem app e sem conta.",
      intro:
        "Salve um TikTok público em MP4 sem logo, fique só com o som em MP3 ou baixe as imagens de um post de fotos. Tudo acontece no navegador, no celular ou no computador.",
      needs: [
        "O link de um vídeo ou post de fotos público do TikTok",
        "Um navegador recente: Chrome, Firefox, Safari ou Edge, no computador ou no celular",
        "Nenhuma conta do TikTok, nenhum app e nenhuma extensão",
      ],
      steps: [
        {
          title: "Copie o link do TikTok",
          body: "No app do TikTok, abra o vídeo, toque em Compartilhar e depois em Copiar link. No computador, abra o vídeo em tiktok.com e copie o endereço do navegador. Links completos (tiktok.com/@user/video/…) e links curtos do app (vm.tiktok.com/…) são aceitos.",
        },
        {
          title: "Cole no StroyGetter",
          body: "Abra o baixador do TikTok, cole o link no campo de busca e clique em Buscar vídeo. O título e a miniatura aparecem para você conferir se é o post certo.",
        },
        {
          title: "Escolha o que guardar",
          body: "Sem marca d'água entrega o vídeo original sem o logo do TikTok. Com marca d'água mantém a versão que o TikTok compartilha, com o logo. Só áudio extrai o som em MP3 a 192 kbps. Se o link for de um post de fotos, você recebe as imagens: navegue por elas e baixe as que quiser.",
        },
        {
          title: "Baixe o arquivo",
          body: "Clique em Baixar e mantenha a aba aberta até o navegador salvar o arquivo. No iPhone, ele vai para o app Arquivos: abra-o e use Compartilhar e Salvar Vídeo para levá-lo às suas fotos.",
        },
      ],
      note: {
        title: "Por que não há menu de qualidade",
        body: "O StroyGetter escolhe por você a melhor versão que encontra. A imagem nunca é ampliada nem recodificada, então o resultado não pode ser mais nítido do que o criador publicou.",
      },
      troubleshooting: [
        {
          problem: "O post não é encontrado",
          solution:
            "Verifique se ele ainda abre em uma janela anônima. Posts excluídos, privados ou só para amigos não podem ser baixados.",
        },
        {
          problem: "Um link curto não funciona",
          solution:
            "Abra-o primeiro no navegador e copie o endereço completo que aparece quando o vídeo carrega.",
        },
        {
          problem: "Você queria só uma imagem do carrossel",
          solution: "As fotos são salvas uma a uma: vá até a que você quer e baixe.",
        },
      ],
      faqs: [
        {
          q: "A versão sem marca d'água tem qualidade menor?",
          a: "Não. Nada é apagado nem cortado. O StroyGetter baixa uma versão do vídeo que nunca teve o logo.",
        },
        {
          q: "Dá para baixar um carrossel de fotos do TikTok?",
          a: "Sim. Posts de fotos são compatíveis, e cada imagem é salva em seu próprio arquivo.",
        },
        {
          q: "O criador vai saber que baixei o vídeo?",
          a: "O StroyGetter não usa sua conta do TikTok e não envia nada ao criador. Se for compartilhar o vídeo de novo, peça permissão e dê o crédito.",
        },
      ],
    },
  },
};
