// Llamadas al servidor. Las URL son relativas: Express sirve las páginas y la API.
const api = (() => {
    async function pedir(url, opciones) {
        const response = await fetch(url, opciones);
        if (!response.ok) {
            throw new Error(`Error ${response.status} en ${url}`);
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
