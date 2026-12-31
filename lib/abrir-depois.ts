/**
 * Abre a aba já no toque e só depois busca o endereço. O celular bloqueia
 * janela aberta depois de uma espera, e o botão parecia não fazer nada.
 */
export function abrirDepois(busca: () => Promise<string | null>): Promise<void> {
  const aba = window.open('', '_blank');
  if (aba) aba.opener = null;
  return busca().then(
    (url) => {
      if (!url) aba?.close();
      else if (aba) aba.location.href = url;
      else window.location.href = url;
    },
    (e) => {
      aba?.close();
      throw e;
    },
  );
}
