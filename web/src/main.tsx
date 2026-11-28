// Punto de entrada del frontend
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { App } from './App';

// Fuentes del sistema: la política de contenido no admite fuentes externas
const tema = createTheme({
    typography: { fontFamily: 'system-ui, "Segoe UI", Roboto, Arial, sans-serif' }
});

createRoot(document.getElementById('raiz')!).render(
    <StrictMode>
        <ThemeProvider theme={tema}>
            <CssBaseline />
            <App />
        </ThemeProvider>
    </StrictMode>
);
