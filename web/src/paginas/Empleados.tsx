// Pantalla "Empleados": alta, edición, baja, códigos y reporte
import { useCallback, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import { api, ErrorDeApi } from '../api';
import { DialogoAsistencia } from '../componentes/DialogoAsistencia';
import { DialogoCodigo } from '../componentes/DialogoCodigo';
import { DialogoReporte } from '../componentes/DialogoReporte';
import { EMPLEADO_VACIO, FormularioEmpleado } from '../componentes/FormularioEmpleado';
import type { CodigoActivacion, DatosEmpleado, FichaEmpleado } from '../../../src/types/dominio';

// Qué ventana está abierta
type Ventana =
    | { tipo: 'alta' }
    | { tipo: 'editar' | 'reporte' | 'asistencia' | 'baja'; empleado: FichaEmpleado }
    | { tipo: 'codigo'; nombre: string; activacion: CodigoActivacion };

const nombreCompleto = ({ nombre, apellido }: { nombre: string; apellido: string }) => `${nombre} ${apellido}`;

export function Empleados() {
    const [empleados, setEmpleados] = useState<FichaEmpleado[] | null>(null); // null = cargando
    const [fallo, setFallo] = useState('');
    const [ventana, setVentana] = useState<Ventana | null>(null);
    const [ocupado, setOcupado] = useState(false); // Evita repetir una acción con doble pulsación
    const cerrar = () => setVentana(null);

    const cargar = useCallback(async () => {
        try {
            setEmpleados(await api.obtenerFichas());
            setFallo('');
        } catch (error) {
            console.error('Error al cargar empleados:', error);
            setFallo('No se pudo cargar la lista de empleados. Recarga la página.');
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    // Para las acciones de las tarjetas: muestran su error arriba de la lista
    async function intentar(accion: () => Promise<void>) {
        setFallo('');
        setOcupado(true);
        try {
            await accion();
        } catch (error) {
            console.error(error);
            const explicacion = error instanceof ErrorDeApi ? error.mensaje : undefined;
            setFallo(explicacion || 'No se pudo completar la acción.');
            window.scrollTo({ top: 0 }); // El aviso está arriba de la lista
        } finally {
            setOcupado(false);
        }
    }

    const darCodigo = (empleado: FichaEmpleado) => intentar(async () => {
        const activacion = await api.generarCodigo(empleado.id);
        setVentana({ tipo: 'codigo', nombre: nombreCompleto(empleado), activacion });
    });

    const cambiarActivo = (empleado: FichaEmpleado, activo: boolean) => intentar(async () => {
        cerrar();
        await api.cambiarActivo(empleado.id, activo);
        await cargar();
    });

    async function crear(datos: DatosEmpleado) {
        const { codigo, vence } = await api.crearEmpleado(datos);
        setVentana({ tipo: 'codigo', nombre: nombreCompleto(datos), activacion: { codigo, vence } });
        await cargar();
    }

    async function editar(id: number, datos: DatosEmpleado) {
        await api.editarEmpleado(id, datos);
        cerrar();
        await cargar();
    }

    return (
        <>
            <Button variant="contained" onClick={() => setVentana({ tipo: 'alta' })} sx={{ mb: 2 }}>
                Nuevo empleado
            </Button>
            {fallo && <Alert severity="error" sx={{ mb: 2 }}>{fallo}</Alert>}
            {!fallo && !empleados && <CircularProgress aria-label="Cargando empleados" />}
            {empleados?.length === 0 && <Alert severity="info">Todavía no hay empleados registrados.</Alert>}

            <Grid container spacing={2}>
                {empleados?.map(empleado => (
                    <Grid key={empleado.id} size={{ xs: 12, sm: 6, md: 4 }}>
                        <Card>
                            <CardContent>
                                <Typography variant="h6" component="h2">{nombreCompleto(empleado)}</Typography>
                                <Typography>Puesto: {empleado.puesto}</Typography>
                                <Typography>DNI: {empleado.dni}</Typography>
                                <Chip
                                    size="small"
                                    sx={{ mt: 1 }}
                                    color={!empleado.activo ? 'default' : empleado.usuario ? 'success' : 'warning'}
                                    label={!empleado.activo ? 'De baja'
                                        : empleado.usuario ? `Usuario: ${empleado.usuario}` : 'Cuenta sin activar'}
                                />
                            </CardContent>
                            <CardActions sx={{ flexWrap: 'wrap' }}>
                                <Button onClick={() => setVentana({ tipo: 'reporte', empleado })}
                                    aria-label={`Reporte de ${nombreCompleto(empleado)}`}>
                                    Reporte
                                </Button>
                                <Button onClick={() => setVentana({ tipo: 'asistencia', empleado })}
                                    aria-label={`Asistencia de ${nombreCompleto(empleado)}`}>
                                    Asistencia
                                </Button>
                                <Button onClick={() => setVentana({ tipo: 'editar', empleado })}
                                    aria-label={`Editar a ${nombreCompleto(empleado)}`}>
                                    Editar
                                </Button>
                                {empleado.activo ? (
                                    <>
                                        <Button onClick={() => darCodigo(empleado)} disabled={ocupado}
                                            aria-label={`Nuevo código para ${nombreCompleto(empleado)}`}>
                                            Nuevo código
                                        </Button>
                                        <Button color="error" onClick={() => setVentana({ tipo: 'baja', empleado })}
                                            aria-label={`Dar de baja a ${nombreCompleto(empleado)}`}>
                                            Dar de baja
                                        </Button>
                                    </>
                                ) : (
                                    <Button onClick={() => cambiarActivo(empleado, true)} disabled={ocupado}
                                        aria-label={`Reactivar a ${nombreCompleto(empleado)}`}>
                                        Reactivar
                                    </Button>
                                )}
                            </CardActions>
                        </Card>
                    </Grid>
                ))}
            </Grid>

            {ventana?.tipo === 'alta' && (
                <FormularioEmpleado titulo="Nuevo empleado" inicial={EMPLEADO_VACIO} guardar={crear} alCerrar={cerrar} />
            )}
            {ventana?.tipo === 'editar' && (
                <FormularioEmpleado
                    titulo="Editar empleado"
                    inicial={ventana.empleado}
                    guardar={datos => editar(ventana.empleado.id, datos)}
                    alCerrar={cerrar}
                />
            )}
            {ventana?.tipo === 'reporte' && <DialogoReporte empleado={ventana.empleado} alCerrar={cerrar} />}
            {ventana?.tipo === 'asistencia' && <DialogoAsistencia empleado={ventana.empleado} alCerrar={cerrar} />}
            {ventana?.tipo === 'codigo' && (
                <DialogoCodigo nombre={ventana.nombre} activacion={ventana.activacion} alCerrar={cerrar} />
            )}
            {ventana?.tipo === 'baja' && (
                <Dialog open onClose={cerrar}>
                    <DialogTitle>¿Dar de baja a {nombreCompleto(ventana.empleado)}?</DialogTitle>
                    <DialogContent>
                        No podrá entrar ni recibir actividades. Su historial se conserva y puedes reactivarlo.
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={cerrar}>Cancelar</Button>
                        <Button color="error" variant="contained" onClick={() => cambiarActivo(ventana.empleado, false)}>
                            Dar de baja
                        </Button>
                    </DialogActions>
                </Dialog>
            )}
        </>
    );
}
