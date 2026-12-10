import { Component, type ComponentChildren } from 'preact';

/**
 * Když se při vykreslení něco pokazí, místo bílé obrazovky ukáže nouzovou zprávu.
 * Data jsou uložená v prohlížeči, obnovení stránky je bezpečné.
 */
export class ZachytChyby extends Component<{ children: ComponentChildren; zaloha?: () => Promise<void>; znovuZa?: number }, { chyba: string | null }> {
  state = { chyba: null as string | null };
  private casovac: ReturnType<typeof setTimeout> | null = null;

  static getDerivedStateFromError(e: unknown) {
    return { chyba: e instanceof Error ? e.message : String(e) };
  }

  componentDidCatch(e: unknown) {
    console.error(e);
    // Obrazovka: zkusí se vykreslit znovu sama, data se mezitím mohla opravit.
    if (this.props.znovuZa) {
      if (this.casovac) clearTimeout(this.casovac);
      this.casovac = setTimeout(() => this.setState({ chyba: null }), this.props.znovuZa);
    }
  }

  render() {
    if (!this.state.chyba) return this.props.children;
    if (this.props.znovuZa) {
      return <div style="display:flex;align-items:center;justify-content:center;height:100vh;font-size:4vw;font-weight:800;color:#243054;background:#f8f9f9">ČEKÁME NA DALŠÍ KOLO</div>;
    }
    return (
      <div style="max-width:720px;margin:40px auto;padding:24px;font-family:system-ui,sans-serif;background:#fff;border:3px solid #e40813;border-radius:12px">
        <h2 style="margin-top:0">Aplikace narazila na chybu</h2>
        <p>Výsledky jsou uložené v prohlížeči a nic se neztratilo. Obnovte stránku. Když se chyba opakuje, stáhněte zálohu a pokračujte podle papírové zálohy nebo nouzového postupu.</p>
        <p style="color:#666;font-size:13px">Technický popis: {this.state.chyba}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button style="padding:12px 18px;font-size:16px;font-weight:700;background:#243054;color:#fff;border:0;border-radius:8px;cursor:pointer" onClick={() => location.reload()}>
            Obnovit stránku
          </button>
          {this.props.zaloha && (
            <button style="padding:12px 18px;font-size:16px;font-weight:700;background:#dcef24;color:#243054;border:0;border-radius:8px;cursor:pointer" onClick={() => void this.props.zaloha!()}>
              Stáhnout zálohu
            </button>
          )}
          <button style="padding:12px 18px;font-size:16px;background:#f8f9f9;border:1px solid #ccc;border-radius:8px;cursor:pointer" onClick={() => this.setState({ chyba: null })}>
            Zkusit znovu bez obnovení
          </button>
        </div>
      </div>
    );
  }
}
