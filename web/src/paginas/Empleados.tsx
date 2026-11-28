// Pantalla "Empleados": tarjetas y acceso al reporte de cada persona
import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import { DialogoReporte } from '../componentes/DialogoReporte';
import { usarEmpleados } from '../usarEmpleados';
import type { Empleado } from '../../../src/types/dominio';

export function Empleados() {
    const { empleados, fallo } = usarEmpleados();
    const [elegido, setElegido] = useState<Empleado | null>(null);

    if (fallo) return <Alert severity="error">No se pudo cargar la lista de empleados. Recarga la página.</Alert>;
    if (!empleados) return <CircularProgress aria-label="Cargando empleados" />;
    if (empleados.length === 0) return <Alert severity="info">No hay empleados registrados.</Alert>;

    return (
        <>
            <Grid container spacing={2}>
                {empleados.map(empleado => (
                    <Grid key={empleado.id} size={{ xs: 12, sm: 6, md: 4 }}>
                        <Card>
                            <CardContent>
                                <Typography variant="h6" component="h2">
                                    {empleado.nombre} {empleado.apellido}
                                </Typography>
                                <Typography>Puesto: {empleado.puesto}</Typography>
                            </CardContent>
                            <CardActions>
                                <Button
                                    variant="contained"
                                    onClick={() => setElegido(empleado)}
                                    aria-label={`Generar reporte de ${empleado.nombre} ${empleado.apellido}`}
                                >
                                    Generar reporte
                                </Button>
                            </CardActions>
                        </Card>
                    </Grid>
                ))}
            </Grid>
            {elegido && <DialogoReporte key={elegido.id} empleado={elegido} alCerrar={() => setElegido(null)} />}
        </>
    );
}
