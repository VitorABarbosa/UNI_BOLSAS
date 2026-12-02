/**
 * Versão da lista de pedidos guardada em memória pelo painel. Qualquer
 * gravação no estado de um pedido sobe a versão, e a próxima leitura busca
 * tudo de novo — assim a lista guardada nunca mostra um pedido desatualizado
 * depois de uma ação no painel.
 */
let versao = 0;
export const versaoDosPedidos = () => versao;
export const esquecerPedidos = () => {
  versao++;
};
