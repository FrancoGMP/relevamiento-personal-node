// Ventana del administrador con la asistencia de un empleado y sus correcciones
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
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { api, ErrorDeApi } from '../api';
import { usarAlVolver } from '../usarAlVolver';
import { momento } from '../formato';
import type { Asistencia, Empleado } from '../../../src/types/dominio';

interface Propiedades {
    empleado: Empleado;
    alCerrar: () => void;
}

// Los campos datetime-local usan 'AAAA-MM-DDTHH:MM'
const paraCampo = (valor: string | null) => valor?.slice(0, 16).replace(' ', 'T') ?? '';

export function DialogoAsistencia({ empleado, alCerrar }: Propiedades) {
    const [filas, setFilas] = useState<Asistencia[] | null>(null); // null = cargando
    const [fallo, setFallo] = useState('');
    const [edicion, setEdicion] = useState<{ id: number; entrada: string; salida: string; original: Asistencia } | null>(null);
    const [ocupado, setOcupado] = useState(false);

    const cargar = useCallback(async () => {
        try {
            setFilas(await api.obtenerAsistencias(empleado.id));
        } catch (error) {
            console.error('Error al obtener la asistencia:', error);
            setFallo('Error al obtener la asistencia del empleado.');
        }
    }, [empleado.id]);

    useEffect(() => {
        void cargar();
    }, [cargar]);
    usarAlVolver(cargar);

    async function guardar(evento: FormEvent) {
        evento.preventDefault();
        if (!edicion) return;
        setFallo('');
        setOcupado(true);
        try {
            const { original, entrada, salida } = edicion;
            // Un campo sin tocar conserva sus segundos
            const valor = (campo: string, previo: string | null) => (campo === paraCampo(previo) ? previo! : campo);
            await api.corregirAsistencia(
                edicion.id,
                { entrada: valor(entrada, original.entrada), salida: salida ? valor(salida, original.salida) : null },
                { entrada: original.entrada, salida: original.salida }
            );
            setEdicion(null);
            await cargar();
        } catch (error) {
            console.error(error);
            setFallo((error instanceof ErrorDeApi && error.mensaje) || 'No se pudo guardar.');
        }
        setOcupado(false);
    }

    const campo = (nombre: 'entrada' | 'salida') => ({
        type: 'datetime-local',
        value: edicion![nombre],
        onChange: (evento: { target: { value: string } }) => {
            const { value } = evento.target;
            setEdicion(anterior => anterior && { ...anterior, [nombre]: value });
        },
        slotProps: { inputLabel: { shrink: true } }
    });

    return (
        <Dialog
            open
            onClose={(_, motivo) => {
                if (!(motivo === 'backdropClick' && edicion) && !ocupado) alCerrar();
            }}
            fullWidth
            maxWidth="sm"
        >
            <DialogTitle>Asistencia de {empleado.nombre} {empleado.apellido}</DialogTitle>
            {/* Fuera del contenido desplazable, para que siempre se vea */}
            {fallo && <Alert severity="error" sx={{ mx: 3, mb: 1, flexShrink: 0 }}>{fallo}</Alert>}
            <DialogContent>
                {!fallo && !filas && <CircularProgress aria-label="Cargando asistencia" />}
                {filas?.length === 0 && <Alert severity="info">Todavía no hay registros.</Alert>}
                <List>
                    {filas?.map(fila => (
                        <ListItem key={fila.id} disableGutters divider sx={{ flexWrap: 'wrap', gap: 1 }}>
                            {edicion?.id === fila.id ? (
                                <Stack component="form" onSubmit={guardar} spacing={2} sx={{ width: '100%', pt: 1 }}>
                                    <TextField label="Entrada" required autoFocus {...campo('entrada')} />
                                    <TextField label="Salida" helperText="Vacía si sigue sin salir" {...campo('salida')} />
                                    <Stack direction="row" spacing={1}>
                                        <Button type="submit" variant="contained" disabled={ocupado}>Guardar</Button>
                                        <Button onClick={() => setEdicion(null)} disabled={ocupado}>Cancelar</Button>
                                    </Stack>
                                </Stack>
                            ) : (
                                <>
                                    <ListItemText
                                        sx={{ flex: '1 1 14rem' }}
                                        primary={`Entrada: ${momento(fila.entrada)}`}
                                        secondary={fila.salida ? `Salida: ${momento(fila.salida)}`
                                            : fila.abierta ? 'En curso' : 'Sin salida: necesita corrección'}
                                    />
                                    <Button
                                        aria-label={`Corregir registro del ${momento(fila.entrada)}`}
                                        onClick={() => {
                                            setFallo('');
                                            setEdicion({
                                                id: fila.id,
                                                entrada: paraCampo(fila.entrada),
                                                salida: paraCampo(fila.salida),
                                                original: fila
                                            });
                                        }}
                                    >
                                        Corregir
                                    </Button>
                                </>
                            )}
                        </ListItem>
                    ))}
                </List>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => void cargar()} disabled={ocupado}>Actualizar</Button>
                <Button onClick={alCerrar} disabled={ocupado}>Cerrar</Button>
            </DialogActions>
        </Dialog>
    );
}
