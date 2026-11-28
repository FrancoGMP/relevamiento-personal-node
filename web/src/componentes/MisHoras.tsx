// "Mis horas": las registradas y asignadas del propio empleado, esta semana y este mes
import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import { api } from '../api';
import { duracion, fecha } from '../formato';
import { rangoDe, type Rango } from '../periodos';
import { Muestra, Tramo } from './TablaBarras';
import type { ResumenEmpleado } from '../../../src/types/dominio';

interface Periodo extends Rango {
    titulo: string;
    horas: ResumenEmpleado;
}

async function consultar(titulo: string, periodo: 'semana' | 'mes'): Promise<Periodo> {
    const rango = rangoDe(periodo);
    return { titulo, ...rango, horas: await api.misEstadisticas(rango.desde, rango.hasta) };
}

function Horas({ titulo, desde, hasta, horas }: Periodo) {
    const cifras = [
        { nombre: 'Registradas', minutos: horas.minutos_registrados },
        { nombre: 'Asignadas', minutos: horas.minutos_asignados }
    ];
    const maximo = Math.max(...cifras.map(cifra => cifra.minutos));

    return (
        <>
            <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>{titulo}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Del {fecha(desde)} al {fecha(hasta)}
            </Typography>
            {cifras.map(({ nombre, minutos }, serie) => (
                <Box key={nombre} sx={{ mb: 1 }}>
                    <Typography variant="body2">
                        <Muestra serie={serie} />
                        {nombre}: {duracion(minutos)}
                    </Typography>
                    <Box aria-hidden sx={{ height: 12 }}>
                        {minutos > 0 && <Tramo serie={serie} ancho={minutos / maximo * 100} />}
                    </Box>
                </Box>
            ))}
        </>
    );
}

// version: cambia cada vez que la pantalla vuelve a cargar sus datos
export function MisHoras({ version }: { version: unknown }) {
    const [periodos, setPeriodos] = useState<Periodo[] | null>(null); // null = cargando
    const [fallo, setFallo] = useState(false);

    useEffect(() => {
        let vigente = true;
        Promise.all([consultar('Esta semana', 'semana'), consultar('Este mes', 'mes')])
            .then(datos => {
                if (!vigente) return;
                setPeriodos(datos);
                setFallo(false);
            })
            .catch(error => {
                console.error('Error al cargar tus horas:', error);
                if (vigente) setFallo(true);
            });
        return () => {
            vigente = false;
        };
    }, [version]);

    // Se cuentan por separado: una jornada de la semana puede caer en el mes anterior
    const porCorregir = Math.max(0, ...(periodos ?? []).map(periodo => periodo.horas.jornadas_por_corregir));

    return (
        <section>
            <Typography variant="h6" component="h2" gutterBottom>Mis horas</Typography>
            {fallo && <Alert severity="error">No se pudieron cargar tus horas. Recarga la página.</Alert>}
            {!fallo && !periodos && <CircularProgress aria-label="Cargando tus horas" />}
            {!fallo && periodos && (
                <>
                    {porCorregir > 0 && (
                        <Alert severity="warning" sx={{ mb: 2 }}>
                            Tienes jornadas sin salida que no suman horas. Pide al administrador que las corrija.
                        </Alert>
                    )}
                    <Grid container spacing={3}>
                        {periodos.map(periodo => (
                            <Grid key={periodo.titulo} size={{ xs: 12, sm: 6 }}>
                                <Horas {...periodo} />
                            </Grid>
                        ))}
                    </Grid>
                    <Typography variant="body2" color="text.secondary">
                        Las registradas suman las jornadas con salida. Las asignadas incluyen turnos que aún no
                        llegaron.
                    </Typography>
                </>
            )}
        </section>
    );
}
