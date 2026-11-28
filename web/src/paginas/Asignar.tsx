// Pantalla "Actividades": asignar actividad y turno a uno o varios empleados
import { FormEvent, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import Grid from '@mui/material/Grid';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';
import { usarEmpleados } from '../usarEmpleados';

interface Aviso {
    tipo: 'warning' | 'error';
    texto: string;
}

const FORMULARIO_VACIO = { tarea: '', fechaTurno: '', horarioInicio: '', horarioFin: '' };

export function Asignar() {
    const { empleados, fallo } = usarEmpleados();
    const [seleccionados, setSeleccionados] = useState<ReadonlySet<number>>(new Set());
    const [formulario, setFormulario] = useState(FORMULARIO_VACIO);
    const [enviando, setEnviando] = useState(false);
    const [aviso, setAviso] = useState<Aviso | null>(null);
    const [intentado, setIntentado] = useState(false); // Marca lo que falta tras intentar guardar
    const [guardado, setGuardado] = useState({ visible: false, texto: '' });

    // Propiedades comunes de los campos obligatorios
    const obligatorio = (campo: keyof typeof FORMULARIO_VACIO) => {
        const falta = intentado && !formulario[campo].trim();
        return {
            required: true,
            value: formulario[campo],
            onChange: cambiar(campo),
            error: falta,
            helperText: falta ? 'Campo obligatorio' : undefined
        };
    };

    const cambiar = (campo: keyof typeof FORMULARIO_VACIO) =>
        (evento: { target: { value: string } }) => {
            const { value } = evento.target;
            setFormulario(anterior => ({ ...anterior, [campo]: value }));
            setAviso(null);
        };

    function alternar(id: number) {
        setAviso(null);
        setSeleccionados(anteriores => {
            const nuevos = new Set(anteriores);
            if (!nuevos.delete(id)) nuevos.add(id);
            return nuevos;
        });
    }

    async function guardar(evento: FormEvent) {
        evento.preventDefault();
        const { tarea, fechaTurno, horarioInicio, horarioFin } = formulario;
        setIntentado(true);

        if (seleccionados.size === 0 || !tarea.trim() || !fechaTurno || !horarioInicio || !horarioFin) {
            setAviso({ tipo: 'warning', texto: 'Por favor, completa todos los campos antes de guardar.' });
            return;
        }

        const asignaciones = Array.from(seleccionados, empleadoId => ({
            empleado_id: empleadoId,
            descripcion: tarea,
            fecha: new Date().toLocaleDateString('en-CA'), // Fecha local en formato 'AAAA-MM-DD'
            turno: { fecha: fechaTurno, horario_inicio: horarioInicio, horario_fin: horarioFin }
        }));

        setEnviando(true); // Evitar envíos repetidos
        setAviso(null);
        try {
            const { mensaje } = await api.guardarAsignaciones(asignaciones);
            setGuardado({ visible: true, texto: mensaje });
            setFormulario(FORMULARIO_VACIO);
            setSeleccionados(new Set());
            setIntentado(false);
        } catch (error) {
            console.error('Error:', error);
            const explicacion = error instanceof ErrorDeApi ? error.mensaje : undefined;
            setAviso({
                tipo: 'error',
                texto: explicacion || 'Hubo un error al guardar las actividades y los turnos. Inténtalo de nuevo más tarde.'
            });
        } finally {
            setEnviando(false);
        }
    }

    return (
        <form onSubmit={guardar} noValidate>
            <Snackbar
                open={guardado.visible}
                autoHideDuration={6000}
                onClose={(_, motivo) => {
                    if (motivo !== 'clickaway') setGuardado(anterior => ({ ...anterior, visible: false }));
                }}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Alert severity="success" variant="filled" closeText="Cerrar"
                    onClose={() => setGuardado(anterior => ({ ...anterior, visible: false }))}>
                    {guardado.texto}
                </Alert>
            </Snackbar>
            <Grid container spacing={4}>
                <Grid size={{ xs: 12, md: 6 }}>
                    <Typography id="titulo-empleados" variant="h5" component="h2" gutterBottom>Lista de empleados</Typography>
                    {intentado && seleccionados.size === 0 && (
                        <Typography color="error">Selecciona al menos un empleado.</Typography>
                    )}
                    {fallo && <Alert severity="error">No se pudo cargar la lista de empleados. Recarga la página.</Alert>}
                    {!fallo && !empleados && <CircularProgress aria-label="Cargando empleados" />}
                    {empleados?.length === 0 && <Alert severity="info">No hay empleados registrados.</Alert>}
                    <FormGroup role="group" aria-labelledby="titulo-empleados">
                        {empleados?.map(empleado => (
                            <FormControlLabel
                                key={empleado.id}
                                label={`${empleado.nombre} ${empleado.apellido}`}
                                control={
                                    <Checkbox
                                        checked={seleccionados.has(empleado.id)}
                                        onChange={() => alternar(empleado.id)}
                                    />
                                }
                            />
                        ))}
                    </FormGroup>
                </Grid>

                <Grid size={{ xs: 12, md: 6 }}>
                    <Stack spacing={2}>
                        <Typography variant="h5" component="h2">Asignar actividad</Typography>
                        <TextField
                            label="Descripción de la actividad"
                            multiline
                            minRows={3}
                            {...obligatorio('tarea')}
                        />
                        <Typography variant="h5" component="h2">Asignar turno</Typography>
                        <TextField
                            label="Fecha del turno"
                            type="date"
                            {...obligatorio('fechaTurno')}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        <TextField
                            label="Hora de inicio"
                            type="time"
                            {...obligatorio('horarioInicio')}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        <TextField
                            label="Hora de fin"
                            type="time"
                            {...obligatorio('horarioFin')}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        {aviso && <Alert severity={aviso.tipo}>{aviso.texto}</Alert>}
                        <Button type="submit" variant="contained" disabled={enviando || !empleados?.length}>
                            {enviando ? 'Guardando…' : 'Guardar actividades y turnos'}
                        </Button>
                    </Stack>
                </Grid>
            </Grid>
        </form>
    );
}
