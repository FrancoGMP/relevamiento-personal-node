// Pantalla "Resumen": gráficos de horas, tareas y asistencia de un periodo
import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';
import { TablaBarras } from '../componentes/TablaBarras';
import { fecha } from '../formato';
import { PERIODOS, rangoDe, type Periodo, type Rango } from '../periodos';
import { usarAlVolver } from '../usarAlVolver';
import type { OpcionEmpleado, ResumenEmpleado } from '../../../src/types/dominio';

const duracion = (minutos: number) => `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, '0')}`;

export function Resumen() {
    const [periodo, setPeriodo] = useState<Periodo>('semana');
    const [propio, setPropio] = useState<Rango>(() => rangoDe('semana'));
    const [empleado, setEmpleado] = useState(0); // 0 = todos
    const [empleados, setEmpleados] = useState<OpcionEmpleado[]>([]);
    // La consulta va junto a sus filas para no mostrar cifras de un filtro anterior
    const [datos, setDatos] = useState<{ consulta: string; filas: ResumenEmpleado[] } | null>(null);
    const [fallo, setFallo] = useState('');
    const ultima = useRef(0); // Descarta las respuestas que llegan tarde

    const { desde, hasta } = periodo === 'personalizado' ? propio : rangoDe(periodo);
    const completo = Boolean(desde && hasta) && desde <= hasta;
    const consulta = `${desde} ${hasta} ${empleado}`;

    const cargar = useCallback(async () => {
        const pedido = ++ultima.current;
        setFallo('');
        if (!completo) return;
        try {
            const filas = await api.obtenerEstadisticas(desde, hasta, empleado || undefined);
            if (pedido === ultima.current) setDatos({ consulta: `${desde} ${hasta} ${empleado}`, filas });
        } catch (error) {
            console.error('Error al obtener el resumen:', error);
            const explicacion = error instanceof ErrorDeApi ? error.mensaje : undefined;
            if (pedido === ultima.current) setFallo(explicacion || 'No se pudo cargar el resumen.');
        }
    }, [desde, hasta, empleado, completo]);

    useEffect(() => {
        void cargar();
    }, [cargar]);
    usarAlVolver(cargar);

    useEffect(() => {
        api.obtenerOpcionesDeEmpleado()
            .then(setEmpleados)
            .catch(error => {
                console.error('Error al cargar empleados:', error);
                setFallo('No se pudo cargar la lista de empleados. Recarga la página.');
            });
    }, []);

    const filas = datos?.consulta === consulta ? datos.filas : null;
    const porCorregir = filas?.reduce((total, fila) => total + fila.jornadas_por_corregir, 0) ?? 0;

    return (
        <>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
                <TextField select label="Periodo" value={periodo} sx={{ minWidth: 200 }}
                    onChange={evento => setPeriodo(evento.target.value as Periodo)}>
                    {Object.entries(PERIODOS).map(([valor, nombre]) => (
                        <MenuItem key={valor} value={valor}>{nombre}</MenuItem>
                    ))}
                </TextField>
                {periodo === 'personalizado' && (['desde', 'hasta'] as const).map(campo => (
                    <TextField key={campo} type="date" label={campo === 'desde' ? 'Desde' : 'Hasta'}
                        value={propio[campo]}
                        onChange={evento => setPropio({ ...propio, [campo]: evento.target.value })}
                        slotProps={{ inputLabel: { shrink: true } }} />
                ))}
                <TextField select label="Empleado" value={empleado} sx={{ minWidth: 220 }}
                    onChange={evento => setEmpleado(Number(evento.target.value))}>
                    <MenuItem value={0}>Todos</MenuItem>
                    {empleados.map(({ id, nombre, apellido, activo }) => (
                        <MenuItem key={id} value={id}>{nombre} {apellido}{!activo && ' (de baja)'}</MenuItem>
                    ))}
                </TextField>
            </Stack>

            {!completo
                ? <Alert severity="info">Elige las dos fechas; la inicial no puede ser posterior a la final.</Alert>
                : <Typography aria-live="polite" sx={{ mb: 2 }}>
                    {filas ? `Del ${fecha(desde)} al ${fecha(hasta)}` : ''}
                </Typography>}
            {fallo && (
                <Alert severity="error" sx={{ mb: 2 }}
                    action={<Button color="inherit" onClick={cargar}>Reintentar</Button>}>
                    {fallo}
                </Alert>
            )}
            {completo && !fallo && !filas && <CircularProgress aria-label="Cargando resumen" />}
            {filas?.length === 0 && <Alert severity="info">Todavía no hay empleados registrados.</Alert>}

            {completo && filas && filas.length > 0 && (
                <>
                    {porCorregir > 0 && (
                        <Alert severity="warning" sx={{ mb: 2 }}>
                            Jornadas sin salida que no suman horas: {porCorregir}. Se corrigen en Empleados, en
                            "Asistencia".
                        </Alert>
                    )}
                    <TablaBarras
                        titulo="Horas por empleado"
                        series={[
                            { nombre: 'Registradas', valor: fila => fila.minutos_registrados },
                            { nombre: 'Asignadas', valor: fila => fila.minutos_asignados }
                        ]}
                        formato={duracion}
                        filas={[...filas].sort((a, b) => b.minutos_registrados - a.minutos_registrados
                            || b.minutos_asignados - a.minutos_asignados)}
                        vacio="No hay horas en este periodo."
                    />
                    <TablaBarras
                        titulo="Tareas"
                        series={[
                            { nombre: 'Hechas', valor: fila => fila.tareas_hechas },
                            { nombre: 'Vencidas', valor: fila => fila.tareas_vencidas },
                            { nombre: 'En plazo', valor: fila => fila.tareas_en_plazo },
                            { nombre: 'Pendientes sin turno', valor: fila => fila.tareas_sin_turno }
                        ]}
                        apiladas
                        filas={filas}
                        vacio="No hay tareas en este periodo."
                    />
                    <TablaBarras
                        titulo="Asistencia en días con turno"
                        series={[
                            { nombre: 'Con registro', valor: fila => fila.dias_con_registro },
                            { nombre: 'Sin registro', valor: fila => fila.dias_sin_registro }
                        ]}
                        apiladas
                        filas={filas}
                        vacio="No hay turnos terminados en este periodo."
                    />
                    <Typography variant="body2">
                        "Sin registro" no significa ausencia: no se tienen en cuenta vacaciones, festivos ni licencias.
                    </Typography>
                </>
            )}
        </>
    );
}
