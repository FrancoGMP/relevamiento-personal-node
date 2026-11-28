// Ventana para dar de alta o editar un empleado
import { FormEvent, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { ErrorDeApi } from '../api';
import type { DatosEmpleado } from '../../../src/types/dominio';

const CAMPOS = [
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'text' },
    { nombre: 'apellido', etiqueta: 'Apellido', tipo: 'text' },
    { nombre: 'dni', etiqueta: 'DNI', tipo: 'text' },
    { nombre: 'puesto', etiqueta: 'Puesto', tipo: 'text' },
    { nombre: 'fecha_ingreso', etiqueta: 'Fecha de ingreso', tipo: 'date' },
    { nombre: 'horario_entrada', etiqueta: 'Horario de entrada', tipo: 'time' },
    { nombre: 'horario_salida', etiqueta: 'Horario de salida', tipo: 'time' }
] as const;

export const EMPLEADO_VACIO: DatosEmpleado = {
    nombre: '', apellido: '', dni: '', puesto: '', fecha_ingreso: '', horario_entrada: '', horario_salida: ''
};

interface Propiedades {
    titulo: string;
    inicial: DatosEmpleado;
    guardar: (datos: DatosEmpleado) => Promise<void>;
    alCerrar: () => void;
}

export function FormularioEmpleado({ titulo, inicial, guardar, alCerrar }: Propiedades) {
    const [datos, setDatos] = useState<DatosEmpleado>(inicial);
    const [intentado, setIntentado] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState('');

    async function enviar(evento: FormEvent) {
        evento.preventDefault();
        setIntentado(true);
        if (CAMPOS.some(({ nombre }) => !datos[nombre].trim())) return;

        setEnviando(true);
        setError('');
        try {
            await guardar(datos);
        } catch (fallo) {
            console.error('Error al guardar el empleado:', fallo);
            const explicacion = fallo instanceof ErrorDeApi ? fallo.mensaje : undefined;
            setError(explicacion || 'No se pudo guardar. Inténtalo de nuevo.');
            setEnviando(false);
        }
    }

    // Pulsar fuera no cierra: se perdería lo escrito
    return (
        <Dialog
            open
            onClose={(_, motivo) => {
                if (motivo !== 'backdropClick' && !enviando) alCerrar();
            }}
            fullWidth
            maxWidth="xs"
        >
            <form onSubmit={enviar} noValidate>
                <DialogTitle>{titulo}</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} sx={{ pt: 1 }}>
                        {CAMPOS.map(({ nombre, etiqueta, tipo }) => {
                            const falta = intentado && !datos[nombre].trim();
                            return (
                                <TextField
                                    key={nombre}
                                    label={etiqueta}
                                    type={tipo}
                                    required
                                    value={datos[nombre]}
                                    onChange={evento => {
                                        const { value } = evento.target;
                                        setDatos(anterior => ({ ...anterior, [nombre]: value }));
                                    }}
                                    error={falta}
                                    helperText={falta ? 'Campo obligatorio' : undefined}
                                    slotProps={tipo === 'text' ? undefined : { inputLabel: { shrink: true } }}
                                />
                            );
                        })}
                    </Stack>
                </DialogContent>
                {/* Fuera del contenido desplazable, para que siempre se vea */}
                {error && <Alert severity="error" sx={{ mx: 3 }}>{error}</Alert>}
                {intentado && CAMPOS.some(({ nombre }) => !datos[nombre].trim()) && (
                    <Alert severity="warning" sx={{ mx: 3 }}>Faltan campos obligatorios.</Alert>
                )}
                <DialogActions>
                    <Button onClick={alCerrar} disabled={enviando}>Cancelar</Button>
                    <Button type="submit" variant="contained" disabled={enviando}>
                        {enviando ? 'Guardando…' : 'Guardar'}
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
}
