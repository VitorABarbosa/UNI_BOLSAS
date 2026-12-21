/**
 * Enquanto a página da peça é montada no servidor (ela é renderizada a cada
 * visita e leva ~1s), a cliente já vê o desenho da página: foto, nome e
 * preço "se formando". Sem isto, quem tocava numa bolsa ficava olhando a tela
 * anterior parada, sem sinal de que algo estava acontecendo — e tocava de
 * novo, ou desistia achando que o site travou.
 */
export default function CarregandoPeca() {
  return (
    <section className="uni-pdp uni-section uni-pdp-esqueleto" aria-busy="true" aria-label="Carregando a peça">
      <div className="uni-container">
        <div className="uni-pdp-crumb">
          <span className="uni-esq uni-esq-linha" style={{ width: 120 }} />
        </div>
        <div className="uni-pdp-grid">
          <div className="uni-pdp-gallery">
            <div className="uni-pdp-gallery-thumbs" aria-hidden="true" />
            <div className="uni-pdp-stage-wrap">
              <div className="uni-pdp-stage uni-esq" />
            </div>
          </div>
          <div className="uni-qv-info">
            <span className="uni-esq uni-esq-linha" style={{ width: 70, height: 10 }} />
            <span className="uni-esq uni-esq-linha" style={{ width: '92%', height: 28, marginTop: 14 }} />
            <span className="uni-esq uni-esq-linha" style={{ width: '64%', height: 28, marginTop: 8 }} />
            <span className="uni-esq uni-esq-linha" style={{ width: 110, height: 22, marginTop: 20 }} />
            <span className="uni-esq uni-esq-linha" style={{ width: 170, height: 14, marginTop: 10 }} />
            <span className="uni-esq uni-esq-linha" style={{ width: '100%', height: 52, marginTop: 28 }} />
          </div>
        </div>
      </div>
    </section>
  );
}
