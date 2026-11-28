// Ventana con las actividades y turnos de un empleado
import { useEffect, useState } from 'react';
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
import { api } from '../api';
import type { Empleado, FilaReporte } from '../../../src/types/dominio';

interface Propiedades {
    empleado: Empleado;
    alCerrar: () => void;
}

function describirTurno(fila: FilaReporte): string {
    if (!fila.fecha_turno) return 'Sin turno asignado';
    return `Turno: ${fila.fecha_turno}, Inicio: ${fila.horario_inicio}, Fin: ${fila.horario_fin}`;
}

export function DialogoReporte({ empleado, alCerrar }: Propiedades) {
    const [filas, setFilas] = useState<FilaReporte[] | null>(null); // null = cargando
    const [fallo, setFallo] = useState(false);

    useEffect(() => {
        let vigente = true;
        api.obtenerReporte(empleado.id)
            .then(datos => {
                if (vigente) setFilas(datos);
            })
            .catch(error => {
                console.error('Error al obtener el reporte:', error);
                if (vigente) setFallo(true);
            });
        return () => {
            vigente = false;
        };
    }, [empleado.id]);

    return (
        <Dialog open onClose={alCerrar} fullWidth maxWidth="sm">
            <DialogTitle>Actividades de {empleado.nombre} {empleado.apellido}</DialogTitle>
            <DialogContent>
                {fallo && <Alert severity="error">Error al obtener el reporte del empleado.</Alert>}
                {!fallo && !filas && <CircularProgress aria-label="Cargando reporte" />}
                {filas?.length === 0 && <Alert severity="info">No hay actividades registradas para este empleado.</Alert>}
                <List>
                    {filas?.map((fila, indice) => (
                        <ListItem key={indice} disableGutters divider>
                            <ListItemText
                                slotProps={{ primary: { sx: { whiteSpace: 'pre-line', overflowWrap: 'anywhere' } } }}
                                primary={fila.descripcion}
                                secondary={`Registrada: ${fila.fecha}. ${describirTurno(fila)}`}
                            />
                        </ListItem>
                    ))}
                </List>
            </DialogContent>
            <DialogActions>
                <Button onClick={alCerrar}>Cerrar</Button>
            </DialogActions>
        </Dialog>
    );
}
