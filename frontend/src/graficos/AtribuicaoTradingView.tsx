import estilos from './AtribuicaoTradingView.module.css'

// A licença do lightweight-charts pede o aviso de atribuição e um link para a
// TradingView numa página do app. O logo que a biblioteca desenha no gráfico
// fica desligado (ver tema.ts), porque ele injeta um <style> que a CSP bloqueia;
// este rodapé cumpre o pedido sem isso. O link não manda o endereço da página
// (rel="noreferrer").
export function AtribuicaoTradingView() {
  return (
    <p className={estilos.atribuicao}>
      Gráficos feitos com{' '}
      <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
        TradingView Lightweight Charts™
      </a>
      , copyright TradingView, Inc.
    </p>
  )
}
