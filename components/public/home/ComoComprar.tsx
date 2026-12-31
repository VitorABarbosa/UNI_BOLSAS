import Link from 'next/link';
import { Reveal } from '@/components/public/primitives/Reveal';
import { WaLink } from '@/components/public/primitives/WaLink';
import { PARA_LOJISTA, PEDIDO_MINIMO_FRASE } from '@/lib/content/atacado';
import { waGeneral, waWholesale } from '@/lib/whatsapp';
import { LOJA_FISICA } from '@/lib/content/store';
import { COMPRA_NO_SITE } from '@/lib/contas/ligado';
import { ComoComprarPassos, type Passo } from '@/components/public/home/ComoComprarPassos';
import { WhatsAppIcon } from '@/components/public/icons';

const PASSOS_ALL = () => (COMPRA_NO_SITE ? PASSOS_SITE : PASSOS_WHATS);

/**
 * Como se compra na Uni Bolsas: varejo e atacado, pelo mesmo caminho e com o
 * mesmo preço — a partir de 1 peça. A seção explica o caminho em três passos
 * (numerada porque É uma sequência), com as condições logo abaixo e um recado
 * pra quem é lojista.
 */
const PASSOS_SITE = [
  {
    titulo: 'Escolha as peças',
    texto: `Compre ${PEDIDO_MINIMO_FRASE}, misturando modelos e cores. O preço do site já é o de atacado.`,
    icone: 'sacola',
  },
  {
    titulo: 'Finalize aqui no site',
    texto: `Só nome, WhatsApp e e-mail para começar, sem criar senha. O frete aparece pelo CEP${LOJA_FISICA ? ', e a retirada na loja é grátis' : ', com as opções para você escolher'}.`,
    icone: 'checkout',
  },
  {
    titulo: 'Pague e acompanhe',
    texto:
      'Pix, cartão ou boleto. Postamos em até 24h úteis, e você acompanha tudo na sua conta.',
    icone: 'caminhao',
  },
] satisfies Passo[];

const CONDICOES_SITE = [
  ['Quantidade', 'A partir de 1 peça'],
  ['Compra', 'Pelo site, com CPF ou CNPJ'],
  ['Pagamento', 'Pix, cartão ou boleto'],
  ['Entrega', LOJA_FISICA ? 'Envio ou retirada na loja' : 'Envio para todo o Brasil'],
] as const;

/** Quando a compra pelo site está desligada (interruptor de emergência). */
const PASSOS_WHATS = [
  {
    titulo: 'Escolha as peças',
    texto: `Monte o pedido no catálogo, ${PEDIDO_MINIMO_FRASE}.`,
    icone: 'sacola',
  },
  {
    titulo: 'Mande pelo WhatsApp',
    texto:
      'Cada peça tem um botão que já abre a conversa com o nome, a cor e o preço. A gente confirma a disponibilidade e calcula o frete pelo CEP.',
    icone: 'whats',
  },
  {
    titulo: 'Pague e receba',
    texto: 'Pix, cartão ou boleto. O pedido segue pelos Correios, com rastreio.',
    icone: 'caminhao',
  },
] satisfies Passo[];

const CONDICOES_WHATS = [
  ['Quantidade', 'A partir de 1 peça'],
  ['Tabela de preço', 'Enviada pelo WhatsApp'],
  ['Pagamento', 'Pix, cartão ou boleto'],
  ['Entrega', LOJA_FISICA ? 'Todo o Brasil ou retirada na loja' : 'Todo o Brasil'],
] as const;

export function ComoComprar() {
  const PASSOS = PASSOS_ALL();
  const CONDICOES = COMPRA_NO_SITE ? CONDICOES_SITE : CONDICOES_WHATS;
  return (
    <section className="uni-como uni-section" id="atacado">
      <div className="uni-container">
        <Reveal className="uni-como-topo">
          <div>
            <p className="uni-como-ey">Como comprar</p>
            <h2 className="uni-como-h">
              Varejo e atacado, <em>preço de atacado {PEDIDO_MINIMO_FRASE}.</em>
            </h2>
            <p className="uni-como-lojista">{PARA_LOJISTA}: leve quantas quiser, misturando modelos.</p>
          </div>
          <div className="uni-como-ctas">
            {COMPRA_NO_SITE ? (
              <>
                <Link href="/#catalogo" className="uni-como-btn is-cheio">
                  Ver o catálogo <span aria-hidden="true">→</span>
                </Link>
                <Link href="/#faq" className="uni-como-btn">
                  Dúvidas
                </Link>
              </>
            ) : (
              <WaLink href={waWholesale} className="uni-como-btn is-cheio">
                <WhatsAppIcon size={16} /> Receber tabela de atacado
              </WaLink>
            )}
          </div>
        </Reveal>

        <ComoComprarPassos passos={PASSOS} />

        <p className="uni-como-resumo">
          {CONDICOES.map(([termo, valor], i) => (
            <span key={termo}>
              {i > 0 && <b aria-hidden="true">·</b>}
              <span className="uni-como-resumo-t">{termo}:</span> {valor}
            </span>
          ))}
          <Link href="/catalogo" className="uni-como-pdf">
            Catálogo em PDF ↗
          </Link>
        </p>
      </div>
    </section>
  );
}
