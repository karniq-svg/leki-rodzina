export function InstallGuide() {
  return (
    <section className="install">
      <h2>Dodaj aplikację do ekranu początkowego</h2>
      <p>Na iPhonie przypomnienia działają tylko w aplikacji dodanej do ekranu początkowego. Zrób to przed zalogowaniem:</p>
      <ol className="steps">
        <li>Stuknij <strong>Udostępnij</strong> <span aria-hidden="true">⬆</span> na dole Safari.</li>
        <li>Wybierz <strong>„Do ekranu początkowego”</strong>, potem <strong>Dodaj</strong>.</li>
        <li>Zamknij Safari i otwórz aplikację <strong>Leki</strong> z ikony na ekranie.</li>
      </ol>
      <p className="muted">Potrzebny jest iOS 16.4 lub nowszy.</p>
    </section>
  )
}
