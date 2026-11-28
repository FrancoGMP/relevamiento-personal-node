// Vuelve a pedir los datos cuando se regresa a la ventana: otra persona pudo cambiarlos
import { useEffect } from 'react';

// No se consulta cada cierto tiempo a propósito: la sesión no caducaría nunca por inactividad
export function usarAlVolver(recargar: () => void) {
    useEffect(() => {
        const alVolver = () => {
            if (document.visibilityState === 'visible') recargar();
        };
        window.addEventListener('focus', alVolver);
        document.addEventListener('visibilitychange', alVolver);
        return () => {
            window.removeEventListener('focus', alVolver);
            document.removeEventListener('visibilitychange', alVolver);
        };
    }, [recargar]);
}
