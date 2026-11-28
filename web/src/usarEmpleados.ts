// Carga la lista de empleados y expone su estado
import { useEffect, useState } from 'react';
import { api } from './api';
import type { Empleado } from '../../src/types/dominio';

export function usarEmpleados() {
    const [empleados, setEmpleados] = useState<Empleado[] | null>(null); // null = cargando
    const [fallo, setFallo] = useState(false);

    useEffect(() => {
        let vigente = true;
        api.obtenerEmpleados()
            .then(lista => {
                if (vigente) setEmpleados(lista);
            })
            .catch(error => {
                console.error('Error al cargar empleados:', error);
                if (vigente) setFallo(true);
            });
        return () => {
            vigente = false;
        };
    }, []);

    return { empleados, fallo };
}
