// Llamadas al servidor. Las URL son relativas: Express sirve las páginas y la API.
const api = (() => {
    async function pedir(url, opciones) {
        const response = await fetch(url, opciones);
        if (!response.ok) {
            const cuerpo = await response.json().catch(() => ({}));
            const error = new Error(`Error ${response.status} en ${url}`);
            error.mensaje = cuerpo.mensaje; // Explicación del servidor, si la envió
            throw error;
        }
        return response.json();
    }

    return {
        obtenerEmpleados: () => pedir('/obtenerEmpleados'),
        obtenerReporte: empleadoId => pedir(`/obtenerReporte/${empleadoId}`),
        guardarAsignaciones: asignaciones => pedir('/guardarTareaYTurno', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(asignaciones)
        })
    };
})();
