// Vista del empleado: asistencia, turnos y actividades propias
import { useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';
import { usarAlVolver } from '../usarAlVolver';
import { describirTurno, estadoDeTarea, momento } from '../formato';
import type { Asistencia, FilaReporte } from '../../../src/types/dominio';

export function MiCuenta() {
    const [actividades, setActividades] = useState<FilaReporte[] | null>(null); // null = cargando
    const [asistencias, setAsistencias] = useState<Asistencia[]>([]);
    const [fallo, setFallo] = useState('');
    const [aviso, setAviso] = useState('');
    const [avisoVisible, setAvisoVisible] = useState(false);
    const [ocupado, setOcupado] = useState(false);

    const cargar = useCallback(async () => {
        try {
            const [tareas, jornadas] = await Promise.all([api.misActividades(), api.misAsistencias()]);
            setActividades(tareas);
            setAsistencias(jornadas);
        } catch (error) {
            console.error('Error al cargar tus datos:', error);
            setFallo('No se pudieron cargar tus datos. Recarga la página.');
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);
    usarAlVolver(cargar);

    async function hacer(accion: () => Promise<{ mensaje: string }>) {
        setFallo('');
        setOcupado(true);
        try {
            const { mensaje } = await accion();
            setAviso(mensaje);
            setAvisoVisible(true);
        } catch (error) {
            console.error(error);
            const explicacion = error instanceof ErrorDeApi ? error.mensaje : undefined;
            setFallo(explicacion || 'No se pudo completar la acción.');
            window.scrollTo({ top: 0 });
        }
        await cargar().catch(() => {});
        setOcupado(false);
    }

    if (!actividades) {
        return fallo
            ? <Alert severity="error">{fallo}</Alert>
            : <CircularProgress aria-label="Cargando tus datos" />;
    }

    const abierta = asistencias.find(asistencia => asistencia.abierta);
    // Primero lo pendiente
    const tareas = [...actividades].sort((a, b) => Number(Boolean(a.completada_en)) - Number(Boolean(b.completada_en)));

    return (
        <Stack spacing={3}>
            <Snackbar
                open={avisoVisible}
                autoHideDuration={4000}
                onClose={() => setAvisoVisible(false)}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Alert severity="success" variant="filled">{aviso}</Alert>
            </Snackbar>
            {fallo && <Alert severity="error">{fallo}</Alert>}

            <Card>
                <CardContent>
                    <Typography variant="h6" component="h2">Mi asistencia</Typography>
                    <Typography>
                        {abierta ? `Entrada registrada: ${momento(abierta.entrada)}` : 'No hay una entrada abierta.'}
                    </Typography>
                </CardContent>
                <CardActions>
                    <Button
                        variant="contained"
                        disabled={ocupado}
                        onClick={() => hacer(() => api.registrarAsistencia(abierta ? 'salida' : 'entrada'))}
                    >
                        {abierta ? 'Registrar salida' : 'Registrar entrada'}
                    </Button>
                </CardActions>
            </Card>

            <section>
                <Typography variant="h6" component="h2">Mis actividades</Typography>
                <Button disabled={ocupado} onClick={() => void cargar()}>Actualizar</Button>
                {tareas.length === 0 && <Alert severity="info">No tienes actividades asignadas.</Alert>}
                <List>
                    {tareas.map(tarea => (
                        <ListItem key={tarea.id} disableGutters divider sx={{ flexWrap: 'wrap', gap: 1 }}>
                            <ListItemText
                                sx={{ flex: '1 1 16rem' }}
                                slotProps={{ primary: { sx: { whiteSpace: 'pre-line', overflowWrap: 'anywhere' } } }}
                                primary={tarea.descripcion}
                                secondary={`${describirTurno(tarea)}. ${estadoDeTarea(tarea)}`}
                            />
                            {!tarea.completada_en && (
                                <Button variant="outlined" disabled={ocupado}
                                    aria-label={`Marcar como hecha: ${tarea.descripcion.slice(0, 60)}`}
                                    onClick={() => hacer(() => api.marcarTarea(tarea.id, true))}>
                                    Marcar como hecha
                                </Button>
                            )}
                            {tarea.puede_deshacer && (
                                <Button disabled={ocupado} aria-label={`Deshacer: ${tarea.descripcion.slice(0, 60)}`} onClick={() => hacer(() => api.marcarTarea(tarea.id, false))}>
                                    Deshacer
                                </Button>
                            )}
                        </ListItem>
                    ))}
                </List>
            </section>

            {asistencias.length > 0 && (
                <section>
                    <Typography variant="h6" component="h2">Mis últimos registros</Typography>
                    <List dense>
                        {asistencias.map(asistencia => (
                            <ListItem key={asistencia.id} disableGutters divider>
                                <ListItemText
                                    primary={`Entrada: ${momento(asistencia.entrada)}`}
                                    secondary={asistencia.salida ? `Salida: ${momento(asistencia.salida)}`
                                        : asistencia.abierta ? 'En curso'
                                        : 'Sin salida: pide al administrador que la corrija'}
                                />
                            </ListItem>
                        ))}
                    </List>
                </section>
            )}
        </Stack>
    );
}
