// Vista del empleado: asistencia, horas, turnos y actividades propias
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
import { MisHoras } from '../componentes/MisHoras';
import { usarAlVolver } from '../usarAlVolver';
import { describirTurno, estadoDeTarea, momento } from '../formato';
import type { Asistencia, FilaReporte } from '../../../src/types/dominio';

// Fecha y hora del turno como texto ordenable. Las actividades sin turno van al final
const claveDeTurno = (tarea: FilaReporte) =>
    tarea.fecha_turno ? `${tarea.fecha_turno} ${tarea.horario_inicio}` : '9999';

function Apartado({ titulo, vacio, tareas, ocupado, marcar }: {
    titulo: string;
    vacio: string;
    tareas: FilaReporte[];
    ocupado: boolean;
    marcar: (id: number, hecha: boolean) => void;
}) {
    return (
        <>
            <Typography variant="subtitle1" component="h3" sx={{ mt: 2, fontWeight: 600 }}>
                {titulo} ({tareas.length})
            </Typography>
            {tareas.length === 0 && <Typography color="text.secondary">{vacio}</Typography>}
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
                                onClick={() => marcar(tarea.id, true)}>
                                Marcar como hecha
                            </Button>
                        )}
                        {tarea.puede_deshacer && (
                            <Button disabled={ocupado} aria-label={`Deshacer: ${tarea.descripcion.slice(0, 60)}`}
                                onClick={() => marcar(tarea.id, false)}>
                                Deshacer
                            </Button>
                        )}
                    </ListItem>
                ))}
            </List>
        </>
    );
}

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
    // Pendientes: el turno más próximo primero. Hechas: la marcada más recientemente primero
    const pendientes = actividades.filter(tarea => !tarea.completada_en)
        .sort((a, b) => claveDeTurno(a).localeCompare(claveDeTurno(b)));
    const hechas = actividades.filter(tarea => tarea.completada_en)
        .sort((a, b) => b.completada_en!.localeCompare(a.completada_en!));
    const marcar = (id: number, hecha: boolean) => void hacer(() => api.marcarTarea(id, hecha));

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

            <MisHoras version={asistencias} />

            <section>
                <Typography variant="h6" component="h2">Mis actividades</Typography>
                <Button disabled={ocupado} onClick={() => void cargar()}>Actualizar</Button>
                {actividades.length === 0 ? (
                    <Alert severity="info">No tienes actividades asignadas.</Alert>
                ) : (
                    <>
                        <Apartado titulo="Pendientes" vacio="No te queda nada pendiente."
                            tareas={pendientes} ocupado={ocupado} marcar={marcar} />
                        <Apartado titulo="Hechas" vacio="Todavía no marcaste ninguna."
                            tareas={hechas} ocupado={ocupado} marcar={marcar} />
                    </>
                )}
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
