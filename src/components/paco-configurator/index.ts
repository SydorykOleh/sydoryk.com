import { PacoConfiguratorApp } from './PacoConfiguratorApp';

export function initPacoConfigurator(): () => void {
    const app = new PacoConfiguratorApp();
    app.init().catch((err) => {
        console.error('Failed to initialize Paco Configurator:', err);
    });
    return () => {
        app.dispose();
    };
}
