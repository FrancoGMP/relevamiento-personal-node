// Ventana del administrador con las actividades de un empleado: ver, corregir y borrar
import { FormEvent, useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';
import { usarAlVolver } from '../usarAlVolver';
import { describirTurno, estadoDeTarea, fecha } from '../formato';
import type { Empleado, FilaReporte } from '../../../src/types/dominio';

interface Propiedades {
    empleado: Empleado;
    alCerrar: () => void;
}

interface Edicion {
    id: number;
    descripcion: string;
    fecha: string;
    inicio: string;
    fin: string;
}

const explicar = (error: unknown) =>
    (error instanceof ErrorDeApi && error.mensaje) || 'No se pudo completar la acción.';

export function DialogoReporte({ empleado, alCerrar }: Propiedades) {
    const [filas, setFilas] = useState<FilaReporte[] | null>(null); // null = cargando
    const [fallo, setFallo] = useState('');
    const [edicion, setEdicion] = useState<Edicion | null>(null);
    const [porBorrar, setPorBorrar] = useState<number | null>(null);
    const [ocupado, setOcupado] = useState(false);

    const cargar = useCallback(async () => {
        try {
            setFilas(await api.obtenerReporte(empleado.id));
        } catch (error) {
            console.error('Error al obtener el reporte:', error);
            setFallo('Error al obtener el reporte del empleado.');
        }
    }, [empleado.id]);

    useEffect(() => {
        void cargar();
    }, [cargar]);
    usarAlVolver(cargar);

    async function hacer(accion: () => Promise<unknown>) {
        setFallo('');
        setOcupado(true);
        try {
            await accion();
            setEdicion(null);
            setPorBorrar(null);
            await cargar();
        } catch (error) {
            console.error(error);
            setFallo(explicar(error));
        }
        setOcupado(false);
    }

    function guardar(evento: FormEvent) {
        evento.preventDefault();
        if (!edicion) return;
        const { id, descripcion, fecha: dia, inicio, fin } = edicion;
        void hacer(() => api.editarActividad(id, {
            descripcion,
            turno: { fecha: dia, horario_inicio: inicio, horario_fin: fin }
        }));
    }

    const campo = (nombre: 'descripcion' | 'fecha' | 'inicio' | 'fin') => ({
        required: true,
        value: edicion![nombre],
        onChange: (evento: { target: { value: string } }) => {
            const { value } = evento.target;
            setEdicion(anterior => anterior && { ...anterior, [nombre]: value });
        }
    });

    const empezarEdicion = (fila: FilaReporte) => {
        setPorBorrar(null);
        setFallo('');
        setEdicion({
            id: fila.id,
            descripcion: fila.descripcion,
            fecha: fila.fecha_turno ?? '',
            inicio: fila.horario_inicio?.slice(0, 5) ?? '',
            fin: fila.horario_fin?.slice(0, 5) ?? ''
        });
    };

    const renglon = (fila: FilaReporte) => (
        <ListItem key={fila.id} disableGutters divider sx={{ flexWrap: 'wrap', gap: 1 }}>
            {edicion?.id === fila.id ? (
                <Stack component="form" onSubmit={guardar} spacing={2} sx={{ width: '100%', pt: 1 }}>
                    <TextField label="Descripción" autoFocus multiline minRows={2} {...campo('descripcion')} />
                    <TextField label="Fecha del turno" type="date" {...campo('fecha')}
                        slotProps={{ inputLabel: { shrink: true } }} />
                    <TextField label="Hora de inicio" type="time" {...campo('inicio')}
                        slotProps={{ inputLabel: { shrink: true } }} />
                    <TextField label="Hora de fin" type="time" {...campo('fin')}
                        slotProps={{ inputLabel: { shrink: true } }} />
                    <Stack direction="row" spacing={1}>
                        <Button type="submit" variant="contained" disabled={ocupado}>Guardar</Button>
                        <Button onClick={() => setEdicion(null)} disabled={ocupado}>Cancelar</Button>
                    </Stack>
                </Stack>
            ) : (
                <>
                    <ListItemText
                        sx={{ flex: '1 1 100%' }}
                        slotProps={{ primary: { sx: { whiteSpace: 'pre-line', overflowWrap: 'anywhere' } } }}
                        primary={fila.descripcion}
                        secondary={`Registrada: ${fecha(fila.fecha)}. ${describirTurno(fila)}. ${estadoDeTarea(fila)}`}
                    />
                    {porBorrar === fila.id ? (
                        <>
                            <span>¿Borrar definitivamente?</span>
                            <Button color="error" variant="contained" disabled={ocupado}
                                onClick={() => hacer(() => api.borrarActividad(fila.id))}>
                                Sí, borrar
                            </Button>
                            <Button autoFocus disabled={ocupado} aria-label="No borrar la actividad"
                                onClick={() => setPorBorrar(null)}>
                                No
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button onClick={() => empezarEdicion(fila)}
                                aria-label={`Editar actividad: ${fila.descripcion.slice(0, 60)}`}>
                                Editar
                            </Button>
                            {fila.completada_en && (
                                <Button disabled={ocupado}
                                    onClick={() => hacer(() => api.reabrirActividad(fila.id))}
                                    aria-label={`Volver a pendiente: ${fila.descripcion.slice(0, 60)}`}>
                                    Volver a pendiente
                                </Button>
                            )}
                            <Button color="error" onClick={() => setPorBorrar(fila.id)}
                                aria-label={`Borrar actividad: ${fila.descripcion.slice(0, 60)}`}>
                                Borrar
                            </Button>
                        </>
                    )}
                </>
            )}
        </ListItem>
    );

    return (
        <Dialog
            open
            // Pulsar fuera no cierra mientras se edita
            onClose={(_, motivo) => {
                if (!(motivo === 'backdropClick' && edicion) && !ocupado) alCerrar();
            }}
            fullWidth
            maxWidth="sm"
        >
            <DialogTitle>Actividades de {empleado.nombre} {empleado.apellido}</DialogTitle>
            {/* Fuera del contenido desplazable, para que siempre se vea */}
            {fallo && <Alert severity="error" sx={{ mx: 3, mb: 1, flexShrink: 0 }}>{fallo}</Alert>}
            <DialogContent>
                {!fallo && !filas && <CircularProgress aria-label="Cargando reporte" />}
                {filas?.length === 0 && <Alert severity="info">No hay actividades registradas para este empleado.</Alert>}
                {filas && filas.length > 0 && (
                    <Stack spacing={2}>
                        {[
                            { titulo: 'Pendientes', color: 'warning.main', vacio: 'No hay tareas pendientes.',
                                tareas: filas.filter(fila => !fila.completada_en) },
                            { titulo: 'Hechas', color: 'success.main', vacio: 'Todavía no hay tareas hechas.',
                                tareas: filas.filter(fila => fila.completada_en) }
                        ].map(({ titulo, color, vacio, tareas }) => (
                            <Paper key={titulo} component="section" variant="outlined"
                                sx={{ px: 2, py: 1, borderTopWidth: 4, borderTopColor: color }}>
                                <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
                                    {titulo} ({tareas.length})
                                </Typography>
                                {tareas.length === 0
                                    ? <Typography color="text.secondary">{vacio}</Typography>
                                    : <List aria-label={titulo}>{tareas.map(renglon)}</List>}
                            </Paper>
                        ))}
                    </Stack>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={() => void cargar()} disabled={ocupado}>Actualizar</Button>
                <Button onClick={alCerrar} disabled={ocupado}>Cerrar</Button>
            </DialogActions>
        </Dialog>
    );
}
